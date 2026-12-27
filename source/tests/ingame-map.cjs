'use strict';
const {boot}=require('./ingame-view.cjs'),fs=require('node:fs'),assert=require('node:assert/strict');
const N=require('../../data/book.json').nodes;
const a=4096,back=8192,x=16384,y=32768;
const output=[];
async function sample(width,height,dpr){
 const {p,b,issues,reload,live,show,pad,log,scene}=await boot({width,height},dpr,true);
 try{
   await reload();await live(N[751].xyz,{76101:true},N[751].block);await show();await pad(a);
   const check=(await log()).filter(q=>q.type==='target').at(-1);
   assert.ok(check);await show();await pad(y);await pad(64);await p.waitForTimeout(170);
   const view=()=>p.evaluate(()=>[qa.atlas.layer,qa.atlas.x,qa.atlas.y,qa.atlas.zoom]);
   const before=await view();
   await pad(x);await pad(back);assert.deepEqual(await view(),before);
   await pad(x);for(let n=0;n<4;n++)await pad(2);await pad(a);
   assert.deepEqual(await view(),before);assert.equal(await scene(),'map');
   await p.evaluate(()=>qa.all());await p.waitForTimeout(390);
   const data=await p.evaluate(async goal=>{
     const {N,Pad,atlas:m,model,tracking,data}=qa;
     const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
     const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
     const flags=Object.fromEntries(data.signals.map(id=>[id,false]));
     flags[76101]=true;
     const keys=Object.keys(flags),hero=N[751];
     for(let k=keys.length;k<7431;k++){keys.push(String(2150000000+k));flags[keys.at(-1)]=false}
     const row={type:'live',slot:8,cycle:0,level:38,map:hero.block,xyz:hero.xyz,flags,geometry:{}};
     const path=Array.from({length:1260},(_,i)=>[hero.xyz[0]+i*.13,hero.xyz[1],hero.xyz[2]+i*.19]);
     const observe=(o,key,arr)=>{const fn=o[key];o[key]=function(...args){const start=performance.now();const r=fn.apply(this,args);arr.push(performance.now()-start);return r}};
     const stats=values=>{const s=[...values].sort((a,b)=>a-b),at=q=>Math.round(s[Math.min(s.length-1,Math.floor(s.length*q))]*100)/100;
       return {n:s.length,median:at(.5),p95:at(.95),max:at(1),over50:s.filter(x=>x>50).length}};
     const frames=[],live=[],signals=[],drawing=[],layer=[],marks=[],card=[];
     observe(m,'draw',drawing);observe(m,'backdrop',layer);observe(qa.A,'model',card);
     const start=m.zoom,count=m.ids.length;
     let peak=0,minDpr=m.dpr,hi=0,peakHits=0;
     for(let i=0;i<189;i++){
       const tick=performance.now();
       if(i%9===0){
         const t=performance.now(),xyz=hero.xyz.map((q,j)=>j===0?q+i*.05:q);
         if(i%45===0)flags[keys[i+24]]=true;
         test.post({...row,flags:{...flags},xyz});
         test.post({type:'signal',status:'距目的地 '+(209-i)+' 米',ready:true,connected:true,target:goal});
         live.push(performance.now()-t);
         if(model().sample.xyz[0]!==xyz[0]||model().flags[keys[24]]!==true)throw Error('stale data');
         if(i%27===0){
           const then=performance.now();
           test.post({type:'path',target:goal,map:hero.block,points:path,actions:[]});signals.push(performance.now()-then);
         }
       }
       test.frame(0,{rx:.31,rt:i<110?1:0,lt:i<110?0:1},17);
       await frame();minDpr=Math.min(minDpr,m.dpr);peak=Math.max(peak,m.zoom);peakHits=Math.max(peakHits,m.hits.length);
       frames.push(performance.now()-tick);
     }
     test.frame();await sleep(510);await frame();
     const end=m.zoom;
     const snap=m.hits.length;
     if(!Pad.mapZone()||qa.wireTarget()!==goal||tracking()<0)throw Error('route changed');
     const normal=[m.dpr,m.c.width,m.c.height];const maxIds=m.ids.length;
     for(let n=0;n<4;n++){test.frame(512);test.frame(0);await frame();marks.push(m.layer)}
     return {count,maxIds,start,peak,end,flags:keys.length,frames:stats(frames),live:stats(live),draw:stats(drawing),tiles:stats(layer),model:stats(card),route:stats(signals),normal,minDpr,marks,snap,peakHits};
   },check.id);
   console.log('zoom',width*dpr,height*dpr,'p95 ms',data.frames.p95,'max',data.frames.max,'over50',data.frames.over50,'draw',data.draw.p95,'live',data.live.p95,'maxIds',data.maxIds);
   output.push({width,height,dpr,...data});
   assert.ok(data.count>21000&&data.maxIds===data.count);
   assert.ok(data.peak>data.start*4&&data.end<data.peak*.4);
   assert.equal(data.live.n,21);assert.equal(data.route.n,7);assert.ok(data.snap>1&&data.peakHits>5);
   assert.deepEqual(data.normal,[dpr,width*dpr,height*dpr]);assert.deepEqual(data.marks,[1,2,3,0]);
   if(dpr>1)assert.ok(data.minDpr<dpr);
   await p.evaluate(()=>{test.post({type:'hotkey',action:'suspend'})});await show();
   assert.equal(await p.evaluate(()=>qa.Pad.mapZone()),false);await pad(y);await p.waitForTimeout(120);
   await pad(8);await p.waitForTimeout(100);
   const match=await p.evaluate(()=>{
     const m=qa.atlas;const h=m.hits.toSorted((a,b)=>Math.hypot(a.x-m.w/2,a.y-m.h/2)-Math.hypot(b.x-m.w/2,b.y-m.h/2))[0];
     return {d:h&&Math.hypot(h.x-m.w/2,h.y-m.h/2),text:document.getElementById('padTarget').textContent};
   });
   assert.ok(match.d!=null&&match.d<=90&&/引导|展开|查看/.test(match.text),JSON.stringify(match));
   if(dpr>1){
     const colors=await p.evaluate(()=>{
       const map=new qa.JourneyMap(),w=innerWidth,h=innerHeight,ratio=Math.sqrt(1540000/(w*h));
       const canvas=document.createElement('canvas');
       canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
       const ctx=canvas.getContext('2d',{willReadFrequently:true});
       const frame={w,h,dpr:ratio,c:canvas,moving:true,largeSurface:true};
       const paint=cached=>{
         ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#a39163';ctx.fillRect(0,0,canvas.width,canvas.height);
         ctx.setTransform(ratio,0,0,ratio,0,0);
         if(cached)map.tone(frame,ctx,true);else map.shade(ctx,w,h,true);
         return ctx.getImageData(0,0,canvas.width,canvas.height).data;
       };
       const ref=paint(false),img=paint(true),tint=map.tint;
       map.tone(frame,ctx,true);
       const reused=tint===map.tint;
       let worst=0,mean=0;
       for(let i=0;i<ref.length;i+=4){
         const diff=Math.max(Math.abs(ref[i]-img[i]),Math.abs(ref[i+1]-img[i+1]),Math.abs(ref[i+2]-img[i+2]));
         worst=Math.max(worst,diff);mean+=diff;
       }
       return {samples:ref.length/4,worst,mean:Math.round(mean*400/ref.length)/100,reused};
     });
     assert.ok(colors.reused&&colors.worst<=3&&colors.mean<=1.5,JSON.stringify(colors));
     console.log('PASS cached vignette and native comparison',JSON.stringify(colors));
   }
   assert.deepEqual(issues,[]);
 }finally{await b.close()}
}
(async()=>{
 await sample(1440,810,1);await sample(1920,1080,2);await sample(3840,2160,1);
 fs.writeFileSync('work/ingame-map.json',JSON.stringify(output,null,2));
 console.log('PASS trigger movement, four layers, D-pad snap, filter, viewport and pixel recovery, 63 updates, 21 routes');
})().catch(e=>{console.error(e.stack?.slice(0,550));process.exitCode=1});
