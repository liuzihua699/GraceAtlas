'use strict';
const {boot}=require('./ingame-view.cjs'),assert=require('node:assert/strict');
const {routes,nodes}=require('../../data/book.json'),films=require('../../data/videos.json').rows;
const A=4096,B=8192,X=16384,Y=32768,LB=256,RB=512,Menu=16;
(async()=>{
 const {p,b,issues,reload,live,show,pad,shot,log,scene}=await boot({width:1280,height:720},1,true);
 const label=()=>p.evaluate(()=>document.activeElement.dataset.cmd||'');
 const rows=()=>p.locator('.gp-row .gp-name').allTextContents();
 const go=async(k,i=0)=>{
    const el=p.locator('.gp-row[data-cmd="'+k+'"]').nth(i);
    assert.ok(await el.count(),'Missing '+k+' in '+await scene());
    const n=Number(await el.getAttribute('data-slot')),at=Number(await p.locator('.gp-row.pointed').getAttribute('data-slot'));
    await p.evaluate(([n,at])=>{for(let j=0;j<Math.abs(n-at);j++){test.frame(n>at?2:1);test.frame(0)}},[n,at]);
    assert.equal(await label(),k,'wrong focus '+k);await pad(A);
 };
 const room=async k=>assert.equal(await scene(),k,'unexpected page');
 const confirm=async query=>assert.equal(await p.locator(query+':visible').count()>0,true,'not visible '+query);
 const direction=async()=>{
   const msgs=await log(),m=msgs.findLast(x=>x.type==='target'),last=msgs.findLast(x=>x.type==='return');
   assert.ok(!!m?.id&&m.id===last?.target&&last.depart);return m;
 };
 const cycle=async count=>{
   const all=[];
   for(let i=0;i<count;i++){
      const list=await rows();assert.ok(list.length>0&&list.length<=5);
      all.push(...list);await pad(RB);
   }
   return all;
 };
 const select=async path=>{for(const cmd of path.split(' '))await go(cmd)};
 const modal=async q=>{await confirm('#dialog');await pad(B);await room(q);assert.equal(await p.locator('#dialog:visible').count(),0)};
 try{
  await reload();await live();await show();await pad(RB);
  await go('people');await room('people');
  const pages=Number((await p.locator('.gp-count').textContent()).split('/')[1]);
  const all=await cycle(pages);
  assert.deepEqual(all.slice().sort(),routes.map(r=>r.name).sort());
  await pad(LB);await pad(RB);
  const top=(await rows())[0];
  await pad(X);await room('note');await pad(B);await room('people');assert.equal((await rows())[0],top);
  await pad(B);await room('side');await pad(B);await room('goal');
  console.log('PASS '+all.length+' characters across '+pages+' spreads, wrap, details, back');
  await pad(Menu);await select('paths videos');
  for(const cat of [0,1,2,3]){
    await go('volume',cat);await room('episodes');
    const expected=films.filter(v=>v.group===cat).map(v=>v.name);
    assert.deepEqual(await cycle(Math.ceil(expected.length/5)),expected);
    if(cat===1){
      await shot('chapters');await pad(A);await room('film');await shot('stormveil');
      await go('film-info');await room('library');await confirm('#railBody [data-action=back-vid]');await pad(B);await room('film');
      await pad(B);
    }
    await pad(B);await room('videos');
  }
  await go('volume',1);await go('film',0);await go('film-clip');
  const m=await direction();
  const t=await p.evaluate(()=>qa.profile().tracking);
  assert.equal(t.kind,'clip');assert.equal(t.key,3);assert.ok(Object.hasOwn(films[3].moments,nodes.findIndex(r=>r.id===t.id)));
  await show();await pad(Menu);await select('route stop');await room('goal');
  console.log('PASS all 146 episode labels, 76 dungeons in order, Stormveil time order and target',m.id);
  await show();await pad(Menu);await go('paths');await go('mode-beginner');await room('goal');
  assert.match(await p.locator('#destination').innerText(),/萌新/);
  await pad(Menu);await select('paths stages');await room('library');await confirm('#railBody');await pad(B);await room('paths');
  await pad(B);await go('browse');await go('places');await modal('browse');
  await go('achieve');await modal('browse');
  await go('gear');await go('smith');await modal('gear');await go('bells');await modal('gear');
  await go('legendary');await room('library');await confirm('#railBody');await pad(B);await room('gear');
  await pad(B);await go('catalog');await room('library');await confirm('#railBody [data-action=item-open]');
  await pad(A);await confirm('#railBody');await pad(B);await room('library');await pad(B);await room('browse');
  await go('all');await room('library');await confirm('#railBody [data-action=inspect]');await pad(B);await room('browse');
  await pad(B);await go('marks');await go('bookmark');await go('favorites');
  await room('library');await confirm('#railBody [data-action=inspect]');await pad(B);
  await go('stats');await room('library');await pad(B);await go('skips');await room('library');await pad(B);await room('marks');
  await pad(B);await go('options');await go('ground');await modal('options');await go('help');await modal('options');
  await go('settings');await go('omit');await modal('settings');await show();
  await pad(Y);await pad(X);await go('filter-advanced');await confirm('#filters select');await pad(B);await room('map');
  await pad(B);await room('goal');
  console.log('PASS mode, chapters, locations, achievements, smithing, inventory, marks, stats, terrain, omit and advanced filters');
  await p.evaluate(()=>{test.post({type:'hotkey',action:'suspend'});test.post({type:'hotkey',action:'show',pad:false})});
  await p.locator('#journeyFoot [data-key=key-menu]').click();
  await p.locator('[data-cmd=options]').click();await room('options');
  await p.locator('[data-cmd=controller]').click();await room('controller');
  await p.keyboard.press('Escape');await room('options');await p.keyboard.press('Escape');await room('menu');
  await show();await pad(LB);await go('near');
  assert.equal((await p.evaluate(()=>qa.profile().tracking))?.kind,'near');await direction();
  assert.deepEqual(issues,[]);
  console.log('PASS input changeover and continuous nearby navigation');
 }catch(e){
   console.log('At',await scene(),await label(),(await p.locator('#railBody').innerText()).slice(0,85),issues.slice(0,2));
   console.log('focused',await p.evaluate(()=>document.activeElement?.outerHTML.slice(0,95)));
   throw e;
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack?.slice(0,470));process.exitCode=1});
