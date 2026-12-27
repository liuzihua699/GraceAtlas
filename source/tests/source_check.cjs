'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const J=require('../web/journey.js');
for(const dir of ['web','game','guide','tests']){
  const base=path.join(__dirname,'..',dir);
  assert.ok(fs.statSync(base).isDirectory(),dir+' source missing');
  const entry={web:'shell.html',guide:'desk',game:'panel'}[dir];
  if(entry){
    for(const name of (dir==='web'?[entry]:[entry+'.js',entry+'.css'])){
      assert.ok(fs.statSync(path.join(base,name)).size>0,'missing page component '+name);
    }
  }
  for(const name of fs.readdirSync(base))if(/\.[cm]?js$/.test(name)){
    const source=fs.readFileSync(path.join(base,name),'utf8');
    new vm.Script(source,{filename:name});
  }
}
const propose=(flags,mode='main')=>{
  const f=Object.fromEntries(flags.map(k=>[k,true]));
  const names=[...new Set(Object.values(J.stages).flatMap(stages=>stages.flatMap(s=>s.path)))];
  names.push(76209,76301); // alternate lift path
  const ref=k=>names.indexOf(k),done=i=>!!f[names[i]];
  const m={ref,prefs:{mark:{}},d:{nodes:[]},f,passed:done,done,state:{},precise:false};
  const job=J.planner(m).forMode(mode);
  return job?{...job,index:names[job.index]}:null;
};
for(const [flags,next] of [
   [[], 'birth.wizened-finger'], [[76101],76100], [[76100],76111],
   [[76100,76111],'story.torrent'],[[4680],71002], [[10000850],71008],
   [[10000800],71190],[[10000800,14000800,11109358,1046367500,1051397900],76209]
])assert.equal(propose(flags).index,next);
assert.equal(propose([1252380800],'dlc').index,71252);
assert.equal(propose([1252380800,12050800],'dlc').index,'npc.leda.cocoon-first-talk');
assert.equal(propose([120]),null);
console.log('PASS JavaScript syntax and 11 synthetic itinerary checks');
