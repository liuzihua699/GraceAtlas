// The browser decodes local WebP directly, including on file://. A guide
// pyramid uses the same registered picture from overview to closest view.
const texturePyramid=JSON.parse(document.getElementById('texturePyramid').textContent);
document.getElementById('texturePyramid').remove();
class TextureAtlas {
 constructor(notify,cache=52){
   this.notify=notify;this.pool=new Map();this.fetching=new Set();this.queue=new Map();
   this.unavailable=new Set();this.failed=new Set();this.level=this.wanted=-1;
   this.covered=false;this.scale=0;
   // Count decoded pixels, not just the number of files, on larger tiles.
   this.limit=texturePyramid.guide?Math.ceil(cache*512**2/texturePyramid.guide.step**2):cache;
 }
 drop(key){
   this.pool.get(key)?.close?.();
   this.pool.delete(key);
 }
 dispose(){
   this.closed=true;this.queue.clear();
   for(const key of this.pool.keys())this.drop(key);
 }
 source(l){
   const g=texturePyramid.guide;
   if(g?.layers[l]&&g.layers[l].some((_,z)=>!this.failed.has(l+'/'+z)))return g;
   if(texturePyramid.layers[l]&&!this.unavailable.has(l))return texturePyramid;
   return null;
 }
 has(l){return !!this.source(l)}
 finest(l,s=this.source(l)){
   if(!s)return null;
   return s.directory?s.layers[l].find((_,z)=>!this.failed.has(l+'/'+z)):s.layers[l][0];
 }
 tile(source,layer,z,x,y,priority,request){
   const key=(source.directory?source.directory+'/':'')+layer+'/'+z+'/'+x+'-'+y;
   const im=this.pool.get(key);
   if(im){this.pool.delete(key);this.pool.set(key,im);return im}
   if(request&&!this.fetching.has(key))this.queue.set(key,{source,layer,z,x,y,priority});
   return null;
 }
 pump(){
   while(!this.closed&&this.queue.size&&this.fetching.size<(this.parallel||2)){
     let key,first=Infinity;
     for(const [k,t]of this.queue)if(t.priority<first){key=k;first=t.priority}
     const {source,layer,z,x,y}=this.queue.get(key);
     this.queue.delete(key);
     if(this.pool.has(key)||source!==this.source(layer)||source.directory&&this.failed.has(layer+'/'+z))continue;
     this.fetching.add(key);
     const im=new Image();
     im.decoding='async';im.src='GraceAtlas/tiles/'+key+'.webp';
     const decoded=im.decode?im.decode():new Promise((resolve,reject)=>{im.onload=resolve;im.onerror=reject});
     decoded.then(async()=>{
       if(this.closed)return;
       const {step,gutter}=source,[w,h]=source.layers[layer][z];
       const size=(n,t)=>Math.min(n,(t+1)*step+gutter)-Math.max(0,t*step-gutter);
       if(im.naturalWidth!==size(w,x)||im.naturalHeight!==size(h,y))throw Error('map tile extent');
       // Materialize decoded pixels before the final large canvas blit.
       // Keep the HTML image as a fallback in file viewers without bitmaps.
       let image=im;
       if(source.directory&&typeof createImageBitmap==='function'){
         try{image=await createImageBitmap(im)}catch{/* File-backed image remains usable. */}
       }
       if(this.closed){image.close?.();return}
       this.pool.set(key,image);
     }).catch(()=>{
       // A missing detail file must not wipe out the other resolutions.
       if(source.directory)this.failed.add(layer+'/'+z);
       else this.unavailable.add(layer);
     }).finally(()=>{
       this.fetching.delete(key);
       if(this.closed)return;
       this.pump();
       // File decodes often arrive a few milliseconds apart. One paint per
       // batch avoids repeatedly resampling the whole 4K image at rest.
       if(!source.directory||!this.queue.size&&!this.fetching.size)this.notify();
     });
   }
 }
 projectedScale(layer,rect,k){
   const dims=this.finest(layer);
   if(!rect||!dims)return 0;
   return Math.max((rect[2]-rect[0])*k/dims[0],(rect[3]-rect[1])*k/dims[1]);
 }
 choose(s,l,W,H,a){
   const levels=s.layers[l];
   if(!s.directory){
     const ratio=this.scale*(a.moving?Math.min(1,a.dpr):a.dpr);
     const moving=a.moving&&a.largeSurface;
     return ratio>(moving ? .8 : .43)?0:ratio>(moving ? .4 : .21)?1:2;
   }
   // Use the current backing pixels during motion, then the full display
   // density. Never base the zoom limit on the temporarily smaller buffer.
   const threshold=a.moving ? .86 : .6;
   let last=-1,previous=0;
   for(let z=0;z<levels.length;z++){
     if(this.failed.has(l+'/'+z))continue;
     const [w,h]=levels[z],ratio=a.dpr*Math.max(W/w,H/h);
     // A missing middle level should not cause a magnified preview when
     // the next finer level can still cover the view at a reasonable cost.
     if(!a.moving&&ratio>1.25&&previous>=.3)return last;
     if(ratio>=threshold)return z;
     last=z;previous=ratio;
   }
   return last;
 }
 region(level,step,x,y,W,H,w,h){
   const [tw,th]=level,sx=W/tw,sy=H/th;
   const x0=Math.max(0,Math.floor(-x/sx/step)),x1=Math.min(Math.ceil(tw/step),Math.ceil((w-x)/sx/step));
   const y0=Math.max(0,Math.floor(-y/sy/step)),y1=Math.min(Math.ceil(th/step),Math.ceil((h-y)/sy/step));
   return {tw,th,sx,sy,x0,x1,y0,y1};
 }
 prepare(a,rect){
   // Retain the current frame until we can replace it with a complete
   // native-DPI view. Motion can supersede this queue at any time.
   this.parallel=3;
   const {layer:l,w,h,k}=a,s=this.source(l);
   if(!s?.directory)return false;
   const {step}=s,[left,top,right,bottom]=rect;
   const x=(left-a.x)*k+w*.5,y=(top-a.y)*k+h*.5,W=(right-left)*k,H=(bottom-top)*k;
   const z=this.choose(s,l,W,H,{dpr:a.nativeRatio,moving:false});
   const {sx,sy,x0,x1,y0,y1}=this.region(s.layers[l][z],step,x,y,W,H,w,h);
   this.queue.clear();
   let wait=false;
   for(let ty=y0;ty<y1;ty++)for(let tx=x0;tx<x1;tx++){
     const dx=x+(tx+.5)*step*sx-w/2,dy=y+(ty+.5)*step*sy-h/2;
     if(!this.tile(s,l,z,tx,ty,dx*dx+dy*dy,true))wait=true;
   }
   if(wait)this.pump();
   return wait;
 }
 draw(c,a,rect,base=null){
   this.queue.clear();
   this.parallel=a.moving?1:3;
   const {w,h,layer:l,dpr}=a,s=this.source(l);
   if(!s?.directory)this.parallel=2;
   this.covered=false;this.level=this.wanted=-1;this.scale=0;
   if(!s)return false;
   const {step,gutter}=s,[x,y,W,H]=rect,levels=s.layers[l];
   const [fw,fh]=this.finest(l,s);
   this.scale=Math.max(W/fw,H/fh);
   const level=this.wanted=this.choose(s,l,W,H,a),ready=[];
   // On a reversal, the next finer level is often the only cached view.
   // Reuse it instead of stretching the overview while new files decode.
   const order=[level];
   if(s.directory&&level>0){
     // A wheel event can arrive after decode but before the next paint.
     // Check the actual cache, even when no complete level was drawn yet.
     // Switching to the smaller motion buffer can skip two levels on 4K.
     order.push(level-1);
     if(a.moving&&a.largeSurface&&level>1)order.push(level-2);
   }
   for(let z=level+1;z<levels.length;z++)order.push(z);
   for(const z of order){
     if(s.directory&&this.failed.has(l+'/'+z))continue;
     const {tw,th,sx,sy,x0,x1,y0,y1}=this.region(levels[z],step,x,y,W,H,w,h);
     if(x0>=x1||y0>=y1){base?.();return false}
     let complete=true;
     for(let ty=y0;ty<y1;ty++)for(let tx=x0;tx<x1;tx++){
       const dx=x+(tx+.5)*step*sx-w/2,dy=y+(ty+.5)*step*sy-h/2;
       // During a fling reuse cached parents. Only the chosen level needs
       // fresh decodes when a matching full-sheet preview is available.
       const img=this.tile(s,l,z,tx,ty,dx*dx+dy*dy+Math.abs(z-level)*w*w,z===level||!s.directory||!base&&z>level);
       if(!img){complete=false;continue}
       const ax=tx*step,ay=ty*step;
       const left=x+Math.max(0,ax-gutter)*sx,top=y+Math.max(0,ay-gutter)*sy;
       ready.push({img,left,top,sx,sy,x:x+ax*sx,y:y+ay*sy,w:Math.min(step,tw-ax)*sx,h:Math.min(step,th-ay)*sy});
     }
     if(complete){this.level=z;this.covered=true;break}
   }
   this.pump();
   if(!this.covered)base?.();
   if(this.pool.size>this.limit){
     const keys=this.pool.keys(),cap=Math.max(this.limit,ready.length+Math.min(this.limit/2,12));
     while(this.pool.size>cap)this.drop(keys.next().value);
   }
   // Blit parents first. Crop in source space and round the same two
   // neighbouring edges to identical device pixels.
   const snap=x=>Math.round(x*dpr)/dpr;
   c.imageSmoothingEnabled=true;c.imageSmoothingQuality=a.moving||s.directory?'low':'high';
   for(const q of ready.reverse()){
     const {img,left,top,sx,sy}=q;
     const x1=Math.max(0,snap(q.x)),x2=Math.min(w,snap(q.x+q.w));
     const y1=Math.max(0,snap(q.y)),y2=Math.min(h,snap(q.y+q.h));
     if(x2<=x1||y2<=y1)continue;
     c.drawImage(img,(x1-left)/sx,(y1-top)/sy,(x2-x1)/sx,(y2-y1)/sy,x1,y1,x2-x1,y2-y1);
   }
   return ready.length>0;
 }
}
