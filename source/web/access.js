// Optional journey legs are not added to the item list or completion denominator.
(function(out){
'use strict';
// The transport graph is directed. A box is reusable, and opening it is
// never an item pickup. One leg is confined to a connected floor component.
function roomGuide(rows,keys,N){
 const byGoal=new Map();
 for(const r of rows){
   if(!N[r.grace]||r.map!==N[r.grace].block||r.anchors.home[0]!==r.goals[r.grace][0])throw Error('墓室起点与当前地图不符');
   const edges=new Map();
   for(const id of r.stages){
     const k=keys.get(id);
     if(!k?.stage||k.map!==r.map||k.end!==r.anchors[id][0]||!r.names[k.begin]||!r.names[k.end])throw Error('楼层连接数据无效');
     if(!edges.has(k.begin))edges.set(k.begin,[]);
     edges.get(k.begin).push(k);
   }
   r.edges=edges;
   for(const [raw,[zone,id]]of Object.entries(r.goals)){
     const i=+raw;
     if(byGoal.has(i)||N[i]?.id!==id||N[i].block!==r.map||!r.names[zone])throw Error('墓室目标版本不符');
     byGoal.set(i,r);
   }
 }
 const info=i=>byGoal.get(i);
 const leg=(r,i,origin,k)=>{
   const key=k?.id||String(i),p=r.paths[origin][key];
   if(!p||typeof p[0]!=='string'||!Number.isFinite(p[1]))throw Error('缺少分层路线');
   const [zone,point]=r.anchors[origin];
   return {i,origin,via:k||null,walk:true,scene:r.map,caption:r.names[zone],point,code:p[0],meters:p[1]};
 };
 // Each edge starts at a specific arrival. Retain that arrival, even when
 // several different boxes happen to lead to the same room.
 function plan(i,start='home'){
   const r=info(i);
   if(!r||typeof start!=='string'||!Object.hasOwn(r.anchors,start))return null;
   const dest=r.goals[i][0],used=new Set(),queue=[{id:start,cost:0,legs:[]}];
   while(queue.length){
     queue.sort((a,b)=>a.cost-b.cost);
     const cur=queue.shift(),zone=r.anchors[cur.id][0];
     if(used.has(cur.id))continue;
     used.add(cur.id);
     if(zone===dest)return [...cur.legs,leg(r,i,cur.id,null)];
     for(const k of r.edges.get(zone)||[]){
        if(used.has(k.id))continue;
        const row=leg(r,i,cur.id,k);
        queue.push({id:k.id,cost:cur.cost+row.meters+40,legs:[...cur.legs,row]});
     }
   }
   return null;
 }
 function zoneAt(r,m){
   if(!r||!m?.precise||m.sample?.map!==r.map)return;
   const v=m.sample.xyz;if(!Array.isArray(v)||v.length!==3||!v.every(Number.isFinite))return;
   const x=4*v[0],y=4*v[1],z=4*v[2];
   let zone,best=7*7,runner=Infinity;
   for(const [name,boxes] of Object.entries(r.regions)){
     let d=Infinity;
     for(let q=0;q<boxes.length;q+=5){
        const dy=boxes[q+4]-y;if(Math.abs(dy)>5.5)continue;
        const dx=Math.max(0,boxes[q]-x,x-boxes[q+2]),dz=Math.max(0,boxes[q+1]-z,z-boxes[q+3]);
        d=Math.min(d,dx*dx+dz*dz+dy*dy*1.5);
        if(d<.01)break;
     }
     if(d<best){runner=zone?best:runner;best=d;zone=name}
     else runner=Math.min(runner,d);
   }
   // Ambiguous doorways and a ladder between floors need another sample.
   return runner>best+2?zone:undefined;
 }
 function here(i,m){
   const r=info(i),zone=zoneAt(r,m);if(!zone)return null;
   const [x,y,z]=m.sample.xyz;
   let key=null,delta=Infinity;
   for(const [id,[a,p]] of Object.entries(r.anchors)){
      if(a!==zone)continue;
      const d=Math.hypot(x-p[0],y-p[1],z-p[2]);
      if(d<delta){key=id;delta=d}
   }
   return key;
 }
 function arrived(k,m){return k?.stage&&zoneAt(info(k.only[0]),m)===k.end}
 function current(i,t){
   if(!t||t.id!==N[i]?.id||typeof t.chamber!=='string')return null;
   const a=plan(i,t.chamber)?.[0];
   return a&&(t.via??null)===(a.via?.id??null)?a:null;
 }
 return {info,plan,zoneAt,here,arrived,current};
}
function catalogue(book,source,A){
 const N=book.nodes,map=new Map(),keys=new Map();
 for(const row of source.rows){
   const p=A.project(book,row.map,row.xyz);
   if(!p||!p.every(Number.isFinite)||keys.has(row.id))throw new Error('入口表与地图不一致');
   const ent={...row,p,wire:'atlas.entry.'+row.id};
   // The same exterior landing can be stored in a 256 m or 1024 m tile.
   // Index by the allowed objectives, then compare arrivals in world space.
   const goals=row.climb||row.rim?row.only.filter(i=>N[i]):row.only;
   // A book-only reader has no supplemental harvest pins.
   if(row.rim&&!goals.length&&!N.some(n=>n.extra))continue;
   const places=row.exit||row.fieldGate?new Set(goals.map(i=>N[i]?.block)):[row.dest];
   if(row.fieldGate){
      ent.end=A.project(book,row.dest,row.arrival);
      if(!row.handoff||!A.inWorld(row.dest)||!ent.end||!places.size||[...places].some(t=>t?.slice(0,3)!==row.dest.slice(0,3)))throw new Error('传送落点与区域不一致');
   }
   if(row.exit){
      ent.outsideP=A.project(book,row.dest,row.outside);
      if(!A.inWorld(row.dest)||!ent.outsideP||!places.size||[...places].some(t=>t?.slice(0,3)!==row.dest.slice(0,3)))throw new Error('出口目的地与地图不一致');
   }
   for(const place of places){
     if(!map.has(place))map.set(place,[]);
     map.get(place).push(ent);
   }
   keys.set(row.id,ent);
 }
 // Don't add the last confirmed surfaces of short walks to the entry
 // graph. Reaching one is neither an arrival in a zone nor an item pickup.
 const stops=new Map();
 for(const k of source.stops||[]){
    const n=N[k.pin];if(!n)continue;
    const p=A.project(book,k.map,k.xyz),q=A.project(book,n.block,n.xyz);
    if(!n.extra||n.id!==k.objective||k.id!=='near-'+k.pin||!p||!q||p[0]!==q[0]||stops.has(k.pin)||
      Math.abs(Math.hypot(A.distance(p,q),k.xyz[1]-n.xyz[1])-k.gap)>.03||Math.abs(n.xyz[1]-k.xyz[1]-k.dy)>.02)
        throw new Error('停步位置与材料标记不一致');
    stops.set(k.pin,{...k,p,block:k.map,wire:k.previewOnly?'':'atlas.entry.'+k.id});
 }
 const rooms=roomGuide(source.rooms||[],keys,N);
 const within=(box,xyz)=>!!box&&Array.isArray(xyz)&&xyz.length===3&&xyz.every((v,i)=>Number.isFinite(v)&&v>=box.min[i]&&v<=box.max[i]);
 function eligible(k,i){
   const n=N[i],j=n?.extra?n.near:i;
   if(k.exit||k.fieldGate)return !!n&&(!n.extra||!!k.climb||!!k.rim)&&k.only.includes(i)&&n.block?.slice(0,3)===k.dest.slice(0,3);
   if(!n||n.block!==k.dest)return false;
   if(k.stage)return k.only.includes(i)&&!!rooms.info(i);
   if(k.shaft)return k.only.includes(i);
   if(k.waypoint!=null||k.temporary||k.topLift||k.ledge)return k.only.includes(i);
   if(k.crater||k.nextVia)return n.xyz?.[1]>-720&&n.grace?.[0]!==76227;
   if(k.id==='l12071525'||k.id==='l12021525')return n.xyz?.[1]<-720&&n.grace?.[0]!==76227;
   if(k.battle)return k.only.includes(i)&&n.fog===k.id;
   if(k.handoff)return k.fromShelf?.includes(i)||within(k.landingBox,n.xyz)&&(k.only.includes(i)||n.extra&&k.extraZone);
   return (!k.only||k.only.includes(j))&&!k.except?.includes(j);
 }
 function ordinary(i,model){
   const target=N[i];if(!target?.xyz)return [];
   const list=map.get(target.block);if(!list)return [];
   const n=target.extra?N[target.near]||target:target,anchor=n.i??i,flag=n.grace?.[0],m=n.module||'';
   // Field transfers are addressed by an explicit goal list. The goal
   // may load in a different-size tile, a nearby bridge or the floor above.
   const travel=list.filter(k=>k.fieldGate&&eligible(k,i));
   if(travel[0]?.climb)return travel.sort((a,b)=>a.stop-b.stop);
   if(travel[0]?.rim){
     const first=travel.find(k=>k.prior&&arrived(keys.get(k.prior),model));
     if(first)travel.sort((a,b)=>Number(b===first)-Number(a===first));
     return travel;
   }
   if(travel.length){
     const rank=k=>{
       if(model?.precise&&model.sample.map?.slice(0,3)===k.map.slice(0,3)){
         const d=A.distance(k.p,model.pos);
         if(d<300)return d+Math.abs(k.xyz[1]-model.sample.xyz[1]);
       }
       return model?.f?.[N[k.fromGrace]?.test?.[1]]===true?1000:1100;
     };
     return travel.sort((a,b)=>rank(a)-rank(b));
   }
   const allowed=list.filter(k=>!k.stage&&!k.handoff&&!k.battle&&eligible(k,i));
   if(n.departure)return allowed.filter(k=>k.id===n.departure.id);
   const warp=list.find(k=>k.handoff&&!k.ledge&&eligible(k,i));
   if(warp){
      const first=(warp.temporary||warp.topLift)?model?.precise&&model.sample?.map===warp.map:warp.id!=='warp-forest'||model?.precise&&model.sample?.map===warp.map&&within(warp.sourceBox,model.sample.xyz);
      const rest=target.block==='m12_02_00_00'?allowed.filter(k=>k.id===(warp.id==='warp-pillar'?'l12021525':'nokron')):allowed;
      return first?[warp,...rest]:[...rest,warp];
   }
   const ordered=(...ids)=>ids.map(id=>allowed.find(k=>k.id===id)).filter(Boolean);
   if(allowed.some(k=>k.annex)){
      const sill=keys.get('e97'),low=model?.precise&&model.sample.map===sill.map&&model.sample.xyz?.[1]<34;
      return low?ordered('e97','spire-stop'):ordered('spire-stop','e97');
   }
   switch(target.block.slice(0,6)){
   case 'm10_01':return anchor<4?[]:allowed;
   case 'm12_07':
    if(target.xyz[1]>-720)return ordered('nokronlow','crater');
    return model?.sample?.map===target.block&&model?.sample?.xyz?.[1]<-720?ordered('siofra-daggers','l12071525'):ordered('l12071525','siofra-daggers');
   case 'm12_02':
    if(m.includes('belfries-return')||flag===76227)return ordered('belfry-night');
    if(target.xyz[1]>-720)return ordered('nokron','crater-high');
    return ordered('l12021525');
   case 'm12_01':
    if([71211,71212,71213,71210].includes(flag)||anchor>=2238&&anchor<=2253||anchor===2219||anchor===2226)return ordered('l1038461650','mainriver');
    return ordered('mainriver','l1038461650');
   case 'm12_03':return keys.get('e99')?.continues?.includes(i)?ordered('e99','deep'):ordered('deep','e99');
   case 'm13_00':{
      if(flag===76227||anchor===1074)return ordered('farum-tip');
      if(allowed.some(k=>k.ritual))return ordered('storm-rest','farum');
      return ordered('farum');
   }
   case 'm18_00':return anchor<10?[]:ordered(allowed.some(k=>k.id==='e31')?'e31':'e30');
   case 'm21_00':return anchor>=5036&&anchor<5078||[72106,72107,72108,72109].includes(flag)?ordered('e86','e81'):ordered('e81','e86');
   case 'm21_01':return anchor>=5078&&anchor<=5099||[72116,72117].includes(flag)?ordered('store-east','store'):ordered('store','store-east');
   case 'm35_00':return allowed.some(k=>k.id==='e67')?ordered('e67'):model?.f[71123]||model?.f[13000800]?ordered('ash-sewer'):ordered('sewer');
   default:{
    // Prefer an explicitly matched external approach over the general door.
    const exact=allowed.filter(k=>k.only);
    return exact.length?exact:allowed;
   }
   }
 }
 function options(i,model){
   const routes=ordinary(i,model),k=keys.get(N[i]?.fog);
   const ledge=(map.get(N[i]?.block)||[]).find(a=>a.ledge&&eligible(a,i));
   if(ledge){
      if(model?.precise&&model.sample?.map===ledge.map&&(!ledge.originXYZ&&ledge.fromStep==null||arrived(routes[0],model)))routes.unshift(ledge);
      else routes.push(ledge);
   }
   if(k?.battle&&eligible(k,i))routes.push(k);
   return routes;
 }
 function resolve(i,id){
   const k=keys.get(id);
   if(!k||!N[i])return null;
   const anchor=N[i]?.extra?N[i].near:i;
   if(!eligible(k,i))return null;
   if(N[anchor]?.departure&&N[anchor].departure.id!==id)return null;
   return k;
 }
 function arrived(k,m){
   if(!k||!m?.precise||!m.sample?.map||!m.sample?.xyz)return false;
   // A different floor directly overhead must not auto-confirm a cave visit.
   if(k.stage)return rooms.arrived(k,m);
   if(k.shaft){
     const {map,xyz}=m.sample;
     return (map===k.map||map===k.dest)&&A.shared(book,map,k.dest)&&
       k.shaft.some(p=>Math.hypot(p[0]-xyz[0],p[2]-xyz[2])<3.8&&Math.abs(p[1]-xyz[1])<1.5);
   }
   if(k.island)return m.sample.map===k.dest&&within(k.island,m.sample.xyz);
   if(k.annex)return m.sample.map===k.dest&&k.rooms.some(b=>within(b,m.sample.xyz));
   if(k.chainTo)return m.sample.map===k.map&&within(k.landingBox,m.sample.xyz)||arrived(keys.get(k.chainTo),m);
   if(k.waypoint!=null){
     if(m.sample.map!==k.dest)return false;
     const [x,y,z]=m.sample.xyz;
     if(A.distance(k.p,m.pos)<3.7&&Math.abs(y-k.xyz[1])<1.75)return true;
     // The player may have already stepped off since the last save.
     return k.id==='siofra-daggers'&&(
         (Math.hypot(x-863.2,z-1224.5)<3.1&&Math.abs(y+888.13)<1.1)||
         (Math.hypot(x-858,z-1224)<3.2&&Math.abs(y+897)<1.1));
   }
   if(m.sample.map===k.dest&&(k.nextVia||k.crater))return m.sample.xyz[1]>-720;
   if(m.sample.map===k.dest&&(k.id==='l12071525'||k.id==='l12021525'))return m.sample.xyz[1]<-720;
   if((k.nextVia||k.crater)&&m.sample.map==='m12_07_00_00'&&m.sample.xyz[1]>-720)return true;
   if(k.exit)return A.inWorld(m.sample.map)&&m.sample.map.slice(0,3)===k.dest.slice(0,3)&&
      A.distance(k.outsideP,m.pos)<20&&Math.abs(m.sample.xyz[1]-k.outside[1])<6;
   if(k.fieldGate){
     if(k.breakSeal)return m.f?.[k.breakSeal]===true;
     if(!A.inWorld(m.sample.map)||m.sample.map.slice(0,3)!==k.dest.slice(0,3))return false;
     // A portal is never satisfied on the entry side. The lift ends are
     // stacked, so the world marker alone is insufficient.
     if(k.climb){
        // The top and bottom often share an X/Z position. Both the height
        // and a nearby patch of the destination terrain must be observed.
        const at=(p,y,r)=>A.distance(p,m.pos)<r&&Math.abs(m.sample.xyz[1]-y)<3.6;
        if(at(k.end,k.arrival[1],13))return true;
        const next=keys.get(k.onward);
        if(next)return at(next.p,next.xyz[1],7);
        return k.only.some(i=>N[i]?.p&&at(N[i].p,N[i].xyz[1],7));
     }
     if(k.manualGap)return A.distance(k.end,m.pos)<2.7&&Math.abs(m.sample.xyz[1]-k.arrival[1])<.72;
     if(k.rim)return A.distance(k.end,m.pos)<4&&Math.abs(m.sample.xyz[1]-k.arrival[1])<1.65;
     return A.distance(k.end,m.pos)<42&&Math.abs(m.sample.xyz[1]-k.arrival[1])<8;
   }
   if(k.handoff)return m.sample.map===k.dest&&within(k.landingBox,m.sample.xyz);
   if(k.battle)return A.shared(book,m.sample.map,k.dest)&&Math.hypot(k.xyz[0]-m.sample.xyz[0],k.xyz[2]-m.sample.xyz[2])<3.6&&Math.abs(m.sample.xyz[1]-k.xyz[1])<2.1;
   if(m.sample.map===k.dest)return true;
   if(m.sample.map!==k.map&&(!A.inWorld(k.map)||m.sample.map.slice(0,3)!==k.map.slice(0,3)))return false;
   const horizontal=A.distance(k.p,m.pos),dy=Math.abs(m.sample.xyz[1]-k.xyz[1]);
   return horizontal<4.8&&dy<2.25;
 }
 const inside=new Map();
 for(const g of book.graces){
   const mapId=N[g[2]]?.block;
   if(!inside.has(mapId))inside.set(mapId,[]);
   inside.get(mapId).push(g[1]);
 }
 const publicEntry=new Set(['入口','通城隧道','海滩入口','正门','外墙平台','教区入口']);
 // Ignore a single airborne sample near a landing. A new snapshot must
 // confirm the same height before moving the ground navigation onward.
 let priorLanding=null;
 function confirmed(k,m,i){
   if((k?.continues?.includes(i)&&m?.sample?.map!==k.dest)||!arrived(k,m)){priorLanding=null;return false}
   if(!(k.climb||k.shaft||k.rim||k.topLift)||k.breakSeal||m.sample.source!=='live'){priorLanding=null;return true}
   const previous=priorLanding;
   priorLanding={id:k.id,y:m.sample.xyz[1],sample:m.sample,time:Date.now()};
   return previous?.id===k.id&&previous.sample!==m.sample&&previous.sample.slot===m.sample.slot&&previous.sample.cycle===m.sample.cycle&&
      previous.sample.sid===m.sample.sid&&priorLanding.time-previous.time<3200&&Math.abs(previous.y-priorLanding.y)<(k.manualGap ? .55 : 1.7);
 }
 function climbStart(i,m,local=false){
   const n=N[i],list=(map.get(n?.block)||[]).filter(k=>k.climb&&eligible(k,i)).sort((a,b)=>a.stop-b.stop);
   if(!list.length)return null;
   const first=list[0],last=list.at(-1),next=first.breakSeal&&m?.f?.[first.breakSeal]===true?list[1]:first;
   if(!m?.precise||m.sample.map?.slice(0,3)!==first.dest.slice(0,3))return local?null:next;
   const at=(pin,y,r,h)=>A.distance(pin,m.pos)<r&&Math.abs(m.sample.xyz[1]-y)<h;
   if(arrived(last,m)||at(n.p,n.xyz[1],24,5))return null;
   for(let j=list.length-1;j>0;j--){
      const k=list[j],prior=list[j-1];
      if(!prior.breakSeal&&(arrived(prior,m)||at(k.p,k.xyz[1],16,6)))return k;
   }
   if(!local)return next;
   // Keep an alternative route for someone who is already on the upper
   // plateau. Automatic takeover requires a nearby launch site or its base.
   const start=N[first.fromGrace];
   if(at(start.p,start.xyz[1],74,12)||at(first.p,first.xyz[1],73,15))return next;
   const low=list.find(q=>!q.breakSeal);
   if(low&&at(low.p,low.xyz[1],70,17))return next;
   return null;
 }
 function automatic(i,model){
   const n=N[i],current=model?.sample?.map;
   if(!n?.xyz||!model?.precise)return null;
   const travel=(map.get(n.block)||[]).filter(k=>k.fieldGate&&eligible(k,i));
   if(travel[0]?.climb)return climbStart(i,model,true);
   if(travel[0]?.rim){
     const first=travel[0];
     if(first.dest.slice(0,3)!==current?.slice(0,3))return null;
     const landed=travel.find(k=>arrived(k,model));
     if(landed)return landed.onward?resolve(i,landed.onward):null;
     const at=(pin,h)=>A.distance(pin,model.pos)<7.5&&Math.abs(model.sample.xyz[1]-h)<2.15;
     const grace=N[first.fromGrace];
     if(at(grace.p,grace.xyz[1]))return first;
     return travel.find(k=>at(k.p,k.xyz[1]))||null;
   }
   if(travel.length){
     if(travel.some(k=>arrived(k,model)))return null;
     const near=travel.filter(k=>{
       if(current!==k.map&&(!A.inWorld(k.map)||current?.slice(0,3)!==k.map.slice(0,3)))return false;
       if(k.checks?.some(([j,mode])=>mode==='need'&&!model.done(j)&&model.f[N[j].test[1]]!==true))return false;
       const rise=Math.abs(model.sample.xyz[1]-k.xyz[1]);
       return A.distance(k.p,model.pos)<110&&rise<35;
     });
     return near.length===1?near[0]:null;
   }
   const shaft=keys.get('e67');
   if(shaft?.shaft&&eligible(shaft,i)){
      if(!(model.f[71123]||model.f[13000800])||arrived(shaft,model)||current!==shaft.map||!(model.sample.xyz?.[1]>-48))return null;
      return A.distance(shaft.p,model.pos)<300?shaft:null;
   }
   const gate=n.fog&&keys.get(n.fog);
   if(gate?.streamed&&eligible(gate,i)&&!model.done(i)&&A.shared(book,current,n.block)&&!arrived(gate,model)){
      const [x,y,z]=model.sample.xyz||[];
      if(x<gate.xyz[0]+1&&y> -650&&y< -540&&Math.hypot(x-gate.xyz[0],z-gate.xyz[2])<340)return gate;
   }
   const tower=keys.get('crystal-roof');
   if(tower&&eligible(tower,i)&&!arrived(tower,model)){
     if(current===tower.map&&tower.needs.every(j=>model.f[N[j].test[1]]===true))return tower;
     return null;
   }
   if(n.block===current){
     const platformEntry=keys.get('storm-rest');
     if(platformEntry&&eligible(platformEntry,i)&&!arrived(platformEntry,model)&&!model.f[71301]&&model.sample.xyz[1]<400){
        const x=model.sample.xyz[0],z=model.sample.xyz[2];
        if(Math.hypot(x-platformEntry.xyz[0],z-platformEntry.xyz[2])<420)return platformEntry;
     }
     // The alternate arena (Rennala) is far below the academy. Only use the
     // library door on the original floor. Never redirect during the fight.
     if(n.battleXYZ&&n.fog&&!model.done(i)&&model.sample.xyz?.[1]>-300){
        const k=resolve(i,n.fog);if(k&&!arrived(k,model))return k;
     }
     // This portal is mandatory between the low river and its isolated shelf.
     // Story warps and optional shortcuts are always a deliberate choice.
     // A stop before a significant drop is only a starting leg, never a jump.
     const stop=(map.get(n.block)||[]).find(a=>a.ledge&&eligible(a,i));
     if(stop&&!arrived(stop,model)){
        const close=p=>Math.abs(p[1]-model.sample.xyz?.[1])<2.3&&Math.hypot(p[0]-model.sample.xyz?.[0],p[2]-model.sample.xyz?.[2])<8;
        if(close(stop.xyz)||close(stop.originXYZ||N[stop.fromStep??stop.fromGrace].xyz))return stop;
     }
     const beam=keys.get('loft-beam');
     if(beam&&eligible(beam,i))return arrived(beam,model)?null:beam;
     const floor=keys.get('impaler-floor');
     if(floor&&eligible(floor,i)&&!arrived(floor,model)){
        const [x,y,z]=model.sample.xyz||[];
        // The room above the return ladder is already on the far side.
        if(y>=25&&z>=-107&&!(x< -26&&z< -86&&y>30&&y<36))return floor;
     }
     const platform=keys.get('siofra-daggers');
     if(platform&&eligible(platform,i)&&model.sample.xyz?.[1]<-881&&model.sample.xyz[1]>-943&&!arrived(platform,model))return platform;
     const pillar=keys.get('warp-pillar');
     if(pillar&&eligible(pillar,i)&&model.sample.xyz?.[1]<-790&&A.distance(pillar.p,model.pos)<640)return pillar;
     return null;
   }
   const sill=keys.get('e97');
   if(sill&&current===sill.map&&eligible(sill,i))return ordinary(i,model)[0]||null;
   if(!A.inWorld(current)){
     // Only approach a verified outbound transition from its own interior.
     // Never treat visiting a nearby room or skipping a boss as unlocking it.
     const exits=options(i,model).filter(k=>k.exit&&k.map===current&&k.needs.every(j=>model.done(j)||model.f[N[j].fog?.slice(4)]===true));
     return exits.length===1?exits[0]:null;
   }
   if(current.startsWith('m60_')&&/^m12_0[27]_/.test(n.block)&&n.xyz[1]>-720){
     const crater=options(i,model).find(k=>k.crater);
     if(crater&&model.f[1252380800]===true&&A.distance(crater.p,model.pos)<610&&!arrived(crater,model)&&
        (n.block.startsWith('m12_07')&&n.xyz[1]>-571||!(inside.get(n.block)||[]).some(f=>model.f[f]&&N[book.graces.find(r=>r[1]===f)?.[2]]?.xyz?.[1]>-720)))return crater;
   }
   if((inside.get(n.block)||[]).some(k=>model.f[k]===true))return null;
   const all=options(i,model);
   const choices=all.filter(k=>publicEntry.has(k.kind)&&A.inWorld(k.map)&&k.map.slice(0,3)===current.slice(0,3));
   // Use the guide's first choice for the two Shadow Keep entrances. Ambiguous
   // towers, travel chests, lifts and story transfers stay explicit decisions.
   if(!choices.length||choices[0]!==all[0]||choices.length>1&&!n.block.startsWith('m21_00'))return null;
   const entry=choices[0];
   if(arrived(entry,model)||A.distance(entry.p,model.pos)>1800)return null;
   return entry;
 }
 return {options,resolve,arrived,confirmed,automatic,climbStart,keys,rooms,stops};
}
out.AtlasAccess={catalogue};
})(typeof module==='object'&&module.exports?module.exports:globalThis);
