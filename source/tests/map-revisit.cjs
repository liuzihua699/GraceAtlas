// Revisit the same scenes across map layers in a single browser session.
// No save, stored profiles, remote site or game is involved.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url');
const copy='work/atlas-revisit.html';
const inject=()=>{
 window.revisitMap=()=>{
   filter.source='all';filter.states='any';tabTo('explore');
   if(atlas.ids!==pointGroups.all||pointGroups.all.length!==23316)throw Error('incomplete atlas');
   return atlas;
 };
};
const src=fs.readFileSync('../艾尔登法环·赐福行旅.html','utf8');
const test=src.replaceAll("'GraceAtlas/tiles/","'../../GraceAtlas/tiles/").replaceAll("'QuestTracker/QuestTracker/","'../../QuestTracker/QuestTracker/")
 .replace('initPage();','initPage();('+inject.toString()+')();');
fs.writeFileSync(copy,test);
async function visit(b,variant){
 const p=await b.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1.5,locale:'zh-CN'});
 const faults=[];
 let observed=0,lastPaint=Date.now(),deadline;
 p.on('console',m=>{
   if(m.text().startsWith('map-ready ')){observed++;lastPaint=Date.now()}
 });
 p.on('pageerror',e=>faults.push(e.message.slice(0,100)));
 p.on('request',r=>{if(/^https?:/.test(r.url()))faults.push('external '+r.resourceType())});
 try{
  await p.addInitScript(require('./observe-tiles.cjs'));
  await p.addInitScript(m=>localStorage.setItem('grace-atlas.v2.ground',m),{ordinary:'auto',interrupted:'ground',local:'art'}[variant]);
  if(variant==='local')await p.addInitScript(()=>{
   // Emulate a browser that lacks transferable offscreen images.
   Object.defineProperty(window,'OffscreenCanvas',{value:undefined});
   Object.defineProperty(window,'createImageBitmap',{value:undefined});
  });
  await p.goto(pathToFileURL(path.resolve(copy)).href);
  await p.waitForSelector('html[data-loaded=true]',{timeout:6800});
  // A stopped compositor cannot execute a requestAnimationFrame timeout.
  // Watch the rendered output from outside the page as well.
  const watchdog=new Promise((_,reject)=>{
    deadline=setInterval(()=>{
      if(Date.now()-lastPaint>13500)reject(Error('no new map frame '+variant+' after '+observed+' complete layers'));
    },500);
  });
  const out=await Promise.race([watchdog,p.evaluate(async variant=>{
   const a=revisitMap(),t=a.relief,r=t.raster;
   const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve));
   const landmarks=[535,751,1391,338,5183,4824,1149,3101,252,2654,1294,7];
   const result={variant,hops:0,inputs:0,layers:[],workers:0,waits:[],chunks:0,workerKeys:0,markerCache:0,scales:[]};
   // Check every frame, including partial tile loads and zoom gestures.
   // An interior sheet is only valid in the separate Roundtable scene.
   const draw=a.draw,base=a.backdrop,sheet=r.draw,blit=a.ctx.drawImage;
   let painted=false,lastImage=null;
   result.worlds=0;result.interiors=0;result.worldFrames=0;
   a.backdrop=function(...args){painted=true;return base.apply(this,args)};
   a.ctx.drawImage=function(image,...args){
    const file=tileSource(image),tile=file.match(/\/tiles\/(?:guide-[a-f0-9]+\/)?(\d)\/(\d)\//);
    const png=file.match(/\/(underground|shadow|surface)\.png$/);
    if(tile)lastImage={layer:+tile[1],level:+tile[2]};
    if(png)lastImage={layer:['surface','underground','shadow'].indexOf(png[1]),level:-1};
    if((tile||png)&&lastImage.layer!==a.layer)throw Error('wrong map layer');
    return blit.call(this,image,...args);
   };
   r.draw=function(...args){
     if(a.layer!==3)throw Error('contours on world map '+a.layer);
     return sheet.apply(this,args);
   };
   a.draw=function(...args){
     painted=false;lastImage=null;draw.apply(this,args);
     if(this.layer!==3){
       if(!painted||t.active||a.c.dataset.terrain!=='off')throw Error('missing original background');
       result.worldFrames++;
     }
   };
   for(let pass=0;pass<(variant==='local'?1:3);pass++){
    if(pass===1||pass===2)document.querySelector('[data-action="theme"]').click();
    for(const i of (pass===1?[...landmarks].reverse():landmarks)){
     const point=a.m.pin(i);t.reset();a.focus(point,12,0);t.anchor=i;
     await tick();
     const box=a.c.getBoundingClientRect();
     for(const step of [-85,-80,63,-74,-81,56,-85,-56]){
       a.c.dispatchEvent(new WheelEvent('wheel',{bubbles:true,cancelable:true,deltaY:step,clientX:box.x+box.width*.48,clientY:box.y+box.height*.5}));
       result.inputs++;await tick();
     }
     const ended=performance.now();
     // Drop a worker while a paint is in progress and require recovery.
     if(variant==='interrupted'&&pass===1&&point[0]===3){
       if(!r.worker)throw Error('worker missing before simulated interruption');
       r.worker.onerror({preventDefault(){}});
     }
     const indoor=point[0]===3;
     const ready=()=>indoor?
       !t.pending&&!t.queue.length&&!r.busy&&r.latest&&a.c.dataset.terrain==='ready'&&r.picture?.view.stamp===r.latest.view.stamp:
       lastImage?.layer===point[0]&&lastImage.level===a.texture.wanted&&a.crisp&&!t.active&&!r.latest&&a.zoom<=a.relief.limit()+.001;
     while(a.moving||a.raf||!ready()){
       if(performance.now()-ended>4600)throw Error('map did not settle '+[variant,pass,i,a.layer,t.world,t.failed.size,t.pending,t.queue.length,r.errors.size,a.c.dataset.terrain].join(' '));
       await tick();
     }
     if(a.layer!==point[0]||Math.abs(a.dpr-devicePixelRatio)>.0001||t.failed.size||r.errors.size)throw Error('stale map '+variant+' '+i);
     if(indoor){
       const v=r.picture.view;
       if(v.layer!==a.layer||v.world!==t.world||v.dawn!==(pass!==1)||Math.abs(v.ratio-a.dpr)>.0001||v.moving)throw Error('stale interior '+variant);
       result.interiors++;if(r.worker)result.workers++;
     }else result.worlds++;
     result.hops++;console.log('map-ready '+result.hops);
     result.waits.push(Math.round(performance.now()-ended));
     if(!result.layers.includes(a.layer))result.layers.push(a.layer);
     result.chunks=Math.max(result.chunks,t.memo.size);
     result.workerKeys=Math.max(result.workerKeys,r.keys.size);
     result.markerCache=Math.max(result.markerCache,a.badges.size);
     if(!result.scales.includes(a.dpr))result.scales.push(a.dpr);
    }
   }
   if(document.querySelectorAll('link[href*="tiles/relief/"],span[id^="relief-"]').length)throw Error('unreleased tile carriers');
   return result;
  },variant)]);
  assert.equal(observed,out.hops);
  assert.equal(out.layers.length,4);
  assert.equal(out.hops,variant==='local'?12:36);
  assert.equal(out.inputs,8*out.hops);
  assert.equal(out.worlds,out.hops*11/12);
  assert.equal(out.interiors,out.hops/12);
  assert.ok(out.worldFrames>=out.worlds*8);
  if(variant==='ordinary')assert.equal(out.workers,out.interiors);
  if(variant==='local')assert.equal(out.workers,0);
  if(variant==='interrupted')assert.ok(out.workers>0&&out.workers<out.interiors);
  assert.ok(out.markerCache<=152&&out.chunks<=58&&out.workerKeys<=58);
  assert.deepEqual(faults,[]);
  console.log('PASS',variant,out.hops,'changes',out.inputs,'inputs',Math.max(...out.waits),'ms max settle',out.worldFrames,'original map frames',out.interiors,'indoor plans');
  return out;
 }finally{clearInterval(deadline);await p.close()}
}
(async()=>{
 const b=await chromium.launch({channel:'msedge',headless:true,args:['--disable-background-networking','--no-first-run']});
 try{
  const rows=[];
  for(const mode of ['ordinary','interrupted','local'])rows.push(await visit(b,mode));
  fs.writeFileSync('work/revisit-summary.json',JSON.stringify(rows));
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack?.slice(0,570));process.exitCode=1});
