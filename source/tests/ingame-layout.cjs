'use strict';
const assert=require('node:assert/strict'),{boot}=require('./ingame-view.cjs');
const fs=require('node:fs');
const A=4096,B=8192,X=16384,Y=32768,L=256,R=512,START=16,RS=128;
const sizes=[[975,700],[1280,720],[1280,800],[1366,768],[1440,900],[1920,1080],[2560,1080],[1920,1080,2]];
const report=[];
async function run(dpr){
 const set=sizes.filter(row=>(row[2]||1)===dpr);
 const {p,b,issues,reload,live,show,pad,shot,scene}=await boot({width:set[0][0],height:set[0][1]},dpr);
 const inspect=async(tag,expected)=>{
   const m=await p.evaluate(async()=>{
     await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
     const box=k=>document.querySelector(k)?.getBoundingClientRect();
     const vis=k=>{const el=document.querySelector(k);return !!(el&&el.getBoundingClientRect().width>0&&getComputedStyle(el).visibility!=='hidden')};
     const screen=document.body.dataset.screen,modal=vis('#scrim');
     const errors=[];
     const fields=['#journeyTabs','#journeyFoot',...(modal?['#dialog']:['#railBody','#destination','#destination h1','#destination .gp-actions','.gp-row.pointed','.gp-value'])];
     for(const k of fields)if(vis(k)){
       const r=box(k),q=document.querySelector(k);
       if(r.x<-.5||r.right>innerWidth+.5||r.y<-.5||r.bottom>innerHeight+.5)errors.push('out '+k);
       if(q.scrollWidth-q.clientWidth>2)errors.push('wide '+k+' '+(q.scrollWidth-q.clientWidth));
     }
     const foot=box('#journeyFoot'),tabs=box('#journeyTabs'),body=box('#railBody');
     if(screen==='map'&&!modal){
       const cap=box('#padTarget');
       if(!vis('#padTarget')||cap.top<innerHeight*.84||cap.bottom>innerHeight)errors.push('label over map');
       for(const button of document.querySelectorAll('#journeyFoot button')){
         const r=button.getBoundingClientRect();
         if(cap.left<r.right&&cap.right>r.left&&cap.top<r.bottom&&cap.bottom>r.top)errors.push('label over button');
       }
     }
     if(!modal&&vis('#railBody')){
       const focus=box('.pointed')||box('.gp-actions');
       if(focus&&focus.bottom>body.bottom+.8)errors.push('focus below list '+(focus.bottom-body.bottom).toFixed(0));
       if(focus&&focus.top<body.top-.8)errors.push('focus above list');
       if(foot?.width&&foot.top<body.bottom-1)errors.push('foot overlap');
       if(tabs?.width&&tabs.bottom>body.top+1)errors.push('tabs overlap');
       if(['goal','side','loot','controller','options','settings'].includes(screen)){
          const scroll=document.querySelector('#railBody').scrollHeight-document.querySelector('#railBody').clientHeight;
          if(scroll>3)errors.push('scroll '+scroll);
       }
     }
     if(modal&&foot.width&&foot.top<box('#dialog').bottom-5)errors.push('dialog overlaps hints');
     const el=document.activeElement;
     if(!modal&&el.classList.contains('gp-row')&&!el.classList.contains('pointed'))errors.push('focus out of sync');
     if(document.scrollingElement.scrollWidth>innerWidth+2)errors.push('wide page');
     return {screen,errors,body:Math.round(body?.height||0),title:Math.round(box('h1')?.height||0)};
   });
   if(expected&&m.screen!==expected)m.errors.push('expected '+expected);
   if(m.errors.length)console.log('ISSUE',p.viewportSize().width,dpr,tag,m.screen,m.errors.join(','));
   report.push([p.viewportSize().width,p.viewportSize().height,dpr,tag,m]);
 };
 const choose=async k=>{
   const row=p.locator('.gp-row[data-cmd="'+k+'"]');
   assert.ok(await row.count(),'not found '+k);
   const to=Number(await row.getAttribute('data-slot'));
   const at=Number(await p.locator('.gp-row.pointed').getAttribute('data-slot'));
   for(let i=0;i<Math.abs(to-at);i++)await pad(to>at?2:1);
   await pad(A);
 };
 try{
   await reload();await live();
   for(const [width,height] of set){
     await p.setViewportSize({width,height});await show('xbox');
     await inspect('home','goal');
     assert.equal(await p.locator('#journeyTabs .gp-tab').count(),3);
     assert.equal(await p.locator('#destination button').count(),2);
     assert.equal(await p.locator('.header:visible, #guidebar:visible,#padBar:visible').count(),0);
     if(width===1280&&height===800)await shot('handheld');if(width===2560)await shot('ultrawide');
     await pad(R);await inspect('quests','side');
     await pad(R);await inspect('loot','loot');
     await pad(START);await inspect('more','menu');await choose('options');await inspect('prefs','options');
     await choose('controller');await inspect('controller','controller');
     await pad(B);await choose('settings');await inspect('style','settings');
     await pad(B);await choose('overlay');await inspect('display','overlay');
     await pad(8);await show();await inspect('large','goal');
     await pad(R);await inspect('large list','side');
     await pad(START);await choose('options');await choose('overlay');await pad(4);
     await show();await pad(Y);await inspect('map','map');await pad(X);await inspect('filters','filters');
     await pad(B);await pad(B);await pad(RS);await inspect('typing','goal');
     await pad(B);
     console.log('checked',width,height,'x'+dpr);
   }
   assert.deepEqual(issues,[]);
 }finally{await b.close()}
}
(async()=>{
 await run(1);await run(2);
 fs.writeFileSync('work/ingame-layout.json',JSON.stringify(report));
 assert.deepEqual(report.filter(q=>q.at(-1).errors.length).map(q=>q.slice(0,4)).slice(0,4),[]);
 console.log('PASS',report.length,'layout states across',sizes.length,'screens');
})().catch(e=>{console.error(e.stack?.slice(0,500));process.exitCode=1});
