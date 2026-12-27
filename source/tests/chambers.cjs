'use strict';
const assert=require('node:assert/strict'),A=require('../web/progress.js');
const data=require('../../data/book.json'),index=A.catalog(data),N=data.nodes;
const source=require('../../data/entrances.json'),portals=require('../web/access.js').AtlasAccess.catalogue(data,source,A);
const {unpack}=require('../web/paths.js').AtlasPaths;
const R=portals.rooms,area=R.info(3101);
const snap=(map,xyz,precise=true)=>({precise,sample:{map,xyz}});
const dist=(p,q)=>Math.hypot(...p.map((v,n)=>v-q[n]));
let walks=0,trips=0,links=0,matches=0;
for(const scene of source.rooms){
 const h=R.info(scene.grace);
 assert.equal(h.map,scene.map);
 assert.equal(R.zoneAt(h,snap(h.map,N[scene.grace].xyz)),scene.goals[h.grace][0]);
 for(const id of scene.stages){
    const k=portals.keys.get(id);
    assert.equal(R.zoneAt(h,snap(k.map,k.xyz)),k.begin,id);
    assert.equal(R.zoneAt(h,snap(k.map,k.arrival)),k.end,id);
    assert.equal(portals.arrived(k,snap(k.map,k.xyz)),false);
    assert.equal(portals.arrived(k,snap(k.map,k.arrival)),true);
    assert.equal(portals.arrived(k,snap(k.map,k.arrival,false)),false);
    assert.equal(portals.arrived(k,snap('m60_42_51_00',k.arrival)),false);
    assert.equal(portals.arrived(k,snap(k.map,k.arrival.map((v,j)=>j===1?v+180:v))),false);
    assert.equal(portals.arrived(k,snap(k.map,k.arrival.map((v,j)=>j===1?NaN:v))),false);
    for(const i of k.only){
        assert.equal(portals.resolve(i,k.id),k);
        assert.ok(!portals.options(i).includes(k));
    }
    links++;
 }
 for(const [origin,options]of Object.entries(h.paths)){
    const [a,base]=h.anchors[origin];
    for(const [s,[code,length]]of Object.entries(options)){
       const pts=unpack(code),k=portals.keys.get(s);
       const end=k?.xyz||N[+s].xyz;const stop=k?.begin||h.goals[s][0];
       assert.equal(stop,a);
       assert.ok(dist(pts[0],base)<1.94&&dist(pts.at(-1),end)<1.94);
       assert.ok(length>=0&&length<850);
       let check=0;
       for(let j=1;j<pts.length;j++){
           assert.ok(Math.abs(pts[j][1]-pts[j-1][1])<6);
           check+=dist(pts[j],pts[j-1]);
       }
       assert.ok(Math.abs(length-check)<Math.max(.45,length*.09));
       walks++;
    }
    for(const [raw,[zone]] of Object.entries(h.goals)){
       const i=+raw;
       const plan=R.plan(i,origin);
       assert.ok(plan?.length&&plan.length<=h.stages.length+1);
       let here=origin;
       for(const leg of plan){
          assert.equal(leg.origin,here);
          const next=leg.via;
          const t={id:N[i].id,chamber:here,via:next?.id};
          assert.equal(R.current(i,t)?.code,leg.code);
          if(next){
             assert.equal(next.begin,h.anchors[here][0]);
             here=next.id;
          }else assert.equal(zone,h.anchors[here][0]);
       }
       assert.equal(plan.at(-1).via,null);
       trips++;
    }
 }
 for(const [s,[zone]]of Object.entries(h.goals)){
   const m=snap(h.map,N[s].xyz);
   const result=R.zoneAt(h,m);
   if(result!==undefined){assert.equal(result,zone);matches++}
 }
}
const seq=i=>R.plan(i).map(leg=>leg.via?.id).filter(Boolean);
assert.deepEqual(seq(3096),['chest-0','chest-2']);
assert.deepEqual(seq(3101),['chest-0','chest-4','edge-lower','chest-6','stair-up-82']);
assert.deepEqual(seq(3104),['chest-0','chest-4','edge-lower','chest-8','stair-up-80','chest-20']);
assert.deepEqual(R.plan(3098,'chest-2').map(a=>a.via?.id).filter(Boolean),['chest-3','chest-4','edge-lower','chest-6']);
assert.deepEqual(R.plan(3081,'stair-up-82').map(a=>a.via?.id).filter(Boolean),['edge-lever','chest-1']);
assert.ok(!R.current(3101,{id:N[3101].id,chamber:'chest-0',via:'chest-2'}));
for(const key of ['__proto__','','constructor','chest-999'])assert.equal(R.plan(3096,key),null);
console.log('PASS rooms',source.rooms.length,'links',links,'walks',walks,'combinations',trips,'recognized objective positions',matches);
