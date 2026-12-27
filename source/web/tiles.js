// The browser loads local WebP directly with Image(), including on file://.
// Each tile carries four extra texels at its edges so browser filtering never samples a seam.
const texturePyramid=JSON.parse(document.getElementById('texturePyramid').textContent);
document.getElementById('texturePyramid').remove();
class TextureAtlas {
 constructor(notify,cache=52){this.limit=cache;this.notify=notify;this.pool=new Map();this.fetching=new Set();this.queue=new Map();this.unavailable=new Set();this.level=-1;this.covered=false;this.scale=0}
 dispose(){this.closed=true;this.queue.clear();this.pool.clear()}
 has(l){return texturePyramid.layers[l]&&!this.unavailable.has(l)}
 tile(layer,z,x,y,priority){
   const key=layer+'/'+z+'/'+x+'-'+y;
   const im=this.pool.get(key);
   if(im){this.pool.delete(key);this.pool.set(key,im);return im}
   if(!this.fetching.has(key))this.queue.set(key,{layer,priority});
   return null;
 }
 pump(){
   while(this.queue.size&&this.fetching.size<2){
     const [key,{layer}]=[...this.queue.entries()].sort((a,b)=>a[1].priority-b[1].priority)[0];
     this.queue.delete(key);
     if(this.pool.has(key)||this.unavailable.has(layer))continue;
     this.fetching.add(key);
     const im=new Image();
     im.decoding='async';im.src='GraceAtlas/tiles/'+key+'.webp';
     const decoded=im.decode?im.decode():new Promise((resolve,reject)=>{im.onload=resolve;im.onerror=reject});
     decoded.then(()=>{if(!this.closed&&im.naturalWidth)this.pool.set(key,im)}).catch(()=>this.unavailable.add(layer))
       .finally(()=>{this.fetching.delete(key);this.notify();this.pump()});
   }
 }
 projectedScale(layer,rect,k){
   if(!rect||!this.has(layer))return 0;
   const [tw,th]=texturePyramid.layers[layer][0];
   return Math.max((rect[2]-rect[0])*k/tw,(rect[3]-rect[1])*k/th);
 }
 draw(c,a,rect,base=null){
   this.queue.clear();
   const {w,h,layer:l,dpr}=a,{step,gutter,layers}=texturePyramid;
   this.covered=false;this.level=-1;this.scale=0;
   if(!this.has(l))return false;
   const [x,y,W,H]=rect,levels=layers[l];
   this.scale=Math.max(W/levels[0][0],H/levels[0][1]);
   const ratio=this.scale*(a.moving?Math.min(1,dpr):dpr);
   // On a moving 4K view the backing store is smaller than the display.
   // Choose a mip close to that backing store's real pixel count. Painting
   // several dozen cold full-resolution tiles in one frame stalls the wheel.
   // Restore the finer cutoff, detail and filtering on the first still frame.
   const cutoff=a.moving&&a.largeSurface ? .8 : .43;
   const level=ratio>cutoff?0:ratio>(a.moving&&a.largeSurface ? .4 : .21)?1:2;
   const ready=[];
   for(let z=level;z<levels.length;z++){
     const [tw,th]=levels[z],sx=W/tw,sy=H/th;
     const x0=Math.max(0,Math.floor(-x/sx/step)),x1=Math.min(Math.ceil(tw/step),Math.ceil((w-x)/sx/step));
     const y0=Math.max(0,Math.floor(-y/sy/step)),y1=Math.min(Math.ceil(th/step),Math.ceil((h-y)/sy/step));
     if(x0>=x1||y0>=y1){base?.();return false}
     let complete=true;
     for(let ty=y0;ty<y1;ty++)for(let tx=x0;tx<x1;tx++){
       const dx=x+(tx+.5)*step*sx-w/2,dy=y+(ty+.5)*step*sy-h/2;
       const img=this.tile(l,z,tx,ty,dx*dx+dy*dy+(z-level)*w*w);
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
     const order=this.pool.keys(),cap=Math.max(this.limit,ready.length+Math.min(this.limit/2,12));
     while(this.pool.size>cap)this.pool.delete(order.next().value);
   }
   // Blit parent first. Crop in source space to avoid giant destination rectangles
   // and round the *same* two neighbouring bounds in device pixels.
   const snap=x=>Math.round(x*dpr)/dpr;
   c.imageSmoothingEnabled=true;c.imageSmoothingQuality=a.moving?'low':'high';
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
