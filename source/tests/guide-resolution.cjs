'use strict';
// Reproduce the Chapel of Anticipation at the reported window size. Check
// real screen samples between markers in addition to tile level and coverage.
const {openGuide}=require('./guide-simple.cjs'),assert=require('node:assert/strict'),sharp=require('sharp');

function probe(){
 const a=atlas,t=a.texture;
 let frames=0,blocks=[],overviews=0;
 const notify=t.notify;
 let decoded=false,observe=false,boundary=null;
 const draw=a.backdrop,blit=a.ctx.drawImage;
 a.backdrop=function(...args){
   frames++;blocks=[];overviews=0;
   const out=draw.apply(this,args);
   if(observe&&!boundary)boundary={blocks:blocks.length,overviews,moving:a.moving,wanted:t.wanted};
   return out;
 };
 a.ctx.drawImage=function(img,...args){
   const src=tileSource(img);
   if(src.includes('/tiles/guide-')){
     if(src.endsWith('/overview.webp'))overviews++;
     else{
       const [,l,z]=src.match(/\/guide-[a-f0-9]+\/(\d)\/(\d)\//);
       const [, ,sw,sh, , ,w,h]=args;
       blocks.push({l:+l,z:+z,k:Math.max(w/sw,h/sh)*a.dpr});
     }
   }
   return blit.call(this,img,...args);
 };
 window.detailTest={
   deferPaint(){
     // Let actual files decode, then deliver a wheel before their scheduled
     // repaint. The cache can contain the full view while level is still -1.
     t.notify=()=>{decoded=true};
     for(const key of t.pool.keys())t.drop(key);
     a.focus(a.m.pin(751),1.25);
   },
   pending(){return decoded&&!a.raf&&!t.fetching.size&&!t.queue.size&&t.pool.size>0},
   firstMove(){
     t.notify=notify;observe=true;
     const rect=a.c.getBoundingClientRect();
     a.c.dispatchEvent(new WheelEvent('wheel',{clientX:rect.left+a.w/2,clientY:rect.top+a.h/2,
       deltaY:-33,bubbles:true,cancelable:true}));
     return t.wanted;
   },
   boundary(){return boundary},
   place(x,y){
     a.focus(a.m.pin(0),7);
     const rect=a.c.getBoundingClientRect();
     a.x-=(x-rect.left-a.w*.5)/a.k;
     a.y-=(y-rect.top-a.h*.5)/a.k;
     a.clamp();a.request();
   },
   ready(){return !a.raf&&!a.moving&&a.crisp&&t.level===t.wanted&&!t.fetching.size&&!t.queue.size},
   read(){
     const rect=a.c.getBoundingClientRect(),[x,y]=a.screen(a.nd(0));
     const marks=a.hits.filter(h=>Math.hypot(h.x-x,h.y-y)*a.dpr<=155);
     return {
       frames,x:x+rect.left,y:y+rect.top,marks:marks.length,zoom:a.zoom,max:a.relief.limit(),
       dpr:a.dpr,physical:a.k*a.frames[0][0]*a.dpr,level:t.level,failed:t.failed.size,
       active:a.relief.active,source:blocks.length,overviews,ratio:Math.max(0,...blocks.map(q=>q.k)),
       mixed:blocks.some(q=>q.l||q.z!==t.wanted),tracked:a.target,
       text:$('keyline').innerText,plus:document.querySelector('[data-action="zoom-in"]').disabled
     }
   },
   ceiling(){
     const count=frames;
     for(let i=0;i<100;i++)a.scale(1.16);
     return !a.moving&&!a.raf&&frames===count;
   },
   cluster(){
     const h=a.hits.find(t=>t.ids.length>1&&t.x>0&&t.x<a.w&&t.y>0&&t.y<a.h);
     if(!h)return false;
     const zoom=a.zoom;a.choose(h);
     return !$('group').hidden&&cluster?.length>=h.ids.length&&a.zoom===zoom;
   },
   // A broken optional level must fall back to registered lower levels
   // and immediately revise the allowed scale. Do not modify a real file.
   loseDetail(){
     const decode=Image.prototype.decode;
     Image.prototype.decode=function(){
       if(/\/guide-[a-f0-9]+\/0\/0\//.test(this.src))return Promise.reject(Error('missing tile'));
       return decode.apply(this,arguments);
     };
     for(const key of t.pool.keys())t.drop(key);
     a.request();
   }
 };
}
async function contrast(p,x,y){
 // Chapel bridge and western wall. Keep the gold label and the three
 // nearby pins out of the sample so they cannot mask a blurry background.
 const ratio=await p.evaluate(()=>devicePixelRatio);
 const width=295,height=180;
 const png=await p.screenshot({clip:{x:x-270/ratio,y:y-305/ratio,width:width/ratio,height:height/ratio}});
 const {data:g,info}=await sharp(png).grayscale().raw().toBuffer({resolveWithObject:true});
 const a=[],n=info.width;
 for(let v=1;v<info.height-1;v++)for(let u=1;u<n-1;u++){
   const i=v*n+u;
   a.push(.5*Math.hypot(g[i-1]-g[i+1],g[i-n]-g[i+n]));
 }
 a.sort((a,b)=>a-b);
 return +a[Math.floor(a.length*.95)].toFixed(1);
}
async function screen(width,height,dpr){
 const {b,p,errors,act,nav}=await openGuide({width,height},dpr,null,probe);
 const settle=async()=>{
   await p.waitForFunction(()=>detailTest.ready(),null,{timeout:8500});
   return p.evaluate(()=>detailTest.read());
 };
 const x=Math.round(width*.55),y=Math.round(height*.62155);
 try{
   await settle();
   await act('follow-plan',null,'#railBody');await nav('explore');
   if(dpr===2){
     await settle();
     await p.evaluate(()=>detailTest.deferPaint());
     await p.waitForFunction(()=>detailTest.pending());
     const prior=await p.evaluate(()=>detailTest.firstMove());
     await settle();
     const f=await p.evaluate(()=>detailTest.boundary());
     assert.ok(f?.moving&&f.wanted>prior,'exercise a level change on the first wheel');
     assert.ok(f.blocks>0&&!f.overviews,'cached detail was replaced by an overview before paint');
     console.log('PASS first wheel between decode and paint, cached tiles',f.blocks);
   }
   await p.evaluate(args=>detailTest.place(...args),[x,y]);await settle();
   await p.mouse.move(x,y);
   for(let j=0;j<9;j++)await p.mouse.wheel(0,-152);
   await p.mouse.move(width-165,height-197);
   await p.waitForFunction(()=>detailTest.read().plus&&document.getElementById('toast').hidden);
   const r=await settle();
   assert.equal(r.dpr,dpr);
   assert.equal(r.level,0);assert.equal(r.tracked,0);
   assert.ok(!r.failed&&!r.mixed&&!r.active&&!r.overviews&&r.source>1);
   assert.ok(Math.abs(r.zoom-r.max)<.00001&&Math.abs(r.physical-5)<.001);
   assert.ok(r.ratio>1.24&&r.ratio<=1.25001,'oversampling '+r.ratio);
   assert.ok(Math.hypot(r.x-x,r.y-y)<.02,'drift '+r.x+' '+r.y);
   assert.doesNotMatch(r.text,/高清地图|备用底图/);
   assert.ok(await p.evaluate(()=>detailTest.ceiling()),'still redrawing at maximum zoom');
   const value=await contrast(p,x,y);
   assert.ok(value>12,'Chapel bridge appears blurred, gradient p95 '+value);
   if(width===2560&&dpr===1){
     assert.ok(r.marks>=4,'four Chapel markers should be visible separately');
     await p.screenshot({path:'work/guide-chapel-2560.png'});
     assert.equal(await p.evaluate(()=>detailTest.cluster()),true,'maximum-zoom group chooser');
   }
   console.log('PASS Chapel',width,height,'DPR',dpr,'anchor',x,y,'gradient p95',value,'blocks',r.source);
   if(dpr===2){
     await p.evaluate(()=>detailTest.loseDetail());
     const coarse=await settle();
     assert.equal(coarse.level,1);assert.equal(coarse.failed,1);
     assert.ok(Math.abs(coarse.physical-2.5)<.001&&coarse.ratio<=1.25001);
     await p.setViewportSize({width:width+120,height:height+97});
     await p.waitForTimeout(120);
     assert.ok((await settle()).physical<=2.501);
     console.log('PASS missing level, resize and recomputed maximum');
   }
   assert.deepEqual(errors,[]);
 }finally{await b.close()}
}
(async()=>{await screen(2560,1271,1);await screen(1280,720,2)})()
 .catch(e=>{console.error(e.stack.slice(0,580));process.exitCode=1});
