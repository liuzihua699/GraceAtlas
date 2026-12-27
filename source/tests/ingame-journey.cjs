'use strict';
const {boot}=require('./ingame-view.cjs'),assert=require('node:assert/strict');
const {nodes:N}=require('../../data/book.json');
const A=4096,B=8192,X=16384,Y=32768,Menu=16,RB=512,LB=256;
(async()=>{
 const {p,b,issues,reload,live,show,pad,shot,log,scene}=await boot({width:1280,height:800},1,true);
 const profile=()=>p.evaluate(()=>qa.profile());
 const title=async q=>assert.match(await p.locator('#railBody').innerText(),q);
 const go=async k=>{
    const rows=p.locator('.gp-row[data-cmd="'+k+'"]');
    assert.ok(await rows.count(),k+' unavailable on '+await scene());
    const n=Number(await rows.first().getAttribute('data-slot')),at=Number(await p.locator('.gp-row.pointed').getAttribute('data-slot'));
    for(let i=0;i<Math.abs(n-at);i++)await pad(n>at?2:1);
    assert.equal(await p.evaluate(()=>document.activeElement.dataset.cmd),k);await pad(A);
 };
 const target=async()=> (await log()).findLast(m=>m.type==='target')?.id;
 const tp=async id=>assert.equal((await profile()).tracking?.id,id);
 const rec=async()=>p.evaluate(()=>({reason:qa.nextPlan()?.label,goal:qa.N[qa.nextPlan()?.index]?.id}));
 const held=()=>p.evaluate(()=>{for(let i=0;i<20;i++)test.frame(16384);test.frame()});
 try{
    await reload();await live();await show();
    assert.equal((await rec()).goal,N[15].id);
    await pad(X);await go('reason');await title(/先解锁升级和灵马/);
    await shot('reason');await pad(B);await pad(B);
    await pad(A);await tp(N[15].id);
    await show();await pad(RB);await pad(A);assert.equal(await target(),N[20].id);
    assert.equal((await profile()).detour.id,N[15].id);
    await show();await pad(Menu);await go('detour');await tp(N[15].id);assert.equal(await target(),N[15].id);
    assert.equal((await profile()).detour,null);
    await show();await pad(RB);await pad(A);await tp(N[20].id);
    await show();await pad(LB);await go('pickup');
    assert.equal((await profile()).detour.key,'melina');
    assert.equal((await profile()).detour.beforeQuest.id,N[15].id);
    await p.evaluate(()=>{const state=qa.profile();Object.assign(state,qa.sanitize(JSON.parse(JSON.stringify(state))))});
    await show();await held();await title(/接回支线/);
    await pad(A);await tp(N[20].id);
    assert.equal((await profile()).detour.id,N[15].id);
    await show();await pad(Menu);await go('detour');await tp(N[15].id);assert.equal((await profile()).detour,null);
    console.log('PASS temporary pickup inside Melina quest, saved state, resume NPC then original main quest');
    const flags={76101:true};
    for(const [key,id]of [[76100,19],[76111,20],[4680,501],[10000850,504],[10000800,810]]){
       flags[key]=true;const location=N[id===810?504:id];
       await live(location.xyz,flags,location.block);
       assert.equal((await rec()).goal,N[id].id);await tp(N[id].id);
       if(id===20){
         await show();await title(/坐下休息/);
         assert.match((await log()).findLast(m=>m.type==='target').arrival,/梅琳娜/);
       }
    }
    assert.equal((await rec()).reason,'到圆桌见双指');
    assert.deepEqual(await p.evaluate(()=>[501,504].map(i=>qa.model().done(i))),[false,false]);
    await live(N[501].xyz,{4680:true},N[501].block,1);
    await p.evaluate(()=>qa.inspect(501,true,true,'single'));
    await live(N[504].xyz,{4680:true,10000850:true},N[504].block,1);await tp(N[501].id);
    assert.equal((await profile()).tracking.kind,'single');
    await live(N[501].xyz,{4680:true},N[501].block,4);await show();await pad(A);await tp(N[501].id);
    await p.evaluate(()=>{qa.profile().auto=false});
    await live(N[504].xyz,{4680:true,10000850:true},N[504].block,4);await tp(N[501].id);
    console.log('PASS stage rationale, save a side detour, resume, 5 live milestones, Margit and Godrick');
    await live(undefined,undefined,undefined,3);await show();await pad(RB);await pad(A);await tp(N[20].id);
    await show();await pad(LB);await go('pickup');assert.equal((await profile()).detour.kind,'npc');
    await show();await held();await title(/接回支线/);
    await pad(A);await tp(N[20].id);assert.equal((await profile()).detour,null);
    await show();await pad(X);await go('confirm');await go('abort-mark');await tp(N[20].id);
    await go('confirm');await go('commit-mark');assert.equal((await profile()).steps.melina[0],'yes');
    await pad(Menu);await go('marks');await go('undo');await tp(N[20].id);
    assert.notEqual((await profile()).steps.melina?.[0],'yes');
    console.log('PASS collect temporarily, return to NPC, explicit manual record, cancel and reversal');
    // Long presses on the map or an unrelated row must not skip a tracked quest.
    await show();await pad(Y);await held();assert.equal(await scene(),'filters');await tp(N[20].id);
    await pad(B);await pad(B);await pad(RB);await held();assert.equal(await scene(),'note');await tp(N[20].id);
    await live(N[67].xyz,{},N[67].block,2);
    await p.evaluate(()=>qa.inspect(67,true,true,'npc','kale',0));
    await show();await title(/到艾雷教堂的火堆旁/);await pad(X);await go('confirm');
    await pad(2);assert.equal(await p.evaluate(()=>document.activeElement.dataset.cmd),'commit-mark');
    await live(N[67].xyz,{1042369308:true},N[67].block,2);
    await tp(N[67].id);assert.equal((await profile()).tracking.step,1);
    assert.equal(await scene(),'goal');await title(/买工具皮袋/);
    assert.ok(!(await profile()).steps.kale?.[1]);assert.equal(await p.locator('[data-cmd=commit-mark]').count(),0);
    console.log('PASS held X outside goal is safe and a new NPC step at the same pin cancels old confirmation');
    const untraced=await p.evaluate(()=>qa.pointGroups.untraced.map(i=>{
      const others=qa.otherFields(i);
      return {i,view:!!qa.viewOnly(i),eligible:qa.model().canQueue(i),alternates:others.length,match:others.every(x=>qa.eligibleField(i,x.j))};
    }));
    assert.equal(untraced.length,35);
    assert.deepEqual(untraced.filter(x=>!x.view||x.eligible||!x.alternates||!x.match),[]);
    await show();await pad(Y);await p.waitForTimeout(220);
    const view=()=>p.evaluate(()=>[qa.atlas.layer,qa.atlas.zoom,qa.atlas.x,qa.atlas.y]);
    const old=await view();
    const members=await p.evaluate(()=>{const m=qa.atlas,g=m.hits.find(h=>h.ids.length>5);if(!g)return [];m.choose(g);return g.ids});
    assert.ok(members.length>5);assert.equal(await scene(),'cluster');
    const onPage=()=>p.locator('.gp-row[data-id]').evaluateAll(rows=>rows.map(b=>+b.dataset.id));
    const ids=await onPage();assert.equal(ids.length,5);assert.ok(ids.every(i=>members.includes(i)));
    await pad(RB);assert.notDeepEqual(await onPage(),ids);await pad(LB);assert.deepEqual(await onPage(),ids);
    await pad(B);assert.deepEqual(await view(),old);
    // Start a fresh profile to exercise changes while the recommendation is open.
    await live(N[19].xyz,{76101:true},N[19].block,7);await show();await pad(X);
    assert.equal(await scene(),'note');
    const at=(await log()).length;
    await live(N[19].xyz,{76101:true,76100:true},N[19].block,7);
    assert.equal(await scene(),'goal');assert.equal((await rec()).goal,N[19].id);
    assert.ok(!(await log()).slice(at).some(v=>v.type==='target'||v.type==='return'));
    const altus={4680:true,10000800:true,14000800:true,11109358:true};
    await live(N[2098].xyz,altus,N[2098].block,0);
    await show();await pad(A);await tp(N[2098].id);
    await p.evaluate(()=>{const s=qa.profile();s.tracking=qa.readTrack(JSON.parse(JSON.stringify(s.tracking)))});
    assert.deepEqual((await profile()).tracking.itinerary,{tag:'main',mode:'main',stage:5});
    await live(N[875].xyz,{...altus,1046367500:true,1051397900:true},N[875].block,0);
    await tp(N[875].id);assert.equal(await p.evaluate(()=>qa.model().done(2098)),false);
    const radahn={1252380800:true};
    await live(N[3884].xyz,radahn,N[3884].block,5);
    await show();await pad(Menu);await go('paths');await go('mode-dlc');await pad(A);await tp(N[3884].id);
    await live(N[4223].xyz,{...radahn,12050800:true},N[4223].block,5);
    await tp(N[4223].id);assert.equal(await p.evaluate(()=>qa.model().done(3884)),false);
    console.log('PASS invalidated suggestion, saved itinerary, two Dectus halves and DLC cocoon after Mohg');
    assert.deepEqual(issues,[]);
    console.log('PASS all 35 uncertain points are view-only with reachable alternatives, cluster pages and map restoration');
 }catch(e){
   console.log('At',await scene(),(await p.locator('#railBody').innerText()).slice(0,110),issues.slice(0,2));
   console.log('Route',JSON.stringify((await profile()).tracking)?.slice(0,131));
   throw e;
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack?.slice(0,500));process.exitCode=1});
