const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const G=require('../web/goals.js'),C=require('../web/catalogue.js'),A=require('../web/progress.js');
const db=k=>JSON.parse(fs.readFileSync(path.resolve(__dirname,'../../data/'+k+'.json'),'utf8'));
const book=db('book'),idx=A.catalog(book),items=C.indexItems(db('collection'),idx,A),gear=db('gear');
function build(flags={},bag={},prefs={},box={},rest={}){
 const sample={slot:0,inventory:{bag,box},flags,...rest};
 const m=A.model(idx,sample,prefs),owned=items.inventory(sample.inventory);
 const all=G.awards(m,items,owned,gear);
 assert.equal(all.length,42);
 assert.deepEqual(new Set(all.map(r=>r.key)),new Set(G.awardIds.concat('all')));
 return {m,all,fin:G.finales(m,owned),check:k=>all.find(v=>v.key===k)};
}
const oldSets=build({},{},{},{},{trophies:[511,8191,255],history:[8030000,0x40000000+191]});
for(const k of ['arms','spells','spirits','talismans'])assert.equal(oldSets.check(k).verified,true);
assert.equal(oldSets.check('rune').verified,false);assert.equal(oldSets.check('full').verified,false);
assert.equal(oldSets.check('boss649').verified,false);
const fresh=build();
assert.ok(fresh.all.every(v=>!v.complete));
assert.equal(fresh.fin.ways.length,6);assert.equal(fresh.fin.ways.filter(v=>v.ok).length,1);
const flame=build({108:true,19000800:true,400324:true,400393:true,9500:true});
assert.equal(flame.fin.locked,true);assert.equal(flame.fin.needle,true);
assert.equal(flame.fin.ways.filter(v=>!v.blocked).length,1);
assert.equal(flame.fin.ways.filter(v=>v.ok).length,4);
const cured=build({108:true,116:true,71900:true,9502:true,9504:true,400393:true},{'g:8182':1});
assert.equal(cured.fin.locked,false);assert.equal(cured.fin.win,true);
assert.equal(cured.fin.ways.filter(v=>v.ok&&!v.blocked).length,5);
assert.equal(cured.fin.ways[5].blocked,true);
const ordinary=1000000;
const sample={inventory:{bag:{'w:8030004':1,'w:1000210':1,'g:10100':2,'g:10101':4},box:{'w:8030008':1,'g:10101':5}},equipment:[8030004],stats:[14,15,15,15,17,7,8,9],runes:6};
const copies=G.weapons(gear,sample);
assert.deepEqual(copies.map(v=>v.raw),[8030004,1000210,8030008]);
const regular=copies[1],special=copies[0];
assert.equal(regular.max,25);assert.equal(special.max,10);
assert.equal(regular.money,gear.costs[gear.variants[1000200][1]]);
const v=G.plan(regular,sample,2,7);
assert.deepEqual(v.rows.map(r=>[r.key,r.need,r.shortage]),[['g:10100',6,4],['g:10101',12,3],['g:10102',2,2]]);
assert.equal(v.runes,regular.money.slice(2,7).reduce((a,b)=>a+b));assert.equal(v.gap,v.runes-6);
const last=G.plan(special,sample,8,11);
assert.equal(last.rows[0].key,'g:10200');assert.equal(last.rows[1].key,'g:10168');
assert.equal(last.requirements[0].need,18);assert.equal(last.requirements[0].current,15);
assert.equal(G.plan(special,sample,7,2).rows.length,0);
assert.equal(G.plan(special,{}).rows[0].shortage,null);
assert.equal(G.plan(G.weapon(gear,33250000),{}).to,0);
assert.equal(G.weapon(gear,8030011),null);assert.equal(G.weapon(gear,'999'),null);
assert.equal(build({},sample.inventory.bag).check('full').complete,false);
assert.equal(build({},{},{},{'w:8030010':1}).check('full').verified,true);
assert.equal(build({},{'w:1000225':1}).check('full').verified,true);
let count=0;
for(const k of [...Object.keys(gear.data).map(n=>Number(n.slice(2))),...Object.keys(gear.variants).map(Number)]){
 const w=G.weapon(gear,k);
 assert.ok(w);assert.equal(w.stones.length,w.money.length);
 assert.ok(items.items.has(w.key));
 const sum=G.plan(w,{}).rows.reduce((n,r)=>{
  assert.ok(items.items.get(r.key).src.some(a=>a[2]>=0),r.key);
  return n+r.need;
 },0);
 assert.equal(sum,w.max===25?97:w.max===10?10:0);
 for(let i=0;i<=w.max;i++){
  const p=G.plan(G.weapon(gear,k+i),{});
  assert.equal(p.from,i);assert.equal(p.to,w.max);
  assert.equal(p.runes,w.money.slice(i).reduce((a,b)=>a+b,0));count++;
 }
}
const f={105:true,195:true,110:true,120:true,19000110:true,1034509406:true};
for(const [i] of G.bosses){
 const test=book.nodes[i].test;f[test[1]]=true;
 assert.ok(book.signals.includes(test[1]));
}
const bag=Object.fromEntries(items.legends.map(v=>[v.id,1]));bag['w:8030010']=1;
const full=build(f,bag,{awards:{lord:true,flame:true}});
assert.ok(full.all.every(v=>v.complete));
assert.equal(full.all.filter(v=>v.verified).length,39);
assert.ok(full.fin.post);assert.ok(full.check('stars').verified);assert.ok(!full.check('flame').verified);
assert.ok(book.signals.includes(20));
assert.ok(build({120:true,22:true}).check('flame').verified);
assert.ok(build({120:true,21:true}).check('stars').verified);
assert.ok(build({120:true,20:true}).check('lord').verified);
assert.equal(build({21:true}).check('stars').verified,false);
assert.equal(build({20:true}).check('lord').verified,false);
assert.equal(build({171:true},{'g:8148':1}).check('rune').complete,false);
const dormant=items.inventory({bag:{'g:8148':1,'g:8152':1}});
assert.equal(dormant.get('g:191').inactive,true);assert.equal(dormant.get('g:195').level,0);
assert.ok(items.items.get('g:195').pins.includes(3442));
const arm='w:16090000';delete bag[arm];
const missing=build(f,bag);
assert.equal(missing.check('arms').target,arm);assert.equal(missing.check('arms').complete,false);
assert.ok(build(f,bag,{collected:{[arm]:true}}).check('arms').assisted);
assert.ok(!build({},{},{mark:{[book.nodes[649].id]:'skip'}}).check('boss649').complete);
console.log('PASS 42 award conditions, 6 endings, '+count+' weapon levels, costs, copies, variants, inventory & location links');
