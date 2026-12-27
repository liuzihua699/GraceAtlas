// A read-only local test. This script must never print paths, account identities or character details.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const reader=require('../web/save.js');
const root=path.join(process.env.APPDATA,'EldenRing');
let packs=0,unresolved=0,ok=0,files=0,errors=0,profiles=0,other=0,geo=0,ncoord=0;
const db=fs.existsSync(path.resolve(__dirname,'../../data/book.json'))?JSON.parse(fs.readFileSync(path.resolve(__dirname,'../../data/book.json'),'utf8')):{signals:[71000,76100,10000800],groups:{71:21,76:26}};
const A=require('../web/progress.js'),index=A.catalog(db);
let areaOnly=0,atRest=0,noPoint=0;
const J=require('../web/journey.js');
let modeChecks=0,sideChecks=0;
function checkRecommendations(m){
 const plan=J.planner(m),N=m.d.nodes;
 assert.equal(Object.keys(J.stages).length,4);
 for(const mode of Object.keys(J.stages)){
  const job=plan.forMode(mode),evidence=J.explain(m,plan,job);
  if(!job)assert.equal(evidence,null);
  else{
   assert.ok(evidence.reason&&evidence.label&&evidence.idx===job.index);
   assert.ok(N[job.index]&&N[job.index].name&&N[job.index].body);
   if(!job.decision){
    assert.ok(!m.passed(job.index)&&!['other','cycle','lost'].includes(m.state[job.index]));
   }
   assert.ok(evidence.passed.every(i=>m.done(i)&&i!==job.index));
   assert.ok(evidence.skipped.length===0);
   if(evidence.opened)assert.ok(m.d.graces.some(g=>g[2]===evidence.start&&m.flags[g[1]]===true));
   assert.ok(evidence.following.length<=2&&evidence.following.every(i=>m.actionable(i)));
  }
  const choices=m.sideRanks(job?.side),ids=new Set();
  for(const rs of choices){
   assert.ok(!ids.has(rs.r.id)&&!rs.ended&&!rs.stop&&rs.next&&N[rs.next.pin]);
   ids.add(rs.r.id);
   if(rs.next.basis==='event'&&N[rs.next.pin].kind!=='赐福')
     assert.ok(!['lost','cycle','other','wait','choose'].includes(m.state[rs.next.pin]));
   sideChecks++;
  }
  modeChecks++;
 }
}
for(const d of fs.readdirSync(root,{withFileTypes:true})){
 if(!d.isDirectory()||d.isSymbolicLink())continue;
 for(const f of fs.readdirSync(path.join(root,d.name),{withFileTypes:true})){
  if(!f.isFile()||!/^ER\d+([.]\w+)*\.(sl2|co2)(\.bak)?$/i.test(f.name))continue;
  const filename=path.join(root,d.name,f.name),stat=fs.statSync(filename),buf=fs.readFileSync(filename);
  files++;
  if(![reader.bytes].includes(buf.length)){other++;continue}
  try{
   const ab=buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength);
   const {slots,issues}=reader.parse(ab,db);if(issues.length)throw new Error(issues.join('; '));
   for(const slot of slots){
    assert.ok(Array.isArray(slot.history)&&slot.history.length<=14000);
    assert.ok(slot.trophies.every((mask,i)=>mask>=0&&mask<=[511,8191,255][i]));
    const learned=slot.inventory.gestures;
    if([210,261,262].includes(slot.version)){
     assert.ok(learned&&learned['g:9000']===1&&learned['g:9011']===1);
     assert.ok(Object.keys(learned).length<=52);
    }
    for(const section of ['bag','box','bound']){
      assert.ok(Object.entries(slot.inventory[section]).every(([k,v])=>/^[gwpae]:\d+$/.test(k)&&Number.isSafeInteger(v)&&v>0));
    }
    unresolved+=slot.inventory.unresolved;packs+=4;
    if(slot.summaryMatch)profiles++;
    const m=A.model(index,slot,{});
    if(m.precise){assert.ok(slot.xyz&&m.pos&&A.project(db,slot.map,slot.xyz));ncoord++}
    else if(m.rested){assert.deepEqual(m.pos,m.rested[3]);atRest++}
    else{
      assert.equal(m.pos,null);assert.equal(m.rise(0),null);
      if(m.nearArea)areaOnly++;else noPoint++;
    }
    checkRecommendations(m);
    geo+=Object.keys(slot.geometry).length;ok++;
    assert.equal(slot.flags[76100],!!slot.flags[76100]);
   }
   if(files===1){
    for(const idx of [0,0x19003a0+20]){
     let data=ab.slice(0);new Uint8Array(data)[idx]^=1;
     assert.throws(()=>reader.parse(data,db));
    }
    assert.throws(()=>reader.parse(ab.slice(0,-2),db));
    let data=ab.slice(0);new Uint8Array(data)[768+slots[0].slot*0x280010+115]^=1;
    if(slots.length===1)assert.throws(()=>reader.parse(data,db));else assert.equal(reader.parse(data,db).issues.length,1);
   }
  }catch(e){errors++;console.error('file #'+files,e.message.slice(0,145))}
  assert.equal(fs.statSync(filename).mtimeMs,stat.mtimeMs);
 }
}
console.log('read-only validation',{files,ok,profiles,ncoord,areaOnly,atRest,noPoint,packs,unresolved,geometryRead:geo>0,other,errors,modeChecks,sideChecks});
assert.equal(ncoord+atRest+areaOnly+noPoint,ok);
assert.ok(files>0&&ok>0&&!errors&&modeChecks===4*ok);
