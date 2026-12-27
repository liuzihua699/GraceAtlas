const assert=require('node:assert/strict'),W=require('../web/walkthrough'),A=require('../web/progress'),E=require('../web/elevation');
const book=require('../../data/book.json');
const m='m10_00_00_00',pass=(t,y)=>E.caption(t,y,'ps');
const fixture=[[0,0,0],[.08,.2,4],[0,.41,9],[0,.5,12],[22,0,12],[22,8,12],[8,8,12],[8,8,38]];
let ds=W.lengths(fixture),legs=W.route(fixture,ds,[[1,2,'walk_gap'],[4,5,'ladder']],m,6);
assert.ok(legs.length===6);
assert.deepEqual(E.cursor(fixture,ds,ds[4]+4).current,[22,4,12]);
assert.deepEqual(E.cursor(fixture,ds,ds[3]).current,fixture[3]);
assert.deepEqual(E.cursor(fixture,ds,1e8).current,fixture.at(-1));
const repeated=[[0,0,0],[0,0,0],[3,0,0],[3,0,0],[3,0,2]];
assert.deepEqual(E.cursor(repeated,W.lengths(repeated),0).current,[0,0,0]);
assert.deepEqual(E.cursor(repeated,W.lengths(repeated),4).current,[3,0,1]);
for(let k=0;k<fixture.length-1;k++){
 const mid=(ds[k]+ds[k+1])*.5,point=E.cursor(fixture,ds,mid);
 assert.equal(point.j,k);
 fixture[k].forEach((u,c)=>assert.ok(Math.abs(point.current[c]-(u+fixture[k+1][c])*.5)<1e-6));
}
assert.match(W.describe(legs[0],pass),/朝北走 12 米/);
assert.match(W.describe(legs[1],pass),/右转，朝东走 22 米/);
assert.match(W.describe(legs[2],pass),/向上爬梯.*△/);
assert.match(W.describe(legs[4],pass),/估算.*朝北/);
assert.equal(W.rowIndex(legs,4),2);
assert.match(W.describe(legs.at(-1),pass,true),/本路段终点/);
assert.equal(W.nearby(fixture,ds,[9,5,12]),null);
assert.equal(W.nearby(fixture,ds,[9,0,12]).left,3);
assert.equal(W.nearby(fixture,ds,[9,8,12]).left,5);
assert.ok(Math.abs(W.nearby(fixture,ds,[8,8,20]).remaining-18)<.01);
assert.equal(W.nearby(fixture,ds,[20,8,32]),null);
assert.equal(W.nearby(fixture,ds,null),null);
const cross=[[0,0,-18],[0,0,11],[11,0,11],[11,0,0],[-14,0,0]];
assert.equal(W.nearby(cross,W.lengths(cross),[0,0,0]),null);
const model={sample:{map:'m60_10_09_02',xyz:[5,6,7]},precise:true};
assert.deepEqual(W.localXYZ(book,A,model,'m60_00_00_00'),[(10.5*1024-128)+5,6,(9.5*1024-128)+7]);
assert.equal(W.localXYZ(book,A,model,'m61_00_00_00'),null);
assert.equal(W.localXYZ(book,A,model,m),null);
assert.equal(W.localXYZ(book,A,{...model,precise:false},model.sample.map),null);
for(const [x,z,d]of [[0,2,'北'],[4,0,'东'],[3,-3,'东南'],[-1,0,'西'],[-3,3,'西北']]){
 assert.equal(W.compass(W.heading([0,0,0],[x,0,z])),d);
}
console.log('PASS turn signs, north and east, floor separation, crossings, local tile transforms, residual route length and PlayStation ladder hints');
assert.equal(W.cue(legs,ds[3]+8,pass).now,'朝东走 14 米');
assert.match(W.cue(legs,ds[3]+8,pass).next,/沿梯|向上爬梯.*△/);
assert.match(W.cue(legs,ds[4]-1,pass).now,/向上爬梯.*△/);
assert.match(W.cue(legs,ds[5]+4,pass).now,/朝西走 10 米/);
assert.match(W.cue(legs,ds.at(-1),pass,true).now,/核对入口和楼层/);
assert.match(W.cue(legs,ds.at(-1),pass).now,/核对目标/);
assert.equal(W.cue([],0,pass),null);
assert.match(W.outline(legs,pass),/朝北走 12 米.*向上爬梯/);
const jumpExample=W.route(fixture,ds,[[4,5,'jump']],m);
assert.match(W.cue(jumpExample,ds[4],pass).now,/核对落点/);
const {AtlasPaths:P}=require('../web/paths');
const summary={routes:0,legs:0,turns:0,actions:0,maxSegments:0};
for(const table of [require('../../data/paths.json').rows,require('../../data/approaches.json'),require('../../data/vicinity.json'),require('../../data/maneuvers.json'),require('../../data/grace-links.json').map(([j,i,m,c])=>[j,m,c,[],1])]){
 for(const [j,map,c,actions,type,joint]of Object.values(table)){
  const p=P.unpack(c),d=W.lengths(p),s=W.route(p,d,actions,map,joint);
  assert.ok(s.length>=2&&s[0].a===0&&s.at(-1).a===p.length-1&&s.at(-1).type==='finish');
  assert.ok(s.every((r,i)=>r.a>=0&&r.b>=r.a&&r.b<p.length&&r.length>=0&&r.at>=0&&(!i||r.at>=s[i-1].at)));
  const moves=s.filter(r=>!['walk','finish'].includes(r.type));
  assert.equal(moves.length,actions.filter(a=>!E.passive(a[2])).length);
  const tip=W.cue(s,d.at(-1)*.61,pass);
  const note=W.outline(s,pass);
  assert.ok(Number.isFinite(tip.remaining)&&tip.remaining>=0&&tip.now.length>0);
  assert.ok(!/undefined|NaN|Infinity|[+-]\d+ 米/.test(tip.now+tip.next+note));
  summary.actions+=moves.length;
  summary.routes++;
  summary.legs+=s.length;
  summary.turns+=s.filter(r=>Math.abs(r.turn)>=40).length;
  summary.maxSegments=Math.max(summary.maxSegments,s.length);
 }
}
console.log('PASS all offline directions',summary);
