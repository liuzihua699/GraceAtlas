'use strict';
// Open every local guide chapter, without following any external link.
const path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const rows=require('../../data/videos.json').rows;
(async()=>{
 const b=await chromium.launch({channel:'msedge',headless:true,args:['--disable-background-networking','--no-first-run']});
 const p=await b.newPage({viewport:{width:1440,height:900},locale:'zh-CN'});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message.slice(0,150)));
 p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('unexpected '+r.resourceType())});
 p.setDefaultTimeout(5600);
 try{
  await p.goto(pathToFileURL(path.resolve('../艾尔登法环·赐福行旅.html')).href);
  await p.waitForSelector('html[data-loaded=true]');
  await p.locator('#tabs [data-key=more]').click();
  await p.locator('#railBody [data-action="nav"][data-key="video"]').click();
  let total=0,marks=0,cues=0;
  for(const group of [0,1,2,3]){
   const expected=rows.filter(r=>r.group===group);
   const data=await p.evaluate(async group=>{
    const rail=document.getElementById('railBody');
    const btn=(action,key)=>rail.querySelector('[data-action="'+action+'"]'+(key==null?'':'[data-key="'+key+'"]'));
    btn('v-group',group).click();
    for(let i=0;i<8&&btn('more','video');i++)btn('more','video').click();
    const ids=[...rail.querySelectorAll('button[data-action="video"]')].map(b=>Number(b.dataset.key));
    const opened=[];
    for(const i of ids){
     btn('video',i).click();
     const links=[...rail.querySelectorAll('a')];
     if(links.some(a=>a.target!=='_blank'||!a.relList.contains('noopener')||!a.relList.contains('noreferrer')))throw Error('link context '+i);
     const moments=[...rail.querySelectorAll('details.timepins .tableline')].map(row=>Number(row.querySelector('button[data-action="inspect"]').dataset.key));
     opened.push({i,name:rail.querySelector('h2')?.innerText,links:links.map(a=>a.href),moments,clip:!!btn('follow-clip'),chapter:!!btn('follow-chapter')});
     btn('back-vid').click();
     if(opened.length%12===0)await new Promise(resolve=>requestAnimationFrame(resolve));
    }
    return opened;
   },group);
   assert.deepEqual(data.map(q=>q.i),expected.map(q=>q.i));
   for(let k=0;k<expected.length;k++){
    const item=expected[k],out=data[k];
    assert.equal(out.name,item.name);
    const sorted=Object.keys(item.moments).map(Number).sort((a,b)=>item.moments[a]-item.moments[b]||a-b);
    assert.deepEqual(out.moments,sorted);
    assert.equal(out.clip,sorted.length>0);
    assert.equal(out.chapter,item.pins.length>1);
    const href=t=>'https://www.bilibili.com/video/'+item.bv+'/?p='+item.part+(t?'&t='+Math.floor(t):'');
    assert.deepEqual(out.links,[href(0),...item.marks.map(m=>href(m[0])),...sorted.map(i=>href(item.moments[i]))]);
    marks+=item.marks.length;cues+=sorted.length;total++;
   }
  }
  assert.equal(total,146);
  const act=(name,key='')=>p.locator('#railBody [data-action="'+name+'"]'+(key===''?'':'[data-key="'+key+'"]')).first().click();
  await act('v-group','1');await act('video','3');
  await p.locator('details.timepins summary').click();
  await p.waitForTimeout(250);
  await p.screenshot({path:'work/video-index.png'});
  await act('follow-clip');
  await p.waitForSelector('#guidebar [data-action="cancel"]');
  const tracked=await p.locator('#detail [data-action="cancel"]').first().getAttribute('data-key');
  assert.ok(tracked!=null&&Object.hasOwn(rows[3].moments,tracked));
  await p.waitForTimeout(255);await p.screenshot({path:'work/video-follow.png',style:'#toast{display:none!important}'});
  await p.locator('#guidebar [data-action="cancel"]').first().click();
  assert.deepEqual(errors,[]);
  console.log('PASS video menus',total,'timepoints',cues,'chapters',marks,'local actions only');
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack.slice(0,650));process.exitCode=1});
