'use strict';
const assert=require('node:assert/strict');
const A=require('../web/progress.js'),G=require('../web/access.js').AtlasAccess,J=require('../web/journey.js');
const d=require('../../data/book.json'),index=A.catalog(d),N=d.nodes;
const content=require('../../data/entrances.json'),portals=G.catalogue(d,content,A);
const model=(flags=[],extra={},prefs={})=>A.model(index,{slot:0,flags:Object.fromEntries(flags.map(k=>[Math.abs(k),k>0])),...extra},prefs);
const m=model([]),pick=(i,u=m)=>portals.options(i,u)[0]?.id;
const highRoom=N[535],over=model([],{map:highRoom.block,xyz:highRoom.xyz.map((v,i)=>i===1?v+20:v)});
assert.equal(over.rise(535),-20);
assert.ok(over.range(535)>=20&&over.range(535)<20.02);
assert.ok(over.proximity(535)>90);
assert.equal(over.rise(1753),null);
const sit=model([71000],{rested:10002950});
assert.ok(sit.rested&&sit.pos&&!sit.precise);
assert.equal(sit.proximity(sit.rested[2]),0);assert.equal(sit.rise(sit.rested[2]),0);
assert.equal(model([],{rested:10002950}).rested,null);
const records=new Set();let found=0;
for(const [i,n]of N.entries()){
 for(const x of portals.options(i,m)){
  if(x.exit||x.fieldGate){assert.ok(x.only.includes(i)&&!n.extra);assert.equal(x.dest.slice(0,3),n.block.slice(0,3))}
  else assert.equal(x.dest,n.block);
  if(x.fieldGate){assert.equal(x.dest,n.block.slice(0,3)+'_00_00_00');assert.ok(x.handoff)}
  else if(x.handoff){assert.equal(x.map,n.block);assert.ok(x.only.includes(i)||n.extra&&x.extraZone)}
  else if(x.waypoint!=null){assert.ok(x.only.includes(i));assert.equal(x.map,n.block);assert.deepEqual(x.xyz,N[x.waypoint].xyz)}
  else if(x.battle){assert.equal(x.map,n.block);assert.equal(x.id,n.fog);assert.deepEqual(x.only,[i])}
  else assert.notEqual(x.map,n.block);
  assert.equal(portals.resolve(i,x.id),x);
  assert.match(x.wire,/^atlas\.entry\.[a-z0-9\-]+$/);
  records.add(x.id);found++;
 }
}
assert.ok(found>2500);assert.equal(new Set(content.rows.filter(r=>!r.battle&&!r.exit&&!r.fieldGate).map(r=>r.dest)).size,91);
for(const [i,code]of [[535,'e33'],[1753,'e41'],[1742,'e41'],[1074,'farum-tip'],[4186,'farum'],[1369,'l12071525'],[1887,'nokronlow'],[1986,'nokron'],[3132,'belfry-night'],[2168,'deep'],[2179,'mainriver'],[2238,'l1038461650'],[3317,'sewer'],[4191,'e67'],[3702,'e62'],[3947,'e65'],[5036,'e86'],[5086,'store-east'],[4912,'e81'],[0,undefined],[810,undefined]])assert.equal(pick(i),code,'approach '+i);
assert.equal(pick(471),'tower-return');
{
 const from=(i,flags=[])=>model(flags,{map:N[i].block,xyz:N[i].xyz});
 for(const k of portals.keys.values()){
   if(k.atGoal!=null){
     assert.equal(portals.resolve(k.atGoal,k.id),k);
     assert.ok(k.atGoalNote?.length>10);
   }
   for(const i of k.continues||[]){
     if(i>=N.length)continue;
     assert.equal(portals.resolve(i,k.id),k);
     assert.equal(portals.confirmed(k,model([],{map:k.map,xyz:k.xyz}),i),false,'still outside '+i);
     assert.equal(portals.confirmed(k,from(i),i),true,'inside '+i);
     assert.equal(from(i).done(i),false,'no grant '+i);
   }
 }
 assert.equal(portals.options(3414,m)[0].id,'e99');
 const loft=portals.resolve(5091,'loft-beam');
 assert.equal(portals.automatic(5091,from(5086)),loft);
 assert.equal(portals.automatic(5091,from(5091)),null);
 assert.ok(!portals.arrived(loft,model([],{map:loft.map,xyz:[234.17,378.2,320.06]})));
 assert.equal(portals.automatic(5091,model([],{map:loft.map,xyz:loft.xyz})),loft);
 assert.equal(portals.resolve(5092,loft.id),null);
 const shaft=portals.resolve(4191,'e67');
 assert.equal(portals.automatic(4191,from(4187)),null);
 assert.equal(portals.automatic(4191,from(4187,[71123])),shaft);
 assert.equal(portals.automatic(4191,from(4191)),null);
 assert.equal(portals.resolve(4190,'e67'),null);
 for(const xyz of shaft.shaft){
   for(const map of [shaft.dest,shaft.map]){
     assert.ok(portals.arrived(shaft,model([],{map,xyz})));
     assert.ok(!portals.arrived(shaft,model([],{map,xyz:[xyz[0],xyz[1]+3,xyz[2]]})));
     const first=model([],{map,xyz,source:'live'});
     assert.ok(!portals.confirmed(shaft,first)&&!portals.confirmed(shaft,first));
     assert.ok(portals.confirmed(shaft,model([],{map,xyz,source:'live'})));
     assert.ok(!portals.confirmed(shaft,from(4187)));
   }
   assert.ok(!portals.arrived(shaft,model([],{map:'m11_00_00_00',xyz})));
 }
 const bottom=from(1369),top=from(1899),well=portals.resolve(1369,'l12071525');
 const rim=portals.resolve(1887,'crater'),platform=portals.resolve(1383,'siofra-daggers');
 assert.equal(rim.descent.points.length,59);
 assert.equal(portals.resolve(1887,well.id),null);
 assert.equal(portals.resolve(1369,rim.id),null);
 assert.equal(portals.arrived(well,top),false);
 assert.equal(portals.arrived(rim,bottom),false);
 assert.equal(portals.arrived(well,bottom),true);
 assert.equal(portals.arrived(rim,top),true);
 assert.equal(portals.automatic(1887,from(190)),null);
 assert.equal(portals.automatic(1887,from(190,[1252380800])),rim);
 assert.equal(portals.automatic(1889,from(190,[1252380800,71270,71271])),rim);
 assert.equal(portals.automatic(1986,from(190,[1252380800,71221])),null);
 assert.equal(portals.automatic(1383,bottom),platform);
 assert.equal(portals.automatic(1383,top),null);
 assert.equal(portals.automatic(1383,from(1382)),null);
 assert.ok(portals.arrived(platform,from(1382)));
 assert.ok(portals.arrived(platform,model([],{map:platform.map,xyz:[864,-888.1,1225]})));
 assert.ok(!portals.arrived(platform,model([],{map:platform.map,xyz:[864,-905,1225]})));
 assert.equal(portals.automatic(1384,from(1383)),null);
 assert.equal(portals.resolve(1385,platform.id),null);
 assert.ok(!bottom.done(1383)&&!top.done(1383)&&!from(1383).done(1383));
 const source={...d,nodes:d.nodes.map(r=>({...r}))};
 const extended=A.catalog(source);
 require('../web/catalogue.js').indexItems(require('../../data/collection.json'),extended,A);
 const gates=G.catalogue(source,content,A);
 const harvest=source.nodes.filter(n=>n.extra&&gates.options(n.i,m).some(k=>k.rim));
 assert.equal(harvest.length,32);
 for(const n of harvest){
    const stops=gates.options(n.i,m).filter(k=>k.rim);
    assert.equal(stops.length,n.i>=15831&&n.i<=15848?3:1);
    assert.ok(stops.every(s=>s.only.includes(n.i)));
    for(const k of stops){
      const low=A.model(extended,{slot:0,flags:{},map:k.dest,xyz:k.arrival},{});
      assert.ok(gates.arrived(k,low));
      if(k.manualGap){
        for(const p of [k.xyz,[k.arrival[0],k.arrival[1]-1,k.arrival[2]]]){
          const upper=A.model(extended,{slot:0,flags:{},map:p===k.xyz?k.map:k.dest,xyz:p},{});
          assert.ok(!gates.arrived(k,upper));
        }
      }
      assert.equal(gates.automatic(n.i,low)?.id,k.onward);
    }
 }
 const butterflies=source.nodes.slice(15935,15937);
 assert.ok(butterflies[0].trap&&!butterflies[1].trap);
 assert.ok(butterflies.every(n=>n.near===1071&&n.area==='候王礼拜堂'&&gates.options(n.i,m)[0]?.id==='belfry'));
 assert.ok(!A.model(extended,{slot:0,flags:{}},{}).canQueue(15935));
 let aligned=0;
 for(const n of source.nodes){
   if(!n.extra||!/^m12_0[27]_/.test(n.block))continue;
   const upper=n.xyz[1]>-720;
   assert.equal(upper,source.nodes[n.near].xyz[1]>-720);
   const choices=gates.options(n.i,m);
   assert.ok(choices.length);
   assert.equal(choices.some(z=>z.crater),upper,n.id);
   assert.equal(choices.some(z=>/^l120[27]1525$/.test(z.id)),!upper,n.id);
   aligned++;
 }
 assert.ok(aligned>500);
 console.log('PASS',aligned,'Siofra points on the matching level, upper ruins, well and statue');
}
for(const [i,k] of [[470,'tower-return'],[2177,'renna-gate'],[3131,'night-gate'],[5143,'e88']]){
 const opt=portals.options(i,m);assert.equal(opt.length,1);
 const q=opt[0];assert.equal(q.id,k);assert.ok(A.distance(q.p,N[i].p)<.01);
 assert.equal(model([],{map:q.map,xyz:q.xyz}).rise(i),0);
 assert.equal(model([],{map:q.map,xyz:q.xyz}).done(i),false,'departure is not a completion flag');
 assert.equal(model([],{map:q.dest,xyz:N[i].xyz}).done(i),true,'arrival at '+k);
}
assert.equal(portals.resolve(470,'capital'),null);
for(const k of portals.keys.values())if(k.handoff&&!k.climb){
 const before=model([],{map:k.map,xyz:k.xyz});
 assert.ok(!portals.arrived(k,before),'entry is not arrival '+k.id);
 assert.ok(portals.arrived(k,model([],{map:k.dest,xyz:k.arrival})),'find destination '+k.id);
 assert.ok(!portals.arrived(k,model([],{map:'m10_00_00_00',xyz:k.arrival})),'other room');
}
{
 const rims=[...portals.keys.values()].filter(k=>k.rim);
 assert.equal(rims.length,15);
 for(const k of rims){
   const i=k.only[0],here=(map,xyz)=>model([],{map,xyz});
   const low=here(k.dest,k.arrival);
   assert.equal(portals.automatic(i,low)?.id,k.onward);
   assert.ok(portals.arrived(k,low));
   assert.equal(portals.automatic(i,here(k.map,k.xyz)),k);
   assert.ok(!portals.arrived(k,here(k.dest,[k.arrival[0],k.arrival[1]-4,k.arrival[2]])));
   if(k.prior){
      const prev=portals.resolve(i,k.prior);
      assert.ok(prev&&prev.onward===k.id&&k.balcony.points.length>1);
      assert.deepEqual(prev.arrival,k.balcony.points[0]);
   }else{
      const n=N[k.fromGrace];
      assert.equal(portals.automatic(i,here(n.block,n.xyz)),k);
   }
 }
 const fields=[...portals.keys.values()].filter(k=>k.fieldGate&&!k.rim&&!k.climb);
 assert.equal(fields.length,11);
 for(const k of fields){
   const i=k.only[0],[x,y,z]=k.arrival;
   const a=Math.floor((x+128)/1024),b=Math.floor((z+128)/1024);
   const live=h=>model([],{map:'m60_'+String(a).padStart(2,'0')+'_'+String(b).padStart(2,'0')+'_02',xyz:[x-a*1024-384,y+h,z-b*1024-384]});
   assert.ok(portals.arrived(k,live(0)),k.id);
   assert.ok(!portals.arrived(k,live(-9)),k.id);
   assert.equal(portals.automatic(i,live(0)),null,k.id);
   const flags=(k.checks||[]).filter(a=>a[1]==='need').map(a=>N[a[0]].test[1]);
   const origin=flags=>model(flags,{map:k.map,xyz:k.xyz});
   if(flags.length)assert.equal(portals.automatic(i,origin([])),null,k.id);
   assert.equal(portals.automatic(i,origin(flags)),k,k.id);
   assert.equal(portals.resolve(535,k.id),null);
 }
 const at=(i,flags=[])=>model(flags,{map:N[i].block,xyz:N[i].xyz});
 assert.equal(pick(1112,at(932)),'field-south');
 assert.equal(pick(1112,at(834)),'field-east');
 assert.equal(pick(1828,at(1505)),'field-redmane');
 assert.equal(pick(1828,at(1820)),'field-radahn');
 assert.equal(portals.resolve(1823,'field-radahn'),null);
 assert.equal(portals.resolve(1828,'field-redmane').onward,'field-radahn');
 assert.equal(portals.automatic(1472,at(1469))?.id,'field-deep-well');
 assert.equal(portals.automatic(3461,at(3458,[400001]))?.id,'field-rold');
 assert.equal(portals.automatic(2143,at(875,[1046367500])),null);
 console.log('PASS 11 outdoor transfers, 1024 m tiles, dual medallions, lifts, seals and arena');
}
{
 const floor=portals.resolve(343,'impaler-floor'),pos=xyz=>model([],{map:floor.map,xyz});
 assert.ok(floor.temporary);assert.equal(portals.resolve(340,floor.id),null);
 for(const i of [341,342,343,344,345,346,347,348]){
   assert.equal(portals.options(i,m)[0].id,'e1');
   assert.equal(portals.options(i,pos(N[338].xyz))[0],floor);
   assert.equal(portals.automatic(i,pos(N[338].xyz)),floor);
   assert.equal(portals.automatic(i,pos(floor.xyz)),floor);
   assert.equal(portals.automatic(i,pos(floor.arrival)),null);
   assert.equal(portals.automatic(i,pos(N[347].xyz)),null);
 }
 assert.ok(!portals.arrived(floor,pos([floor.xyz[0],23.4,floor.xyz[2]])));
 assert.ok(!portals.arrived(floor,pos(N[340].xyz)));
 for(const i of [341,342,343,344,345,346])assert.ok(portals.arrived(floor,pos(N[i].xyz)));
 assert.equal(portals.resolve(349,floor.id),null);
}
{
 const prior=portals.resolve(5506,'spire-stop'),sill=portals.resolve(5506,'e97');
 const up=model([],{map:prior.map,xyz:N[5495].xyz});
 const low=model([],{map:prior.map,xyz:N[5503].xyz});
 const town=model([],{map:sill.dest,xyz:N[4461].xyz});
 assert.equal(prior.chainTo,sill.id);
 assert.ok(!portals.arrived(prior,up));
 assert.ok(!portals.arrived(sill,town));
 assert.equal(portals.resolve(4462,sill.id),null);
 for(const i of [5504,5505,5506]){
   assert.equal(portals.automatic(i,up),prior);
   assert.equal(portals.automatic(i,low),sill);
   assert.ok(!portals.arrived(sill,model([],{map:prior.map,xyz:sill.xyz})));
   assert.ok(portals.arrived(sill,model([],{map:sill.dest,xyz:N[i].xyz})));
 }
 assert.equal(sill.balcony.actions.at(-1)[2],'sill');
 assert.deepEqual(sill.balcony.points.at(-1),sill.xyz);
 assert.ok(portals.arrived(prior,model([],{map:prior.map,xyz:sill.balcony.points[0]})));
}
const stops=[...portals.keys.values()].filter(k=>k.ledge);
assert.equal(stops.length,10);
{
 const from=(i,flags=[])=>model(flags,{map:N[i].block,xyz:N[i].xyz});
 const gate=portals.resolve(1074,'farum-tip'),edge=portals.resolve(1074,'ledge-pearl');
 assert.equal(gate.onward,edge.id);
 assert.ok(!portals.arrived(gate,from(4075)));
 assert.ok(portals.arrived(gate,model([],{map:gate.dest,xyz:edge.originXYZ})));
 assert.equal(portals.resolve(4075,gate.id),null);
 const roof=portals.resolve(989,'crystal-roof');
 assert.equal(pick(989),'crystal-roof');
 assert.ok(!portals.arrived(roof,from(1170))&&portals.arrived(roof,from(989)));
 assert.equal(portals.automatic(989,from(988,[31060540])),null);
 assert.equal(portals.automatic(989,from(988,[31060540,31060800])),roof);
 assert.deepEqual(N[989].passage,[984,988]);
 const bed=portals.resolve(5584,'storm-rest');
 assert.equal(portals.automatic(5584,from(4169)),bed);
 assert.ok(!portals.arrived(bed,from(4170))&&portals.arrived(bed,from(4172)));
 assert.equal(portals.automatic(5584,from(4171)),null);
 assert.ok(!N[5584].pre.includes(4171)&&!N[4210].pre.includes(4065));
 const good=[108,35000500,400321,400324,15000800];
 const before=from(4170,good),inside=from(4172,good);
 assert.equal(before.routeStates.get('cure').stage,3);
 assert.ok(inside.inStorm&&!inside.done(5584)&&!inside.done(4170)&&!inside.done(4171));
 assert.equal(inside.routeStates.get('cure').stage,4);
 assert.ok(from(4170,[...good,116]).routeStates.get('cure').ended);
 assert.equal(pick(4171),'storm-rest');
 assert.equal(portals.resolve(4170,bed.id),null);
 assert.equal(portals.resolve(5584,'farum-tip'),null);
 console.log('PASS Farum island, detached crystal tower and storm arena without false boss or cure flags');
}
{
 const from=(j)=>model([],{map:N[j].block,xyz:N[j].xyz});
 const arrival=from(3131),river=from(1469),k=portals.resolve(3133,'belfry-night');
 assert.deepEqual(portals.options(3133,river).map(q=>q.id),['belfry-night','ledge-night']);
 assert.deepEqual(portals.options(3132,arrival).map(q=>q.id),['ledge-night','belfry-night']);
 assert.equal(k.onward,'ledge-night');
 assert.ok(portals.arrived(k,arrival)&&!portals.arrived(k,river));
 assert.ok(!portals.arrived(portals.resolve(3131,'night-gate'),river));
 assert.equal(portals.resolve(1469,k.id),null);
 assert.equal(portals.automatic(3133,river),null);
}
for(const k of stops){
 const origin=model([],{map:k.map,xyz:k.originXYZ||N[k.fromStep??k.fromGrace].xyz});
 const ending=model([],{map:k.map,xyz:k.arrival});
 for(const i of k.only.filter(i=>N[i])){
   assert.equal(portals.automatic(i,origin),k);
   assert.equal(portals.resolve(i,k.id),k);
   assert.ok(portals.options(i,m).includes(k));
   assert.equal(portals.automatic(i,ending),null);
   assert.ok(portals.arrived(k,ending));
   assert.ok(!portals.arrived(k,model([],{map:k.map,xyz:[k.arrival[0],k.xyz[1],k.arrival[2]]})));
 }
}
const exits=[...portals.keys.values()].filter(k=>k.exit);
assert.equal(exits.length,10);
for(const [i,code,needs] of [[5075,'exit-84',[5075,5076]],[5221,'exit-91',[5221,5222,5223]]]){
 const k=portals.resolve(i,code);assert.equal(k.toBattle,i);
 assert.equal(N[k.fromGrace].block,k.map);assert.deepEqual(k.only,needs);
}
for(const i of [2679,2680,2681,2682])assert.deepEqual(N[i].passage,[5618]);
for(const i of [1573,1574,1575,1576])assert.deepEqual(N[i].passage,[1572]);
for(const k of exits){
 const ready=k.needs.flatMap(j=>N[j].test.slice(1)),start={map:k.map,xyz:k.xyz};
 const leave=(x,y=0)=>model([],{map:k.dest,xyz:[k.outside[0]+x,k.outside[1]+y,k.outside[2]]});
 const i=k.only[0];
 assert.equal(portals.options(i,m)[0],k);
 assert.equal(portals.resolve(i,k.id),k);
 assert.equal(portals.automatic(i,model(ready,start)),k);
 if(k.needs.length)assert.equal(portals.automatic(i,model([],start)),null);
 assert.equal(portals.automatic(i,leave(0)),null);
 assert.ok(!portals.arrived(k,model(ready,start)));
 assert.ok(!portals.arrived(k,leave(40)));
 assert.ok(!portals.arrived(k,leave(0,9)));
 assert.ok(portals.arrived(k,leave(0)));
 assert.equal(portals.resolve(810,k.id),null);
 for(const j of k.only)assert.equal(portals.options(j,m)[0],k);
}
for(const i of [1007,5157,5396])assert.ok(portals.arrived(portals.options(i,m)[0],model([],{map:N[i].block,xyz:N[i].xyz})));
assert.equal(portals.automatic(125,model([31150800],{map:N[123].block,xyz:N[123].xyz})).id,'exit-32');
assert.equal(portals.automatic(1615,model([31210800],{map:N[1614].block,xyz:N[1614].xyz})),null);
assert.deepEqual(N[1615].passage,[1604,1614]);
assert.deepEqual(N[1609].passage,[1604]);
assert.equal(portals.resolve(1609,'exit-58'),null);
console.log('PASS ten outbound transitions, precise exterior positions, tile scaling, locked and skipped prerequisites');
const fog=[...portals.keys.values()].filter(q=>q.battle);assert.equal(fog.length,35);
{
 const door=portals.resolve(1915,'fog-12020850');
 assert.ok(door.streamed);assert.ok(A.shared(d,N[1899].block,N[1915].block));
 assert.ok(A.shared(d,N[3317].block,N[4187].block)&&A.shared(d,N[3317].block,N[3195].block));
 assert.ok(!A.shared(d,N[4187].block,N[3195].block)&&!A.shared(d,N[5504].block,N[5503].block));
 const entry=model([],{map:N[1899].block,xyz:N[1899].xyz});
 assert.equal(portals.automatic(1915,entry),door);
 assert.ok(portals.arrived(door,model([],{map:N[1899].block,xyz:door.xyz})));
 assert.ok(!portals.arrived(door,model([],{map:N[1899].block,xyz:door.xyz.map((x,j)=>x+(j===1?-5:0))})));
 assert.equal(portals.automatic(1915,model([],{map:N[1395].block,xyz:N[1395].xyz})),null);
}
for(const k of fog){
 const [i]=k.only,where=(dx,dy)=>model([],{map:k.map,xyz:k.xyz.map((v,c)=>v+(c===0?dx:c===1?dy:0))});
 assert.ok(records.has(k.id));assert.ok(portals.arrived(k,where(0,0)),k.id);
 assert.ok(!portals.arrived(k,where(18,0)));assert.ok(!portals.arrived(k,where(0,9)));
 assert.ok(!where(0,0).done(i),k.name+' must still be defeated');
 assert.equal(portals.resolve(i+1,k.id),null);
 assert.deepEqual(k.conditions,(N[i].passage||[]).map(j=>String(N[j].test[1])));
}
{
 const n=N[1214];assert.ok(n.battleXYZ[1]<-800&&n.xyz[1]>150);
 const hall=flags=>model(flags,{map:n.block,xyz:N[1171].xyz});
 assert.equal(portals.automatic(1214,hall([])).id,n.fog);
 assert.ok(!portals.automatic(1214,hall([14000800])));
 assert.ok(!portals.automatic(1214,model([],{map:n.block,xyz:n.battleXYZ})));
 assert.ok(!portals.automatic(1214,model([],{map:n.block,xyz:n.xyz})));
}
assert.ok(!m.approachGrace(1213,1215));assert.ok(m.approachGrace(1214,1171));assert.ok(!m.approachGrace(4572,4573));
assert.ok(model([71400]).approachGrace(1213,1215));
assert.deepEqual(N[1348].pre,[1346]);assert.deepEqual(N[1348].passage,[1346]);
assert.deepEqual(N[1349].passage,[1346,1347]);
assert.deepEqual(N[2516].passage,[2511,2512,2513,2514]);
for(const [i,j]of [[5054,5052],[4313,4309],[5217,5216],[5265,5264],[2311,2310],[1723,1722]])
  assert.deepEqual(N[i].passage,[j]);
assert.equal(pick(1457),'warp-pillar');
assert.equal(pick(1461),'warp-pillar');
assert.equal(portals.resolve(1462,'warp-pillar'),null);
assert.ok(!portals.arrived(portals.resolve(1461,'warp-pillar'),model([],{map:N[1461].block,xyz:N[1461].xyz})));
assert.equal(portals.automatic(1457,model([],{map:N[1427].block,xyz:N[1427].xyz}))?.id,'warp-pillar');
assert.ok(!portals.automatic(1457,model([],{map:N[1452].block,xyz:N[1452].xyz})));
assert.ok(!portals.resolve(1427,'warp-pillar'));
assert.equal(pick(3317,model([13000800])),'ash-sewer');
assert.equal(portals.resolve(535,'e65'),null);
const e=portals.options(1753,m)[0];
assert.equal(portals.arrived(e,model([],{map:e.map,xyz:e.xyz})),true);
assert.equal(portals.arrived(e,model([],{map:e.map,xyz:[e.xyz[0],e.xyz[1]+16,e.xyz[2]]})),false);
assert.equal(portals.arrived(e,model([],{map:e.dest,xyz:N[1753].xyz})),true);
assert.equal(portals.arrived(e,m),false);
const outside={map:e.map,xyz:[e.xyz[0]+18,e.xyz[1],e.xyz[2]]};
assert.equal(portals.automatic(1753,model([],outside)),e);
assert.equal(portals.automatic(1753,model([73111],outside)),null);
assert.equal(portals.automatic(1753,model([],{map:e.dest,xyz:N[1742].xyz})),null);
assert.equal(portals.automatic(1753,model([],{map:e.map,xyz:e.xyz})),null);
assert.equal(portals.automatic(1753,model([],{...outside,map:'m61_50_39_00'})),null);
assert.equal(portals.automatic(1753,model([],{...outside,map:'m60_30_39_00'})),null);
for(const i of [1887,1986,3132,4186,3947,4191,3702]){
 const k=portals.options(i,m)[0];
 assert.ok(!portals.automatic(i,model([],{map:k.map,xyz:[k.xyz[0]-25,k.xyz[1],k.xyz[2]]})),'only voluntary access to '+k.id);
}
const scenario=[[],[4680],[10000850],[14000800,1252380800,11109358],[1052520800],[110],[19000800,71900],[120],[21010800],[330]];
for(const events of scenario){
 const a=model(events),p=J.planner(a);
 for(const tag of Object.keys(J.stages)){
   const q=p.forMode(tag),basis=J.explain(a,p,q);
   if(!q){assert.equal(basis,null);continue}
   assert.equal(q.index,basis.idx);assert.ok(basis.label&&basis.reason&&basis.route);
   assert.ok(basis.passed.every(a.done));assert.ok(basis.skipped.every(i=>a.state[i]==='skip'));
   assert.ok(basis.following.every(a.actionable));
   if(basis.start!=null)assert.ok(N[basis.start]?.xyz);
 }
}
const late=model([10000850]),p=J.planner(late),ex=J.explain(late,p,p.main);
assert.ok(ex.passed.includes(index.ref('stormveil.margit')),'use actual evidence when path shortened');
console.log('PASS',content.rows.length,'access legs for',found,'associations,',records.size,'referenced in fresh world; height-aware progression, phase explanations');
