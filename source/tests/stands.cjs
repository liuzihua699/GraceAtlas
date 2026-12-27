'use strict';
const assert=require('node:assert/strict');
const data=require('../../data/book.json'),A=require('../web/progress'),index=A.catalog(data),N=data.nodes;
const P=require('../web/paths').AtlasPaths;
require('../web/catalogue').indexItems(require('../../data/collection.json'),index,A);
const stances=require('../../data/stances.json'),src={...require('../../data/paths.json'),stances},lib=P.collection(src,N);
const g=new Set(data.graces.map(q=>q[2]));
let count=0,walk=0,native=0,tiles=0;
for(const [i,n]of N.entries()){
  if(!n.stand){assert.equal(lib.stance(i),null);continue}
  const s=n.stand;count++;
  assert.ok(!n.departure&&!n.places);
  assert.deepEqual(n.passage||[],i===5217?[5216]:[]);
  assert.ok(s.body&&s.name);
  assert.ok(A.distance(s.p,A.project(data,s.block,s.xyz))<.001);
  if(n.block!==s.block)tiles++;
  assert.ok(Math.abs(s.dy-(n.xyz[1]-s.xyz[1]))<.01);
  assert.ok(Math.abs(s.gap-Math.hypot(s.dy,A.distance(s.p,A.project(data,n.block,n.xyz))))<.025);
  const sample=(dy,map=s.block)=>A.model(index,{source:'live',map,xyz:s.xyz.map((a,k)=>k===1?a+dy:a),slot:9,cycle:0,flags:{}},{});
  const before=sample(0);
  assert.deepEqual(before.pin(i),n.p);
  assert.equal(before.atStand(i),true,i+' on ground');
  assert.equal(before.done(i),false,i+' proximity never awards loot');
  assert.equal(sample(3).atStand(i),false);
  assert.equal(sample(0,A.inWorld(s.block)?'m11_00_00_00':'m60_00_00_00').atStand(i),false);
  assert.ok(stances[i]);
  const q=stances[i],r=lib.read(i);
  assert.equal(lib.at(i),q);
  assert.ok(r.cached&&r.stand===s&&r.manual&&!r.partial);
  assert.ok(g.has(q[0])&&r.start===N[q[0]].id&&r.to===n.id);
  const check=(k,v,max,y)=>{
    const p=A.project(data,r.map,v),u=A.project(data,k.block,k.xyz);
    assert.ok(Math.hypot(A.distance(p,u),k.xyz[1]-v[1])<max,i+' endpoint mismatch');
    assert.ok(Math.abs(k.xyz[1]-v[1])<y);
  };
  check(N[q[0]],r.points[0],r.walkOnly?1.94:8.02,r.walkOnly?1.57:3.52);
  check(s,r.points.at(-1),r.walkOnly?1.94:2.08,1.59);
  assert.equal(r.conditional,i===5217);
  if(i===3805)assert.ok(r.points.some(p=>Math.hypot(...p.map((v,k)=>v-N[3804].xyz[k]))<.12));
  if(i===5032)assert.ok(r.groundEstimate&&r.actions.some(q=>q[2]==='recorded_walk'));
  if(r.walkOnly){walk++;assert.deepEqual(r.actions,[])}
  else {native++;assert.ok(r.actions.every(([a,b,k])=>0<=a&&a<=b&&b<r.points.length&&k!=='ledge_check'))}
}
for(const i of [905,1094,2373,2374,2375,3628,5183,5107])assert.ok(lib.stance(i));
assert.ok(N[20158].stop==='impaler-floor'&&!N[20159].stand);
assert.ok(count>=69&&tiles>=4&&walk+native===count);
console.log('PASS interaction points',count,'walks',walk,'engine',native,'separate tiles',tiles);
