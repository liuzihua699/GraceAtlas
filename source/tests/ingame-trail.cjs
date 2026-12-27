'use strict';
// Drive the packed game document through its UI using synthetic state only.
const assert=require('node:assert/strict'),{boot}=require('./ingame-view.cjs');
const N=require('../../data/book.json').nodes,{rows:doors,stops}=require('../../data/entrances.json');
const A=4096,B=8192,X=16384,DOWN=2;
(async()=>{
 const {p,b,issues,reload,live,show,pad,shot,scene,log}=await boot();
 const loc=(i,flags={})=>live(N[i].xyz,flags,N[i].block);
 const last=async type=>(await log()).filter(e=>e.type===type).at(-1);
 const from=async index=>(await log()).slice(index);
 const count=async()=>(await log()).length;
 const aim=async()=> (await last('target'))?.id;
 const expectRoute=async id=>{
   assert.equal(await aim(),id);
   const back=await last('return');assert.equal(back?.target,id);assert.equal(back?.depart,true);
 };
 const find=async(q,id)=>{
    await show();
    await p.keyboard.press('/');
    const box=p.locator('#query');
    await box.fill(q);await p.keyboard.press('ArrowDown');assert.equal(await scene(),'results');
    let row=p.locator('.gp-row[data-id="'+id+'"]');
    for(let i=0;i<12&&!await row.count();i++){
      const next=p.locator('[data-cmd=next-set]');if(!await next.count())break;
      await next.click();
    }
    assert.equal(await row.count(),1,'No result '+id+' '+q);
    const pos=Number(await row.getAttribute('data-slot'));
    for(let j=0;j<pos;j++)await pad(DOWN);
    assert.equal(await p.locator('.pointed').getAttribute('data-id'),String(id));
 };
 const click=async q=>p.locator(q).first().click();
 const search=async(q,i)=>{await find(q,i);await pad(A)};
 const land=async row=>{await live(row.arrival,{},row.dest);await live(row.arrival,{},row.dest)};
 const guard=async(fromId)=>assert.equal((await from(fromId)).filter(m=>m.type==='return'||m.type==='target').length,0);
 try{
   await reload();await loc(529);
   for (const i of [527,535,565]){
      await search(N[i].name,i);
      await expectRoute(N[i].id);
      await show();await pad(X);assert.equal(await scene(),'note');
      if(i===535){
        await pad(A);
        assert.match(await p.locator('#dialog').innerText(),/米|路线|动作/);
        assert.ok(await p.locator('#gpCinema:visible').count());
        await shot('castle');
        const geometry=()=>p.evaluate(()=>[document.getElementById('projection').clientHeight,Number(document.getElementById('seek').dataset.index)]);
        assert.ok((await geometry())[0]>500);
        await pad(X);assert.ok((await geometry())[1]>0);await pad(32768);await pad(A);await p.waitForTimeout(260);
        await pad(A);await pad(16);assert.equal(await p.locator('#gpCinema:visible').count(),0);
        assert.ok((await geometry())[0]<400);await pad(B);assert.equal(await p.locator('#gpCinema:visible').count(),1);
        await pad(B);assert.equal(await scene(),'note');
      }
   }
   console.log('PASS Stormveil three directions and 3D preview');
   await loc(2155);
   const before=await count();
   await search('向菈妮交猎杀指头刀',2155);
   assert.equal(await scene(),'gate');
   assert.match(await p.locator('#railBody').innerText(),/赛尔维斯/);await guard(before);
   await shot('checkpoint');await pad(B);assert.equal(await scene(),'goal');
   assert.match(await p.locator('#destination').innerText(),/核对/);
   await pad(A);assert.equal(await scene(),'gate');await guard(before);
   await click('[data-cmd=continue]');await expectRoute(N[2155].id);
   console.log('PASS irreversible handoff, no drive before confirmation');
   const s=N[5183].stand;
   const feed=(dy=0,flags={})=>live(s.xyz.map((a,j)=>j===1?a+dy:a),flags,s.block);
   await feed(10);await search('射下崖壁',5183);
   await expectRoute(N[5183].id);
   assert.equal((await last('target')).arrival,'');
   await feed();await feed();
   assert.match((await last('target')).arrival,/崖下射壶/);
   await show();assert.match(await p.locator('#railBody').innerText(),/锁定/);
   await feed(1,{[N[5183].test[1]]:true});
   assert.equal((await log()).filter(m=>['target','clear'].includes(m.type)).at(-1).type,'clear');
   const plate=doors.find(k=>k.id==='impaler-floor');
   await loc(338);await search('墓地紫花 穿刺地下墓地',20158);
   await expectRoute('atlas.entry.impaler-floor');
   await live(plate.xyz,{},plate.map);await live(plate.xyz,{},plate.map);
   assert.equal(await aim(),'atlas.entry.impaler-floor');
   await land(plate);
   assert.match((await last('suggestion')).label,/下层找出口/);
   const k=await count();await show();await pad(A);await guard(k);
   console.log('PASS height-aware prompts, event completion and under-floor stop');
   const halt=i=>stops.find(x=>x.pin===i);
   const butterfly=halt(8774);
   const high=dy=>live(butterfly.xyz.map((v,j)=>j===1?v+dy:v),{},butterfly.map);
   await high(5);await search('艾奥尼亚蝶 圣树底层',8774);
   await expectRoute('atlas.entry.near-8774');assert.equal((await last('target')).arrival,'');
   await high(0);await high(0);
   assert.match((await last('target')).arrival,/停步.*上方/);
   await show();await shot('shelf');
   await loc(1149);await search('水车底层 辉石萤火虫',15953);await expectRoute('atlas.entry.near-15953');
   const gate=open=>loc(1294,{1035500800:open});
   await gate(false);const ix=await count();
   await search('辉石萤火虫 王室赏月地',11170);
   assert.match(await p.locator('#dialog').innerText(),/通路准备.*罗蕾塔/s);
   await guard(ix);
   const link=await p.locator('#dialog [data-action=passage-start]').first().getAttribute('data-key');
   assert.equal(link,'11170');
   await click('#dialog [data-action=passage-start]');
   await expectRoute('caria.loretta');
   assert.notEqual(await aim(),halt(11170).objective);assert.notEqual(await aim(),'atlas.entry.near-11170');
   await gate(true);await gate(true);assert.equal(await aim(),'atlas.entry.near-11170');
   await loc(2654);
   await search('威达姆地下墓地 墓地紫花',10597);
   await expectRoute('atlas.entry.near-10597');
   const prev=await count();
   for(let i=0;i<2;i++)await live([-101.2,780.8,80.27],{},'m30_07_00_00');
   assert.match((await last('suggestion')).label,/不折返/);
   await show();assert.match(await p.locator('#destination').innerText(),/不必折返/);
   await pad(A);await guard(prev);
   for(const i of [8774,15953,11170,10597])assert.ok(!(await log()).some(e=>e.type==='target'&&e.id===halt(i).objective));
   console.log('PASS shelf, waterwheel, Loretta gate, lift, no navigation to unreachable object');
   await loc(97);
   const cut=await count();
   await search('罗亚果实 亚基尔湖南方东北侧',22214);
   assert.equal(await scene(),'note');
   assert.match(await p.locator('#railBody').innerText(),/位置待核对/);
   assert.equal(await p.locator('[data-cmd=guide-note]').count(),0);
   await guard(cut);await shot('uncertain');
   assert.ok(await p.locator('[data-cmd=swap]').count());
   await click('[data-cmd=swap]');assert.equal(await scene(),'alternate');assert.ok(await p.locator('[data-cmd=other-field]').count());await shot('alternates');
   await pad(B);
   const wind=[1,2,3].map(i=>doors.find(v=>v.id==='spring-bear-'+i));
   const spring=(m,x,open=true)=>live(x,{2046460500:open},m);
   await spring(N[5279].block,N[5279].xyz,false);
   await search('螺旋树圣印记',5475);await expectRoute('atlas.entry.'+wind[0].id);
   await spring(wind[0].map,wind[0].xyz,false);assert.equal(await aim(),'atlas.entry.'+wind[0].id);
   await spring(wind[0].map,wind[0].xyz);assert.equal(await aim(),'atlas.entry.'+wind[1].id);
   for(const [idx,to] of [[1,'atlas.entry.'+wind[2].id],[2,N[5475].id]]){
     const v=wind[idx];await spring(v.map,v.xyz);
     await spring(v.dest,v.arrival);assert.equal(await aim(),'atlas.entry.'+v.id);
     await spring(v.dest,v.arrival);assert.equal(await aim(),to);
   }
   assert.deepEqual(issues,[]);
   console.log('PASS unknown marker alternatives, seal, two landings and final destination');
 }catch(e){
   console.log('At',await scene(),(await p.locator('#railBody').innerText()).slice(0,95),issues.slice(0,2));
   console.log('last',JSON.stringify((await log()).filter(e=>['return','target','suggestion','clear'].includes(e.type)).slice(-2)).slice(0,370));
   throw e;
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack?.slice(0,610));process.exitCode=1});
