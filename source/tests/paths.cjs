// Decode the complete offline library and check against the user-facing world coordinates.
const assert=require('node:assert/strict'),{AtlasPaths:P}=require('../web/paths.js');
const data=require('../../data/book.json'),catalog=require('../../data/collection.json');
const A=require('../web/progress.js'),index=A.catalog(data),N=data.nodes;
require('../web/catalogue.js').indexItems(catalog,index,A);
const src={...require('../../data/paths.json'),approaches:require('../../data/approaches.json'),links:require('../../data/grace-links.json'),thresholds:require('../../data/thresholds.json'),vicinity:require('../../data/vicinity.json'),maneuvers:require('../../data/maneuvers.json')},lib=P.collection(src,N),graces=new Set(data.graces.map(g=>g[2]));
assert.equal(src.count,Object.keys(src.rows).length);
const side={...src,landmarks:require('../../data/landmarks.json'),passages:require('../../data/passage-paths.json'),landings:require('../../data/landings.json')};
const keysBefore={},subset=P.collection(side,N,()=>keysBefore);
let switched=0,landingCount=0;
const E=require('../web/elevation.js');
for(const layout of ['ps','xbox']){
  assert.doesNotMatch(E.caption('mount_jump',-67,layout),/\[/);
  assert.match(E.caption('spring',-68,layout),/下方气流/);
  assert.doesNotMatch(E.caption('spring',-68,layout),/\[/);
  assert.match(E.caption('spring',40,layout),/\[/);
}
const slab=lib.read(542),fall=slab.actions.find(a=>a[2]==='collapse');
assert.ok(fall&&slab.map==='m10_00_00_00','missing controlled collapse');
assert.ok(Math.abs(slab.points[fall[0]][1]-slab.points[fall[1]][1]-78.31)<.03);
for(const scheme of ['ps','xbox']){
 const caption=E.caption('collapse',-78.31,scheme);
 assert.match(caption,/塌落/);assert.doesNotMatch(caption,/\[|跳过|向前下落/);
}
for(const [i,k] of [[112,'spring_landing'],[113,'spring_landing'],[2874,'collapse'],[823,'guillotine'],[1135,'wheel'],[1862,'beam'],[2662,'rising_floor'],[3410,'collapse'],[4278,'dragon_pit'],[4279,'dragon_pit'],[4341,'cage_roof'],[4341,'jar_floor'],[4343,'collapse'],[4351,'jar_lift'],[4353,'bowl_pillar'],[4397,'spike_board'],[4856,'horn_pit'],[4857,'horn_pit']]){
 const line=lib.read(i),step=line.actions.find(a=>a[2]===k);
 assert.ok(step,'missing '+i+' '+k);
 for(const scheme of ['ps','xbox']){
   const text=E.caption(k,line.points[step[1]][1]-line.points[step[0]][1],scheme);
   assert.doesNotMatch(text,/\[|跳过|向前下落|留意交互|乘升降机/,k);
 }
}
assert.ok(Object.keys(data.battleGraces).length>=49);
for(const table of [src.rows,src.vicinity,src.maneuvers,side.passages])for(const [i,r] of Object.entries(table)){
 if(!Number.isInteger(+i))continue;
 assert.ok(!(data.battleGraces[r[0]]>=+i)&&r[0]!==N[i]?.battle?.later,'pre-fight origin '+i+' from '+r[0]);
}
const stages=N.filter(n=>Array.isArray(n.passage)&&n.passage.length);
assert.ok(stages.length>=95);
for(const node of stages){
 const steps=new Set(node.passage);
 assert.ok(steps.size===node.passage.length&&!steps.has(node.i));
 for(const j of steps){const q=N[j];assert.ok(q.xyz&&['f','any'].includes(q.test[0])&&q.test.slice(1).every(f=>data.signals.includes(f)));}
}
assert.deepEqual(N[3710].passage,[3706,3709]);
assert.deepEqual(N[4281].passage,[4279,4280]);
assert.deepEqual(N[714].passage,[713]);
assert.deepEqual(N[3281].passage,[3280]);
assert.deepEqual(N[5718].passage,[4669,4671]);
assert.deepEqual(N[10574].passage,[3349]);
assert.deepEqual(N[4685].passage,[4669,4671,4682,4683]);
assert.deepEqual(N[4687].passage,[4669,4671,4682,4686]);
assert.match(N[4683].body,/幻影墙/);
assert.deepEqual(N[3688].passage,[3679,3681]);
for(const n of stages)for(const [i,j]of n.passage.entries()){
 for(const prev of N[j].passage||[])assert.ok(n.passage.slice(0,i).includes(prev),'missing earlier step '+prev+' for '+n.id);
}
console.log('PASS staged targets',stages.length,'and scripted floor');
for(const [id,r] of Object.entries(side.passages)){
 const i=Number(id),k=N[i].passage;
 assert.ok(k?.length>0&&r[4]===4&&!src.rows[i]);
 assert.deepEqual(k.map(idx=>String(N[idx].test[1])),r[7]);
 assert.ok(graces.has(r[0])&&r[0]!==i);
 for(const key of r[7])keysBefore[key]=false;
 assert.notEqual(subset.at(i),r,'no closed-door shortcut');
 const after=subset.after(i);assert.ok(after.conditional&&!after.walkOnly&&!after.partial);
 for(const key of r[7])keysBefore[key]=true;
 assert.equal(subset.at(i),r,'known open gate now applies');
 endpoint(after,after.points[0],after.start,8,3.5);endpoint(after,after.points.at(-1),after.to,5,2.8);
 switched++;
}
for(const k of require('../../data/entrances.json').rows.filter(r=>r.handoff)){
 for(const id of Object.keys(side.landings[k.id]||{})){
   const i=+id,row=subset.fromLanding(i,k);
   assert.equal(row.transfer,k.id);
   if(!row.walkOnly)assert.ok(k.climb&&row.actions.every(([a,b,t])=>a>=0&&a<=b&&b<row.points.length&&!['ledge_check','spring','spiritspring','lift_b','lift_a'].includes(t)));
   else assert.ok(!row.actions.length);
   assert.ok(k.only.includes(i)||N[i].extra&&k.extraZone);
   assert.ok(Math.hypot(...row.points[0].map((v,h)=>v-k.arrival[h]))<=1.93);
   if(row.partial)assert.ok(i===4883&&row.gap>=1.70&&row.gap<=1.78&&row.hint.includes('岩面'));
   endpoint(row,row.points.at(-1),row.to,1.94,row.partial?1.78:1.57);
   assert.equal(row.map,k.fieldGate?k.dest:k.map);assert.equal(row.to,N[i].id);
   if(k.fieldGate)assert.ok(i!==1827&&i!==1828&&i!==1829);
   assert.equal(subset.landing(1,k),null);
   landingCount++;
 }
}
console.log('PASS separate routes after opening doors',switched,'and after arrival',landingCount);
assert.ok(lib.base+lib.fields===lib.count&&lib.count<=src.tested);
const access=require('../../data/entrances.json').rows;
assert.ok(lib.accessCount>=28&&lib.accessCount<=access.length);
for(const k of access){
 const leg=lib.at(1,k);if(!leg)continue;
 if(k.battle)assert.ok(!(data.battleGraces[leg[0]]>=k.only[0]));
 const r=lib.read(1,k);assert.equal(k.id,r.entrance);
 assert.equal(k.name,r.doorName);assert.ok(graces.has(leg[0]));
 endpoint(r,r.points[0],r.start,8,3.5);
 const p=r.points.at(-1),dy=Math.abs(k.xyz[1]-p[1]),dist=A.distance(A.project(data,r.map,p),A.project(data,k.map,k.xyz));
 assert.ok(Math.hypot(dist,dy)<=5.02&&dy<=2.81,'entry '+k.id);
}
console.log('PASS entrance previews',lib.accessCount,'plus',lib.nearDoors,'nearby');
let moves=0,filters=0;const bits={},limited=P.collection(src,N,()=>bits);
for(const key of Object.keys(src.maneuvers)){
 const k=!/^\d+$/.test(key)?access.find(t=>t.id===key):null;
 if(k?src.approaches[key]:src.rows[key])continue;
 const r=lib.read(k?1:+key,k);
 assert.ok(r.actionEstimate&&!r.partial&&r.actions.length>0);
 endpoint(r,r.points[0],r.start,1.92,1.57);
 if(!k)endpoint(r,r.points.at(-1),r.to,1.92,1.57);
 let lastIndex=0;
 for(const [a,b,t]of r.actions){
    assert.ok(a<b&&a>=lastIndex&&b<r.points.length);
    assert.ok(['jump','step_jump','ladder','drop','drop_move','walk_gap','mount_jump','lift'].includes(t));
    if(t==='lift'){
       assert.equal(b-a,3);const segment=r.points.slice(a,b+1);
       assert.equal(segment[0][1],segment[1][1]);assert.equal(segment[2][1],segment[3][1]);
       assert.equal(segment[1][0],segment[2][0]);assert.equal(segment[1][2],segment[2][2]);
    }
    lastIndex=b;
 }
 for(const f of r.conditions){
    assert.ok(Number.isInteger(f)&&data.signals.includes(f));bits[f]=true;
    assert.ok(!limited.read(k?1:+key,k)?.actionEstimate);delete bits[f];filters++;
 }
 moves++;
}
assert.equal(moves,lib.manoeuvreCount+lib.manoeuvreDoors);
console.log('PASS marked action estimates and ladder guards',moves,filters);
let near=0,doors=0;
for(const key of Object.keys(src.vicinity)){
 const k=!/^\d+$/.test(key)?access.find(t=>t.id===key):null;
 if(src.maneuvers[key]||(k?src.approaches[key]:src.rows[key]))continue;
 const r=lib.read(k?1:+key,k);
 const mode=src.vicinity[key][9],patch=mode==='patch',pond=mode==='pond';
 const mechanism=mode==='before-floor'||mode==='slope';
 const cap=[9527,20671,21553,21554].includes(+key)?13.24:10.42;
 assert.ok(r.partial&&r.gap>0&&r.gap<=(patch?cap:mechanism?7.1:r.offset?6.17:4.3)&&/附近/.test(r.hint));
 if(patch){
    assert.ok(!k&&N[+key].extra&&r.walkOnly&&r.actions.length===0&&r.branch==null);
    endpoint(r,r.points[0],r.start,1.93,1.57);
 }else if(r.offset){
    assert.ok(!k&&!r.walkOnly&&N[+key].extra&&r.hint.includes(r.offset>0?'上方':'下方'));
    if(mode==='before-floor'){
      assert.ok(+key===10597&&r.gap>6.5&&r.offset>4.7&&r.start===N[2654].id);
      assert.deepEqual([...new Set(r.actions.map(v=>v[2]))].sort(),['ladder','lift_a']);
      assert.ok(r.points.at(-1)[2]>84);
    }
    if(mode==='slope'){
      assert.ok([11711,11712].includes(+key)&&r.offset<-3&&r.start===N[2772].id&&r.branch>0);
      assert.deepEqual(r.actions.map(v=>v[2]),['spring']);
    }
    if(pond){
      assert.ok(+key===11170&&r.conditional&&r.start===N[1294].id&&r.gap<1.5&&Math.abs(r.offset)<.44);
      assert.deepEqual(r.conditions,['1035500800']);assert.deepEqual(N[+key].passage,[1293]);
      const src=lib.read(1302);
      assert.deepEqual(r.points,src.points.slice(0,r.points.length));
      assert.deepEqual(r.actions,src.actions);
    }
    assert.ok(r.actions.every(([a,b,t])=>a>=0&&a<=b&&b<r.points.length&&t!=='ledge_check'));
    endpoint(r,r.points[0],r.start,8.02,3.52);
 }else if(r.branch==null){
    assert.ok(r.walkOnly&&r.actions.length===0);
    endpoint(r,r.points[0],r.start,1.92,1.57);
 }else{
    assert.ok(!r.walkOnly&&Number.isInteger(r.branch)&&r.branch>0&&r.branch<r.points.length-1);
    assert.ok(r.actions.every(([a,b])=>a>=0&&a<=b&&b<r.branch));
    endpoint(r,r.points[0],r.start,8.02,3.52);
 }
 const n=k||N[+key],xyz=r.points.at(-1);
 const d=A.distance(A.project(data,r.map,xyz),A.project(data,n.map||n.block,n.xyz));
 const gap=Math.hypot(xyz[1]-n.xyz[1],d);
 if(patch||mechanism){
   assert.ok(Math.abs(gap-r.gap)<.025&&Math.abs(n.xyz[1]-xyz[1]-r.offset)<.018);
   assert.ok(Math.abs(n.xyz[1]-xyz[1])<5.65&&gap<cap);
 }else if(r.offset)assert.ok(Math.abs(gap-r.gap)<.03&&Math.abs(n.xyz[1]-xyz[1]-r.offset)<.02&&gap<=6.18&&d<=2.42);
 else assert.ok(Math.abs(gap-r.gap)<.12&&Math.abs(xyz[1]-n.xyz[1])<=1.57&&gap<=4.26);
 if(k)doors++;else near++;
}
assert.equal(near,lib.near);assert.equal(doors,lib.nearDoors);
console.log('PASS nearby traces stop short',near,doors);
let walk=0,branches=0,n=0,act=0,maxStart=0,maxEnd=0;
function endpoint(r,v,k,max,dy){
 const n=N[index.ref(k)],p=A.project(data,r.map,v),q=A.project(data,n.block,n.xyz);
 const expected=A.inWorld(n.block)?n.block.slice(0,3)+'_00_00_00':n.block;
 assert.ok(A.shared(data,expected,r.map));
 const h=Math.abs(v[1]-n.xyz[1]),d=expected===r.map?Math.hypot(h,A.distance(p,q)):Math.hypot(h,v[0]-n.xyz[0],v[2]-n.xyz[2]);
 assert.ok(A.distance(p,q)<max+4.1,'map projection drift');
 assert.ok(d<=max+.02&&h<=dy+.01,JSON.stringify([k,h,d]));
 return d;
}
let named=0;
for(const [k,v]of Object.entries(side.landmarks)){
 const i=+k,row=subset.fromLandmark(i);
 assert.ok(row?.landmark&&!row.start&&!row.transfer&&row.manual);
 if(row.passageKind){
    assert.ok((!row.walkOnly||row.passageKind==='rim'&&!row.actions.length)&&['roofs','statue','window','ledge','impaler','rim','well','plaza','pillar','bridge','buttress','column','nokstella','spot','mechanism','shaft','cellar','valley','loft','arrival','table'].includes(row.passageKind));
    if(row.passageKind==='ledge'||row.passageKind==='impaler'){
      const door=access.find(x=>x.id===row.originDoor);
      assert.equal(row.map,door.map);
      const up=door.balcony||subset.read(i,door);
      assert.ok(up?.points.length>1);
      assert.ok(Math.hypot(...up.points.at(-1).map((v,j)=>v-door.xyz[j]))<2);
      assert.ok(Math.hypot(...row.points[0].map((v,j)=>v-door.arrival[j]))<1.01);
      assert.ok(up.points.at(-1)[1]-row.points[0][1]>(door.temporary?9:13));
    }else if(row.passageKind==='rim'){
       let k=access.find(x=>x.id===row.originDoor);
       assert.ok(k.rim&&!k.onward&&k.total===k.stop);
       if(row.walkOnly||row.branch!=null){
          const t=row.branch??0;
          assert.ok(N[i].extra&&row.originNote.includes('估算')&&row.actions.every(x=>x[1]<=t));
          assert.ok(row.points.length>t+1);
          for(let l=t+1;l<row.points.length;l++){
             const p=row.points[l],q=row.points[l-1];
             assert.ok(Math.hypot(...p.map((v,j)=>v-q[j]))<12&&Math.abs(p[1]-q[1])<2.3);
          }
       }
       assert.ok(Math.hypot(...row.points[0].map((x,j)=>x-k.arrival[j]))<.025);
       for(let j=k.total;j>0;j--){
          const path=k.balcony||lib.read(i,k);
          assert.equal(k.stop,j);assert.ok(path?.points.length>1);
          const p=path.points.at(-1);
          assert.ok(A.distance(A.project(data,k.dest,p),A.project(data,k.map,k.xyz))<.025);
          assert.ok(Math.abs(k.xyz[1]-p[1])<.02);
          if(k.manualGap){
             assert.equal(k.id,'gelmir-slope');assert.ok(row.walkOnly&&row.originNote.includes('没有完整通路'));
             const span=Math.hypot(...p.map((x,t)=>x-row.points[0][t]));
             assert.ok(span>10&&span<12);
          }else assert.ok(k.stepHeight>=13&&k.stepHeight<20);
          if(j>1)k=access.find(x=>x.id===k.prior);
       }
    }else if(row.passageKind==='well'||row.passageKind==='plaza'){
       assert.equal(row.map,'m20_00_00_00');
       assert.equal(row.conditional,!!N[i].passage?.length);
    }else if(['spot','mechanism'].includes(row.passageKind)){
       assert.equal(row.map,N[i].block);assert.equal(row.conditional,row.passageKind==='mechanism');
       if(row.conditional)assert.ok(N[i].passage?.length);
       if(v[5]!=null)assert.ok(Math.hypot(...v[2].map((x,j)=>x-N[v[5]].xyz[j]))<.015);
       if(i===4)assert.ok(row.actions.some(a=>a[2]==='drop'));
       if(i===989)assert.ok(row.originDoor==='crystal-roof'&&row.actions.some(a=>a[2]==='ladder'));
    }else if(row.passageKind==='arrival'){
       const entry=access.find(a=>a.id===row.originDoor);
       assert.ok(entry.continues.includes(i)&&entry.dest===N[i].block);
       assert.equal(row.map,entry.dest);
       if([2517,3785,4069].includes(i))assert.equal(row.actions.filter(x=>/^lift/.test(x[2])).length,3);
    }else if(row.passageKind==='table'){
       assert.equal(i,810);assert.ok(row.partial&&row.gap>4.28&&row.gap<4.32);
       assert.ok(!row.actions.length&&row.points.every(p=>Math.abs(p[1]-N[i].xyz[1])<.14));
       assert.deepEqual(row.points.at(-1).map(v=>Math.round(v*100)),[-31927,-2198,-31045]);
    }else if(row.passageKind==='loft'){
       assert.equal(i,5091);assert.equal(row.map,N[i].block);
       assert.equal(row.originDoor,'loft-beam');assert.deepEqual(row.actions,[[0,1,'jump']]);
       assert.ok(row.points[1][1]-row.points[0][1]<2.1);
    }else if(row.passageKind==='shaft'){
       assert.equal(i,4191);assert.equal(row.map,N[i].block);
       assert.equal(row.actions.filter(a=>a[2]==='drop_move').length,2);
       assert.equal(row.originDoor,'e67');
    }else if(row.passageKind==='cellar'){
       assert.ok(row.conditional&&[247,1538,2652].includes(i));assert.equal(row.map,'m60_00_00_00');
    }else if(row.passageKind==='valley'){
       assert.ok(i>=4637&&i<=4640);assert.equal(row.map,'m61_00_00_00');assert.equal(row.originDoor,'exit-75');
    }else if(row.passageKind==='pillar')assert.equal(row.map,'m12_02_00_00');
    else if(row.passageKind==='nokstella'){assert.equal(i,2264);assert.equal(row.map,'m12_01_00_00')}
    else if(row.passageKind==='column'){
       assert.equal(i,2123);assert.equal(row.landmarkStep,2122);
       assert.deepEqual(row.actions[0].slice(2),['ladder']);
       assert.equal(row.actions.filter(a=>a[2]==='ladder').length,1);
    }else if(row.passageKind==='buttress'){
       assert.equal(i,1461);assert.equal(row.landmarkStep,1460);
       assert.equal(row.originDoor,'warp-pillar');
       assert.ok(row.actions.some(a=>a[2]==='mount_jump'));
    }
    else if(row.passageKind==='bridge')assert.equal(row.map,'m13_00_00_00');
    else assert.ok(row.map==='m12_07_00_00');
    assert.ok(row.actions.every(([a,b,k])=>a>=0&&a<=b&&b<row.points.length&&k!=='ledge_check'));
    assert.ok(!row.points.some((p,j)=>j&&Math.abs(p[1]-row.points[j-1][1])>12&&!row.actions.some(([a,b,k])=>a<j&&j<=b&&(['ladder','lift_b','lift_a','step_jump','drop_move','spike_board'].includes(k)||i===2061&&k==='drop'&&j===b&&b===a+1&&Math.hypot(p[0]+560.125,p[1]-112.8751,p[2]+299.375)<.02&&Math.hypot(row.points[a][0]+561.875,row.points[a][1]-124.9342,row.points[a][2]+301.125)<.02))));
 }else assert.ok(row.walkOnly&&!row.actions.length);
 assert.equal(row.to,N[i].id);assert.equal(row.originCaption,v[4]);
 assert.ok(Math.hypot(...row.points[0].map((x,z)=>v[2][z]-x))<1.94);
 endpoint(row,row.points.at(-1),row.to,i===810?4.32:1.94,1.57);
 if(row.landmarkStep!=null){
   assert.ok(row.landmarkStep<i&&v[8]===N[row.landmarkStep].id);
   assert.notEqual(src.rows[row.landmarkStep]?.[0],i);
 }
 if(row.originDoor){
   const entry=access.find(x=>x.id===row.originDoor);
   if(entry.exit||entry.fieldGate)assert.equal(entry.dest.slice(0,3),N[i].block.slice(0,3));
   else assert.equal(entry.dest,N[i].block);
   assert.ok(!entry.only||entry.only.includes(i));
 }
 named++;
}
for(const i of [1,2,3,6,11,114,125,654,1615,1616,5144])assert.ok(subset.landmark(i),'missing named route '+i);
assert.match(subset.fromLandmark(0).originCaption,/正门内侧/);
assert.ok(subset.fromLandmark(810).partial);
for(const i of [1383,1384]){
 const r=subset.fromLandmark(i);
 assert.equal(r.passageKind,'statue');assert.equal(r.landmarkStep,1382);
 assert.equal(r.actions.length,2);assert.ok(r.actions.every(([a,b,k])=>k==='drop_move'&&b-a>=3));
 assert.equal(lib.at(i)[0],1369);
 assert.deepEqual(lib.read(i).actions.slice(-2).map(a=>a[2]),['drop_move','drop_move']);
}
for(const i of [1887,1888,1889,1894,1895,20063,20126,20145])assert.equal(subset.fromLandmark(i).passageKind,'roofs');
for(const i of [1896,1897,1898,1899]){
 const r=subset.fromLandmark(i);
 assert.equal(r.passageKind,'window');
 assert.equal(r.landmarkStep,1895);
 assert.ok(r.points[0][1]<-575);assert.match(r.originNote,/15 米/);
}
assert.ok(subset.fromLandmark(2).points[0][0]>-16.15);
assert.match(subset.fromLandmark(3).originNote,/无须主动跳崖/);
assert.equal(subset.fromLandmark(11).originCaption,'漂流墓地出口');
for(const x of [{0:'changed'},{1:'m60_42_36_00'},{5:15},{8:'changed'}]){
 const bad={...side,landmarks:{11:Object.assign([...side.landmarks[11]],x)}};
 assert.equal(P.collection(bad,N).fromLandmark(11),null);
}
console.log('PASS',named,'named origins, open-door side at chapel, first visit and mismatched data refusal');
const net=lib.network(graces);
let handled=0,trips=0,chainCount=0;
const portals=require('../web/access.js').AtlasAccess.catalogue(data,{rows:access},A);
for(const k of access){
 const leg=lib.inside(k);if(!leg)continue;
 handled++;
 assert.ok(graces.has(leg.i));
 const row=net.readLeg(leg);
 assert.equal(row.threshold,k.id);assert.equal(row.map,k.dest);
 if(row.walkOnly)assert.equal(row.actions.length,0);
 for(const [a,b,k]of row.actions)assert.ok(a>=0&&b>=a&&b<row.points.length&&k);
 assert.equal(row.to,N[leg.i].id);assert.ok(row.points.length>=2);
 const delta=row.points[0].map((v,s)=>v-leg.entry[s]);
 assert.ok(Math.hypot(...delta)<=(row.walkOnly?1.93:3.52)&&Math.abs(delta[1])<(row.walkOnly?1.57:3.52));
 endpoint(row,row.points.at(-1),row.to,row.walkOnly?1.93:3.52,row.walkOnly?1.57:2.82);
 assert.equal(net.viaDoor(N.findIndex(n=>n.block!==k.dest),k),null);
 for(const n of N){
   if(n.block!==k.dest||!portals.options(n.i)?.some(d=>d.id===k.id))continue;
   const queue=net.viaDoor(n.i,k);assert.ok(queue);trips++;
   let start=-1;
   for(const v of queue){
     if(v.via){assert.equal(start,-1);continue}
     if(v.threshold){assert.equal(start,-1);start=v.i;continue}
     assert.equal(start,v.start);start=v.i;
   }
   assert.ok(start===leg.i||start===n.i);
   if(start!==leg.i)chainCount++;
 }
}
assert.ok(handled===lib.thresholdCount&&handled>=1&&chainCount>0);
console.log('PASS interior entrances',handled,'of',trips,'trips including',chainCount,'joined destinations');
let reversed=0,proof=0;
for(const [i,arcs]of net.incoming){
 assert.ok(graces.has(i));
 for(const a of arcs){
   assert.equal(a.i,i);assert.ok(graces.has(a.start)&&a.start!==i);
   const r=net.readLeg(a);
   endpoint(r,r.points[0],r.start,r.walkOnly?1.92:8,r.walkOnly?1.57:3.5);
   endpoint(r,r.points.at(-1),r.to,r.walkOnly?1.92:5,r.walkOnly?1.57:2.8);
   assert.ok(net.length(a)>0);
   if(a.backward){reversed++;assert.ok(r.walkOnly&&!r.actions.length)}
   const plan=net.fromOpen(i,a.map,x=>x===a.start,()=>true);
   assert.ok(plan&&plan[0].start===a.start&&plan.at(-1).i===i);
   assert.equal(net.fromOpen(i,a.map,x=>x===a.start,()=>false),null);
   assert.equal(net.fromOpen(i,a.map,()=>false,()=>true),null);
   const uniq=new Set([plan[0].start]);
   for(const [p,e]of plan.entries()){
     if(p)assert.equal(plan[p-1].i,e.start);
     assert.equal(e.map,a.map);
     assert.ok(!uniq.has(e.i));uniq.add(e.i);
   }
   proof++;
 }
}
assert.equal(reversed,src.links.length);
assert.equal(proof,net.count);
assert.ok(proof>650);
console.log('PASS grace connections',net.count,'including',reversed,'reversible pairs');
for(const k of Object.keys(src.rows)){
 const i=+k,r=lib.read(i),j=index.ref(r.start);
 assert.ok(index.ref(r.to)===i&&graces.has(j)&&i!==j);
 if(r.walkOnly){
    walk++;assert.equal(r.actions.length,0);
    endpoint(r,r.points[0],r.start,1.92,1.56);endpoint(r,r.points.at(-1),r.to,1.92,1.56);
 }
 const m=r.points.length;
 if(r.groundEstimate){
    assert.ok(r.actionEstimate&&!r.walkOnly&&r.branch==null);
    assert.ok(r.actions.some(([a,b,k])=>b>a&&k==='recorded_walk'));
 }
 if(r.branch!=null){
    branches++;
    assert.ok(!r.walkOnly&&Number.isInteger(r.branch)&&r.branch>0&&r.branch<m-1);
    assert.ok(r.actions.every(a=>a[1]<r.branch));
    endpoint(r,r.points.at(-1),r.to,1.92,1.56);
 }
 assert.ok(m>=2&&m<=55000);
 maxStart=Math.max(maxStart,endpoint(r,r.points[0],r.start,8,3.5));
 maxEnd=Math.max(maxEnd,endpoint(r,r.points.at(-1),r.to,5,2.8));
 for(const p of r.points)assert.ok(p.every(Number.isFinite));
 let prev=0;
 for(const [a,b,t]of r.actions){
  assert.ok(a>=prev&&a<=b&&b<m&&typeof t==='string'&&t.length);
  prev=a;
 }
 n+=m;act+=r.actions.length;
}
assert.throws(()=>P.unpack('gA=='));assert.throws(()=>P.unpack(''));
assert.throws(()=>P.collection({...src,size:-1},N));
assert.equal(walk,lib.walk);assert.equal(branches,lib.branches);
console.log('PASS routes',lib.count,'walk',walk,'branches',branches, 'book',lib.base,'items',lib.fields,'points',n,'actions',act,'max gaps',maxStart.toFixed(2),maxEnd.toFixed(2));
