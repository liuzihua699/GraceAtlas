// Browser-only, no save selected or launcher involved.
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright'),{pathToFileURL}=require('node:url');
(async()=>{
 const b=await chromium.launch({channel:'msedge',headless:true,args:['--disable-background-networking','--no-first-run']});
 const p=await b.newPage({viewport:{width:1440,height:900},locale:'zh-CN'});
 const errors=[],requests=[];
 p.on('pageerror',e=>errors.push(e.message.slice(0,140)));
 p.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.resourceType())});
 // A restored session shows the active step on the destination page.
 const guidance=':is(body.quiet #railBody,body:not(.quiet) #guidebar)';
 const a=(name,key,root='')=>p.locator(root+' [data-action="'+name+'"]'+(key==null?'':'[data-key="'+key+'"]')).first();
 const click=(...args)=>a(...args).click({timeout:3050});
 const text=s=>p.locator(s).innerText();
 const picture=async name=>{await p.waitForTimeout(170);await p.screenshot({path:'work/'+name+'.png',style:'#toast{display:none!important}'});};
 const loaded=async()=>p.waitForSelector('html[data-loaded=true]',{timeout:6300});
 const target=async(q,i)=>{await p.locator('#query').fill(q);await click('inspect',i,'#railBody');await click('access',i,'#detail')};
 const check=async()=>{const e=await p.evaluate(()=>[...document.querySelectorAll('#dialog,#dialog article>*,#detail:not([hidden])')].filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+4).map(el=>el.id||el.className));assert.deepEqual(e,[])};
 try{
   await p.goto(pathToFileURL(path.resolve('../艾尔登法环·赐福行旅.html')).toString());await loaded();
   const follow=async(q,i)=>{await p.locator('#query').fill(q);await click('inspect',i,'#railBody');await click('chambers',i,'#detail')};
   await follow('拉动头目门机关',3101);await check();
   let msg=await text('#dialog');assert.match(msg,/传送箱与楼层/);assert.match(msg,/幻影墙后方的箱子/);assert.match(msg,/爬向头目门拉杆/);
   assert.doesNotMatch(msg,/制作笔记壶房/);
   await picture('boxes');
   await click('chamber-preview','3101|home|1','#dialog');await check();
   await p.waitForSelector('#graceLeg');
   assert.equal(await p.locator('#graceLeg').inputValue(),'1');
   await click('grace-hop',2,'#dialog');await check();
   assert.match(await text('#dialog'),/高台.*浅水/);
   await p.locator('#graceLeg').selectOption('4');await check();
   assert.match(await text('#dialog'),/沿梯子|面向梯子/);await picture('boxes-up');
   await p.keyboard.press('Escape');
   await click('chambers',3101,'#detail');await click('chamber-start','3101|home','#dialog');
   assert.match(await text(guidance),/入口墓室的传送箱/);
   await click('via-end',null,'#detail');
   assert.match(await text(guidance),/幻影墙后方的箱子/);
   await p.reload();await loaded();
   assert.match(await text(guidance),/幻影墙后方的箱子/);
   await click('inspect',null,'#railBody');
   if(!await a('via-end',null,'#detail').isVisible())await click('inspect',null,'#railBody');
   for(const pattern of [/从黄金卢恩高台下到水道/,/去低层壶房的箱子/,/爬向头目门拉杆/,/拉动头目门机关/]){
      await click('via-end',null,'#detail');await check();assert.match(await text(guidance),pattern)
   }
   assert.match(await text('#detail'),/最后一段/);assert.ok(!await a('via-end',null,'#detail').isVisible());
   await picture('boxes-lever');
   await click('cancel',null,guidance);
   await follow('调香师的制作笔记',3096);await check();
   assert.match(await text('#dialog'),/通往制作笔记壶房的箱子/);
   assert.doesNotMatch(await text('#dialog'),/爬向头目门拉杆/);
   for(const width of [920,420,320]){
     await p.setViewportSize({width,height:735});await p.waitForTimeout(100);await check();
   }
   console.log('PASS room directions, switching previews, manual advance, exit after reading a restored chain, stair landing, recipes, narrow screens');
   assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
 }catch(e){
    console.error(e.message.slice(0,480),e.stack.match(/room-ui.cjs:\d+/g),errors);
    await picture('rooms-failed');process.exitCode=1;
 }finally{await b.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1});
