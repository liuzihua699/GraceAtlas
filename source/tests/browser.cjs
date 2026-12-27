// Browser-only tests, file://. Never launch or attach to a game. Never print save contents.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright'),{pathToFileURL}=require('node:url');
const pageUrl=pathToFileURL(path.resolve('../艾尔登法环·赐福行旅.html')).toString();
const sampleName=()=>{
 const dir=path.join(process.env.APPDATA,'EldenRing');
 return fs.readdirSync(dir,{withFileTypes:true}).filter(d=>d.isDirectory()&&!d.isSymbolicLink()&&/^\d+$/.test(d.name)).map(d=>path.join(dir,d.name,'ER0000.sl2'))
  .filter(f=>fs.existsSync(f)&&fs.lstatSync(f).isFile()).sort((a,b)=>fs.statSync(b).mtimeMs-fs.statSync(a).mtimeMs)[0];
};
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--disable-background-networking','--no-first-run']});
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN'});
 const errors=[],requests=[];let privateMode=false;
 page.on('pageerror',e=>errors.push(e.message.slice(0,150)));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,130))});
 page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.resourceType())});
 const act=(a,k,root='')=>page.locator(root+' [data-action="'+a+'"]'+(k==null?'':'[data-key="'+k+'"]')).first();
 const click=async(a,k,root)=>{
   if(a==='nav'&&['route','stats','npc','video'].includes(k)){
     await act('nav',k==='npc'?'side':'more','#tabs').click();
     root='#railBody';
   }
   if(a==='settings'&&!root){await act('nav','more','#tabs').click();root='#railBody'}
   await act(a,k,root).click({timeout:2900});
 };
 const text=sel=>page.locator(sel).innerText(),query=async value=>page.locator('#query').fill(value);
 const picture=async name=>{
  if(privateMode)throw Error('private screenshot blocked');
  await page.waitForTimeout(300);await page.screenshot({path:'work/'+name+'.png',style:'#toast { display:none !important; }'});
 };
 const fit=async label=>{
    const over=await page.evaluate(()=>[...document.querySelectorAll('body,.header,#railBody,#railFooter,.field,#detail:not([hidden]),#dialog')].filter(b=>b.clientWidth&&b.scrollWidth>b.clientWidth+3).map(b=>[b.id||b.className,b.scrollWidth-b.clientWidth]));
    if(over.length)throw Error('overflow '+label+' '+JSON.stringify(over));
 };
 try{
   await page.goto(pageUrl);await page.waitForSelector('html[data-loaded=true]',{timeout:5000});
   await picture('guide');await fit('guide');
   await click('desk-mode');await click('basis',null,'#dialog');
   assert.match(await text('#dialog'),/推荐依据/);assert.match(await text('#dialog'),/这一段怎么走/);
   await fit('basis');await click('close-modal',null,'#dialog');
   await click('settings');assert.equal(await page.locator('#webClick').isChecked(),false);
   await page.locator('#webClick').check();await click('close-modal',null,'#dialog');
   await page.reload();await click('settings');assert.equal(await page.locator('#webClick').isChecked(),true);
   await page.locator('#webClick').uncheck();await click('close-modal',null,'#dialog');
   await query('结晶人的骨灰');await click('inspect',1753,'#railBody');
   await click('access',1753,'#detail');assert.match(await text('#dialog'),/腐败病教堂/);
   await click('via-start','1753|e41','#dialog');assert.match(await text('#guidebar'),/瑟利亚隐藏洞窟/);
   await fit('access');await picture('entry');
   await page.reload();await page.waitForSelector('html[data-loaded=true]');
   assert.match(await text('#railBody'),/瑟利亚隐藏洞窟/);await click('via-end',null,'#railBody');
   assert.match(await text('#railBody'),/结晶人的骨灰/);
   await click('cancel',null,'#railBody');await click('nav','loot');
   await click('list',null,'#railBody');await click('legendary');assert.match(await text('#railBody'),/传说 0 \/ 30/);
   await fit('legend');await picture('legend');
   await click('item-open','w:16090000');
   assert.match(await text('#railBody'),/王城变为灰城/);
   await click('item-manual');await click('item-back');assert.match(await text('#railBody'),/传说 1 \/ 30/);
   await page.reload();await click('nav','loot');await click('list',null,'#railBody');await click('legendary');assert.match(await text('#railBody'),/传说 1 \/ 30/);
   await page.locator('#itemStatus').selectOption('manual');assert.equal(await page.locator('[data-action=item-open]').count(),1);
   await click('item-open','w:16090000');await click('item-manual');await click('undo');await click('item-back');
   assert.match(await text('#railBody'),/传说 1 \/ 30/);
   await query('jhdj');assert.ok(await act('inspect','402').isVisible());
   await click('item-open','w:4100000');await click('inspect','402');assert.match(await text('#detail'),/狮子混种/);
   await click('follow','402');assert.match(await text('#guidebar'),/狮子混种/);
   await click('star','402');await click('skip','402');await click('undo');assert.match(await text('#guidebar'),/狮子混种/);
   await click('cancel',null,'#detail');await click('mark','402');await click('close-side',null,'#detail');
   await query('落叶花');await click('item-open',null,'#railBody');
   assert.ok(await act('item-next').isVisible());await click('item-next');
   assert.match(await text('#detail'),/采集/);await fit('material');await picture('materials');
   const before=await act('star',null,'#detail').getAttribute('data-key');
   await click('skip',before);const after=await act('star',null,'#detail').getAttribute('data-key');
   assert.notEqual(before,after);await click('cancel',null,'#detail');
   await click('item-field-other',after,'#detail');
   assert.match(await text('#dialog'),/换一处采集 · 落叶花/);await fit('other');await picture('same-material');
   const switchKey=await act('item-field-go',null,'#dialog').getAttribute('data-key');
   const [source,next]=switchKey.split('|');assert.equal(source,after);
   assert.ok(![before,after].includes(next));
   await click('item-field-go',switchKey,'#dialog');
   assert.equal(await act('star',null,'#detail').getAttribute('data-key'),next);
   assert.match(await text('#guidebar'),/落叶花/);
   await click('cancel',null,'#detail');
   await click('nav','map');await query('hc');await click('inspect','751');
   assert.match(await text('#detail'),/壶村/);
   await click('follow','751');assert.match(await text('#guidebar'),/参考线从「画家的破屋/);
   await picture('jar');await click('path-fit',null,'#guidebar');await picture('jar-route');
   await page.reload();await page.waitForSelector('#railBody [data-action=path-fit]');assert.match(await text('#railBody'),/画家的破屋/);
   await click('cancel',null,'#railBody');
   await query('钩爪护符');await click('inspect',null,'#railBody');assert.match(await text('#detail'),/钩爪护符/);
   await click((await page.locator('#detail [data-action=path-view]').count())?'path-view':'example',null,'#detail');await page.waitForSelector('#projection',{timeout:1500});
   await page.waitForSelector('#projection[data-surface=ready]',{timeout:5500});
   await fit('3D');await picture('offline3d');
   await click('act-next');await click('camera');assert.match(await text('#cameraLabel'),/查看全景/);
   await fit('3D detail');await picture('follow3d');
   await click('camera-terrain');assert.match(await text('#surfaceLabel'),/显示地形/);
   await click('camera-terrain');await click('camera-reset');await click('preview-map');assert.match(await text('#guidebar'),/三维节点/);
   await click('end-example');await click('nav','npc');await click('npc',null,'#railBody');
   assert.ok(await act('track-step').isVisible());await click('track-step');assert.ok(await page.locator('#detail').isVisible());
   await click('nav','video');await click('v-group','1');await click('video',null,'#railBody');
   assert.ok(await page.locator('#railBody a[href*="bilibili.com"]').count()>0);
   await click('follow-clip');assert.match(await text('#detail'),/钢弩/);await picture('stormveil');
   await page.reload();await page.waitForSelector('#railBody .desk-goal',{timeout:3000});
   assert.ok((await text('#railBody')).includes('钢弩'));
   await click('skip-track',null,'#railBody');assert.match(await text('#railBody'),/升降机旁房间/);
   await click('cancel',null,'#railBody');
   await click('nav','video');await click('v-group','2');await click('video','81','#railBody');
   await page.locator('#railBody .timepins summary').click();
   const turtle=page.locator('#railBody .timepins .tableline').filter({hasText:'大乌龟壳'});
   assert.match(await turtle.locator('a').getAttribute('href'),/p=3&t=867$/);await turtle.locator('button').click();
   assert.match(await text('#detail'),/大乌龟壳/);
   await click('nav','route');await click('stage',null,'#railBody');assert.ok(await page.locator('#scrim').isVisible());await click('close-modal');
   await click('nav','stats');await click('marked','star');assert.match(await text('#railBody'),/狮子混种/);
   await click('filters');await page.locator('#statusSel').selectOption('done');
   assert.match(await text('#railBody'),/狮子混种/);await click('reset-filter');await click('nav','explore');
   await click('filters');await page.locator('#statusSel').selectOption('any');
   for(const [scope,amount]of [['all',23316],['spring',62],['limited',1065],['gather',16488]]){
     await page.locator('#sourceSel').selectOption(scope);
     assert.match(await text('#filters [data-action=list]'),new RegExp(String(amount)));await fit('markers '+scope);
   }
   await page.locator('#areaSel').selectOption('宁姆格福');await click('list',null,'#filters');await click('sort','order');await click('follow-list');
   assert.match(await text('#detail'),/采集/);
   const marked=await act('star',null,'#detail').getAttribute('data-key');
   await click('skip',marked);assert.notEqual(await act('star',null,'#detail').getAttribute('data-key'),marked);
   await click('cancel',null,'#guidebar');await click('nav','explore');await click('filters');await click('reset-filter');await click('nav','map');
   console.log('PASS full optional material layers, route fit + reload, time-indexed platinum jump');
   console.log('PASS map, filters, inventory, held markers, undo, NPC chain, video links, stage details and 3D preview');
   for(const w of [1280,930,720,390]){
     await page.setViewportSize({width:w,height:w>=720?720:844});await page.waitForTimeout(250);await fit('width'+w);
     await picture('guide-'+w);
     if(w<720){
       assert.ok(await page.locator('#atlas').isVisible());await page.locator('#query').focus();await query('hc');
      await click('rail');await page.waitForTimeout(220);assert.ok(await page.locator('#rail.closed').count());
       await click('rail');await page.waitForTimeout(220);await query('壶村');await click('inspect','751');await page.waitForTimeout(220);await fit('mobile-detail');await picture('mobile');
     }
   }
   await page.setViewportSize({width:1366,height:768});await click('nav','map');
   console.log('PASS desktop, compact and phone layouts');
   await click('nav','more','#tabs');await click('connect',null,'#railBody');
   assert.match(await text('#dialog'),/ER0000\.sl2/);
   assert.match(await text('#dialog'),/地址栏/);
   // Simulate both clipboard outcomes. Never touch the user's clipboard.
   await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>{window.copiedShortcut=s}},configurable:true}));
   await click('copy-folder');assert.equal(await page.evaluate(()=>window.copiedShortcut),'%APPDATA%\\EldenRing');
   await page.evaluate(()=>{navigator.clipboard.writeText=async()=>{throw new DOMException('denied','NotAllowedError')}});
   await click('copy-folder');assert.equal(await page.evaluate(()=>String(getSelection())),'%APPDATA%\\EldenRing');
   await click('close-modal');
   console.log('PASS Windows shortcut copy and no-permission fallback, no access to real clipboard');
   privateMode=true;
   const f=sampleName();assert.ok(f,'No local PC profile for QA');const meta=fs.statSync(f);
   await page.evaluate(()=>{
    window.fsCalls=0;
    Object.defineProperty(window,'showOpenFilePicker',{configurable:true,value:async()=>{window.fsCalls++;throw new DOMException('system location','SecurityError')}});
   });
   await click('connect',null,'#railBody');
   // A rejected optional watch must leave the standard read available.
   await page.locator('#dialog details summary').click();await click('watch-save');
   assert.match(await text('#toast'),/选择 PC 存档/);
   assert.equal(await page.evaluate(()=>window.fsCalls),1);
   await page.evaluate(()=>{window.fsCalls=0});
   const chooser=page.waitForEvent('filechooser',{timeout:4000});
   await click('choose-save',null,'#dialog');const selected=await chooser;
   assert.equal(await page.evaluate(()=>window.fsCalls),0);
   assert.equal(await selected.element().getAttribute('id'),'file');await selected.setFiles(f);
   console.log('PASS primary import triggers the standard input with filesystem handle calls disabled');
   await page.waitForFunction(()=>document.querySelector('#sourceButton').classList.contains('connected'),null,{timeout:6000});
   if(await page.locator('#scrim').isHidden())await click('save');
   await click('pick-slot','0');await click('nav','stats');await click('legendary');
   assert.ok((await text('#railBody')).includes('已读存档'));
   await page.setInputFiles('#file',{name:'ER0000.sl2',mimeType:'application/octet-stream',buffer:Buffer.alloc(128)});
   assert.match(await text('#toast'),/长度/);
   assert.ok((await page.locator('#sourceButton').getAttribute('title')).includes('级'));
   await click('save');await click('manual');
   assert.ok((await text('#sourceButton')).includes('读取存档'));
   assert.equal(meta.mtimeMs,fs.statSync(f).mtimeMs);
   assert.equal(meta.size,fs.statSync(f).size);
   assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
   console.log('PASS real local slot and equipment read, invalid file recovery, privacy, no network fetch, no mtime change');
 }catch(e){
   if(!privateMode){
     console.error(e.message.slice(0,350),errors.slice(0,3));try{await picture('browser-error')}catch{}
   }else console.error('Save-related browser check failed, no private screenshot or values retained',e.stack?.match(/browser\.cjs:\d+/g));
   process.exitCode=1;
 }finally{await browser.close()}
})();
