// Exercise Edge's pointer capture, native wheel delivery and two-finger
// gestures. Only the local public map and an unoccupied test profile are used.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const name=process.env.ATLAS_BENCH||'current';
assert.ok(/^[a-z0-9-]+$/.test(name));
const copy='work/gesture-control.html';
const hooks=()=>{
 tabTo('explore');
 const a=atlas;
 const at=(x,y)=>[a.x+(x-a.w/2)/a.k,a.y+(y-a.h/2)/a.k];
 const meters={ticks:[],frame:0,byType:{},tags:[],work:[],long:[]};
 const tag=label=>meters.tags.push({label,t:performance.now()});
 if(window.PerformanceObserver?.supportedEntryTypes?.includes('longtask'))
   new PerformanceObserver(t=>t.getEntries().forEach(r=>meters.long.push([r.startTime,r.duration]))).observe({type:'longtask',buffered:false});
 const wrap=(obj,key)=>{const fn=obj[key];if(!fn)return;obj[key]=function(...args){
   const t=performance.now();try{return fn.apply(this,args)}finally{const duration=performance.now()-t;
   if(duration>10)meters.work.push([key,t,Math.round(duration)])}
 }};
 for(const k of ['draw','backdrop','marker','notify'])wrap(a,k);
 for(const k of ['paint','inset'])wrap(a.relief,k);
 function sample(t){meters.ticks.push(t);meters.frame=requestAnimationFrame(sample)}
 for(const type of ['wheel','pointermove','pointerdown','pointerup','pointercancel']){
   a.c.addEventListener(type,e=>{if(e.isTrusted)meters.byType[type]=(meters.byType[type]||0)+1});
 }
 window.checkMap={
   tag,
   reset(){
     tag('reset');
     hideSide();clearSearch();atlas.relief.reset();
     filter.source='all';filter.states='any';redraw();if(a.ids!==pointGroups.all||pointGroups.all.length!==23316)throw Error('incomplete atlas');a.focus(a.m.pin(535),a.relief.limit()/4);
     const r=a.c.getBoundingClientRect();
     return {x:r.left,y:r.top,w:a.w,h:a.h};
   },
   mark(p){meters.original=at(...p);return a.zoom},
   error(p){return Math.hypot(...at(...p).map((v,j)=>(v-meters.original[j])*a.k))},
   begin(){tag('wheel');meters.ticks=[];meters.work=[];meters.long=[];meters.frame=requestAnimationFrame(sample)},
   zoom(){return a.zoom},
   finish(){
     cancelAnimationFrame(meters.frame);
     const dt=meters.ticks.slice(1).map((v,i)=>v-meters.ticks[i]).sort((u,v)=>u-v);
     const phase=t=>meters.tags.findLast(q=>q.t<=t)?.label||'start';
     const slow=meters.ticks.slice(1).map((v,j)=>[phase(meters.ticks[j]),+(v-meters.ticks[j]).toFixed(1)]).filter(s=>s[1]>36);
     return {slow,work:meters.work.map(([k,t,d])=>[phase(t),k,d]).slice(0,15),long:meters.long.map(([t,d])=>[phase(t),d]),frames:dt.length,p95:dt[Math.floor(dt.length*.95)],worst:dt.at(-1),over50:dt.filter(x=>x>50).length,
       events:meters.byType,pending:a.touches.size,selected,touches:!!a.start,ground:a.relief.active,original:a.crisp&&a.texture.level===a.texture.wanted&&a.texture.level>=0&&!a.relief.raster.worker,actualDpr:a.dpr,screenDpr:devicePixelRatio};
   }
 };
};
(async()=>{
 const script=fs.readFileSync('../艾尔登法环·赐福行旅.html','utf8')
   .replaceAll("'GraceAtlas/tiles/","'../../GraceAtlas/tiles/").replaceAll("'QuestTracker/QuestTracker/","'../../QuestTracker/QuestTracker/")
   .replace('initPage();','initPage();('+hooks.toString()+')();');
 fs.writeFileSync(copy,script);
 const b=await chromium.launch({channel:'msedge',headless:true,args:['--disable-background-networking','--no-first-run']});
 try{
   const big=process.env.ATLAS_VIEW==='uhd';
   const p=await b.newPage({hasTouch:true,viewport:big?{width:3840,height:2160}:{width:1440,height:900},locale:'zh-CN'});
   const errors=[];
   p.on('pageerror',e=>errors.push(e.message.slice(0,80)));
   p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('network')});
   const cdp=await p.context().newCDPSession(p);
   await p.goto(pathToFileURL(path.resolve(copy)).href);
   await p.waitForFunction(()=>!!window.checkMap,null,{timeout:6000});
   const reset=async()=>{
     const r=await p.evaluate(()=>checkMap.reset());
     await p.waitForTimeout(550);
     return [r,Math.floor(.43*r.w),Math.floor(.57*r.h)];
   };
   const [rect,cx,cy]=await reset(),u=Math.round(cx+rect.x),v=Math.round(cy+rect.y),x=u-rect.x,y=v-rect.y;
   const drift={},error=async(x,y)=>+((await p.evaluate(t=>checkMap.error(t),[x,y])).toFixed(2));
   const remember=(x,y)=>p.evaluate(t=>checkMap.mark(t),[x,y]);
   const sx=await remember(x,y);
   await p.mouse.move(u,v);
   await p.evaluate(()=>checkMap.begin());
   for(let i=0;i<12;i++)await p.mouse.wheel(0,-31);
   await p.waitForFunction(z=>checkMap.zoom()>2.2*z,sx,{timeout:2800});
   drift.wheel=await error(x,y);
   await p.evaluate(()=>checkMap.tag('drag'));await p.mouse.down();
   await p.mouse.move(u+104,v-58,{steps:24});
   drift.drag=await error(x+104,y-58);
   const z=await p.evaluate(()=>checkMap.zoom());
   await p.mouse.wheel(0,-112);
   await p.waitForFunction(z=>checkMap.zoom()>z*1.15,z,{timeout:2400});
   await p.mouse.move(u+140,v-64,{steps:7});
   drift.dragWheel=await error(x+140,y-64);
   await p.mouse.move(u-90,v+43,{steps:38});
   await p.mouse.up();
   drift.dragReturn=await error(x-90,y+43);
   await reset();await remember(x,y);
   const touch=(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([id,x,y])=>({id,x,y,radiusX:2,radiusY:2,force:.75}))});
   await p.evaluate(()=>checkMap.tag('pinch'));
   await touch('touchStart',[[1,u-60,v],[2,u+60,v]]);
   for(let k=1;k<=18;k++)await touch('touchMove',[[1,u-60-2*k,v-k],[2,u+60+6*k,v-k]]);
   await p.waitForTimeout(85);
   drift.pinch=await error(x+36,y-18);
   const pinchZoom=await p.evaluate(()=>checkMap.zoom());
   await p.evaluate(()=>checkMap.tag('pan'));
   await touch('touchEnd',[[2,u+168,v-18]]);
   await remember(x-96,y-18);
   for(let k=1;k<=10;k++)await touch('touchMove',[[1,u-96+5*k,v-18+3*k]]);
   await p.waitForTimeout(85);
   drift.remaining=await error(x-46,y+12);
   await touch('touchEnd',[]);
   await touch('touchStart',[[1,u,v]]);
   await touch('touchCancel',[]);
   await p.evaluate(()=>checkMap.tag('settling'));
   await p.waitForTimeout(700);
   const summary={drift,pinchZoom,...await p.evaluate(()=>checkMap.finish())};
   console.log(JSON.stringify(summary));
   fs.writeFileSync('work/gesture-'+name+'.json',JSON.stringify(summary));
   assert.deepEqual(errors,[]);
   assert.ok(summary.frames>=50&&summary.events.wheel>=10&&summary.events.pointermove>=70);
   assert.ok(!summary.pending&&!summary.touches&&summary.selected<0&&!summary.ground&&summary.original);
   assert.ok(summary.actualDpr===summary.screenDpr);
   if(name!=='before'){
     assert.ok(Math.abs(pinchZoom/sx-2.2)<.01,'pinch ratio');
     assert.ok(Object.values(drift).every(x=>x<1.55),'anchor drift');
     console.log('PASS native wheel, anchored mouse drag through zoom, pinch centroid, remaining finger pan, cancel and full DPI');
   }
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack?.slice(0,500));process.exitCode=1});
