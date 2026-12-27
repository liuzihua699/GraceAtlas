// Terrain-only painter. Its worker never sees player data, guide text or input.
class ContourSheet {
 constructor(){this.tiles=new Map()}
 static async decode(packed){
   let bytes;
   if(typeof Uint8Array.fromBase64==='function')bytes=Uint8Array.fromBase64(packed);
   else{
     const raw=atob(packed);bytes=new Uint8Array(raw.length);
     for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
   }
   const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
   const [step,border,rows]=await new Response(stream).json();
   return {step,outer:new Path2D(border),bands:rows.map(([y,p])=>({y,path:new Path2D(p)})),bytes:packed.length};
 }
 async paint(job,local=false){
   const {view:v,parts,supply}=job,{width,height,w,h,k,x,y,layer,ratio}=v;
   this.world=v.world;this.lock=v.lock;this.isolate=v.isolate;this.dawn=v.dawn;
   const a=this.a={w,h,k,frames:v.frames,screen:p=>[(p[0]-x)*k+w/2,(p[1]-y)*k+h/2]};
   const patches=[];
   for(const [g,name] of parts){
     const t=this.tiles.get(name)||await ContourSheet.decode(supply[name]);
     this.tiles.delete(name);this.tiles.set(name,t);patches.push({g,t});
   }
   let bytes=0;
   for(const [name,t]of [...this.tiles.entries()].reverse()){
     bytes+=t.bytes;
     if(bytes>5000000||this.tiles.size>56)this.tiles.delete(name);
   }
   // After transferToImageBitmap the worker still owns the empty canvas.
   // Keep one surface per resolution profile. A new context for every
   // position can exhaust GPU resources while switching layers at HiDPI.
   const key=v.moving?'motionSheet':'stillSheet';
   let canvas=local?document.createElement('canvas'):this[key];
   if(!canvas)canvas=this[key]=new OffscreenCanvas(width,height);
   if(canvas.width!==width)canvas.width=width;
   if(canvas.height!==height)canvas.height=height;
   const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:local||!!v.moving||!!v.large});
   if(!ctx)throw Error('terrain context unavailable');
   ctx.setTransform(ratio,0,0,ratio,0,0);
   this.drawLayer(ctx,v.unit,1,v.focus,patches,layer);
   const bitmap=local?canvas:canvas.transferToImageBitmap();
   return {bitmap,keys:Array.from(this.tiles.keys())};
 }
 drawLayer(c,unit,alpha,focus,patches,l){
   const a=this.a;
   c.save();c.globalAlpha=alpha;
   const ink=c.createLinearGradient(0,0,a.w,a.h);
   const dawn=this.dawn;
   ink.addColorStop(0,dawn?'#cddbd3':'#102525');ink.addColorStop(1,dawn?'#bdcec6':'#0e1d1e');
   c.fillStyle=ink;c.fillRect(0,0,a.w,a.h);
   this.grid(c,unit);
   c.restore();
   patches.sort((a,b)=>(a.g.world===this.world)-(b.g.world===this.world));
   for(const {g,t}of patches){
     const [left,bottom]=a.screen(g.p),f=a.frames[l],s=a.k*.25,d=f[0]*s;
     c.save();
     c.transform(f[0]*s,f[3]*s,f[1]*s,f[4]*s,left,bottom);
     c.lineJoin='round';c.lineCap='round';
     c.translate(-.2,-.2);c.scale(1024.4/1023,1024.4/1023);
     const clipInside=(amount)=>{const b=amount/d+.54;c.beginPath();c.rect(b,b,1023-b*2,1023-b*2);c.clip()};
     const active=g.world===this.world;
     const opacity=alpha*(active||l===1&&!this.lock?1:.5);
     const gap=y=>Math.max(0,Math.abs(y+t.step*.5-focus)-t.step*.5);
     const bands=(active&&(this.isolate||this.world.length>3))?[...t.bands].sort((p,q)=>gap(q.y)-gap(p.y)):t.bands;
     // Occupied surface first, then height bands and a restrained outline.
     c.fillStyle=dawn?(this.isolate?'#b4c8bc':active?'#e7dfc4':'#d6d8c5'):this.isolate?'#203333':active?'#304441':'#283c3c';c.globalAlpha=opacity;c.fill(t.outer,'evenodd');
     for(const item of bands){
       const delta=gap(item.y);
       if(this.isolate&&delta>4.5)continue;
       const q=Math.sin((item.y+21)*.034),tint=Math.cos((item.y-20)*.019);
       const close=active&&delta<=2.5,emphasis=close&&(this.isolate||this.world.length>3);
       const hue=Math.round(112+q*19+tint*9);
       const light=Math.round(31+tint*4+q*2)+(close&&this.isolate?9:0);
       c.fillStyle=dawn?(emphasis?'#ffedab':'hsl('+Math.round(58+q*14+tint*9)+' 34% '+(80+(light-31)*.9)+'%)'):emphasis?(this.isolate?'#99a979':'#87946a'):'hsl('+hue+' 14% '+light+'%)';
       c.globalAlpha=opacity*(active&&this.world.length>3&&!this.isolate&&delta>8?.58:1);
       if(emphasis){
          c.save();clipInside(1.55);
          c.strokeStyle=dawn?'#866431':'#081f1d';c.lineWidth=Math.min(9,3.1/d);c.stroke(item.path);c.restore();
       }
       c.fill(item.path,'evenodd');
       c.save();clipInside(emphasis?1:.72);
       c.globalAlpha=opacity*(emphasis?.86:this.isolate?.45:.25);
       c.lineWidth=Math.min(3,(emphasis?1.2:.74)/d);c.strokeStyle=dawn?(emphasis?'#925a0f':'#626244'):emphasis?'#f5dfa1':'#d9d3a5';c.stroke(item.path);c.restore();
     }
     if(!this.isolate){
       clipInside(1.55);
       c.globalAlpha=opacity*.77;c.lineWidth=Math.min(8,2.7/d);c.strokeStyle=dawn?'#ffffef':'#0d2322';c.stroke(t.outer);
       c.globalAlpha=opacity*(this.world.length>3?.4:.69);c.lineWidth=Math.min(4,1.04/d);c.strokeStyle=dawn?'#50654f':'#dfd5a9';c.stroke(t.outer);
     }
     c.restore();
   }
 }
 grid(c,unit){
   const a=this.a;
   const cell=unit*(unit<.4?200:unit<1?100:unit<2.4?50:unit<5?25:unit<11?10:unit<28?5:2);
   const [ox,oy]=a.screen([500,500]);
   c.beginPath();c.strokeStyle=this.dawn?'#3156431c':'#abc3ac1a';c.lineWidth=.75;
   for(let x=ox%cell;x<a.w;x+=cell){c.moveTo(x,0);c.lineTo(x,a.h)}
   for(let y=oy%cell;y<a.h;y+=cell){c.moveTo(0,y);c.lineTo(a.w,y)}
   c.stroke();
 }
}
function paintWorker(){
 const sheet=new ContourSheet();
 // Start the worker during the existing idle callback and let Chromium
 // initialise its accelerated surface before the first detailed map view.
 try{
   const sample=new OffscreenCanvas(80,80);
   const ctx=sample.getContext('2d',{alpha:false});
   const shape=new Path2D('M0 70 20 10 40 18 60 11 73 66 20 79Z M32 28 58 29 51 54 29 58Z');
   ctx.fill(shape,'evenodd');ctx.stroke(shape);
   sample.transferToImageBitmap().close();
 }catch{}
 self.onmessage=async e=>{
   try{
     const result=await sheet.paint(e.data);
     self.postMessage(result,[result.bitmap]);
   }catch{self.postMessage({failed:true})}
 };
}
// A fallback browser returns a regular HTMLCanvasElement instead of an
// ImageBitmap. Release its backing store as soon as a newer frame is ready.
function closeTerrainBitmap(bitmap){
 if(!bitmap)return;
 if(typeof bitmap.close==='function')bitmap.close();
 else if(bitmap instanceof HTMLCanvasElement)bitmap.width=bitmap.height=1;
}
class TerrainRenderer {
 constructor(atlas){
   this.a=atlas;this.busy=null;this.latest=null;this.picture=null;this.keys=new Set();this.errors=new Set();
   this.offline=null;this.worker=null;this.tried=false;this.timer=0;
 }
 dispose(){
   this.disposed=true;this.tried=true;clearTimeout(this.timer);clearTimeout(this.hold);
   this.worker?.terminate();this.worker=null;this.busy=null;this.latest=null;
   closeTerrainBitmap(this.picture?.bitmap);this.picture=null;this.keys.clear();this.errors.clear();
   this.offline?.tiles.clear();this.offline=null;
 }
 start(){
   if(this.tried)return;
   this.tried=true;
   if(typeof Worker==='undefined'||typeof OffscreenCanvas==='undefined'||!OffscreenCanvas.prototype.transferToImageBitmap)return;
   const code=ContourSheet.toString()+'\n('+paintWorker.toString()+')()';
   const addr=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
   try{
    const worker=new Worker(addr,{name:'GraceAtlas-Terrain'});
    worker.onmessage=e=>{if(this.worker===worker)this.finish(e.data);else e.data.bitmap?.close?.()};
    worker.onmessageerror=()=>this.fallback();
    worker.onerror=e=>{e.preventDefault();this.fallback()};
    this.worker=worker;
   }catch{this.worker=null}
   finally{URL.revokeObjectURL(addr)}
 }
 fallback(){
   if(!this.worker)return;
   this.worker.terminate();this.worker=null;this.busy=null;this.keys.clear();
   clearTimeout(this.timer);this.post();
 }
 post(){
   if(this.disposed||this.busy||!this.latest||this.latest.waiting||this.picture?.view.stamp===this.latest.view.stamp)return;
   this.start();
   const {view,patches}=this.latest;
   if(this.errors.has(view.stamp)||!this.worker&&view.moving)return;
   const supply={},parts=patches.map(({g,t})=>{
     if(!this.keys.has(t.key))supply[t.key]=t.packed;
     return [g,t.key];
   });
   this.busy=view;
   if(this.worker){
     try{
       this.worker.postMessage({view,parts,supply});
       this.timer=setTimeout(()=>this.fallback(),12000);
     }catch{this.fallback()}
   }else{
     // Older browsers use the identical code once input has settled.
     if(!this.offline)this.offline=new ContourSheet();
     setTimeout(()=>this.offline?.paint({view,parts,supply},true).then(d=>this.finish(d),()=>this.finish({failed:true})),0);
   }
 }
 finish(data){
   if(this.disposed||!this.busy){closeTerrainBitmap(data.bitmap);return}
   clearTimeout(this.timer);
   if(data.failed&&this.worker){this.fallback();return}
   const v=this.busy;this.busy=null;
   if(data.failed){this.errors.add(v.stamp);this.keys.clear();this.a.request();return}
   this.keys=new Set(data.keys);
   if(this.latest?.view.group===v.group){
     closeTerrainBitmap(this.picture?.bitmap);
     this.picture={view:v,bitmap:data.bitmap};
   }else closeTerrainBitmap(data.bitmap);
   this.a.request();this.post();
 }
 skip(){
   clearTimeout(this.hold);this.hold=0;this.latest=null;
   if(this.a.c.dataset.terrain!=='off')this.a.c.dataset.terrain='off';
 }
 draw(c,relief,unit,alpha,focus,patches){
   const a=this.a,l=a.layer,day=daylight(),moving=a.moving;
   const group=[day,l,relief.world,relief.lock,relief.isolate,relief.isolate?focus:0].join(':');
   const ratio=moving?Math.min(a.dpr,.82):a.dpr;
   const margin=moving?64:32;
   const width=Math.ceil((a.w+margin*2)*ratio),height=Math.ceil((a.h+margin*2)*ratio);
   const w=width/ratio,h=height/ratio;
   const stamp=[group,width,height,ratio,a.k,a.x,a.y,Math.round(focus*2)/2,patches.map(p=>p.t.key).join(',')].join('/');
   const view={stamp,group,moving:!!moving,large:a.largeSurface,width,height,w,h,ratio,layer:l,k:a.k,x:a.x,y:a.y,frames:a.frames,unit,focus,dawn:day,
     isolate:relief.isolate,lock:!!relief.lock,world:relief.world};
   const prev=this.picture,old=prev?.view;
   const same=old?.group===group;
   const q=same?a.k/old.k:1;
   const cx=same?(old.x-a.x)*a.k+a.w/2:0,cy=same?(old.y-a.y)*a.k+a.h/2:0;
   const dx=same?cx-old.w*q/2:0,dy=same?cy-old.h*q/2:0;
   // Coalesce intermediate viewports, keeping at most one active and one queued.
   const covers=same&&q>=1&&q<1.25&&dx<=-8&&dy<=-8&&dx+old.w*q>=a.w+8&&dy+old.h*q>=a.h+8;
   if(!moving||!covers||this.busy){
     // Keep the moving image until all the full-detail tiles for a stopped
     // view arrive. A mixed-resolution HiDPI repaint can be as expensive as
     // the finished image. Bound this wait in case one tile is slow.
     const waiting=!moving&&same&&(relief.pending>0||relief.queue.length>0);
     this.latest={view,patches,waiting};
     if(!waiting){
       clearTimeout(this.hold);this.hold=0;this.post();
     }else if(!this.hold){
       this.hold=setTimeout(()=>{
         this.hold=0;
         if(this.latest?.waiting){this.latest.waiting=false;this.post()}
       },180);
     }
   }
   if(!same||cx+old.w*q/2<0||cy+old.h*q/2<0||dx>a.w||dy>a.h){
     a.c.dataset.terrain='pending';return false;
   }
   c.save();c.globalAlpha=alpha;
   // Clip at the device-pixel viewport before the GPU upload. The settled
   // image is sampled at the exact display resolution, including HiDPI.
   const left=Math.max(0,dx),top=Math.max(0,dy),right=Math.min(a.w,dx+old.w*q),bottom=Math.min(a.h,dy+old.h*q);
   if(!covers&&(left>0||top>0||right<a.w||bottom<a.h)){
     c.fillStyle=day?'#c8d7cd':'#122423';c.fillRect(0,0,a.w,a.h);
   }
   // A preview is temporary and can be magnified by several times when
   // the backing canvas returns to native DPI. Filter it cheaply while the
   // worker finishes the native sheet, then copy the latter at 1:1.
   const f=old.ratio/q;
   const exact=!moving&&old.stamp===stamp&&Math.abs(f-a.dpr)<1e-6;
   c.imageSmoothingEnabled=!exact;
   c.imageSmoothingQuality='low';
   if(right>left&&bottom>top)c.drawImage(prev.bitmap,(left-dx)*f,(top-dy)*f,(right-left)*f,(bottom-top)*f,left,top,right-left,bottom-top);
   c.restore();
   const state=old.stamp===stamp&&!moving&&!relief.pending&&!relief.queue.length?'ready':'preview';
   if(a.c.dataset.terrain!==state)a.c.dataset.terrain=state;
   return true;
 }
}
