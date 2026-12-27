// Check the first-visit route and paired landmarks.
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
   await p.locator('#query').fill('初始之地赐福');await click('inspect',11,'#railBody');
   await click('follow',11,'#detail');
   assert.match(await text(guidance),/漂流墓地出口/);
   await click('tracked',null,guidance);await click('landmark-view',11,'#detail');await check();
   assert.match(await text('#dialog'),/漂流墓地出口/);
   assert.doesNotMatch(await text('#dialog'),/尚未确认开启此处赐福/);
   await picture('first-grace');
   for(const width of [820,390,320]){await p.setViewportSize({width,height:760});await check()}
   await p.setViewportSize({width:1440,height:900});
   await click('landmark-step',10,'#dialog');assert.match(await text('#detail'),/漂流墓地出口/);
   await p.keyboard.press('Escape');
   if(await a('end-example',null,guidance).isVisible())await click('end-example',null,guidance);
   if(await a('cancel',null,guidance).isVisible())await click('cancel',null,guidance);
   console.log('PASS first outdoor grace from graveyard exit, jump to origin and narrow layouts');
   for(const [key,id,desc]of [['初战接肢贵族',2,'拿到褪色者老指'],['圣龙徽护符',114,'低处洞口'],['指头之母',5144,'传送到产房']]){
     await p.locator('#query').fill(key);await click('inspect',id,'#railBody');
     await click('landmark-view',id,'#detail');await check();
     assert.ok((await text('#dialog')).includes(desc));
     if(id===2)await picture('chapel-out');
     await p.keyboard.press('Escape');
   }
   console.log('PASS landmark previews for the chapel, coastal cave and finger cradle');
   for(const [key,i,desc] of [['约里',5221,'驱暗地下墓地'],['幽影树的化身',5075,'礼树教堂']]){
      await target(key,i);await check();
      assert.match(await text('#dialog'),/战前出口/);
      assert.ok((await text('#dialog')).includes(desc));if(i===5221)await picture('jori-approach');
      await p.keyboard.press('Escape');
   }
   await target('亚坛高原赐福',2143);await check();
   assert.match(await text('#dialog'),/符节左半/);assert.match(await text('#dialog'),/符节右半/);
   await picture('dectus-lift');await p.keyboard.press('Escape');
   await target('学院正门',1112);await check();
   assert.match(await text('#dialog'),/南门 · 进正门/);assert.match(await text('#dialog'),/东门 · 回正门/);
   assert.match(await text('#dialog'),/自用的学院辉石钥匙/);
   await p.keyboard.press('Escape');
   await target('碎星拉塔恩',1828);await check();
   assert.match(await text('#dialog'),/祭典与战场分两段/);
   await picture('starscourge');
   await click('via-start','1828|field-redmane','#dialog');
   assert.match(await text(guidance),/不破大桥/);
   await click('via-end',null,guidance);
   assert.match(await text(guidance),/海滩传送门/);
   await p.reload();await loaded();assert.match(await text(guidance),/海滩传送门/);
   await click('via-end',null,guidance);assert.match(await text(guidance),/碎星拉塔恩/);
   await click('cancel',null,guidance);
   console.log('PASS arena exits, paired academy seals, Dectus Lift, two Radahn waygates and restore');
   await target('欧赫宝剑',1615);await check();
   const exit=await text('#dialog');
   assert.match(exit,/单向出口/);assert.match(exit,/拉下全部牢门/);assert.match(exit,/发狂斗士/);
   await picture('gaol-door');
   await click('landmark-view',1615,'#dialog');await check();
   assert.match(await text('#dialog'),/牢狱洞窟后门外/);
   await picture('gaol-loot');await p.keyboard.press('Escape');
   for(const [query,i,place] of [['龙飨教堂赐福',125,'龙飨岛洞口'],['傍湖断崖赐福',654,'史东薇尔后门外']]){
      await target(query,i);await check();
      await click('landmark-view',i,'#dialog');await check();
      assert.ok((await text('#dialog')).includes(place));await p.keyboard.press('Escape');
   }
   console.log('PASS cave exit, island and castle-exit routes, lever, duelist, landing and treasure');
   await p.locator('#query').fill('喟叹头颅');await click('inspect',4685,'#railBody');
   await click('passage',4685,'#detail');await check();
   const note=await text('#dialog');
   assert.match(note,/监牢上层钥匙/);assert.match(note,/幻影墙/);
   assert.ok(note.indexOf('监牢上层钥匙')<note.indexOf('监牢下层钥匙'));
   await picture('lament');
   await click('passage-start',4685,'#dialog');
   assert.match(await text(guidance),/监牢上层钥匙/);
   for(const [v,r] of [[4669,/上层钥匙打开/],[4671,/监牢下层钥匙/],[4682,/下层铁笼/],[4683,/喟叹头颅/]]){
     await click('mark',v,'#detail');assert.match(await text(guidance),r);
   }
   console.log('PASS both keys and both locks lead to the torch with no boss shortcut');
   await click('nav','stats');await click('paintings',null,'#railBody');await check();
   const gallery=await text('#dialog');
   assert.match(gallery,/已取画作 0 \/ 10/);assert.match(gallery,/王城变为灰城前/);
   assert.match(gallery,/烧掉封印之树/);assert.match(gallery,/年幼学徒/);
   assert.equal(await p.locator('#dialog [data-action=inspect]').count(),20);
   await picture('gallery');
   await click('inspect',1707,'#dialog');await check();
   assert.match(await text('#detail'),/画家奖励 · 战灰「箭雨」/);
   await click('mark',1707,'#detail');
   await click('inspect',1788,'#detail');await check();
   assert.match(await text('#detail'),/对应画作 · 《红狮子》/);
   await click('paintings',null,'#detail');await check();
   assert.match(await text('#dialog'),/已取画作 1 \/ 10/);
   assert.match(await text('#dialog'),/已领奖励 0 \/ 10/);
   for(const width of [390,320]){await p.setViewportSize({width,height:740});await check()}
   console.log('PASS ten painting pairs, separate evidence for artists, links and mobile');
   assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
 }catch(e){
   console.error(e.message.slice(0,500),e.stack.match(/arrivals.cjs:\d+/g),errors);
   await picture('arrival-failure');process.exitCode=1;
 }finally{await b.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1});
