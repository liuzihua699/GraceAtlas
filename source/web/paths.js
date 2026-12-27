// Offline preview only. Live guidance always requests a route from the player's position.
(function(out){
'use strict';
function unpack(code){
 const bytes=atob(code),pts=[],p=[0,0,0];let i=0;
 while(i<bytes.length){
   for(let k=0;k<3;k++){
      let n=0,b=0;
      for(let shift=0;;shift+=7){
         if(i>=bytes.length||shift>28)throw new RangeError('路径数据不完整');
         b=bytes.charCodeAt(i++);n|=(b&127)<<shift;
         if(!(b&128))break;
      }
      p[k]+=(n>>>1)^-(n&1);
      if(Math.abs(p[k])>10000000)throw new RangeError('路径超出地图');
   }
   pts.push([p[0]*.01,p[1]*.01,p[2]*.01]);
   if(pts.length>55000)throw new RangeError('路径过长');
 }
 if(pts.length<2)throw new RangeError('路径过短');
 return pts;
}
function expand(code,fragments){
 if(typeof code==='string')return code;
 const parts=[];let bound=fragments?.length||0;
 while(true){
    if(!Array.isArray(code)||code.length!==2||typeof code[1]!=='string')throw new Error('路线片段不完整');
    const id=code[0];parts.push(code[1]);
    if(id===-1)break;
    if(!Number.isInteger(id)||id<0||id>=bound)throw new Error('路线片段顺序异常');
    code=fragments[id];bound=id;
 }
 return parts.reverse().join('');
}
function collection(data,nodes,flags=()=>({})){
 if(data.version!==1||nodes.length!==data.size)throw new Error('路线与行旅地图版本不匹配');
 const approach=k=>k&&Object.hasOwn(data.approaches||{},k.id)?data.approaches[k.id]:null;
 const short=data.vicinity||{},keys=Object.keys(short);
 const moves=data.maneuvers||{},open=k=>Object.hasOwn(moves,k)&&!moves[k][7]?.some(f=>flags()?.[f]===true)?moves[k]:null;
 const passage=i=>{
    const r=data.passages?.[i],steps=nodes[i]?.passage;
    if(!r||r[4]!==4||!steps?.length||r[7]?.length!==steps.length)return null;
    return steps.every((j,t)=>['f','any'].includes(nodes[j]?.test?.[0])&&String(nodes[j].test[1])===String(r[7][t]))?r:null;
 };
 function after(i){return decode(i,null,passage(i))}
 function active(i){
    const record=passage(i);
    return record&&nodes[i].passage.every(j=>nodes[j].test.slice(1).some(k=>flags()?.[k]===true))?record:null;
 }
 const stance=i=>nodes[i]?.stand&&Object.hasOwn(data.stances||{},i)?data.stances[i]:null;
 const at=(i,k=null)=>k?approach(k)||open(k.id)||(Object.hasOwn(short,k.id)?short[k.id]:null):stance(i)||data.rows[i]||active(i)||open(i)||short[i];
 function decode(i,k,record,backward=false){
   if(!record||!nodes[i])return null;
   const [j,map,raw,actions,walk,join]=record,code=expand(raw,data.fragments);
   const gap=record[6]||0,offset=gap&&Number.isFinite(record[8])?record[8]:0;
   const halt=gap&&!k?nodes[i].halt:null;
   const floor=halt?halt.body:offset?'标记还在路线终点'+(offset>0?'上':'下')+'方约 '+Math.abs(offset).toFixed(1)+' 米。请确认落脚点，不要直接跳下。':'请核对楼层、入口和障碍。不要照着标记直穿或跳下。';
   return {cached:true,gap,halt,stand:!k&&record===stance(i)?nodes[i].stand:null,conditional:walk===4||!!(gap&&record[7]?.length&&nodes[i].passage?.length)||!k&&record===stance(i)&&!!nodes[i].passage?.length,actionEstimate:walk===3||walk===5,groundEstimate:walk===5,conditions:record[7]||[],offset,partial:gap>0,hint:gap?'参考线止于标记附近，离目标约 '+gap.toFixed(1)+' 米。'+floor:'',entrance:k?.id,doorName:k?.name,walkOnly:walk===1,branch:walk===2?join:null,manual:true,start:nodes[j].id,to:nodes[i].id,map,actions,points:backward?unpack(code).reverse():unpack(code)};
 }
 function read(i,k=null){return decode(i,k,at(i,k))}
 function landmark(i){
   const r=data.landmarks?.[i],target=nodes[i];
   if(!target||!Array.isArray(r)||r[0]!==target.id||!r[4]||!r[3]||!r[6])return null;
   const block=target.block||'';
   if(r[1]!==(/^m6[01]_/.test(block)?block.slice(0,3)+'_00_00_00':block))return null;
   if(r[5]!=null&&(!nodes[r[5]]||nodes[r[5]].id!==r[8]||r[5]>=+i))return null;
   return r;
 }
 function fromLandmark(i){
   const r=landmark(i);
   return r?{cached:true,manual:true,gap:r[11]||0,partial:!!r[11],walkOnly:!r[10]||r[12]===0,branch:r[12]>0?r[12]:null,conditional:!!nodes[i].passage?.length&&['plaza','well','mechanism','cellar'].includes(r[10]),landmark:true,passageKind:r[10]||'',originCaption:r[4],landmarkStep:r[5],originNote:r[6],originDoor:r[7],
      to:nodes[i].id,map:r[1],actions:r[9]||[],points:unpack(r[3])}:null;
 }
 function landing(i,k){
   if(!k?.handoff||!nodes[i])return null;
   if(k.fieldGate?!k.only.includes(i)||nodes[i].block?.slice(0,3)!==k.dest.slice(0,3):nodes[i].block!==k.dest)return null;
   const r=data.landings?.[k.id]?.[i];
   return r&&r[0]===nodes[i].id?r:null;
 }
 function fromLanding(i,k){
   const r=landing(i,k);
   return r?{cached:true,walkOnly:!r[2],transfer:k.id,climb:!!k.climb,partial:!!r[3],gap:r[3]||0,
      hint:r[3]?'参考线停在赐福上方约 '+r[3].toFixed(1)+' 米的岩面。请按游戏里的光柱找下去的路，先看脚下，不要直接跳崖。':'',originCaption:k.name+(k.climb?' · 落地后':' · 转场后'),to:nodes[i].id,
      map:k.dest,manual:true,actions:r[2]||[],points:unpack(r[1])}:null;
 }
 function inside(k){
   if(!k||!Object.hasOwn(data.thresholds||{},k.id))return null;
   const [i,map,code,entry,actions]=data.thresholds[k.id];
   if(nodes[i]?.block!==k.dest||k.dest!==map||!code||!entry)return null;
   return {threshold:k,walk:actions?0:1,i,entry,code,map,actions};
 }
 function network(graceIndices){
   const anchors=new Set(graceIndices),incoming=new Map();
   let count=0;
   function add(i,r,backward=false){
      if(!r||!anchors.has(i)||!anchors.has(r[0])||r[0]===i)return;
      if(backward&&(r[4]!==1||r[3].length))throw new Error('只能反向预览双向步行线');
      if(!incoming.has(i))incoming.set(i,[]);
      incoming.get(i).push({i,start:r[0],map:r[1],walk:r[4]||0,backward,record:r});count++;
   }
   // Every engine record is directional, including drops and gates. Each
   // additional terrain link was built only on the undirected walk graph.
   for(const i of anchors)add(i,data.rows[i]);
   for(const [a,b,map,code]of data.links||[]){
     add(b,[a,map,code,[],1]);add(a,[b,map,code,[],1],true);
   }
   function readLeg(edge){
     if(edge.threshold)return {cached:true,walkOnly:!!edge.walk,threshold:edge.threshold.id,entryName:edge.threshold.name,to:nodes[edge.i].id,
       map:edge.map,manual:true,actions:edge.actions||[],points:unpack(edge.code)};
     return decode(edge.i,null,edge.record,edge.backward);
   }
   function length(edge){
     if(edge.length==null){
       const points=unpack(expand(edge.record[2],data.fragments));let v=0;
       for(let j=1;j<points.length;j++){
         const a=points[j-1],b=points[j];v+=Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
       }
       edge.length=v;
     }
     return edge.length;
   }
   function fromOpen(dest,map,open,possible){
      if(open(dest)||!possible(dest))return null;
      // Search backwards. A stop or a terrain-only estimate costs a little
      // more, so two similar paths favour fewer transitions and native legs.
      const queue=[{cost:0,at:dest,meters:0,steps:[]}],best=new Map();
      while(queue.length){
         queue.sort((a,b)=>b.cost-a.cost);const q=queue.pop();
         // Keep a shorter prefix with fewer stops if the cheaper route
         // would exhaust the hop limit before reaching a usable grace.
         const stops=q.steps.length;
         if(best.has(q.at)&&best.get(q.at)<=stops)continue;
         best.set(q.at,stops);
         if(open(q.at))return q.steps;
         if(q.steps.length>=5)continue;
         for(const e of incoming.get(q.at)||[]){
           if(e.map!==map||e.start===dest||q.steps.some(t=>t.i===e.start)||!open(e.start)&&!possible(e.start))continue;
           const meters=q.meters+length(e);
           queue.push({cost:q.cost+length(e)*(e.walk?1.22:1)+38,at:e.start,meters,steps:[e,...q.steps]});
         }
      }
      return null;
   }
   // The outer approach can end several metres short. Keep that visible
   // and separate from the walk inside. Never draw a segment through a gate.
   function viaDoor(i,k,possible=()=>true){
     const arrival=inside(k);if(!arrival||nodes[i]?.block!==k.dest)return null;
     const legs=[arrival],outer=at(i,k);
     if(outer)legs.unshift({start:outer[0],i,via:k,walk:outer[4]||0,gap:outer[6]||0});
     const final=at(i);
     if(final&&final[1]===arrival.map&&i!==arrival.i){
       const hops=final[0]===arrival.i?[]:fromOpen(final[0],arrival.map,a=>a===arrival.i,a=>a!==i&&possible(a));
       if(hops)legs.push(...hops,{start:final[0],i,walk:final[4]||0,gap:final[6]||0});
     }
     return legs;
   }
   return {fromOpen,incoming,readLeg,length,count,viaDoor};
 }
 // Set a static cue at load time. A partial or unverified foraging pin may
 // still be inspected, but automatic tours must not route into its final gap.
 function tagFieldAccess(first){
   const transfers=new Set(Object.values(data.landings||{}).flatMap(r=>Object.keys(r).map(Number)));
   for(let i=first;i<nodes.length;i++){
      const n=nodes[i];if(n.extraType!==0&&n.extraType!==1)continue;
      const line=data.rows[i]||data.stances?.[i]||moves[i];
      if(data.landmarks?.[i]?.[10]==='rim')n.approachOnly='分层查看';
      else if(!line&&!data.landmarks?.[i]&&!passage(i)&&!transfers.has(i))n.approachOnly=short[i]?'仅到附近':'仅供定位';
      else delete n.approachOnly;
   }
 }
 const door=k=>!/^\d+$/.test(k);
 const extra=Object.keys(moves).filter(k=>door(k)?!data.approaches?.[k]:!data.rows[k]);
 return {at,stance,read,after,tagFieldAccess,passage,landmark,fromLandmark,landing,fromLanding,inside,network,thresholdCount:Object.keys(data.thresholds||{}).length,manoeuvreCount:extra.filter(k=>!door(k)).length,manoeuvreDoors:extra.filter(k=>door(k)).length,near:keys.filter(k=>/^\d+$/.test(k)&&!data.rows[k]&&!moves[k]).length,nearDoors:keys.filter(k=>door(k)&&!data.approaches?.[k]&&!moves[k]).length,accessCount:Object.keys(data.approaches||{}).length,count:data.count,base:data.book,fields:data.fields,walk:data.walk||0,branches:data.branches||0};
}
out.AtlasPaths={unpack,expand,collection};
})(typeof module==='object'&&module.exports?module.exports:globalThis);
