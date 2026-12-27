// Rapid navigation stress. Record memory, without copying content or forced GC.
const path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright'),{pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--disable-background-networking','--enable-precise-memory-info','--no-first-run']});
 const p=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN'});
 const errors=[],requests=[],stats=[];
 p.on('pageerror',e=>errors.push(e.message.slice(0,140)));
 p.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.resourceType())});
 p.on('crash',()=>{console.error('page crash');process.exit(3)});
 const v=await p.context().newCDPSession(p);
 const mem=async step=>{
    const now=await p.evaluate(()=>[performance.memory?.usedJSHeapSize/1048576,performance.memory?.totalJSHeapSize/1048576,Math.round(performance.now())]);
    const {documents,nodes}=await v.send('Memory.getDOMCounters');
    stats.push(now);
    console.log('snapshot',step,...now.map(Math.round),documents,nodes);
 };
 const click=(name,key,root='')=>p.locator(root+' [data-action="'+name+'"]'+(key==null?'':'[data-key="'+key+'"]')).first().click({timeout:2400});
 const u=pathToFileURL(path.resolve('../艾尔登法环·赐福行旅.html')).toString();
 try{
   for(let i=0;i<8;i++){
     if(i)await p.reload({timeout:5800});
     else await p.goto(u,{timeout:5800});
     await p.waitForSelector('html[data-loaded=true]',{timeout:4000});
     await p.waitForTimeout(380);await mem('load'+i);
     await p.locator('#query').fill('初始之地赐福');await click('inspect',11,'#railBody');
     await click('landmark-view',11,'#detail');
     assert.match(await p.locator('#dialog').innerText(),/漂流墓地出口/);
     await p.waitForTimeout(250);await mem('preview'+i);
     if(i%2===0)await p.keyboard.press('Escape');
   }
   await p.waitForTimeout(1800);await mem('settled');
   assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
   console.log('PASS 8 consecutive loads and 3D previews, max JS MiB',Math.round(Math.max(...stats.map(s=>s[0]))));
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,260));process.exitCode=1});
