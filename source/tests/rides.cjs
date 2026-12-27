'use strict';
const assert=require('node:assert/strict');
const A=require('../web/progress.js'),G=require('../web/access.js').AtlasAccess;
const data=require('../../data/book.json'),index=A.catalog(data),N=data.nodes;
require('../web/catalogue.js').indexItems(require('../../data/collection.json'),index,A);
const s=require('../../data/entrances.json'),g=G.catalogue(data,s,A),markers=[...g.keys.values()].filter(k=>k.climb);
function sample(map,xyz,flags={}){
 return {precise:true,pos:A.project(data,map,xyz),sample:{source:'live',map,xyz},f:flags};
}
const from=(k,flags)=>sample(k.map||k.block,k.xyz,flags);
const up=(k,d=0)=>sample(k.dest,k.arrival.map((a,i)=>i===1?a+d:a));
const goals=new Set(markers.flatMap(k=>k.only));
assert.equal(new Set(markers.map(k=>k.climb)).size,13);
assert.equal(markers.length,25);
const seals=new Set();let paths=0,count=0;
for(const k of markers){
 assert.deepEqual(k.xyz,N[k.pointIndex].xyz);
 assert.equal(k.map,N[k.pointIndex].block);
 const sameGroup=g.options(k.only[0],from(k)).filter(v=>v.climb);
 assert.equal(sameGroup[k.stop-1],k);
 const stone=sameGroup[0].breakSeal;
 if(k.breakSeal){
    assert.equal(k.stop,1);seals.add(k.breakSeal);
    assert.ok(!g.arrived(k,from(k))&&!g.arrived(k,from(k,{[k.breakSeal]:false})));
    assert.ok(g.arrived(k,from(k,{[k.breakSeal]:true})));
    assert.equal(g.automatic(k.only[0],from(k)),k);
    assert.equal(g.automatic(k.only[0],from(k,{[stone]:true})).id,k.onward);
    continue;
 }
 assert.ok(N[k.pointIndex].extraType===5);
 assert.ok(k.rise>5);
 assert.ok(!g.arrived(k,from(k))&&g.arrived(k,up(k)));
 assert.ok(!g.arrived(k,up(k,-7)));
 assert.ok(!g.arrived(k,sample(k.dest.startsWith('m61')?'m60_00_00_00':'m61_00_00_00',k.arrival)));
 const one=up(k);
 assert.ok(!g.confirmed(k,one)&&!g.confirmed(k,one),'same snapshot cannot land twice');
 assert.ok(!g.confirmed(k,up(k,-2.4)),'still in the air');
 assert.ok(g.confirmed(k,up(k,-2.6)),'stable second snapshot');
 assert.ok(!g.confirmed(k,from(k)));
 const p=from(k,stone?{[stone]:true}:{});
 assert.equal(g.automatic(k.only[0],p)?.id,k.id,k.id+' at launch');
 assert.equal(g.automatic(k.only[0],up(k))?.id,k.onward,k.id+' after landing');
 if(k.balcony){
    const prev=g.keys.get(k.prior),v=k.balcony.points;
    const o=prev.breakSeal?N[prev.pointIndex]:null;
    const near=(q,r,dy)=>Math.hypot(A.distance(A.project(data,k.dest,q),r),dy);
    assert.ok(near(v[0],o?o.p:prev.end,v[0][1]-(o?o.xyz[1]:prev.arrival[1]))<1.92);
    assert.ok(near(v.at(-1),k.p,v.at(-1)[1]-k.xyz[1])<1.92);
    assert.ok(k.balcony.actions.every(([a,b,t])=>!['spring','spiritspring','ledge_check'].includes(t)));
    paths++;
 }
}
for(const i of goals){
 const list=g.options(i,null);
 assert.ok(list[0].climb&&list.every(q=>q.climb===list[0].climb),i);
 assert.equal(g.climbStart(i,null),list[0]);
 for(const [idx,k]of list.entries()){
   assert.equal(g.resolve(i,k.id),k);
   assert.equal(g.resolve(535,k.id),null);
   if(idx+1<list.length)assert.equal(k.onward,list[idx+1].id);
   assert.notEqual(k.pointIndex,i);
   assert.equal(g.automatic(i,up(list.at(-1))),null);
   count++;
 }
}
assert.equal(seals.size,5);assert.ok(paths>=11);
assert.deepEqual(g.options(4881).map(k=>k.pointIndex),[23336,23334]);
assert.equal(g.options(5937).length,3);
assert.equal(g.options(23319).length,2);
assert.equal(g.options(23323)[0].climb,'fort');
assert.equal(g.resolve(4783,'spring-bear-1'),null);
assert.equal(g.automatic(5301,from(N[4783])),null);
assert.equal(g.automatic(5301,from(N[5279])).id,'spring-bear-1');
assert.equal(g.automatic(5475,from(N[5279],{2046460500:true})).id,'spring-bear-2');
console.log('PASS riding',markers.length,'stops',seals.size,'seals',goals.size,'destinations',count,'legs',paths,'grounded links');
