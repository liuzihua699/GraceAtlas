// Local map, manual progress only. Verify preparation links across reload.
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
   await p.locator('#query').fill('砌石槌');await click('inspect',527,'#railBody');
   await click('passage',527,'#detail');await check();
   assert.match(await text('#dialog'),/生锈钥匙/);
   assert.match(await text('#dialog'),/梯间铁门/);
   await picture('passage-hammer');
   await click('after-view',527,'#dialog');await check();
   assert.match(await text('#dialog'),/通路开启后/);
   await picture('passage-preview');
   await click('passage',527,'#dialog');
   await click('passage-start',527,'#dialog');
   assert.match(await text(guidance),/生锈钥匙/);
   await p.reload();await loaded();
   assert.match(await text(guidance),/生锈钥匙/);
   await click('inspect',null,'#railBody');await click('mark',521,'#detail');
   assert.match(await text(guidance),/梯间铁门/);
   await click('skip-track',null,guidance);
   assert.match(await text('#detail'),/砌石槌/);
   await click('passage',527,'#detail');
   assert.match(await text('#dialog'),/恢复此步/);
   await click('passage-start',527,'#dialog');
   assert.match(await text(guidance),/梯间铁门/);
   await click('mark',5586,'#detail');assert.match(await text(guidance),/砌石槌/);
   await click('passage',527,'#detail');assert.match(await text('#dialog'),/前往最终目标/);
   await p.keyboard.press('Escape');await click('cancel',null,guidance);
   console.log('PASS key -> door -> hammer, reload, pause after skip, explicit restore and resume');
   await target('龙人士兵',1457);await check();
   assert.match(await text('#dialog'),/倒塌石柱顶/);
   await picture('pillar-entry');
   assert.equal(await a('landing-view','1457|warp-pillar','#dialog').count(),1);
   {
      await click('landing-view','1457|warp-pillar','#dialog');
      assert.match(await text('#dialog'),/换层以后/);
      await picture('pillar-landing');
      await p.keyboard.press('Escape');
      await click('access',1457,'#detail');
   }
   await click('via-start','1457|warp-pillar','#dialog');
   assert.match(await text(guidance),/倒塌石柱顶/);
   await p.reload();await loaded();assert.match(await text(guidance),/倒塌石柱顶/);
   await click('via-end',null,guidance);
   assert.match(await text(guidance),/龙人士兵/);
   await click('cancel',null,guidance);
   console.log('PASS same-map warp, separate high shelf walk, manual switch and reload');
   await target('拉达冈的红狼',1170);await check();
   assert.match(await text('#dialog'),/先去|入口准备/);await picture('academy-gate');
   await click('via-prepare','1170|academy|979','#dialog');
   assert.match(await text(guidance),/学院辉石钥匙/);assert.match(await text('#detail'),/返回入口准备/);
   await p.reload();await loaded();assert.match(await text(guidance),/学院辉石钥匙/);
   await click('return-route',null,'#railBody');assert.match(await text('#dialog'),/拉达冈的红狼/);
   await click('via-prepare','1170|academy|979','#dialog');await click('mark',979,'#detail');
   await click('return-route',null,'#railBody');assert.match(await a('via-prepare','1170|academy|979','#dialog').innerText(),/已确认/);
   await click('via-start','1170|academy','#dialog');assert.match(await text(guidance),/学院正门口/);
   await click('via-end',null,guidance);assert.match(await text(guidance),/拉达冈的红狼/);
   await click('cancel',null,guidance);
   await p.locator('#query').fill('满月女王蕾娜菈');await click('inspect',1214,'#railBody');
   await click('fight',1214,'#detail');await check();
   assert.match(await text('#dialog'),/金光/);assert.match(await text('#dialog'),/讨论室/);
   await click('access-fog',1214,'#dialog');await check();
   assert.match(await text('#dialog'),/战前入口/);assert.match(await text('#dialog'),/通路准备/);
   await picture('library-gate');
   await click('via-path','1214|fog-14000800','#dialog');
   assert.match(await text('#dialog'),/战前入口/);await picture('library-path');
   await p.keyboard.press('Escape');await click('access-fog',1214,'#detail');
   await click('via-start','1214|fog-14000800','#dialog');
   assert.match(await text(guidance),/战前入口/);
   await click('via-end',null,guidance);assert.match(await text(guidance),/满月女王蕾娜菈/);
   await click('cancel',null,guidance);
   await p.locator('#query').fill('近林洞窟法姆');await click('inspect',152,'#railBody');
   await click('fight',152,'#detail');await check();await picture('battle-note');
   await click('fight-stats',152,'#dialog');await check();await picture('battle-values');
   assert.match(await text('#dialog'),/−20%/);assert.match(await text('#dialog'),/免疫/);
   assert.equal(await p.locator('.battle-value').count(),14);
   for(const width of [1010,690,390,320]){await p.setViewportSize({width,height:740});await check()}
   await p.setViewportSize({width:1440,height:900});await p.keyboard.press('Escape');
   console.log('PASS academy door preview and enemy notes in desktop and narrow views');
   await target('安瑟尔河主流赐福',2179);await check();
   assert.match(await text('#dialog'),/魔力对蝎/);await picture('renna-gate');
   await click('via-prepare','2179|mainriver|2155','#dialog');assert.ok(await a('resume-route',2155,'#detail').isVisible());
   await click('return-route',null,'#detail');await click('via-prepare','2179|mainriver|1973','#dialog');
   await click('skip',1973,'#detail');await click('return-route',null,guidance);
   assert.match(await a('via-prepare','2179|mainriver|1973','#dialog').innerText(),/已跳过/);
   for(const width of [1024,730,390,320]){await p.setViewportSize({width,height:760});await check()}
   assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
   console.log('PASS entry preparation, route return after reload, risk stop and skipped prerequisite, narrow layouts');
 }catch(e){
   console.error(e.message.slice(0,500),e.stack.match(/preparation.cjs:\d+/g),errors);
   await picture('prep-failure');process.exitCode=1;
 }finally{await b.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1});
