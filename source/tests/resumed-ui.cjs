// Synthetic positions only. No reads of the user's save directory.
'use strict';
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const inject=()=>{
 window.proof={
  start(i,mode){
    const r=cachedPaths.read(i);
    const ds=AtlasWalk.lengths(r.points);
    const ladder=r.actions.find(a=>a[2]==='ladder');
    const checks=r.points.slice(1).map((p,k)=>[k,ds[k+1]-ds[k]]).sort((a,b)=>b[1]-a[1]);
    let xyz,at,error=0;
    for(const [k,size]of checks){
      const m=mode==='ladder'?ds[ladder[0]]:ds[k]+size*.374;
      const cur=AtlasElevation.cursor(r.points,ds,m).current;
      const here=AtlasWalk.nearby(r.points,ds,cur);
      if(!here||Math.abs(m-here.at)>.05)continue;
      error=Math.min(...ds.map(d=>Math.abs(m-d)));
      if(mode!=='ladder'&&error<1)continue;
      xyz=cur;at=here.at;break;
    }
    if(!xyz)throw Error('No unambiguous synthetic coordinate');
    const s={name:'离线示例',sid:'demonstration',slot:0,cycle:0,source:'file',flags:{},map:r.map,level:15,xyz};
    switchProfile(s,false);inspect(i,true);
    return {at,error,ready:!!onPath(i),matches:tracked()===i&&!model.passed(i),hint:atlas.path.cue?.now};
  },
  away(){
    switchProfile({...sample,xyz:sample.xyz.map((v,k)=>v+(k===1?460:0))},false);
    return [!!atlas.path?.cue,!!atlas.path?.progress,!!document.querySelector('[data-action=walk-from-here]')];
  },
  stats(){
    let prose=0,original=0;
    const landmarks=[];
    for(const n of N){
      if(n.extra||!n.body.includes('检查发光的尸体和宝箱'))continue;
      const q=pickupDirections(n.i,n.body);
      if(q!==n.body){
        if(/undefined|NaN|Infinity|赐福赐福/.test(q))throw Error('Malformed instruction '+n.i+' '+q);
        if(!q.includes('赐福出发'))throw Error('Unknown origin '+n.i);
        ++prose;if([722,1558,1689,1838].includes(n.i))landmarks.push(q);
      }else ++original;
    }
    return {prose,original,landmarks};
  }
 };
};
(async()=>{
 const copy='work/atlas-resume.html';
 const html=fs.readFileSync('../艾尔登法环·赐福行旅.html','utf8').replaceAll("'GraceAtlas/tiles/","'../../GraceAtlas/tiles/").replaceAll("'QuestTracker/QuestTracker/","'../../QuestTracker/QuestTracker/").replace('initPage();','initPage();('+inject.toString()+')();');
 fs.writeFileSync(copy,html);
 const b=await chromium.launch({channel:'msedge',headless:true,args:['--disable-background-networking','--no-first-run']});
 const p=await b.newPage({viewport:{width:1440,height:900},locale:'zh-CN'});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message.slice(0,190)));
 p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('network')});
 const button=s=>p.locator('[data-action="'+s+'"]').first();
 const click=s=>button(s).click({timeout:2300});
 const shot=async n=>{await p.waitForTimeout(225);await p.screenshot({path:'work/'+n+'.png',style:'#toast{display:none!important}'})};
 try{
  await p.goto(pathToFileURL(path.resolve(copy)).toString());
  await p.waitForFunction(()=>!!window.proof&&document.documentElement.dataset.loaded==='true',null,{timeout:9500});
  const {prose,original,landmarks}=await p.evaluate(()=>window.proof.stats());
  const candidates=require('../../data/book.json').nodes.filter(n=>n.body?.includes('检查发光的尸体和宝箱')).length;
  assert.equal(prose+original,candidates,'the loaded guide must match the current generation');
  assert.ok(prose>=Math.min(960,Math.floor(candidates*.8))&&original<=200,'too many generic clues remain');
  assert.ok(landmarks.length>=2);
  console.log('PASS',prose,'contextual pickup directions,',original,'specific clues retained or route unavailable',landmarks.slice(0,2));
  const info=await p.evaluate(()=>window.proof.start(722,'span'));
  assert.ok(info.ready&&info.matches&&info.error>1);
  await shot('save-junction');
  await click('walk-from-here');
  const seek=p.locator('#seek');
  assert.ok(Math.abs((+await seek.inputValue())*.01-info.at)<.009);
  await shot('save-resume');
  await seek.fill('0');await click('leg-here');
  assert.ok(Math.abs((+await seek.inputValue())*.01-info.at)<.009);
  await p.keyboard.press('Escape');
  assert.deepEqual(await p.evaluate(()=>window.proof.away()),[false,false,false]);
  await shot('route-intro');
  for(const width of [1440,950,390]){
     await p.setViewportSize({width,height:850});
     const hint=await p.evaluate(()=>window.proof.start(1558,'ladder'));
     assert.ok(hint.ready&&hint.matches);assert.match(hint.hint,/爬梯|沿梯/);
     if(width===1440)await shot('save-ladder');
     assert.ok(await button('walk-from-here').isVisible());
     assert.ok(await p.evaluate(()=>{const d=document.getElementById('detail');return d.scrollWidth<=d.clientWidth+2}));
     await click('walk-from-here');
     assert.ok(Math.abs((+await seek.inputValue())*.01-hint.at)<.009);
     await p.keyboard.press('Escape');
  }
  assert.deepEqual(errors,[]);
  console.log('PASS exact save distance',info.at.toFixed(3),'m, previous snap error',info.error.toFixed(2),'m, floor mismatch, ladder cue and mobile');
 }catch(e){
  console.error(e.message.slice(0,360),errors,e.stack.match(/resumed-ui.cjs:\d+/g));await shot('resume-failure');process.exitCode=1;
 }finally{await b.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1});
