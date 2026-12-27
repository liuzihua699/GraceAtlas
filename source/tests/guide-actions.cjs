'use strict';
const {openGuide}=require('./guide-simple.cjs'),assert=require('node:assert/strict');
// A fictional character is updated through the same switchProfile path as
// a local file. This test neither reads nor writes actual PC save data.
function probe(){
 window.story={
  enter(i,flags,slot=1,cycle=0){
   const n=N[i];
   const s={source:'file',sid:'sample',name:slot===1?'行者':'旅人',slot,cycle,level:52,
    xyz:n.xyz,map:n.block,flags,geometry:{},playTime:760};
   slots=[s];fileInfo={name:'fixture.sl2',watch:true,changed:Date.now()};
   switchProfile(s,false);
  },
  state:()=>({target:tracked(),job:nextPlan()?.index,paused:paused(),itinerary:prefs.tracking?.itinerary,marks:Object.keys(prefs.mark),
   possessions:[501,504,2098,3884].map(i=>model.done(i)),pin:atlas.suggest,layer:atlas.layer,active:atlas.path?.reference}),
  view:()=>[atlas.layer,atlas.zoom,atlas.x,atlas.y],
  pin:()=>atlas.hits.map(h=>h.ids),
  restore:()=>{prefs=sanitize(getLocal(keyFor(sample),{}));buildModel();redraw()}
 };
}
(async()=>{
 const {p,b,errors,act,nav,shot,view}=await openGuide(undefined,1,null,probe);
 const state=()=>p.evaluate(()=>story.state());
 const enter=(id,flags,slot,cycle)=>p.evaluate(args=>story.enter(...args),[id,flags,slot,cycle]);
 const hero=a=>act(a,null,'#railBody');
 const points=()=>p.evaluate(()=>story.view());
 const move=async()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
 try{
  const flags={76101:true};
  await enter(19,flags);
  assert.equal((await state()).job,15);
  await shot('progress');
  await act('desk-zoom','in');await move();
  const closeView=await points();
  for(const exit of ['escape','button']){
    await hero('inspect');await move();
    assert.notDeepEqual(await points(),closeView);
    if(exit==='escape')await p.keyboard.press('Escape');else await act('close-side',null,'#detail');
    await move();assert.deepEqual(await points(),closeView,'restore framing via '+exit);
  }
  console.log('PASS detail card restores map position and magnification on escape and close');
  await hero('follow-plan');
  assert.equal((await state()).target,15);
  for(const [flag,id] of [[76100,19],[76111,20],[4680,501],[10000850,504],[10000800,810]]){
    flags[flag]=true;
    await enter(id===810?504:id,flags);
    const after=await state();assert.equal(after.job,id,'recommendation after '+flag);
    assert.equal(after.target,id,'active step after '+flag);
  }
  const after=await state();
  assert.deepEqual(after.marks,[]);
  assert.deepEqual(after.possessions.slice(0,2),[false,false]);
  await enter(19,{76101:true},2);
  assert.equal((await state()).target,-1);
  await hero('follow-plan');await hero('skip-track');
  assert.equal((await state()).marks.length,1);
  await enter(504,flags,1);assert.equal((await state()).target,810);
  await enter(19,{76101:true},2,1);assert.deepEqual((await state()).marks,[]);
  await enter(19,{76101:true},2,0);assert.equal((await state()).marks.length,1);
  console.log('PASS five story updates, no invented pickups, separate profiles and journeys');
  const altus={4680:true,10000800:true,14000800:true,11109358:true};
  await enter(2098,altus,3);await hero('follow-plan');
  assert.equal((await state()).target,2098);
  await p.evaluate(()=>story.restore());
  assert.deepEqual((await state()).itinerary,{mode:'main',tag:'main',stage:5});
  await enter(875,{...altus,1046367500:true,1051397900:true},3);
  assert.equal((await state()).target,875);assert.equal((await state()).possessions[2],false);
  await enter(3884,{1252380800:true},4);
  await hero('desk-mode');await act('desk-switch','dlc');await hero('follow-plan');
  assert.equal((await state()).target,3884);
  await enter(4223,{1252380800:true,12050800:true},4);
  assert.equal((await state()).target,4223);assert.equal((await state()).possessions[3],false);
  console.log('PASS two medallion halves, switching route, Mohg and DLC entrance');
  const gate={10000850:true,71006:true,10000800:false,10009706:false,10009709:false};
  await enter(615,gate,5);await hero('follow-plan');
  await enter(615,{...gate,71007:true},5);
  assert.ok((await state()).paused);
  assert.equal(await p.locator('#railBody [data-action=desk-done]').count(),0);
  assert.match(await p.locator('#railBody').innerText(),/涅斐丽/);
  await shot('risk');
  await hero('tracked');await act('risk-list',null,'#detail');await act('risk-npc','nepheli','#dialog');
  await nav('map');assert.ok(await p.locator('#railBody [data-action=return-route]').isVisible());
  await hero('return-route');await act('close-side',null,'#detail');
  assert.ok((await state()).paused);await hero('cancel');
  console.log('PASS quest warning, temporary detour, return and pause');
  await nav('explore');await act('layer',1);await act('zoom-in');await move();
  const map=await points();
  await nav('side');await move();await nav('explore');await move();assert.deepEqual(await points(),map);
  await nav('map');await move();
  assert.equal((await state()).layer,0);
  assert.equal((await p.evaluate(()=>story.pin())).length,1);
  await nav('loot');await move();await shot('near');
  if(await p.locator('[data-action=follow-near]:visible').count()){
   const first=Number(await p.locator('#railBody .linkrow').first().getAttribute('data-key'));
   await hero('follow-near');assert.equal(await view(),'map');assert.equal((await state()).target,first);
  }
  assert.deepEqual(errors,[]);
  console.log('PASS layer and zoom retained during browsing, single focus marker and nearby pickup');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
