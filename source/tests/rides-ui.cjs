'use strict';
const path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright'),{pathToFileURL}=require('node:url');
const d=require('../../data/book.json'),doors=require('../../data/entrances.json').rows;
(async()=>{
 const b=await chromium.launch({channel:'msedge',headless:true,args:['--disable-background-networking','--no-first-run']});
 const p=await b.newPage({viewport:{width:1420,height:900},locale:'zh-CN'});
 const problems=[];
 p.on('pageerror',e=>problems.push(e.message.slice(0,130)));
 p.on('request',r=>{if(/^https?:/.test(r.url()))problems.push(r.resourceType())});
 const click=(act,key,root='#dialog')=>p.locator(root+' [data-action="'+act+'"]'+(key==null?'':'[data-key="'+key+'"]')).first().click({timeout:2800});
 const text=s=>p.locator(s).innerText();
 const picture=async name=>{await p.waitForTimeout(175);await p.screenshot({path:'work/'+name+'.png',style:'#toast{display:none!important}'})};
 const load=async()=>{
   await p.goto(pathToFileURL(path.resolve('../艾尔登法环·赐福行旅.html')).href);
   await p.waitForSelector('html[data-loaded=true]',{timeout:6500});
 };
 const find=async q=>{await p.locator('#query').fill(q);await click('inspect',5475,'#railBody')};
 const inspect=async()=>{await find('螺旋树圣印记');await click('access',5475,'#detail')};
 const check=async()=>assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('#dialog,#dialog article>*,#detail:not([hidden])')].filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+4).map(el=>el.id||el.className)),[]);
 const lock='5475|spring-bear-1',low='5475|spring-bear-2',high='5475|spring-bear-3';
 try{
   await load();
   await inspect();await check();
   const words=await text('#dialog');assert.match(words,/封印待确认/);assert.match(words,/3 段骑乘路线/);
   assert.match(words,/骑上托雷特/);assert.match(words,/岩台气流/);
   await picture('bear-ride');
   await click('via-path',lock);await check();
   assert.match(await text('#dialog'),/解封提示/);
   await click('sill',low);await check();assert.match(await text('#dialog'),/气流/);
   await picture('bear-low');
   await p.keyboard.press('Escape');await inspect();
   await click('landing-view',high);await check();assert.match(await text('#dialog'),/骑马起跳之后/);
   await picture('bear-high');await p.keyboard.press('Escape');await inspect();
   await click('via-start',lock);assert.match(await text('#guidebar'),/石堆/);
   for(const re of [/谷底气流/,/岩台气流/,/螺旋树圣印记/]){
       await click('via-end',null,'#guidebar');assert.match(await text('#guidebar'),re);await check();
   }
   await click('cancel',null,'#guidebar');
   await p.setViewportSize({width:390,height:844});await inspect();await check();
   await p.keyboard.press('Escape');
   await p.setViewportSize({width:1366,height:786});
   await p.addInitScript(()=>{
      let send,t=100;
      const log=[];
      if(!window.chrome)Object.defineProperty(window,'chrome',{value:{}});
      Object.defineProperty(window.chrome,'webview',{value:{addEventListener:(k,f)=>{if(k==='message')send=f},postMessage:o=>log.push(o)}});
      window.mock={post:data=>send({data}),log,pad:(buttons=0)=>send({data:{type:'pad',device:'ps',buttons,lx:0,ly:0,rx:0,ry:0,rt:0,lt:0,t:t+=45}})};
   });
   await p.reload();await p.waitForFunction(()=>mock?.log?.some(q=>q.type==='ready'));
   await p.evaluate(()=>{
       mock.post({type:'mode',testing:true,game:true});
       mock.post({type:'signal',ready:true,connected:true,status:'模拟',target:''});
   });
   const [stone,wind,upper]=doors.filter(k=>k.climb==='bear');
   const feed=(map,xyz,open)=>p.evaluate(row=>mock.post(row),{type:'live',slot:9,cycle:0,level:12,map,xyz,flags:{2046460500:!!open},geometry:{}});
   const aim=()=>p.evaluate(()=>mock.log.filter(m=>m.type==='target').at(-1)?.id);
   await feed(d.nodes[5279].block,d.nodes[5279].xyz,false);
   await find('螺旋树圣印记');await click('follow',null,'#detail');
   assert.equal(await aim(),'atlas.entry.'+stone.id);
   await feed(stone.map,stone.xyz,false);assert.equal(await aim(),'atlas.entry.'+stone.id);
   await feed(stone.map,stone.xyz,true);assert.equal(await aim(),'atlas.entry.'+wind.id);
   for(const [k,to] of [[wind,'atlas.entry.'+upper.id],[upper,d.nodes[5475].id]]){
       await feed(k.map,k.xyz,true);assert.equal(await aim(),'atlas.entry.'+k.id);
       await feed(k.dest,k.arrival,true);assert.equal(await aim(),'atlas.entry.'+k.id);
       await feed(k.dest,k.arrival,true);assert.equal(await aim(),to);
   }
   await feed(d.nodes[5279].block,d.nodes[5279].xyz,true);
   await click('cancel',null,'#guidebar');await find('螺旋树圣印记');await click('follow',null,'#detail');
   assert.equal(await aim(),'atlas.entry.'+wind.id);
   await p.evaluate(()=>{mock.pad();for(let i=0;i<21;i++)mock.pad(16384);mock.pad()});
   assert.equal(await aim(),'atlas.entry.'+upper.id);
   await p.evaluate(()=>{mock.pad();for(let i=0;i<21;i++)mock.pad(16384);mock.pad()});
   assert.equal(await aim(),d.nodes[5475].id);
   assert.deepEqual(problems,[]);
   console.log('PASS separate jump guide, ground previews, stable two-snapshot landing, PS hold to advance, closed and opened seals, mobile');
 }catch(e){
   console.error(e.message.slice(0,345),e.stack.match(/rides-ui.cjs:\d+/g),problems);
   await picture('rides-failure');process.exitCode=1;
 }finally{await b.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1});
