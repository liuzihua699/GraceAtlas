// Offline gamepad integration. Standalone Chromium with a synthetic WebView bridge.
// Neither a real game process nor a real controller is accessed in this test.
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url'),path=require('node:path');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--disable-background-networking','--no-first-run']});
 const page=await browser.newPage({viewport:{width:1366,height:768},locale:'zh-CN'});
 const faults=[];
 page.on('pageerror',e=>{faults.push(e.message);console.log('error',e.message,e.stack?.slice(0,380))});
 page.on('console',v=>{if(v.type()==='error')faults.push(v.text().slice(0,240))});
 try{
  await page.addInitScript(()=>{
    let send,log=[];
    if(!window.chrome)Object.defineProperty(window,'chrome',{value:{}});
    Object.defineProperty(window.chrome,'webview',{value:{addEventListener:(key,cb)=>{if(key==='message')send=cb},postMessage:o=>log.push(o)}});
    let t=100;
    window.mock={post:data=>send({data}),log,
     pad:(buttons=0,delta=35,input={})=>send({data:{type:'pad',device:'xbox',buttons,lx:0,ly:0,rx:0,ry:0,rt:0,lt:0,t:t+=delta,...input}})};
  });
  await page.goto(pathToFileURL(path.resolve('../艾尔登法环·赐福行旅.html')).toString());
  await page.waitForFunction(()=>window.mock?.log?.some(m=>m.type==='ready'),null,{timeout:4000});
  await page.evaluate(()=>{
    const v=window.mock;
    v.post({type:'mode',testing:true,game:true});v.post({type:'signal',ready:true,connected:true,status:'离线模拟',target:''});
    v.live={type:'live',slot:8,cycle:0,level:23,map:'m60_10_09_02',xyz:[141.61,110.65,-17.79],flags:{},geometry:{}};v.post(v.live);
    v.post({type:'hotkey',action:'show',pad:true,device:'xbox'});v.pad();
  });
  const focus=()=>page.evaluate(()=>document.activeElement.dataset.action+'|'+(document.activeElement.dataset.key||document.activeElement.id||''));
  const attr=sel=>page.evaluate(sel=>document.querySelector(sel)?.textContent,sel);
  const aim=()=>page.evaluate(()=>mock.log.filter(m=>m.type==='target').at(-1)?.id);
  const step=async (n,more={})=>{await page.evaluate(([n,more])=>mock.pad(n,36,more),[n,more]);await page.waitForTimeout(15)};
  const tap=async (n,more={})=>{await step(n,more);await step(0,more)};
  const a=4096,b=8192,x=16384,y=32768,menu=16,view=32,up=1,down=2,left=4,right=8,lb=256,rb=512,l3=64,r3=128;
  const picture=async name=>{await page.waitForTimeout(150);await page.screenshot({path:'work/'+name+'.png',style:'#toast{display:none!important}'})};
  const run=async (...seq)=>{for(const n of seq)await tap(n)};
  const pressed=async (button,n)=>{for(let j=0;j<n;j++)await step(button)};
  assert.equal(await focus(),'follow-plan|');
  assert.ok(await page.evaluate(()=>mock.log.some(m=>m.type==='suggestion'&&m.advice)));
  assert.ok(await page.evaluate(()=>{
    const nav=document.querySelector('.header nav button.active'),layer=document.querySelector('.header nav button:not(.active)');
    const bright=e=>Number(getComputedStyle(e).color.match(/\d+/g)[0])>=135;
    return document.documentElement.dataset.theme==='night'&&bright(nav)&&bright(layer);
  }),'dark panel colours apply on the first frame');
  await picture('pad-panel');
  await tap(a);
  assert.ok(await aim());
  assert.equal(await page.locator('#detail').isVisible(),true);
  const first=await aim(),focusBefore=await focus();
  await page.evaluate(()=>mock.post({...mock.live,xyz:[15,6,10]}));
  assert.equal(await focus(),focusBefore,'preserve pad focus across a live sample');
  await pressed(x,8);assert.ok(await page.locator('#padHold').isVisible());await step(0);assert.equal(await aim(),first);
  await pressed(x,23);await step(0);assert.notEqual(await aim(),first,'hold skip did not advance');
  await tap(menu);assert.ok(await page.locator('#quickGrid').isVisible());await picture('pad-quick');
  let n=0;
  while(await focus()!=='pad-quick|undo'&&n++<6)await tap(down);
  if(await focus()!=='pad-quick|undo')await run(up,right,right);
  if(await focus()!=='pad-quick|undo'){
    await tap(menu);await tap(menu);await run(down,down,right);
  }
  assert.equal(await focus(),'pad-quick|undo');
  await tap(a);assert.equal(await aim(),first);await tap(b);
  console.log('PASS suggested next, A, focus persistence, hold cancellation, hold skip, undo');
  await tap(r3);assert.equal(await focus(),'pad-key|a');
  await run(down,right,a,up,right,a);
  assert.equal(await page.locator('#padText b').innerText(),'HC');
  await picture('pad-search');
  await tap(y);assert.ok((await focus()).startsWith('inspect|'));
  assert.match(await page.evaluate(()=>document.activeElement.innerText),/壶村/);
  await tap(x);assert.equal(await aim(),'native.grace.76245');
  await picture('pad-target');
  await run(b,b,y);
  await page.waitForTimeout(130);
  assert.ok(await page.locator('#padTarget').isVisible());
  assert.match(await attr('#padTarget'),/壶村/);
  await picture('pad-map');
  await tap(a);assert.ok(await page.locator('#detail').isVisible());
  await tap(b);
  await run(rb,rb);assert.match(await attr('#layers .active'),/幽影/);
  await run(lb,lb);assert.match(await attr('#layers .active'),/交界/);
  await step(0,{rt:1,lx:1,ry:.5});await step(0);await run(r3,up,right,l3);
  await tap(x);assert.ok(await page.locator('#filters').isVisible());assert.equal(await focus(),'undefined|statusSel');
  await run(a,down,a);
  assert.equal(await page.locator('#statusSel').inputValue(),'any');
  await run(down);assert.equal(await focus(),'undefined|sourceSel');
  await run(a,down,down,a);assert.equal(await page.locator('#sourceSel').inputValue(),'gather');
  await picture('pad-gather');
  assert.match(await attr('#filters [data-action=list]'),/16488/);
  await run(a,up,up,a);assert.equal(await page.locator('#sourceSel').inputValue(),'guide');
  await run(up,right,a);assert.ok(await page.locator('#padChoice').isVisible());await run(b,b,b);
  console.log('PASS pad keyboard HC -> jar village, marker, layers, sticks, trigger and picker');
  await tap(rb);assert.match(await attr('#tabs .active'),/旅程/);
  await tap(rb);assert.match(await attr('#tabs .active'),/支线/);await tap(rb);assert.match(await attr('#tabs .active'),/视频/);
  await tap(rb);assert.match(await attr('#tabs .active'),/进度/);await tap(rb);assert.match(await attr('#tabs .active'),/行旅地图/);
  // Search and replace one pinned resource using only XInput reports.
  await tap(r3);
  const letters='abcdefghijklmnopqrstuvwxyz0123456789';
  const typePad=async word=>{
    for(const c of word){
      if(c===' '){await tap(lb);continue}
      const from=letters.indexOf((await focus()).split('|')[1]),to=letters.indexOf(c);
      assert.ok(from>=0&&to>=0);
      const dx=to%6-from%6,dy=Math.floor(to/6)-Math.floor(from/6);
      for(let i=0;i<Math.abs(dx);i++)await tap(dx>0?right:left);
      for(let i=0;i<Math.abs(dy);i++)await tap(dy>0?down:up);
      assert.equal(await focus(),'pad-key|'+c);
      await tap(a);
    }
  };
  for(let n=0;n<5&&(await attr('#padText b'))!=='输入拼音';n++)await tap(x);
  await typePad('mdzh ccdxmd');await picture('pad-material');
  assert.equal(await attr('#padText b'),'MDZH · CCDXMD');
  for(const label of ['入口楼梯','尖刺机关上层壁龛','地板下方积水层'])assert.ok((await attr('#padResults')).includes(label));
  assert.ok(await page.evaluate(()=>document.querySelector('#padResults').getBoundingClientRect().bottom<=document.querySelector('#dialog').getBoundingClientRect().bottom+1));
  await tap(y);assert.match(await focus(),/^inspect\|/);
  assert.match(await page.evaluate(()=>document.activeElement.innerText),/墓地紫花/);
  await tap(a);assert.match(await attr('#padBar'),/换点/);
  await tap(x);assert.match(await attr('#dialog'),/换一处采集 · 墓地紫花/);
  await picture('pad-swap');
  assert.ok((await focus()).startsWith('item-field-go|'));
  const replacement=(await focus()).split('|').at(-1);
  const expected=require('../../data/collection.json').fields[Number(replacement)-5630][0];
  await tap(a);
  assert.equal(await page.locator('#detail [data-action=star]').getAttribute('data-key'),replacement);
  const newTarget='atlas.'+expected.replaceAll(':','.');
  const firstTarget=await aim();
  if(firstTarget!==newTarget){
    assert.equal(firstTarget,'atlas.entry.e2');
    assert.match(await attr('#guidebar'),/风暴根脚地下墓地/);
    const grace=require('../../data/book.json').nodes[131];
    await page.evaluate(s=>mock.post({...mock.live,map:s.block,xyz:s.xyz}),grace);
    await page.waitForFunction(id=>mock.log.filter(x=>x.type==='target').at(-1)?.id===id,newTarget,{timeout:2000});
  }
  assert.equal(await aim(),newTarget);
  await tap(menu);assert.match(await attr('#quickGrid'),/同种材料换点/);
  await run(b,b);
  console.log('PASS gamepad combined initials, LB space, X material selection, switch and fast menu');
  await tap(menu,{device:'ps'});
  assert.match(await attr('#padBar'),/触摸板/);
  assert.equal(await page.evaluate(()=>document.body.classList.contains('ps-pad')),true);
  await tap(b,{device:'ps'});await tap(view,{device:'ps'});
  assert.ok(await page.evaluate(()=>mock.log.some(m=>m.type==='return'&&m.pad)));
  assert.deepEqual(faults,[]);
  console.log('PASS five tabs, PS labels, return command, no JS errors');
 }catch(e){
  console.error('focused',await page.evaluate(()=>[document.activeElement.outerHTML.slice(0,160),document.querySelector('#padBar').innerText]));
  await page.screenshot({path:'work/pad-fail.png'});throw e;
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
