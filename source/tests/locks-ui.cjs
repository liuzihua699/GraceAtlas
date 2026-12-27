// Browser-only, no save selected or launcher involved.
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright'),{pathToFileURL}=require('node:url');
(async()=>{
 const b=await chromium.launch({channel:'msedge',headless:true,args:['--disable-background-networking','--no-first-run']});
 const p=await b.newPage({viewport:{width:1440,height:900},locale:'zh-CN'});
 const errors=[],requests=[];
 p.on('pageerror',e=>errors.push(e.message.slice(0,140)));
 p.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.resourceType())});
 const a=(name,key,root='')=>p.locator(root+' [data-action="'+name+'"]'+(key==null?'':'[data-key="'+key+'"]')).first();
 const click=(...args)=>a(...args).click({timeout:3050});
 const text=s=>p.locator(s).innerText();
 const picture=async name=>{await p.waitForTimeout(170);await p.screenshot({path:'work/'+name+'.png',style:'#toast{display:none!important}'});};
 const loaded=async()=>p.waitForSelector('html[data-loaded=true]',{timeout:6300});
 const target=async(q,i)=>{await p.locator('#query').fill(q);await click('inspect',i,'#railBody');await click('access',i,'#detail')};
 const check=async()=>{const e=await p.evaluate(()=>[...document.querySelectorAll('#dialog,#dialog article>*,#detail:not([hidden])')].filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+4).map(el=>el.id||el.className));assert.deepEqual(e,[])};
 try{
   await p.goto(pathToFileURL(path.resolve('../艾尔登法环·赐福行旅.html')).toString());await loaded();
   const visit=async(q,i)=>{await p.locator('#query').fill(q);await click('inspect',i,'#railBody');await click('passage',i,'#detail');await check();return text('#dialog')};
   let v=await visit('免疫角饰品',4487);
   assert.match(v,/井底钥匙/);assert.match(v,/毒池/);assert.doesNotMatch(v,/1 · [^\n]*仓库钥匙/);
   await picture('belurat-well');await p.keyboard.press('Escape');
   v=await visit('角人老妪',4480);
   assert.match(v,/仓库钥匙/);assert.match(v,/民宅小祭坛/);assert.doesNotMatch(v,/1 · [^\n]*井底钥匙/);
   await picture('belurat-store');await p.keyboard.press('Escape');
   v=await visit('古铁陨石大剑',4757);
   assert.match(v,/第一道闸门/);assert.match(v,/第二道闸门/);assert.match(v,/内侧拉杆/);
   await picture('ancient-forge');
   await click('passage-start',4757,'#dialog');
   assert.match(await text('#guidebar'),/上层熔炉/);
   await click('mark',4729,'#detail');assert.match(await text('#guidebar'),/第二道闸门/);
   await click('mark',5627,'#detail');assert.match(await text('#guidebar'),/古铁陨石大剑/);
   await click('cancel',null,'#guidebar');
   v=await visit('学院辉石钥匙',1199);assert.match(v,/红狼/);assert.match(v,/吊灯/);
   await p.keyboard.press('Escape');
   v=await visit('蛇的羊膜',2851);assert.match(v,/神皮贵族/);assert.match(v,/祭坛/);
   await p.keyboard.press('Escape');
   for(const [textQuery,goal,name]of [['名刀月隐',1564,'熔岩土龙'],['角战士曲剑',4495,'毒池北端'],['金色粪金龟',1783,'两名尊腐骑士'],['火龙徽护符',1796,'两名法姆·亚兹拉的兽人']]){
      await p.locator('#query').fill(textQuery);await click('inspect',goal,'#railBody');
      assert.ok((await text('#detail')).includes(name));await check();
   }
   console.log('PASS distinct Belurat keys, both forge controls, rooftop and manor gates, boss aliases and drops');
   assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
 }catch(e){
    console.error(e.message.slice(0,480),e.stack.match(/locks-ui.cjs:\d+/g),errors);
    await picture('locks-failed');process.exitCode=1;
 }finally{await b.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1});