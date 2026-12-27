'use strict';
const {openGuide}=require('./guide-simple.cjs'),assert=require('node:assert/strict');
function attach(){
 window.joy={id:'Xbox Controller',connected:true,index:0,mapping:'standard',buttons:Array.from({length:18},()=>({value:0,pressed:false})),axes:[0,0,0,0]};
 Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[joy]});
}
(async()=>{
 const {b,p,errors,shot,view}=await openGuide({width:1280,height:720},1,attach,()=>{
  window.camera=()=>[atlas.layer,atlas.x,atlas.y,atlas.zoom];
 });
 const [A,B,X,Y,LB,RB,LT,RT,View,Menu,L3,R3,Up,Down,Left,Right]=Array.from({length:16},(_,i)=>i);
 const hold=(i,pressed)=>p.evaluate(async ([i,pressed])=>{
  joy.buttons[i]={pressed,value:+pressed};
  for(let j=0;j<3;j++)await new Promise(requestAnimationFrame);
 },[i,pressed]);
 const tap=async i=>{await hold(i,true);await hold(i,false)};
 const focus=()=>p.evaluate(()=>document.activeElement?.dataset.action);
 const title=()=>p.locator('#railBody h1').innerText();
 try{
  const first=await title();
  await tap(RB);assert.equal(await view(),'side');assert.equal(await focus(),'npc');
  await tap(RB);assert.equal(await view(),'loot');
  await tap(LB);await tap(LB);assert.equal(await view(),'map');
  assert.equal(await focus(),'follow-plan');
  await tap(X);assert.ok(await p.locator('#detail').isVisible());
  await tap(B);assert.equal(await view(),'map');assert.equal(await focus(),'follow-plan');
  await tap(A);assert.equal(await title(),first);assert.equal(await focus(),'desk-done');
  assert.match(await p.locator('#padBar').innerText(),/长按跳过/);
  await shot('pad');
  await hold(X,true);await p.waitForTimeout(380);await hold(X,false);assert.equal(await title(),first);
  await hold(X,true);await p.waitForTimeout(810);await hold(X,false);
  assert.notEqual(await title(),first);
  await tap(Menu);
  const cells=await p.locator('#quickGrid button').evaluateAll(list=>list.map(b=>b.dataset.key));
  assert.ok(cells.length<=6);assert.equal(cells[0],'undo');
  await shot('pad-menu');
  await tap(A);assert.equal(await title(),first);
  if(await p.locator('#detail').isVisible())await tap(B);
  const origin=await p.evaluate(()=>camera());
  await tap(Y);assert.equal(await view(),'explore');
  assert.doesNotMatch(await p.locator('#padBar').innerText(),/长按跳过/);
  assert.ok(await p.evaluate(()=>document.body.classList.contains('pad-map')));
  await tap(RB);assert.match(await p.locator('#layers button.active').innerText(),/地下/);
  await tap(RT);await tap(Left);assert.notDeepEqual(await p.evaluate(()=>camera()),origin);
  await tap(Y);
  assert.deepEqual(await p.evaluate(()=>camera()),origin);
  assert.equal(await view(),'map');assert.equal(await title(),first);
  assert.equal(await p.locator('#railBody [data-action=desk-done]').count(),1);
  await tap(Menu);await tap(Down);await tap(Right);await tap(Right);
  assert.equal(await p.evaluate(()=>document.activeElement.dataset.key),'all-tools');
  await tap(A);assert.ok(await p.locator('#quickGrid button').count()>6);
  await tap(B);await tap(R3);assert.equal(await focus(),'pad-key');
  await tap(B);
  assert.deepEqual(errors,[]);
  console.log('PASS controller-only goal, details, long/short X, undo, Y map and back, six shortcuts, all tools, search');
 }catch(e){
  console.error('controller state',await view(),await focus(),await p.evaluate(()=>document.activeElement?.dataset.key));
  throw e;
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
