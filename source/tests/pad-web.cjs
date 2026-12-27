// Browser gamepad standard mapping. Controller-only focus; no keyboard or mouse input.
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--disable-background-networking','--no-first-run']});
 const p=await browser.newPage({viewport:{width:1280,height:720},locale:'zh-CN'});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message.slice(0,100)));
 try{
  await p.addInitScript(()=>{
    window.joy={connected:true,mapping:'standard',index:0,id:'DualSense 054c',buttons:Array.from({length:18},()=>({pressed:false,value:0})),axes:[0,0,0,0]};
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[joy]});
  });
  await p.goto(pathToFileURL(path.resolve('../艾尔登法环·赐福行旅.html')).href);
  const focus=()=>p.evaluate(()=>document.activeElement.dataset.action+'|'+(document.activeElement.dataset.key||document.activeElement.id||''));
  const frame=async (id,on)=>p.evaluate(async ([i,o])=>{
    joy.buttons[i]={pressed:o,value:o?1:0};
    for(let j=0;j<2;j++)await new Promise(requestAnimationFrame);
  },[id,on]);
  const tap=async i=>{await frame(i,true);await frame(i,false)};
  const [a,b,x,y,lb,rb,lt,rt,view,menu,l3,r3,up,down,left,right]=Array.from({length:16},(_,i)=>i);
  const seq=async(...ids)=>{for(const i of ids)await tap(i)};
  const shot=async name=>{await p.waitForTimeout(170);await p.screenshot({path:'work/'+name+'.png',style:'#toast{display:none!important}'})};
  const quick=async key=>{
    await tap(menu);
    const cells=await p.locator('#quickGrid button').evaluateAll(es=>es.map(e=>e.dataset.key));
    const dest=cells.indexOf(key);
    assert.ok(dest>=0);
    for(let k=0;k<Math.floor(dest/3);k++)await tap(down);
    for(let k=0;k<dest%3;k++)await tap(right);
    assert.equal(await focus(),'pad-quick|'+key);
    await tap(a);
  };
  assert.equal(await p.locator('html').getAttribute('data-theme'),'dawn');
  await quick('theme');assert.equal(await p.locator('html').getAttribute('data-theme'),'night');
  await quick('theme');assert.equal(await p.locator('html').getAttribute('data-theme'),'dawn');
  console.log('PASS PS menu toggles both reading themes');
  await quick('legendary');
  assert.match(await p.locator('#railBody').innerText(),/传说 0 \/ 30/);
  assert.match(await focus(),/^item-open/);
  assert.match(await p.locator('#padBar').innerText(),/□/);
  await shot('ps-book');
  await tap(x);assert.ok(await p.locator('#detail').isVisible());
  assert.ok(await p.locator('#guidebar').isVisible());
  const overlap=()=>p.evaluate(()=>{
    const rect=id=>document.getElementById(id).getBoundingClientRect(),a=rect('detail'),b=rect('guidebar');
    return Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));
  });
  assert.equal(await overlap(),0,'guide buttons must not be covered');
  await shot('ps-item');
  for(const width of [1100,895,1366,1920,1280]){
    await p.setViewportSize({width,height:720});await p.waitForTimeout(110);
    assert.equal(await overlap(),0,'guide overlap at '+width);
  }
  await seq(b,b);
  assert.match(await focus(),/^item-open/);
  await tap(up);assert.match(await focus(),/item(Category|Status)/);
  if((await focus()).includes('itemCategory'))await tap(right);
  assert.match(await focus(),/itemStatus/);await tap(a);assert.ok(await p.locator('#padChoice').isVisible());
  await seq(down,a);assert.equal(await p.locator('#itemStatus').inputValue(),'need');
  await seq(b,r3);assert.equal(await focus(),'pad-key|a');
  await seq(down,right,a,up,right,a,y);
  assert.match(await p.evaluate(()=>document.activeElement.innerText),/壶村/);
  await tap(x);assert.ok((await p.locator('#guidebar').innerText()).includes('壶村'));
  await tap(b);await tap(b);
  await quick('pad-config');await shot('ps-settings');
  assert.match(await p.locator('#dialog').innerText(),/手柄/);
  await tap(up);assert.equal(await focus(),'pad-scope|');await tap(a);
  assert.ok(await p.locator('#padScope').isVisible());
  const retained=await p.locator('#guidebar').innerText();
  await p.evaluate(()=>{joy.axes=[.7,-.43,-.21,.64];joy.buttons[6].value=.53;joy.buttons[7].value=.82;joy.buttons[0].pressed=true;joy.buttons[13].pressed=true;joy.buttons[4].pressed=true});
  await p.waitForTimeout(160);assert.ok(await p.locator('#scButtons .pressed').count()>=5);
  assert.ok((await p.locator('#sc-t-l').innerText()).includes('53%'));await shot('ps-test');
  await p.evaluate(()=>{joy.axes.fill(0);joy.buttons.forEach(b=>{b.pressed=false;b.value=0})});
  await tap(b);assert.ok(await p.locator('#padScope').isVisible());
  await frame(b,true);await p.waitForTimeout(750);await frame(b,false);
  assert.ok(await p.locator('#pref-dead').isVisible());
  assert.equal(await p.locator('#guidebar').innerText(),retained);
  await tap(b);
  await p.evaluate(async()=>{joy.connected=false;await new Promise(requestAnimationFrame)});
  await p.waitForFunction(()=>!document.body.classList.contains('using-pad'),null,{timeout:1500});
  assert.ok(await p.locator('#padBar').isHidden());
  await p.evaluate(()=>{joy.connected=true;joy.id='Xbox Controller';joy.axes=[.13,0,0,0]});
  await p.waitForTimeout(150);assert.ok(await p.locator('#padBar').isHidden(),'dead zone');
  await tap(rb);assert.ok(await p.locator('#padBar').isVisible());
  assert.ok(!await p.evaluate(()=>document.body.classList.contains('ps-pad')));
  assert.deepEqual(errors,[]);
  console.log('PASS browser PS/Xbox standard gamepad, quick menu, items, X shortcut, select, search, unplug and dead zone');
 }catch(e){
  console.log(await p.evaluate(()=>[document.activeElement?.outerHTML.slice(0,140),document.querySelector('#padBar')?.innerText,document.hasFocus()]),errors);
  await p.screenshot({path:'work/webpad-error.png'});console.log(e.message.slice(0,240),e.stack?.match(/pad-web.cjs:\d+/g));process.exitCode=1;
 }finally{await browser.close()}
})();
