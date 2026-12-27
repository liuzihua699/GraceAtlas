// Validate every link and projected world position as well as inventory matching.
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const A=require('../web/progress.js'),C=require('../web/catalogue.js');
const load=f=>JSON.parse(fs.readFileSync(path.join(__dirname,'../../data',f+'.json')));
const db=load('book'),items=load('collection'),index=A.catalog(db),book=C.indexItems(items,index,A),N=db.nodes;
assert.equal(N.length,index.byId.size);
const tally={};let fields=0,stats=0,src=0;
const all=new Set();
for(const n of N){
 assert.ok(index.ref(n.id)===n.i);
 if(!n.extra)continue;
 fields++;assert.equal(n.id.startsWith('atlas.'),true);assert.match(n.id,/^[A-Za-z0-9_.-]{2,125}$/);
 assert.ok(n.xyz.every(Number.isFinite)&&A.distance(n.p,A.project(db,n.block,n.xyz))<.002,n.id);
 if(/^m6[01]_/.test(n.block))assert.equal(N[n.near].block.slice(0,3),n.block.slice(0,3),n.id);
 assert.ok(N[n.near]?.kind==='赐福'||db.graces.some(v=>v[2]===n.near));
 assert.ok(n.name&&n.body);
}
assert.equal(fields,items.fields.length);
const winds=N.filter(n=>n.extraType===5),seals=N.filter(n=>n.extraType===6);
assert.equal(winds.length,57);assert.equal(seals.length,5);
assert.equal(new Set(winds.concat(seals).map(n=>n.name)).size,62);
for(const n of winds){
 assert.ok(index.searchScore(n,['lhql'])>=0);
 if(!n.travel.flag)continue;
 const rock=N[n.travel.pair];assert.equal(rock.extraType,6);assert.equal(rock.travel.pair,n.i);
 assert.equal(n.travel.flag,rock.test[1]);assert.ok(db.signals.includes(n.travel.flag));
 assert.ok(n.travel.note.includes('米'));assert.equal(n.p[0],rock.p[0]);
}
for(const n of seals)assert.ok(index.searchScore(n,['fysd'])>=0);
for(const i of [4416,4722])assert.equal(index.group.get(N[i].event).length,2);
const order={};for(const r of items.rows){
 assert.ok(C.categories[r.cat]&&r.name&&r.id&&r.py);
 assert.equal(all.has(r.id),false);all.add(r.id);
 assert.ok(r.src?.length||r.field?.length,r.id+' sources');
 if(r.trophy){
   assert.ok(r.pins.length&&r.hint,r.name);
   tally[r.cat]=(tally[r.cat]||0)+1;
 }
 if(r.field){stats+=r.field.length;assert.equal(new Set(r.field).size,r.field.length)}
 for(const [,hint,i,other]of r.src){
   if(i>=0){assert.ok(N[i]?.xyz,r.id+' at '+i);src++}
   if(other)assert.ok(book.items.has(other)&&other!==r.id,r.id+' '+other);
 }
 for(const q of r.routes||[])assert.ok(index.routeById.has(q));
}
const old=book.acquired({history:[0x40000000+8148,0x20000000+1042,0x80000000+10000,8030007,0x40000000+207010,0x40000000+9012]});
assert.ok(old.has('g:191')&&old.has('a:1042')&&old.has('w:8030000')&&old.has('g:207000')&&!old.has('g:9012'));
for(const [id,at] of Object.entries({'w:41510000':4920,'p:5110300':5538,'p:5110200':5538,'p:5110100':5538,'e:11100':1014,'a:1070':1729,'g:8978':1676,'g:8222':4143,'g:8128':2899,'g:3360':647,'g:2001200':4527,'g:1240':1014,'w:18030000':1014})){
  assert.ok(book.items.get(id).pins.includes(at),id);
}
assert.ok(N[1729].name.includes('义手剑士的传说'));
const dumpling=A.model(index,{flags:{1033447040:true},cycle:0},{}),invader=A.model(index,{flags:{400061:true},cycle:0},{});
for(const [k,s]of [['irina',6],['hyetta',4]]){
 assert.equal(dumpling.routeStates.get(k).evidence[s],false);
 assert.equal(invader.routeStates.get(k).evidence[s],true);
 assert.equal(invader.routeStates.get(k).r.steps[s].pin,1014);
}
assert.ok(A.model(index,{flags:{20009265:true}},{}).routeStates.get('grandam').evidence[5]);
assert.ok(A.model(index,{flags:{1050389257:true}},{}).routeStates.get('millicent').evidence[4]);
const legends=book.acquired({trophies:[511,8191,255]});
assert.equal(legends.size,30);assert.ok(book.legends.every(r=>legends.has(r.id)));
assert.deepEqual([...book.acquired({trophies:[256,128,128]})],['w:16090000','g:200000','a:4003']);
assert.equal(book.acquired({}).size,0);
const poses=require('../web/save.js').poses;
const gestures=[1,3,5,7,9,11,13,15,17,19,21,41,43,45,47,49,51,61,81,83,101,103,105,107,109,111,121,141,143,145,147,161,181,183,185,187,189,191,193,195,197,201,203,205,207,209,211,213,217,219,221,223,225,227,229,231,233,...Array(7).fill(4294967294)];
const every=poses(gestures);
assert.equal(Object.keys(every).length,52);
assert.ok(Object.keys(every).every(k=>book.items.get(k).cat==='gesture'));
assert.deepEqual(poses(gestures.map(n=>n&~1)),{});
assert.equal(poses(Array(64).fill(0)),null);
const some=poses(gestures.map(n=>[43,61,189,219,233,231].includes(n)?n:n-1));
assert.deepEqual(Object.keys(some).sort(),['g:9012','g:9017','g:9036','g:9049','g:2009000','g:2009004'].sort());
assert.equal(book.inventory({gestures:some}).get('g:9036').gestures,1);
assert.equal(book.matches('伴你同行')[0].pins[0],5534);
assert.equal(book.matches('点头称是')[0].pins[0],92);
for(const r of items.rows.filter(r=>r.cat==='gesture')){
  const id=Number(r.id.slice(2)),flag=id>=2009000?[0,0,60861,60863,60864][id-2009000]:id-9000+60800;
  for(const [t,x,i] of r.src){
   if(t!=='pin')continue;
   const flags=N[i].test.slice(1).filter(k=>k>=60800&&k<60865);
   if(flags.length)assert.ok(flags.includes(flag),r.name);
  }
}
assert.equal(book.legends.length,30);assert.equal(tally.weapon,9);assert.equal(tally.spirit,6);assert.equal(tally.incantation+tally.sorcery,7);assert.equal(tally.talisman,8);
assert.equal(book.matches('剑骸大剑')[0].pins[0],402);
assert.ok(index.searchScore(N[402],['jhdj'])>110);
assert.ok(book.matches('小宇宙').length>=1);
assert.ok(book.matches('锻造石 1').length);
assert.equal(book.matches('桂奥尔的咆哮')[0].pins[1],index.ref(76404));
const inv=book.inventory({bag:{'w:8030007':1,'g:207010':1,'a:1042':1,'w:4100002':1,'g:8126':2,'g:99999999':3},box:{'w:8030001':1,'w:4100000':1,'g:8126':3,'w:1105024':1},bound:{'e:10000':1}});
assert.equal(inv.get('w:8030000').level,7);assert.equal(inv.get('w:8030000').count,2);
assert.equal(inv.get('w:4100000').box,1);assert.equal(inv.get('g:207000').level,10);assert.equal(inv.get('e:10000').bound,1);
assert.equal(inv.get('g:8126').count,5);assert.ok(!inv.has('g:99999999'));
assert.equal(C.normal('g:207011',book.items),null);
assert.equal(C.normal('w:1105024',book.items),'w:1100000');
const item=k=>book.items.get(k),recipes=book.rows.filter(r=>r.recipe);
assert.equal(recipes.length,187);
assert.equal(recipes.filter(r=>item(r.vessel)).length,56);
assert.equal(new Set(recipes.flatMap(r=>r.recipe.map(v=>v[0]))).size,108);
for(const r of recipes){
 const p=C.craftPlan(r,20,null);
 assert.ok(p.cost.every(v=>v.unknown&&v.need===20*v.per&&item(v.key).pins.length));
 assert.ok(!p.book||item(p.book).cat==='cookbook');
 assert.ok(p.withBag===null);
}
const arrow=item('w:50030000'),[[bones],[feather]]=arrow.recipe;
const stored={bag:{[bones]:19,[feather]:17,'g:8174':1,'w:8030000':1},box:{[feather]:19}};
const onHand=book.livePack(stored,{[bones]:2});
assert.equal(onHand.bag[bones],2);assert.equal(stored.bag[bones],19);
assert.equal(onHand.bag[feather],undefined);assert.equal(onHand.box[feather],19);
assert.equal(onHand.bag['g:8174'],1);assert.equal(onHand.bag['w:8030000'],1);
assert.ok(onHand.liveMaterials&&!stored.liveMaterials);
for(const bad of [{[bones]:99999},{[bones]:-2},null,{'g:8174':1}])assert.equal(book.livePack(stored,bad),stored);
assert.equal(book.livePack(undefined,{[bones]:5}),undefined);
const p=C.craftPlan(arrow,5,book.inventory({bag:{[bones]:8,[feather]:3},box:{[bones]:7,[feather]:1}}));
assert.ok(p.withBag===2&&p.withBox===4&&p.cost[0].take===7&&p.cost[1].take===1&&p.cost[1].missing===1);
assert.equal(C.craftPlan(arrow,Infinity,null).amount,99);
for(const [k,i]of [['g:8109',979],['g:8174',1199],['g:6600',2610],['g:2003170',4811],['e:50200',25],['g:2009341',5295],['g:8975',1659],['g:8976',1701],['g:8132',2885]])assert.equal(item(k).pins[0],i);
assert.ok(!item('g:6600').recipe&&item('g:2003170').recipe);
assert.deepEqual(item('g:2008033').pins.length,9);
assert.ok(item('g:8185').src.some(s=>s[0]==='shop'));
const changed=book.inventory({bag:{'g:11003':1,'g:11002':1,'g:8174':1,'g:2003170':2}});
assert.equal(changed.get('g:11002').bag,2);
assert.ok(!changed.has('g:8109')&&!changed.has('g:6600'));
const remembered=book.acquired({history:[0x40000000+8155,0x40000000+11005,0x40000000+8975]});
assert.ok(remembered.has('g:8154')&&remembered.has('g:11004')&&remembered.has('g:8975')&&!remembered.has('g:8976'));
console.log('PASS 187 recipes, per-batch cost, materials and distinct quest inventory IDs');
const n=N[items.base],mk={mark:{[n.id]:'skip'}};
assert.equal(A.model(index,{geoKnown:false},mk).state[n.i],'skip');
if(n.test[0]==='geo')assert.equal(A.model(index,{geometry:{[n.test[1]]:true}},mk).state[n.i],'read');
console.log('PASS Chinese index, item references, collectible layers and legend sets',JSON.stringify({items:all.size,fields,stats,src,tally}));
