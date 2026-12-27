'use strict';
// Synthetic WebView messages, localhost files only. No saves and no game.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const book=require('../../data/book.json'),N=book.nodes;
async function boot(viewport={width:1440,height:810},dpr=1,probe=false){
 const b=await chromium.launch({channel:'msedge',headless:true,args:['--disable-background-networking','--no-first-run']});
 const p=await b.newPage({viewport,deviceScaleFactor:dpr,locale:'zh-CN'}),issues=[];
 p.on('pageerror',e=>{issues.push(e.message);console.log('PAGE',e.stack?.slice(0,275))});
 p.on('request',r=>{if(/^https?:/.test(r.url()))issues.push('network')});
 p.on('requestfailed',r=>{if(r.resourceType()!=='image')issues.push('failed '+r.url().split('/').at(-1).slice(-70))});
 p.setDefaultTimeout(4900);
 await p.addInitScript(()=>{
   let sink,clock=50;
   const log=[],post=data=>sink({data});
   if(!window.chrome)Object.defineProperty(window,'chrome',{value:{}});
   Object.defineProperty(window.chrome,'webview',{value:{addEventListener:(n,f)=>{if(n==='message')sink=f},postMessage:m=>log.push(m)}});
   window.test={post,log,frame:(buttons=0,other={},delay=45)=>post({type:'pad',device:'xbox',buttons,lx:0,ly:0,rx:0,ry:0,lt:0,rt:0,t:clock+=delay,...other})};
 });
 let url=path.resolve('data/game-panel.html');
 if(probe){
   // Instrument a disposable copy only. The installed document stays sealed.
   const fs=require('node:fs');
   const measurement=fs.readFileSync(url,'utf8').replace('gamePanel=createGamePanel();','gamePanel=createGamePanel();window.qa={N,data,A,Pad,JourneyMap,readTrack,ref,sanitize,get atlas(){return atlas},model:()=>model,profile:()=>prefs,tracking:tracked,filtered:()=>filter,wireTarget,inspect,redraw,nextPlan,pointGroups,otherFields,eligibleField,viewOnly:gamePanel.viewOnly,all:()=>{filter.source="all";filter.states="any";redraw()}};');
   url=path.resolve('work','qa-game-'+process.pid+'-'+Date.now()+'.html');
   fs.writeFileSync(url,measurement,{flag:'wx'});
   b.once('disconnected',()=>fs.unlinkSync(url));
 }
 const reload=async()=>{
   await p.goto(pathToFileURL(url).href);
   await p.waitForFunction(()=>test.log.some(e=>e.type==='ready'));
   await p.evaluate(()=>{test.post({type:'mode',game:true,testing:true});test.post({type:'signal',ready:true,connected:true,target:'',status:'离线演示'})});
 };
 const live=(xyz=N[19].xyz,flags={76101:true},map=N[19].block,slot=8)=>p.evaluate(v=>test.post(v),{type:'live',slot,level:12,cycle:0,xyz,map,flags,geometry:{}});
 const show=(dev='xbox')=>p.evaluate(device=>{test.post({type:'hotkey',action:'show',pad:true,device});test.frame(0,{device})},dev);
 const pad=async(bits,dev='xbox')=>{await p.evaluate(([b,device])=>{test.frame(b,{device});test.frame(0,{device})},[bits,dev]);await p.waitForTimeout(42)};
 const action=async k=>p.locator('[data-action="gp"][data-key="'+k+'"]').first().click();
 const shot=async name=>{await p.waitForTimeout(430);await p.screenshot({path:'work/game-'+name+'.png'});console.log('screen',name,await p.evaluate(()=>[document.body.dataset.screen,document.querySelector('h1')?.textContent||'',document.activeElement?.dataset.key,document.querySelectorAll('#railBody .gp-row').length].join(' ')))};
 const log=()=>p.evaluate(()=>test.log);
 const scene=()=>p.evaluate(()=>document.body.dataset.screen);
 return {p,b,issues,reload,live,show,pad,shot,action,log,scene};
}
async function testView(){
 const {p,b,issues,reload,live,show,pad,shot,log,scene}=await boot();
 try{
   await reload();await live();await show();await shot('home');
   assert.equal(await p.evaluate(()=>document.documentElement.dataset.theme),'night');
   assert.ok(await p.locator('#journeyFoot .binding').first().evaluate(el=>parseInt(getComputedStyle(el).color.match(/\d+/)[0])>195));
   await pad(512);await shot('people');await pad(512);await shot('loot');
   await pad(16);await shot('more');await pad(8192);
   await pad(32768);await shot('map');await pad(8192);
   await show('ps');await shot('sony');await pad(16384,'ps');await shot('detail');
   await pad(8192,'ps');await pad(4096,'ps');console.log((await log()).filter(m=>['target','return'].includes(m.type)).map(m=>m.type+' '+(m.id||'')));
   assert.deepEqual(issues,[]);
   console.log('PASS in-game vista');
 }finally{await b.close()}
}
module.exports={boot};
if(require.main===module)testView().catch(e=>{console.error(e.stack?.slice(0,600));process.exitCode=1});
