'use strict';
const assert=require('node:assert/strict'),{boot}=require('./ingame-view.cjs');
const N=require('../../data/book.json').nodes;
const A=4096,B=8192,X=16384,Y=32768,LB=256,RB=512,START=16,UP=1,DOWN=2,LEFT=4,RIGHT=8,LS=64,RS=128;
(async()=>{
 const {p,b,issues,reload,live,show,pad,shot,scene,log}=await boot({width:1366,height:768});
 const cmd=()=>p.evaluate(()=>document.activeElement.dataset.cmd||'');
 const post=m=>p.evaluate(m=>test.post(m),m);
 const sequence=async(...keys)=>{for(const key of keys)await pad(key)};
 const go=async(name)=>{
   const index=await p.evaluate(name=>[...document.querySelectorAll('.gp-row')].findIndex(b=>b.dataset.cmd===name),name);
   assert.ok(index!==-1,'Missing '+name+' in '+await scene());
   for(let n=0;n<9&&(await cmd())!==name;n++){
     const idx=await p.evaluate(()=>Number(document.querySelector('.pointed')?.dataset.slot??-1));
     await pad(index>idx?DOWN:UP);
   }
   assert.equal(await cmd(),name);
   await pad(A);
 };
 const exits=async()=>(await log()).filter(e=>e.type==='return');
 const assertSent=async()=>{
   const list=(await log()).filter(e=>e.type==='return'||e.type==='target');
   const k=list.at(-1),j=list.findLast(e=>e.type==='target');
   assert.ok(k?.depart&&k.pad&&j?.type==='target',JSON.stringify(list.slice(-2)).slice(0,300));
   assert.ok(j.id&&j.id===k.target&&k.slot===j.slot&&j.cycle===k.cycle);return j;
 };
 const held=(bits,n=19,device='xbox')=>p.evaluate(([buttons,n,device])=>{
    for(let i=0;i<n;i++)test.frame(buttons,{device},45);test.frame(0,{device})
 },[bits,n,device]);
 const room=async(page)=>assert.equal(await scene(),page);
 try{
   await reload();await live();await show();
   await room('goal');
   await pad(RB);await room('side');
   assert.equal(await cmd(),'npc');
   const rowTop=()=>p.locator('.gp-row').evaluateAll(a=>a.map(x=>Math.round(x.getBoundingClientRect().top)));
   const positions=await rowTop();await pad(DOWN);assert.deepEqual(await rowTop(),positions);
   const focal=()=>p.evaluate(()=>[document.activeElement.dataset.id,document.activeElement.dataset.cmd,document.querySelector('.pointed')?.dataset.id]);
   const selected=await focal();
   for(let i=1;i<4;i++)await live(N[19].xyz.map((x,j)=>j?x:x+i*.02));
   assert.deepEqual(await focal(),selected);assert.equal(selected[0],selected[2]);
   await sequence(X);await room('note');await pad(B);await room('side');
   assert.deepEqual(await focal(),selected);await pad(UP);
   await pad(A);
   const npc=await assertSent();
   await show();await room('goal');
   assert.match(await p.locator('#journeyFoot').innerText(),/长按/);await shot('active');
   await pad(A);assert.equal((await assertSent()).id,npc.id);
   const n=(await exits()).length;await pad(A);assert.equal((await exits()).length,n);
   await post({type:'stay',message:'角色进度有变化'});await room('goal');
   assert.match(await p.locator('#toast').innerText(),/进度有变化/);
   await post({type:'signal',ready:false,connected:false,status:'等待角色载入'});
   await pad(A);assert.equal((await exits()).length,n);
   await live();await pad(START);await room('menu');
   await go('route');await go('stop');await room('goal');await pad(A);
   assert.equal((await assertSent()).id,'native.grace.76100');
   await show();await pad(LB);await room('loot');
   await go('pickup');
   const pickup=await assertSent();assert.notEqual(pickup.id,'native.grace.76100');
   await show('ps');await pad(X,'ps');await room('note');await pad(B,'ps');await room('goal');
   await held(X,9,'ps');await room('goal');assert.equal((await log()).filter(e=>e.type==='target').at(-1).id,pickup.id);
   await held(X,18,'ps');await room('goal');assert.equal((await log()).filter(e=>e.type==='clear'||e.type==='target').at(-1).type,'clear');
   await pad(START);await go('marks');await go('undo');await room('goal');
   assert.equal((await log()).filter(e=>e.type==='target').at(-1).id,pickup.id);
   await pad(START);await go('route');await go('stop');await room('goal');
   console.log('PASS stable focus, route ack, rejection, inactive state, single pickup, PS skip and undo');
   await pad(START);await go('options');await go('controller');await room('controller');
   await shot('controller');
   await sequence(RIGHT,RIGHT);assert.equal((await log()).filter(e=>e.type==='padPrefs').at(-1).symbol,'ps');
   await sequence(DOWN,RIGHT);assert.equal((await log()).filter(e=>e.type==='padPrefs').at(-1).opener,'menu');
   await sequence(DOWN,RIGHT);
   assert.equal(await p.locator('#journeyFoot .k-b').innerText(),'×');
   await pad(A);await room('options');
   await pad(B);await room('controller');
   await sequence(DOWN,DOWN,LEFT);
   assert.equal(await p.locator('#journeyFoot .k-b').innerText(),'○');
   await go('scope');assert.equal(await p.locator('#padScope').count(),1);
   await held(B);await room('controller');assert.equal(await p.locator('#padScope').count(),0);
   await pad(B);await go('settings');await pad(RIGHT);
   assert.ok((await log()).some(e=>e.type==='style'&&e.style!=='off'));
   await pad(B);await go('overlay');await go('pref-hud');
   assert.equal((await log()).filter(e=>e.type==='padPrefs').at(-1).hud,false);
   await go('pref-hints');assert.equal(await p.locator('#journeyFoot button').count(),0);
   await go('pref-hints');await sequence(B,B,B);
   await room('goal');
   console.log('PASS controller preferences, PS icons, swapped inputs, diagnostic exit, line style and visibility');
   await sequence(RS,DOWN,RIGHT,A,UP,RIGHT,A,Y);await room('results');
   const id=Number(await p.locator('.pointed').getAttribute('data-id'));
   assert.equal(N[id].id,'native.grace.76245');
   await pad(A);assert.equal((await assertSent()).id,N[id].id);
   await show();await pad(Y);await room('map');await p.waitForTimeout(160);
   assert.match(await p.locator('#padTarget').innerText(),/壶村/);
   for(let i=1;i<=4;i++){
     await pad(RB);
     assert.equal(await p.locator('#journeyTabs .here').getAttribute('data-key'),'layer-'+i%4);
   }
   await pad(LS);await p.waitForTimeout(90);
   await pad(X);await room('filters');await go('show-gather');await room('map');await pad(B);await room('goal');
   await pad(LB);await go('pickup');const alt=await assertSent();assert.notEqual(alt.id,N[id].id);
   await show();await pad(RB);await pad(Y);await p.waitForTimeout(140);
   const cue=await p.locator('#padTarget').innerText();assert.doesNotMatch(cue,new RegExp(alt.title));
   await pad(A);assert.equal((await assertSent()).id,npc.id);
   await show();await pad(START);await go('options');await live(undefined,undefined,undefined,4);
   await room('goal');assert.equal(await p.locator('#detail:visible,#scrim:visible').count(),0);
   await pad(B);assert.equal((await exits()).at(-1).depart,undefined);
   assert.deepEqual(issues,[]);
   console.log('PASS HC, four layers, map focus, filters, other slot and normal return');
 }catch(e){
   console.log('At',await scene(),await cmd(),(await p.locator('#railBody').innerText()).slice(0,110),issues.slice(0,2));
   console.log('last',JSON.stringify((await log()).filter(e=>['return','target','suggestion','clear'].includes(e.type)).slice(-2)).slice(0,335));
   throw e;
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack?.slice(0,600));process.exitCode=1});
