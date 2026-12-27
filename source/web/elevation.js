// This is a read-only height profile for a displayed XYZ path. The horizontal
// axis is traveled length, not the point number left after path simplification.
(function(out){
'use strict';
const labels={
 spring_landing:'骑灵马对准下方气流',
 sill:'对准双柱窗台，助跑起跳',
 guillotine:'乘铡刀背上升',
 rising_floor:'升降陷阱地板',
 wheel:'搭乘水车平台',
 spike_board:'乘钉板顶面',
 cage_roof:'认准铁笼顶',
 jar_floor:'铁笼下到壶房',
 jar_board:'看准大壶开口',
 lift_roof:'站在升降梯顶上随梯上升',
 jar_lift:'留在大壶内上升',
 bowl_pillar:'吊碗转断柱',
 column_floor:'断柱下到暗道',
 bowls:'依次换乘吊碗',
 beam:'等横梁塌落，勿跳',
 dragon_pit:'核对龙洞剧情深坑',
 horn_pit:'核对牛角和紫雾',
 hall_wind:'核对风柱后骑马',
 collapse:'等地板塌落，勿跳',ledge_check:'高差异常，停下核对',drop_move:'向前下落',drop:'下落',jump:'跳过缺口',ladder:'爬梯',step_jump:'越阶跳跃',walk_gap:'跨过间隙',entrance:'通过入口',mount_jump:'骑马跳跃',torrent_jump:'骑马跳跃',lift_a:'乘升降机',lift_b:'乘升降机',lift:'乘升降机',spiritspring:'灵魂气流',torrent_spring_drop:'灵魂气流降落',spring:'灵魂气流',recorded_walk:'沿路前行',door:'检查门与机关',teleport:'传送',waygate:'传送门'};
const passive=k=>k==='walk_gap'||k==='recorded_walk';
function caption(type,dy,scheme=''){
 if(dy< -13&&['spring','spiritspring','torrent_spring_drop'].includes(type))type='spring_landing';
 if(dy< -13&&['mount_jump','torrent_jump','step_jump','jump','drop_move','drop'].includes(type))type='ledge_check';
 const use=['ladder','door','teleport','waygate'].includes(type);
 const jump=['jump','step_jump','mount_jump','torrent_jump','spiritspring','spring'].includes(type);
 const key=scheme&&!passive(type)&&(use||jump)?(scheme==='ps'?(use?'△':'×'):(use?'Y':'A')):'';
 const how=type==='ladder'&&Math.abs(dy)>.5?(dy>0?'向上爬梯':'沿梯向下'):labels[type]||'留意交互';
 const where=Math.abs(dy)<1?'':' · '+(dy<0?'下降 ':'上升 ')+Math.abs(dy).toFixed(1)+' 米';
 return how+(key?'  ['+key+']':'')+where;
}
function nearest(dist,meters){
 const n=dist.length;
 if(meters<=0)return 0;
 if(meters>=dist[n-1])return n-1;
 let lo=0,hi=n-1;
 while(hi-lo>1){
   const k=(lo+hi)>>>1;
   if(dist[k]===meters)return k;
   if(dist[k]<meters)lo=k;else hi=k;
 }
 return meters-dist[lo]<dist[hi]-meters?lo:hi;
}
// Interpolate in travelled metres so clipping and vertex reduction do not
// change playback speed. Never cut across a corner or a vertical transition.
function cursor(points,dist,meters){
 const n=dist.length,end=dist[n-1],at=Math.max(0,Math.min(end,meters));
 if(at>=end)return {j:n-1,at,current:points[n-1]};
 let lo=0,hi=n-1;
 while(hi-lo>1){
    const mid=(hi+lo)>>>1;
    if(dist[mid]<=at)lo=mid;else hi=mid;
 }
 const u=(at-dist[lo])/(dist[hi]-dist[lo]);
 const current=points[lo].map((v,k)=>v+u*(points[hi][k]-v));
 return {j:lo,at,current};
}
function graph(c,points,dist,events,colors,select){
 const base=points[0][1],dawn=typeof daylight==='function'&&daylight();
 const low=Math.min(...points.map(p=>p[1]))-base,high=Math.max(...points.map(p=>p[1]))-base;
 const range=Math.max(2,high-low),mid=(low+high)*.5,len=Math.max(.001,dist.at(-1));
 const bound=x=>Math.min(1,Math.max(0,x));
 const margin=59;
 let lastWidth=0,lastHeight=0,scale=0,layer=null;
 function xy(q,w,h){
   return [margin+dist[q]/len*(w-margin-10),h/2-(points[q][1]-base-mid)/range*(h-16)];
 }
 function draw(j,meters=dist[j],height=points[j][1]){
  const w=c.clientWidth,h=c.clientHeight,dpr=Math.min(devicePixelRatio,2.5);
  if(!w||!h)return;
  if(!layer||w!==lastWidth||h!==lastHeight||scale!==dpr){
   layer=document.createElement('canvas');scale=dpr;
   layer.width=c.width=w*dpr;layer.height=c.height=h*dpr;
   lastWidth=w;lastHeight=h;
   const b=layer.getContext('2d');b.scale(dpr,dpr);b.lineJoin='round';
   const v=h/2+mid/range*(h-16);
   b.strokeStyle=dawn?'#b0bdac':'#45584e';b.beginPath();b.moveTo(margin,v);b.lineTo(w-10,v);b.stroke();
   b.fillStyle=dawn?'#375048':'#b6c8bb';b.font='11px Microsoft YaHei UI';b.textAlign='right';
   const format=t=>(t>0?'+':'')+Math.round(t)+' m';
   b.fillText(format(high),margin-8,15);b.fillText(format(low),margin-8,h-6);
   const end=points.length-1;
   b.beginPath();b.moveTo(...xy(0,w,h));
   for(let k=1;k<=end;k++)b.lineTo(...xy(k,w,h));
   b.strokeStyle=dawn?'#245f4e':'#b8cca7';b.lineWidth=1.6;b.stroke();
   b.lineTo(w-10,h);b.lineTo(margin,h);b.closePath();
   const fill=b.createLinearGradient(0,2,0,h);fill.addColorStop(0,'#9dc49f66');fill.addColorStop(1,'#99bb9822');
   b.fillStyle=fill;b.fill();
   for(const [a,z,k]of events){
    if(passive(k))continue;
    const [x,y]=xy(a,w,h);b.fillStyle=b.strokeStyle=colors[z];b.lineWidth=2.5;
    b.beginPath();b.moveTo(x,y);b.lineTo(...xy(z,w,h));b.stroke();
    b.beginPath();b.arc(x,y,2.35,0,Math.PI*2);b.fill();
   }
  }
  const b=c.getContext('2d');b.setTransform(1,0,0,1,0,0);b.clearRect(0,0,c.width,c.height);b.drawImage(layer,0,0);b.scale(dpr,dpr);
  const x=margin+meters/len*(w-margin-10),y=h/2-(height-base-mid)/range*(h-16);
  b.fillStyle=dawn?'#7a4904bb':'#e2bf7880';b.fillRect(x-1,0,2,h);
  b.fillStyle='#fff9d9';b.strokeStyle='#614a25';b.lineWidth=1.5;b.beginPath();b.arc(x,y,4.2,0,Math.PI*2);b.fill();b.stroke();
  c.dataset.index=''+j;
 }
 const change=e=>{
  const rc=c.getBoundingClientRect();
  const t=bound((e.clientX-rc.left-margin)/Math.max(1,rc.width-margin-10));
  select(nearest(dist,t*len));
 };
 c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);change(e)};
 c.onpointermove=e=>{if(c.hasPointerCapture(e.pointerId))change(e)};
 c.onpointerup=c.onpointercancel=e=>{if(c.hasPointerCapture(e.pointerId))c.releasePointerCapture(e.pointerId)};
 return draw;
}
Object.assign(out,{labels,passive,caption,nearest,graph,cursor});
})(typeof module!=='undefined'&&module.exports?module.exports:globalThis.AtlasElevation={});
