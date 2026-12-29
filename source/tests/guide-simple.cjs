'use strict';
// Real standalone HTML in a clean profile. No game, window or user save.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
async function openGuide(viewport={width:1440,height:900},dpr=1,init=null,probe=null){
 const b=await chromium.launch({channel:'msedge',headless:true,args:['--disable-background-networking','--no-first-run']});
 try{
  const p=await b.newPage({viewport,locale:'zh-CN',deviceScaleFactor:dpr}),errors=[];
  p.setDefaultTimeout(5200);
  p.on('pageerror',e=>{errors.push(e.message);console.error('PAGE',e.stack?.slice(0,290))});
  p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('network')});
  if(probe)await p.addInitScript(require('./observe-tiles.cjs'));
  if(init)await p.addInitScript(init);
  let file=path.resolve('../艾尔登法环·赐福行旅.html');
  if(probe){
    // Instrument a unique private work copy. The public page has no probe API.
    const fs=require('node:fs');
    const text=fs.readFileSync(file,'utf8').replaceAll("'GraceAtlas/tiles/","'../../GraceAtlas/tiles/")
      .replaceAll("'QuestTracker/QuestTracker/","'../../QuestTracker/QuestTracker/")
      .replace('\ninitPage();\n',()=>'\ninitPage();\n('+probe.toString()+')();\n');
    file=path.resolve('work','qa-guide-'+process.pid+'-'+Date.now()+'.html');
    fs.writeFileSync(file,text,{flag:'wx'});
    b.once('disconnected',()=>fs.unlinkSync(file));
  }
  const url=pathToFileURL(file).href;
  const loaded=async()=>p.waitForSelector('html[data-loaded=true]',{state:'attached'});
  await p.goto(url);await loaded();
  const act=(a,key,root='')=>p.locator(root+' [data-action="'+a+'"]'+(key==null?'':'[data-key="'+key+'"]')+':visible').first().click();
  const nav=k=>act('nav',k,'#tabs');
  const view=()=>p.evaluate(()=>document.body.dataset.view);
  const shot=async name=>{
    await p.waitForTimeout(410);
    await p.screenshot({path:'work/guide-'+name+'.png'});
  };
  return {b,p,errors,act,nav,view,shot,loaded};
 }catch(e){await b.close();throw e}
}
async function main(){
 const {b,p,errors,act,nav,view,shot,loaded}=await openGuide();
 try{
  const heading=()=>p.locator('#railBody h1').first().innerText();
  assert.equal(await view(),'map');
  assert.equal(await p.locator('#tabs button').count(),5);
  assert.equal(await p.locator('.hero:visible,.linkrow:visible,#guidebar:visible,#filtersBtn:visible').count(),0);
  const goal=await heading();
  await shot('home');
  await act('theme');await shot('night');
  await p.reload();await loaded();
  assert.equal(await p.locator('html').getAttribute('data-theme'),'night');
  await act('theme');
  await act('follow-plan');
  assert.equal(await heading(),goal);
  assert.equal(await p.locator('#detail:visible').count(),0);
  await shot('active');
  await act('desk-done');
  assert.notEqual(await heading(),goal);
  await act('undo');assert.equal(await heading(),goal);
  await act('cancel');await act('desk-mode');await act('desk-switch','beginner');
  await shot('beginner');
  for(const key of ['side','loot','more','explore','map']){
   await nav(key);assert.equal(await view(),key);await shot(key);
  }
  await act('connect');await shot('save');await p.keyboard.press('Escape');
  await p.setViewportSize({width:390,height:844});await shot('mobile');
  await nav('side');await shot('mobile-side');
  await nav('map');await act('inspect');await shot('mobile-detail');
  await act('close-side');
  await p.setViewportSize({width:1280,height:720});await shot('small');
  assert.deepEqual(errors,[]);
  console.log('PASS standalone views, palettes, tracking, completion, undo and mobile');
 }finally{await b.close()}
}
module.exports={openGuide};
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1});
