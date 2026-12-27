// All distances and terrain checks use the original XYZ path, never screen pixels.
(function(out){
'use strict';
const dirs=['北','东北','东','东南','南','西南','西','西北'];
const heading=(a,b)=>Math.atan2(b[0]-a[0],b[2]-a[2])*180/Math.PI;
const compass=angle=>dirs[(Math.round(angle/45)+8)%8];
const degrees=(a,b)=>((b-a+540)%360)-180;
const meters=n=>n<.5?'不到 1 米':Math.max(1,Math.round(n))+' 米';
function lengths(pts){
 const ds=[0];
 for(let k=1;k<pts.length;k++){
  const a=pts[k-1],b=pts[k];
  ds.push(ds[k-1]+Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]));
 }
 return ds;
}
function bearing(pts,a,b){
 const u=pts[a],v=pts[b];
 return Math.hypot(v[0]-u[0],v[2]-u[2])<.9?null:heading(u,v);
}
function places(points,ds,from,last,outside){
 // Split pronounced bends and reversals, ignore the small offsets which keep
 // the routing line on walkable polygons. Bound work for long winding routes.
 const result=[from],stack=[[from,last]];
 const tolerance=outside?6:2.5;
 while(stack.length){
  const [a,b]=stack.pop();
  const span=ds[b]-ds[a];
  let j=0;
  if(span>tolerance*1.7&&b>a+1){
    const u=points[a],v=points[b],x=v[0]-u[0],z=v[2]-u[2],d=x*x+z*z;
    let max=tolerance*tolerance;
    for(let k=a+1;k<b;k++){
      const p=points[k],dx=p[0]-u[0],dz=p[2]-u[2],s=d===0?0:Math.max(0,Math.min(1,(dx*x+dz*z)/d));
      const error=(dx-s*x)**2+(dz-s*z)**2;
      if(error>max){max=error;j=k}
    }
    if(j&&b-a>150&&Math.min(b-j,j-a)<(b-a)*.04)j=(a+b)>>>1;
  }
  if(j)stack.push([j,b],[a,j]);else result.push(b);
 }
 // Merge neighboring pieces with almost the same orientation.
 const path=[];
 for(const k of result){
   while(path.length>1){
     const a=path.at(-2),b=path.at(-1);
     const before=bearing(points,a,b),after=bearing(points,b,k);
     if(before==null||after==null||Math.abs(degrees(before,after))>24||ds[k]-ds[a]>175)break;
     path.pop();
   }
   path.push(k);
 }
 return path;
}
function route(points,ds,actions,world,joint=-1){
 const list=[],last=points.length-1;
 const outside=/^m6[01]_/.test(world);
 let cursor=0,prior=null;
 function walk(to){
   if(to<=cursor)return;
   if(joint>cursor&&joint<to){walk(joint);cursor=joint}
   const limits=places(points,ds,cursor,to,outside);
   for(let n=1;n<limits.length;n++){
     const a=limits[n-1],b=limits[n],length=ds[b]-ds[a];
     if(length<.1&&list.length)continue;
     const angle=bearing(points,a,b);
     const turn=angle!=null&&prior!=null?degrees(prior,angle):0;
     const dy=points[b][1]-points[a][1];
     list.push({a,b,at:ds[a],length,angle,turn,dy,type:'walk',estimate:joint>=0&&a>=joint});
     if(angle!=null)prior=angle;
   }
   cursor=to;
 }
 for(const [a,b,type]of actions){
   if(type==='walk_gap'||type==='recorded_walk'||a<0||b<a||b>last)continue;
   walk(a);
   list.push({a,b,at:ds[a],length:ds[b]-ds[a],type,dy:points[b][1]-points[a][1]});
   cursor=Math.max(cursor,b);prior=null;
 }
 walk(last);
 list.push({a:last,b:last,at:ds[last],length:0,type:'finish',dy:0});
 return list;
}
function describe(row,caption,partial=false){
 if(row.type==='finish')return partial?'到达本路段终点':'抵达预览终点';
 if(row.type!=='walk')return caption(row.type,row.dy);
 const turn=Math.abs(row.turn)<40?'':Math.abs(row.turn)>143?'折返，':row.turn<0?'左转，':'右转，';
 const direction=row.angle==null?'沿线前行':'朝'+compass(row.angle)+'走';
 const height=Math.abs(row.dy)<3.5?'':'，'+(row.dy>0?'升高约 ':'下降约 ')+meters(Math.abs(row.dy));
 return (row.estimate?'估算 · ':'')+turn+direction+' '+meters(row.length)+height;
}
function rowIndex(rows,k){
 // At an action vertex keep the interaction visible, even when the next
 // walk segment starts at that very same vertex.
 const action=rows.findIndex(s=>s.a===k&&s.type!=='walk'&&s.type!=='finish');
 if(action>=0)return action;
 return Math.max(0,rows.findLastIndex(s=>s.a<=k));
}
function localXYZ(book,A,model,map){
 if(!model?.precise)return null;
 const s=model.sample;
 if(!s?.map||!Array.isArray(s.xyz)||s.xyz.length!==3||!s.xyz.every(Number.isFinite))return null;
 if(s.map===map||A.shared?.(book,s.map,map))return s.xyz;
 if(!A.inWorld(s.map)||map.slice(0,3)!==s.map.slice(0,3)||!/^m6[01]_\d\d_\d\d_\d\d$/.test(map))return null;
 const p=A.project(book,s.map,s.xyz),origin=A.project(book,map,[0,0,0]);
 return p&&origin?[p[1]-origin[1],s.xyz[1],p[2]-origin[2]]:null;
}
function nearby(points,ds,q,radius=4){
 if(!q||points.length<2)return null;
 let best=null;
 const choices=[];
 for(let k=1;k<points.length;k++){
   const a=points[k-1],b=points[k],dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
   const x=q[0]-a[0],y=q[1]-a[1],z=q[2]-a[2],d=dx*dx+dy*dy+dz*dz;
   const t=d?Math.max(0,Math.min(1,(x*dx+y*dy+z*dz)/d)):0;
   const h=Math.abs(y-dy*t),offset=Math.hypot(x-dx*t,z-dz*t);
   if(h>1.65||offset>radius||!Number.isFinite(h+offset))continue;
   const at=ds[k-1]+(ds[k]-ds[k-1])*t;
   const candidate={left:k-1,k:t<.5?k-1:k,t,at,remaining:ds.at(-1)-at,score:Math.hypot(h*1.9,offset)};
   choices.push(candidate);
   if(!best||candidate.score<best.score)best=candidate;
 }
 if(!best||choices.some(c=>Math.abs(c.at-best.at)>9&&c.score<=best.score+1.75))return null;
 return best;
}
// Distance along the polyline is the only reliable reference at switches,
// in spiral stairs and on two floors sharing one map coordinate.
function cue(rows,at,caption,partial=false){
 if(!rows?.length||!Number.isFinite(at))return null;
 const end=rows.at(-1).at;
 at=Math.max(0,Math.min(at,end));
 const remaining=end-at;
 const done=()=>({index:rows.length-1,remaining,now:partial?'参考线到此为止，核对入口和楼层':'已到参考线末端，核对目标',next:'',type:'finish'});
 if(remaining<.35)return done();
 const i=rows.findIndex(r=>r.type==='finish'||r.at+r.length>at+.02||r.type!=='walk'&&r.length<.02&&Math.abs(r.at-at)<.02);
 const s=rows[i];if(!s||s.type==='finish')return done();
 const left=Math.max(0,s.at+s.length-at);
 const act=r=>{
   const message=caption(r.type,r.dy);
   if(['drop_move','drop','jump','mount_jump','torrent_jump','step_jump','torrent_spring_drop'].includes(r.type))return '核对落点 · '+message;
   if(/^lift/.test(r.type))return '等平台到位 · '+message;
   return message;
 };
 const toward=r=>r.angle==null?'沿线走':'朝'+compass(r.angle)+'走';
 const after=rows[i+1];
 let now='',next='',type=s.type;
 if(type==='walk'){
   const part=(s.estimate?'估算 · ':'')+toward(s)+' '+meters(left);
   now=part;
   if(after&&after.type!=='finish'){
     if(after.type!=='walk'){
       const near=act(after);
       if(left<=2.25){now=near;type=after.type}
       else if(left<=28)next=near;
     }else if(left<18&&after.angle!=null){
       const turn=Math.abs(after.turn)<40?'接着':Math.abs(after.turn)>143?'折返，':after.turn<0?'左转，':'右转，';
       if(left<1.2)now='在转弯处'+toward(after);
       else next=turn+toward(after);
     }
   }else if(partial)next='到线尾后核对标记';
 }else now=act(s);
 return {index:i,remaining,now,next,type};
}
function outline(rows,caption){
 if(!rows?.length||rows.length<2)return '';
 const finish=rows.at(-1).at,first=rows[0],last=rows.at(-2);
 if(finish<3)return '目标就在起点附近，请先确认楼层。';
 const early=rows.find(s=>s.type!=='walk'&&s.type!=='finish');
 const direction=r=>r.angle==null?'沿线走':'朝'+compass(r.angle)+'走';
 let start='';
 if(first.type==='walk'&&first.length>=2.6){
   start=rows.length===2?direction(first)+'约 '+meters(first.length):'先'+direction(first)+' '+meters(first.length);
   if(rows.length===2&&Math.abs(first.dy)>=3.5)start+='，沿途'+(first.dy>0?'上升':'下降')+'约 '+meters(Math.abs(first.dy));
   start+='。';
 }
 let end='';
 if(early){
   const guarded=['drop_move','drop','jump','mount_jump','torrent_jump','step_jump','torrent_spring_drop'].includes(early.type);
   const hint=guarded?'核对落点，再'+caption(early.type,early.dy):caption(early.type,early.dy);
   const before=early.at<2?'到起点附近':start&&early===rows[1]?'接着':'沿线走约 '+meters(early.at)+'后';
   end=before+'，'+hint+'。';
 }else if(first!==last&&last.type==='walk'&&last.length>=4&&last.angle!=null){
   end='最后一段'+direction(last)+' '+meters(last.length)+'。';
 }
 return start+end;
}
Object.assign(out,{meters,cue,outline,lengths,route,describe,rowIndex,localXYZ,nearby,heading,compass});
})(typeof module!=='undefined'&&module.exports?module.exports:globalThis.AtlasWalk={});
