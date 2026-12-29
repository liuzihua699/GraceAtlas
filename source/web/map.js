// The three world maps are loaded from the user's existing local map folder.
class AtlasMap {
 constructor(canvas,index,callback,{keepMaps=false}={}){
  this.c=canvas;
  // Some drivers reserve several swap surfaces per accelerated canvas.
  // A 4K viewport can exhaust the browser's graphics budget just by zooming.
  const pagePixels=innerWidth*innerHeight*(devicePixelRatio||1)**2;
  this.tiledScreen=pagePixels>5850000;
  this.ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:this.tiledScreen});this.index=index;this.d=index.d;this.notify=callback;
  this.m=null;this.ids=[];this.paths={};this.layers=[];this.target=-1;this.selected=-1;this.suggest=-1;this.hits=[];this.path=null;
  this.layer=0;this.zoom=1;this.x=this.y=500;this.views=[];this.images=[];this.high=[];this.report='';this.loading=new Set();
  this.badges=new Map();this.texture=new TextureAtlas(()=>this.refining?this.rest():this.request());this.crisp=false;this.mini=null;
  this.sizes=[[502,492,1.16],[501,515,1.2],[502,512,1.2],[500,500,.96]];
  this.frames=[...this.d.maps.map(a=>a.from_world),[6.45,0,2480,0,-6.45,-1445]];
  this.norm=this.d.nodes.map(n=>this.uv(n.p));
  this.origin=this.d.nodes.filter(n=>n.p[0]===3);
  const rx=this.origin.map(n=>n.p[1]),ry=this.origin.map(n=>n.p[2]);
  const xlo=Math.min(...rx),xhi=Math.max(...rx),zlo=Math.min(...ry),zhi=Math.max(...ry),k=810/Math.max(xhi-xlo,zhi-zlo);
  this.frames[3]=[k,0,500-k*(xlo+xhi)/2,0,-k,500+k*(zlo+zhi)/2];this.norm=this.d.nodes.map(n=>this.uv(n.p));
  this.relief=new ReliefMap(this,keepMaps);
  for(const [id,v]of Object.entries(glyphs))this.paths[id]=new Path2D(v);
  // Only the active layer needs a fallback. Load the other maps on first
  // visit instead of decoding three large images on every guide reload.
  this.ensureImage(0);
  this.touches=new Map();this.setup();
  this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(canvas);this.resize();this.fit();
 }
 ensureImage(layer){
  const spec=this.d.maps[layer];if(!spec||this.images[layer]||this.closed)return;
  const img=this.images[layer]=new Image();img.decoding='async';
  img.onload=()=>{if(this.layer===layer)this.request()};
  const guide=this.texture.source(layer)?.directory;
  const fallback=()=>{img.guide=false;img.src='QuestTracker/QuestTracker/'+(spec.fallback_image||spec.image)};
  img.onerror=()=>{
    if(img.guide){fallback();return}
    this.request();if(layer===this.layer&&!this.texture.has(layer))this.notify('imageError',layer)
  };
  if(guide){img.guide=true;img.src='GraceAtlas/tiles/'+guide+'/'+layer+'/overview.webp'}
  else fallback();
 }
 dispose(){
  if(this.closed)return;
  this.closed=true;this.observer.disconnect();cancelAnimationFrame(this.raf);clearTimeout(this.idleTimer);
  for(const image of this.images)if(image){image.onload=image.onerror=null;image.removeAttribute('src')}
  this.relief.dispose();this.texture.dispose();this.badges.clear();
  for(const old of this.high)old?.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
  this.high=[];this.images=[];this.c.width=this.c.height=1;
 }
 hi(layer,buffer){
  // DX10 BC7, mip level 0 only. Decode on the GPU when the WebView exposes BPTC.
  // No image is transmitted, encoded or written back to disk.
  try{
   const d=new DataView(buffer),h=d.getUint32(12,true),w=d.getUint32(16,true);
   if(d.getUint32(0,true)!==0x20534444||d.getUint32(128,true)!==98||w>8192||h>8192||w%4||h%4||buffer.byteLength<148+w*h)return;
   const el=document.createElement('canvas');el.width=w;el.height=h;
   const gl=el.getContext('webgl2',{preserveDrawingBuffer:true,alpha:false,antialias:false,depth:false});
   const ext=gl?.getExtension('EXT_texture_compression_bptc');
   if(!gl||!ext||gl.getParameter(gl.MAX_TEXTURE_SIZE)<Math.max(w,h))return;
   const program=gl.createProgram();
   for(const [type,src]of [[gl.VERTEX_SHADER,
    'out vec2 uv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=vec2(p.x,1.-p.y);gl_Position=vec4(p*2.-1.,0.,1.); }'],
    [gl.FRAGMENT_SHADER,'precision highp float; in vec2 uv;uniform sampler2D tex;out vec4 pixel;void main(){ pixel=texture(tex,uv); }']]){
     const shader=gl.createShader(type);gl.shaderSource(shader,'#version 300 es\n'+src);gl.compileShader(shader);
     if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))return;gl.attachShader(program,shader);
   }
   gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))return;
   gl.useProgram(program);const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
   for(const k of [gl.TEXTURE_MAG_FILTER,gl.TEXTURE_MIN_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR);
   gl.compressedTexImage2D(gl.TEXTURE_2D,0,ext.COMPRESSED_RGBA_BPTC_UNORM_EXT,w,h,0,new Uint8Array(buffer,148,w*h));
   gl.viewport(0,0,w,h);gl.drawArrays(gl.TRIANGLES,0,3);
   if(gl.getError()===gl.NO_ERROR){
     for(const l of [0,2])if(l!==layer&&this.high[l]){
       const old=this.high[l];this.high[l]=null;this.loading.delete(l);
       old.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
     }
     this.high[layer]=el;this.request();
     el.addEventListener('webglcontextlost',()=>{if(this.high[layer]===el){this.high[layer]=null;this.loading.delete(layer);this.request()}});
   }
  }catch{this.request()}
 }
 uv(p){if(!p)return null;const [l,x,z]=p,a=this.frames[l];return [a[0]*x+a[1]*z+a[2],a[3]*x+a[4]*z+a[5]]}
 screen(u){return [(u[0]-this.x)*this.k+this.w/2,(u[1]-this.y)*this.k+this.h/2]}
 nd(i){const n=this.d.nodes[i];return n?.places?this.uv(this.m.pin(i)):this.norm[i]}
 get k(){return this.base*this.zoom}
 measure(){
  const rect=this.c.getBoundingClientRect(),dpr=Math.min(3.5,window.devicePixelRatio||1);
  if(this.refining)this.rest();
  this.dragOrigin=rect;
  this.nativeRatio=dpr;this.w=Math.max(1,rect.width);this.h=Math.max(1,rect.height);this.base=Math.max(.01,Math.min(this.w/.96,this.h)/1000);
  if(this.relief.original)this.clamp();
 }
 resize(){
  this.measure();
  if(this.matchPixels()&&this.m){this.draw();return}
  this.request();
 }
 matchPixels(){
  const full=this.nativeRatio,pixels=this.w*this.h;
  // Work in CSS coordinates throughout. Use a smaller moving buffer only
  // on large displays, then redraw all symbols, tiles and paths at native DPI.
  // The full standalone atlas can fill the entire viewport. Keep the
  // moving buffer bounded on HiDPI monitors as well as 4K. The idle
  // frame below always returns to the device's native ratio.
  const standalone=this.groupSize!=null;
  this.largeSurface=pixels*full*full>(standalone&&full>1?2350000:3910000);
  this.dpr=this.moving&&this.largeSurface?Math.min(full,Math.max(.5,Math.sqrt(1540000/pixels))):full;
  const width=Math.round(this.w*this.dpr),height=Math.round(this.h*this.dpr);
  if(width===this.c.width&&height===this.c.height)return false;
  if(width!==this.c.width)this.c.width=width;
  if(height!==this.c.height)this.c.height=height;
  return true;
 }
 rest(){
  clearTimeout(this.idleTimer);
  this.refining=this.moving=false;this.request();
 }
 motion(){
  this.moving=true;this.refining=false;clearTimeout(this.idleTimer);
  this.idleTimer=setTimeout(()=>{
    if(this.relief.original&&this.texture.prepare(this,this.mapRect())){
      this.refining=true;
      // A suspended decode must not strand the lower-resolution buffer.
      this.idleTimer=setTimeout(()=>this.rest(),480);
    }else this.rest();
  },114);
 }
 request(){if(!this.closed&&!this.raf)this.raf=requestAnimationFrame(()=>{this.raf=0;this.draw()})}
 set(model,ids,t,s,u){
  // Re-reading a save or receiving a live sample changes pin colour and
  // progress. Only a changed membership or moved marker changes a sector.
  const changed=!this.sectors||ids.length!==this.ids.length||ids!==this.ids&&ids.some((i,j)=>i!==this.ids[j])||
      this.dynamicPins.some(([i,p])=>model.pin(i)!==p);
  this.m=model;this.ids=ids;this.target=t;this.selected=s;this.suggest=u;
  if(changed){
    this.dynamicPins=[];this.sectors=[[],[],[],[]];this.layerCounts=[0,0,0,0];
    const cellMaps=this.sectors.map(()=>new Map());
    for(const i of ids){
      const p=model.pin(i);if(this.d.nodes[i].places)this.dynamicPins.push([i,p]);if(!p)continue;
      const l=p[0],uv=this.nd(i),ix=Math.floor(uv[0]/30),iy=Math.floor(uv[1]/30),key=ix+','+iy;
      this.layerCounts[l]++;
      const grid=cellMaps[l];
      let bucket=grid.get(key);
      if(!bucket){bucket={x:ix*30,y:iy*30,ids:[]};grid.set(key,bucket);this.sectors[l].push(bucket)}
      bucket.ids.push(i);
    }
  }
  this.request();
 }
 setLayer(i){
  this.ensureImage(i);
  if(this.layer!==i){
    if(this.refining)this.rest();
    this.texture.queue.clear();this.texture.level=-1;this.texture.covered=false;
    this.relief.reset();this.relief.anchor=-1;this.views[this.layer]=[this.x,this.y,this.zoom];this.layer=i;
    [this.x,this.y,this.zoom]=this.views[i]||this.sizes[i];
    if(this.relief.original)this.clamp();
    this.notify('layer',i)}
  this.request();
 }
 fit(){
  [this.x,this.y,this.zoom]=this.sizes[this.layer];
  // Keep the parchment visible even in very wide windows.
  if(this.layer!==3)this.zoom=Math.min(1.09,Math.max(.91,this.w/(this.base*1000)*1.006));
  this.clamp();this.request();
 }
 clamp(){
  this.zoom=Math.min(this.relief.limit(),Math.max(.75,this.zoom));
  // Zooming into the margin of a wide view must not lose the map entirely.
  if(this.relief.original){
    const [x0,y0,x1,y1]=this.mapRect();
    // Keep margins available for a regional view. As we approach a
    // close-up, keep the full viewport on the picture, even at a corner.
    const span=Math.min(6,this.relief.limit()*.5);
    const weight=Math.min(1,Math.max(0,this.zoom/span-1));
    const mx=weight*Math.min(x1-x0,this.w/this.k)/2;
    const my=weight*Math.min(y1-y0,this.h/this.k)/2;
    this.x=Math.max(x0+mx,Math.min(x1-mx,this.x));
    this.y=Math.max(y0+my,Math.min(y1-my,this.y));
    return;
  }
  this.x=Math.min(1100,Math.max(-110,this.x));this.y=Math.min(1100,Math.max(-100,this.y));
 }
 // Registered extent of the active sheet. The older DDS and screenshot
 // crops are different, so never apply a guide rectangle to either one.
 previewRect(l=this.layer){
  const m=this.d.maps[l];
  if(this.high[l])return m.image_rect;
  if(this.images[l]?.guide)return texturePyramid.guide.rects[l];
  return m.fallback_rect||m.image_rect;
 }
 mapRect(l=this.layer){
  const s=this.texture.source(l);
  return s?(s.rects?.[l]||this.d.maps[l].image_rect):this.previewRect(l);
 }
 pixelZoom(native=false){
  const l=this.layer,s=this.texture.source(l),img=this.high[l]||this.images[l];
  const dims=s?(native?s.layers[l][s.native||0]:this.texture.finest(l,s)):null;
  const [w,h]=dims||[img?.naturalWidth||img?.width||1002,img?.naturalHeight||img?.height||942];
  const [x0,y0,x1,y1]=this.mapRect(l);
  return Math.min(w/(x1-x0),h/(y1-y0))/(this.base*this.nativeRatio);
 }
 nativeZoom(){return this.pixelZoom(true)}
 atLimit(){return this.zoom>=this.relief.limit()-1e-6}
 // Keep context around short routes. Explicit zoom can still reach the
 // two finer sampled levels. The limit itself always uses physical pixels.
 fitZoom(z){
  return this.relief.original?Math.min(z,this.relief.limit(),Math.max(2.8,1.55*this.nativeZoom())):z;
 }
 focus(point,z,offset=0){
  if(!point)return;
  this.setLayer(point[0]);const uv=this.uv(point);
  if(z!=null)this.zoom=this.relief.original?Math.min(this.relief.limit(),Math.max(.75,z)):z;
  this.x=uv[0]+offset/this.k;this.y=uv[1];this.clamp();this.request();
 }
 focusStand(i){
  const s=this.d.nodes[i]?.stand,q=this.m.pin(i);if(!s||s.p[0]!==q?.[0])return;
  if(this.relief.lock)this.relief.reset();
  this.setLayer(q[0]);this.relief.anchor=i;
  const d=Math.max(.2,A.distance(q,s.p));
  const z=Math.min(this.relief.limit(),Math.min(8,Math.min(this.w*.23,this.h*.21,166)/d)/(this.frames[q[0]][0]*this.base));
  this.focus([q[0],(s.p[1]+q[1])/2,(s.p[2]+q[2])/2],z,this.w>680?Math.min(205,this.w*.215):0);
 }
 focusNode(id,detail=false,preserve=false){
  if(id==null||id<0||!this.m)return;
  if(this.selected!==id&&this.relief.lock)this.relief.reset();
  const p=this.m.pin(id),offset=detail&&this.w>680?Math.min(205,this.w*.215):0;
  let z=p[0]===3?1.35:Math.max(4.2,this.zoom);
  if(preserve)z=this.zoom;
  const companion=this.d.nodes[id]?.travel?.pair;
  if(companion>=0){
    const a=this.uv(p),b=this.nd(companion),dist=Math.hypot(a[0]-b[0],a[1]-b[1])*this.base;
    if(dist>.001)z=Math.max(z,Math.min(52,Math.min(this.w*.16,this.h*.18,97)/dist));
  }
  this.focus(p,z,offset);this.relief.anchor=id;
 }
 // Buttons and +/- keys keep the selected pin under the same pixel.
 // Wheel and pinch gestures still use their own pointer coordinates.
 stepZoom(f){
  const p=this.zoomPin?.();
  if(p?.[0]===this.layer){
    const [x,y]=this.screen(this.uv(p));
    if(x>=0&&x<this.w&&y>=0&&y<this.h){this.scale(f,x,y);return}
  }
  this.scale(f);
 }
 scale(f,x=this.w/2,y=this.h/2,nextX=x,nextY=y){
  const next=Math.max(.75,Math.min(this.relief.limit(),this.zoom*f));
  // Repeated wheel or held-trigger input at a limit must not restart the
  // reduced-resolution moving frame. A translating pinch can still pan.
  if(this.relief.original&&next===this.zoom&&x===nextX&&y===nextY)return;
  this.motion();const k=this.k;this.zoom=next;
  // The geographic point under the old midpoint follows the new midpoint.
  // A wheel has no translation. A two-finger gesture may pan and zoom together.
  this.x+=(x-this.w/2)/k-(nextX-this.w/2)/this.k;
  this.y+=(y-this.h/2)/k-(nextY-this.h/2)/this.k;
  if(this.start)this.start.moved=true;
  this.clamp();this.request();
 }
 route(map,positions,actions=[]){
  this.path=null;
  if(!Array.isArray(positions)||positions.length<2||positions.length>55000){this.request();return}
  const pts=positions.map(v=>Array.isArray(v)?AtlasProgress.project(this.d,map,v):null);
  if(pts.some(p=>!p||p[0]!==pts[0][0])){this.request();return}
  const marks=[];
  if(Array.isArray(actions))for(const a of actions.slice(0,850)){
    if(!Array.isArray(a)||!Number.isInteger(a[0])||!Number.isInteger(a[1])||
      a[0]<0||a[1]<a[0]||a[1]>=pts.length||typeof a[2]!=='string'||['walk_gap','recorded_walk'].includes(a[2]))continue;
    marks.push(a);
  }
  this.path={map,layer:pts[0][0],points:pts.map(p=>this.uv(p)),positions,marks};
  this.request();
 }
 fitPins(ids,focus){
  const p=this.m.pin(focus);if(!p)return;
  this.setLayer(p[0]);this.relief.reset();this.relief.anchor=focus;
  let l=Infinity,u=Infinity,r=-Infinity,d=-Infinity;
  for(const i of ids){
    if(this.m.pin(i)?.[0]!==this.layer)continue;
    const [x,z]=this.nd(i);
    l=Math.min(l,x);u=Math.min(u,z);r=Math.max(r,x);d=Math.max(d,z);
  }
  if(l===Infinity){this.focusNode(focus,false);return}
  this.x=(l+r)*.5;this.y=(u+d)*.5;
  const minSpan=36*Math.abs(this.frames[this.layer][0]);
  this.zoom=this.fitZoom(Math.min(this.w*.72/Math.max(r-l,minSpan),this.h*.61/Math.max(d-u,minSpan))/this.base);
  this.clamp();this.request();
 }
 fitRemainder(detail){
  const p=this.path,d=p?.progress;
  if(!d||!this.m?.pos||p.layer!==this.layer||this.m.pos[0]!==this.layer||!this.base)return false;
  // One layout measurement on a deliberate follow command, no per-frame
  // layout queries when using the triggers, wheel, or touchscreen.
  const width=detail&&!detail.hidden?Math.min(this.w,detail.getBoundingClientRect().left-this.c.getBoundingClientRect().left):this.w;
  if(width<225||this.h<310)return false;
  const [mx,my]=this.uv(this.m.pos);
  let x0=mx,x1=mx,y0=my,y1=my;
  function add([x,y]){
    x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
  }
  for(let j=d.left+1;j<p.points.length;j++)add(p.points[j]);
  const target=this.via?.p||this.m.pin(p.reference);
  if(target?.[0]===this.layer)add(this.uv(target));
  const marginX=Math.min(86,width*.16);
  const top=this.h>660?Math.min(235,this.h*.29):this.h*.22;
  const bottom=Math.min(164,this.h*.25);
  const minSpan=Math.abs(26*this.frames[p.layer][0]);
  this.zoom=this.fitZoom(Math.min((width-2*marginX)/Math.max(x1-x0,minSpan),(this.h-top-bottom)/Math.max(y1-y0,minSpan))/this.base);
  this.clamp();
  this.x=(x0+x1)*.5+(this.w-width)*.5/this.k;
  this.y=(y0+y1)*.5+(bottom-top)*.5/this.k;
  this.clamp();this.request();return true;
 }
 fitRoute(){
  if(!this.path)return;
  const {points}=this.path;
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  for(const [x,y]of points){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y)}
  this.x=(left+right)/2;this.y=(top+bottom)/2;
  this.zoom=this.fitZoom(Math.min(this.w*.68/Math.max(right-left,.2),this.h*.57/Math.max(bottom-top,.2))/this.base);
  this.clamp();this.request();
 }
 setup(){
  const el=this.c;
  // During a drag the canvas retains pointer capture. Use CSS coordinates even
  // while its backing pixel ratio changes, with no repeated layout queries.
  const xy=e=>{
    if(!this.touches.size||!this.dragOrigin)this.dragOrigin=el.getBoundingClientRect();
    const b=this.dragOrigin;
    return [e.clientX-b.left,e.clientY-b.top];
  };
  const resume=()=>{
    const first=this.touches.values().next().value;
    this.start=first?{x:first[0],y:first[1],moved:true}:null;
    this.pinch=this.touches.size>=2?this.midpoint():null;
    el.style.cursor=first?'grabbing':'grab';
  };
  el.addEventListener('wheel',e=>{
   e.preventDefault();
   if(!e.deltaY)return;
   const at=xy(e),dy=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?this.h:1);
   this.notify('hover',null);
   this.scale(Math.exp(-Math.sign(dy)*Math.min(.36,Math.abs(dy)*.0026)),...at);
  },{passive:false});
  el.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    const at=xy(e);
    this.touches.set(e.pointerId,at);
    resume();this.start.moved=this.touches.size>1;
    el.setPointerCapture(e.pointerId);this.notify('hover',null);
  });
  el.addEventListener('pointermove',e=>{
   const [x,y]=xy(e);
   if(this.touches.has(e.pointerId)&&this.start){
    this.touches.set(e.pointerId,[x,y]);
    if(this.touches.size>=2){
      const a=this.pinch,b=this.midpoint();this.pinch=b;
      if(a&&a.d>1&&b.d>1)this.scale(b.d/a.d,a.x,a.y,b.x,b.y);
      return;
    }
    const s=this.start,dx=x-s.x,dy=y-s.y;
    if(s.moved||Math.hypot(dx,dy)>4){
     this.motion();s.moved=true;s.x=x;s.y=y;
     // Moving by the most recent delta keeps a wheel or trigger zoom applied
     // mid-drag. Returning to the center at pointerdown would erase that zoom.
     this.x-=dx/this.k;this.y-=dy/this.k;
     this.clamp();this.request();
    }
   }else if(!this.touches.size){
     const hit=this.hit(x,y);
     el.style.cursor=hit?'pointer':'grab';
     this.notify('hover',hit?{hit,x,y}:null);
   }
  });
  el.addEventListener('pointerup',e=>{
    if(!this.touches.has(e.pointerId))return;
    const [x,y]=xy(e),s=this.start;
    const click=this.touches.size===1&&s&&!s.moved&&Math.hypot(x-s.x,y-s.y)<=4;
    this.touches.delete(e.pointerId);resume();
    if(click)this.choose(this.hit(x,y));
  });
  const cancel=e=>{if(this.touches.delete(e.pointerId))resume()};
  el.addEventListener('pointercancel',cancel);
  el.addEventListener('lostpointercapture',cancel);
  el.addEventListener('pointerleave',()=>this.notify('hover',null));
  el.addEventListener('keydown',e=>{
   if(e.key.startsWith('Arrow')){
    this.motion();this.x+=((e.key==='ArrowRight')-(e.key==='ArrowLeft'))*60/this.k;
    this.y+=((e.key==='ArrowDown')-(e.key==='ArrowUp'))*60/this.k;this.clamp();this.request();
   }else if(e.key==='+'||e.key==='=')this.stepZoom(1.35);
   else if(e.key==='-')this.stepZoom(.75);
   else if(e.key==='Home')this.fit();
   else return;
   e.preventDefault();e.stopPropagation();
  });
 }
 midpoint(){
  const [a,b]=this.touches.values();
  return {d:Math.hypot(a[0]-b[0],a[1]-b[1]),x:(a[0]+b[0])*.5,y:(a[1]+b[1])*.5};
 }
 hit(x,y){
  let best=null,r=Infinity;
  for(let j=this.hits.length-1;j>=0;j--){const h=this.hits[j],d=Math.hypot(x-h.x,y-h.y);
   if(h.label&&x>=h.label[0]&&y>=h.label[1]&&x<h.label[0]+h.label[2]&&y<h.label[1]+h.label[3])return h;
   if(d<h.r+4&&d<r){r=d;best=h}
  }
  return best;
 }
 choose(h){
  if(!h){this.notify('clear');return}
  let {ids}=h;
  // At maximum scale a selected marker can cover another pickup exactly.
  // The same chooser is reachable by click, touch and the controller.
  if(this.relief.original&&this.atLimit()){
    const covered=this.hits.filter(q=>q!==h&&Math.hypot(q.x-h.x,q.y-h.y)<12);
    if(covered.length)ids=[...new Set([...ids,...covered.flatMap(q=>q.ids)])];
  }
  if(ids.length===1){this.notify('pin',ids[0]);return}
  if(gamePanel){this.notify('group',ids);return}
  let spread=0;
  for(const i of ids){const [x,y]=this.screen(this.nd(i));spread=Math.max(spread,Math.hypot(x-h.x,y-h.y))}
  if(this.atLimit()||!h.plate&&(this.zoom>=100||spread<5||ids.length<=4)){this.notify('group',ids);return}
  this.x+=(h.x-this.w/2)/this.k;this.y+=(h.y-this.h/2)/this.k;this.scale(2.5);
  this.notify('zoomGroup',ids);
 }
 backdrop(c){
  const {w,h,layer:l,k}=this;
  c.fillStyle=l===3?'#182928':'#394845';c.fillRect(0,0,w,h);
  const a=this.d.maps[l],img=this.high[l]||this.images[l];
  const has=!!this.high[l]||img?.complete&&img?.naturalWidth;
  const x=(.5*w-this.x*k),y=(.5*h-this.y*k);
  this.crisp=false;
  if(l<3&&(has||this.texture.has(l))){
   const bounds=rect=>[x+rect[0]*k,y+rect[1]*k,(rect[2]-rect[0])*k,(rect[3]-rect[1])*k];
   const hd=bounds(this.mapRect(l)),fallback=bounds(this.previewRect(l));
   const [left,top,width,height]=this.texture.has(l)?hd:fallback;
   c.fillStyle='#172824';c.fillRect(0,0,w,h);
   if(left>0||top>0||left+width<w||top+height<h){
    c.save();c.shadowColor='#070c09bd';c.shadowBlur=this.moving&&this.largeSurface?0:18;c.fillStyle='#403625';const x0=Math.max(-48,left),y0=Math.max(-48,top),x1=Math.min(w+48,left+width),y1=Math.min(h+48,top+height);
    if(x1>x0&&y1>y0)c.fillRect(x0,y0,x1-x0,y1-y0);c.restore();
   }
   c.imageSmoothingEnabled=true;c.imageSmoothingQuality=this.moving?'low':'high';
   const drawBase=()=>{
    const [x,y,w0,h0]=fallback,iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height;
    const l=Math.max(0,x),t=Math.max(0,y),r=Math.min(w,x+w0),b=Math.min(h,y+h0);
    if(!(r>l&&b>t&&iw&&ih))return;
    c.drawImage(img,(l-x)*iw/w0,(t-y)*ih/h0,(r-l)*iw/w0,(b-t)*ih/h0,l,t,r-l,b-t);
   };
   if(has&&!this.texture.has(l)){
    drawBase();this.crisp=!!this.high[l];
   }else{
    this.texture.draw(c,this,hd,has?()=>{
     c.save();c.beginPath();c.rect(...hd);c.clip();drawBase();c.restore();
    }:null);
    this.crisp=this.texture.covered&&(!this.relief.original||this.texture.level===this.texture.wanted);
   }
   c.fillStyle=daylight()?'rgba(255,251,220,.026)':'rgba(17,28,28,.122)';c.fillRect(0,0,w,h);
   c.strokeStyle='#b1a077';c.lineWidth=1;c.strokeRect(left,top,width,height);
  }else{
   c.strokeStyle='#c6bd9022';c.lineWidth=.75;
   const cell=Math.max(32,58*k/Math.pow(2,Math.floor(Math.log2(k))));
   c.beginPath();for(let u=x%cell;u<w;u+=cell){c.moveTo(u,0);c.lineTo(u,h)}
   for(let v=y%cell;v<h;v+=cell){c.moveTo(0,v);c.lineTo(w,v)}c.stroke();
   if(l===3){
    let [cx,cy]=this.screen([500,500]);c.strokeStyle='#ccaf7244';
    for(const r of [250,270,384,392]){c.beginPath();c.arc(cx,cy,r*k,0,Math.PI*2);c.stroke()}
    c.fillStyle='#ddc68f67';c.font='20px SimSun,serif';c.textAlign='center';c.fillText('圆桌厅堂  ·  室内相对位置',cx,cy-195*k);
   }
  }
 }
 label(c,x,y,title,style='',color='#f8e4b8'){
  c.save();c.font=style||'600 12px "Microsoft YaHei UI",sans-serif';c.textAlign='center';
  c.lineJoin='round';c.lineWidth=3.6;c.strokeStyle='rgba(9,19,18,.85)';c.strokeText(title,x,y);
  c.fillStyle=color;c.fillText(title,x,y);c.restore();
 }
 renderPath(c){
  if(this.path?.layer!==this.layer)return;
  const pts=this.path.points.map(p=>this.screen(p)),has=(x,y)=>x>=-5&&x<=this.w+5&&y>=-5&&y<=this.h+5;
  const stroke=(a,b,tint,w)=>{
    c.beginPath();c.moveTo(...pts[a]);
    for(let k=a+1;k<=b;k++)c.lineTo(...pts[k]);
    c.strokeStyle=tint;c.lineWidth=w;c.stroke();
  };
  c.save();c.lineCap='round';c.lineJoin='round';
  stroke(0,pts.length-1,'#071814d6',7);
  stroke(0,pts.length-1,'#ffda7e',3.4);
  if(Number.isInteger(this.path.branch))stroke(this.path.branch,pts.length-1,'#80d0ff',3.5);
  const done=this.path.progress;
  if(done?.at>=2){
    const a=pts[done.left],b=pts[done.left+1];
    stroke(0,done.left,'#8faaa3',3.6);
    c.beginPath();c.moveTo(...a);c.lineTo(a[0]+done.t*(b[0]-a[0]),a[1]+done.t*(b[1]-a[1]));
    c.strokeStyle='#8faaa3';c.lineWidth=3.6;c.stroke();
  }
  // Draw directional chevrons at regular screen-space distances.
  let until=38;
  for(let k=1;k<pts.length;k++){
    if(done?.at>=2&&k<=done.left)continue;
    const a=pts[k-1],b=pts[k],f=done?.at>=2&&k===done.left+1?done.t:0;
    const x=a[0]+f*(b[0]-a[0]),y=a[1]+f*(b[1]-a[1]),dx=b[0]-x,dy=b[1]-y,len=Math.hypot(dx,dy);
    if(len<.01)continue;
    if(len>5e4)continue;
    while(until<len){
       const u=x+dx*until/len,v=y+dy*until/len;until+=88;
       if(!has(u,v))continue;
       c.save();c.translate(u,v);c.rotate(Math.atan2(dy,dx));
       c.beginPath();c.moveTo(-3.6,-4.7);c.lineTo(2.9,0);c.lineTo(-3.6,4.7);
       c.lineWidth=4.8;c.strokeStyle='#15231c';c.stroke();c.lineWidth=2.5;c.strokeStyle='#fff5bb';c.stroke();c.restore();
    }
    until-=len;
  }
  const compact=this.relief.original&&this.preview==null&&this.k*this.frames[this.layer][0]<1.6;
  for(const [a,b,action]of this.path.marks){
    if(done?.at>=2&&b<=done.left)continue;
    const color=action==='ladder'||action.startsWith('lift')?'#7fe6c5':'#ff9668';
    stroke(a,b,color,3.4);
    if(compact)continue;
    const [x,y]=pts[a];if(!has(x,y))continue;
    c.beginPath();c.arc(x,y,4.2,0,Math.PI*2);c.fillStyle=color;c.fill();c.strokeStyle='#122724';c.lineWidth=1.7;c.stroke();
  }
  c.restore();
 }
 routeNames(c){
  if(this.path?.layer!==this.layer)return;
  const p=this.path,marks=[];
  const dot=(j,caption,color,force=false)=>{
    const [x,y]=this.screen(p.points[j]),w=Math.max(52,caption.length*12.8+16);
    if(x<5||x>this.w-5||y<8||y>this.h-9)return;
    if(this.mini&&x<this.mini[0]+this.mini[2]+10&&y<this.mini[1]+this.mini[3]+16)return;
    if(!force&&this.hits.some(h=>Math.abs(h.x-x)<32&&Math.abs(h.y-y)<32))return;
    const rect=this.labels.add(x,y,w,22,16,y<96,force);
    if(!rect)return;
    const ax=rect[0]+w/2,ay=rect[1]+11;
    marks.push({j,ax,ay,w,color,caption});
  };
  if(this.preview!=null||p.reference!=null){
    dot(0,'起点','#ffdf97',true);
    if(this.preview!=null)dot(p.points.length-1,examples.rows[this.preview].partial?'路段终点':'终点','#a7eacb',true);
  }
  const original=this.relief.original&&this.preview==null;
  const shown=new Set();
  if(this.k*this.frames[this.layer][0]>(original?1.6:.58))
    for(const [a,b,kind]of p.marks){
     if(marks.length>(original?4:9))break;
     if(!Object.hasOwn(acts,kind)||original&&shown.has(acts[kind]))continue;
     const before=marks.length;
     dot(a,acts[kind],kind==='ladder'||kind.startsWith('lift')?'#87decc':'#ffb18e');
     if(marks.length>before)shown.add(acts[kind]);
    }
  c.save();
  for(const {ax,ay,w,caption,color,j}of marks){
    const [x,y]=this.screen(p.points[j]);c.strokeStyle=color;c.globalAlpha=.73;c.lineWidth=1;
    c.beginPath();c.moveTo(x,y);c.lineTo(ax,ay);c.stroke();
    c.beginPath();c.roundRect(ax-w/2,ay-11,w,22,5);c.fillStyle='#172724';c.globalAlpha=.96;c.fill();c.stroke();this.label(c,ax,ay+4,caption,'600 12px "Microsoft YaHei UI"',color);
  }
  c.restore();
 }
 marker(c,h){
  const {x,y,ids,r}=h,n=this.d.nodes[ids[0]],active=ids.length===1&&(this.target===n.i||this.selected===n.i||this.suggest===n.i),
    multiple=ids.length>1,done=!multiple&&this.m.done(n.i),skipped=!multiple&&this.m.state[n.i]==='skip';
  const tone=kinds[n.cat][2],sym=markerIcon(n),color=active?'#f4d68d':done?'#8bdab4':skipped?'#b2b1a8':multiple?'#ebd6a8':tone;
  // Reuse a tiny immutable drawing for non-highlighted markers. The
  // controller's selected target and aura always redraw at their true position.
  const glyph=done?'check':skipped?'skip':sym;
  if(!active&&this.dpr){
    const stride=Math.ceil(25*this.dpr),size=stride*2,unit=size/this.dpr;
    const key=(multiple?'n'+ids.length:'i'+glyph+color)+'-'+Math.round(1024*r)+'-'+this.dpr;
    let badge=this.badges.get(key);
    if(badge){this.badges.delete(key);this.badges.set(key,badge)}
    else{
       const surface=document.createElement('canvas');
       surface.width=surface.height=size;
       const ctx=surface.getContext('2d',{willReadFrequently:true});
       if(ctx){
          ctx.setTransform(this.dpr,0,0,this.dpr,stride,stride);
          this.stamp(ctx,r,ids.length,glyph,color,false);
          badge=surface;this.badges.set(key,badge);
          if(this.badges.size>152)this.badges.delete(this.badges.keys().next().value);
       }
    }
    if(badge){
       c.drawImage(badge,(Math.round(x*this.dpr)-stride)/this.dpr,(Math.round(y*this.dpr)-stride)/this.dpr,unit,unit);
       return;
    }
  }
  c.save();c.translate(x,y);
  this.stamp(c,r,ids.length,glyph,color,active);c.restore();
 }
 stamp(c,r,count,glyph,color,active){
  const multiple=count>1;
  if(active){
    const a=c.createRadialGradient(0,0,4,0,0,48);a.addColorStop(0,'#ffedacbe');a.addColorStop(1,'#f5bd4100');c.fillStyle=a;c.fillRect(-48,-48,96,96);
    c.strokeStyle='#f8db94';c.lineWidth=1.5;c.beginPath();c.arc(0,0,r+5,0,Math.PI*2);c.stroke();
  }
  c.fillStyle=active?'#e4c483':multiple?'#172421ee':'#152121f7';
  c.strokeStyle=active?'#ffedc5':color;c.lineWidth=active?2:1.25;
  c.shadowColor='#0008';c.shadowBlur=4;c.shadowOffsetY=1.5;
  c.beginPath();c.arc(0,0,r,0,2*Math.PI);c.fill();c.shadowColor='transparent';c.stroke();
  if(multiple){
   c.fillStyle='#ffefcb';c.font=(count>99?'600 11px':'600 12px')+' "Segoe UI",sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(count+'',0,.4);
   if(count>16){c.beginPath();c.strokeStyle='#f8dfa987';c.lineWidth=.85;c.arc(0,0,r+3,0,Math.PI*2);c.stroke()}
  }else{
   const scale=r*.055;c.scale(scale,scale);c.translate(-12,-12);c.lineWidth=2.05;c.strokeStyle=active?'#273022':color;
   c.lineJoin=c.lineCap='round';c.stroke(this.paths[glyph]||this.paths.pin);
  }
 }
 activeName(c,h){
   const {x,y}=h,n=this.d.nodes[h.ids[0]];
   const name=h.paired?n.kind:n.i===this.target&&activeStep()?activeStep().title:n.name.split('｜').pop(),t=name.length>19?name.slice(0,18)+'…':name;
   c.save();c.font='bold 13px "Microsoft YaHei UI",sans-serif';const width=c.measureText(t).width+23;
   const rect=this.labels.add(x,y,width,28,29,y<120,true);
   if(!rect){c.restore();return}
   const [xx,yy]=rect;
   c.fillStyle='#111d1deb';c.strokeStyle='#d7bc81';c.lineWidth=1;c.beginPath();c.roundRect(xx,yy,width,28,6);c.fill();c.stroke();c.textAlign='center';c.fillStyle='#f8e2b4';c.fillText(t,xx+width/2,yy+18);c.restore();
   h.label=rect;
 }
 plates(c,bins,local){
  const {w,h}=this,hits=this.hits,labels=[];
  for(const hit of local)labels.push([hit.x-67,hit.y-65,134,90]);
  labels.push([12,10,Math.min(426,w-90),60],[w-108,5,102,166],[6,h-126,259,100],[w-71,h-215,70,202]);
  c.save();c.font='bold 14px "Microsoft YaHei UI",sans-serif';c.textBaseline='middle';c.textAlign='left';
  let list=[];
  for(const [label,group] of bins){
   const ids=group.ids,ax=group.sx/ids.length,ay=group.sy/ids.length;
   if(ids.length===1){hits.push({ids,x:ax,y:ay,r:12});continue}
   const size=Math.ceil(c.measureText(label).width+54+(ids.length>99?5:0));
   list.push({ids,ax,ay,label,size});
  }
  for(const a of list.sort((l,r)=>r.ids.length-l.ids.length)){
   const {size:width,ids,ax,ay}=a;
   const overlap=(x,y)=>labels.some(([l,t,w,h])=>x+width+4>l&&x<l+w+4&&y+35>t&&y<t+h+5);
   let best=null;
   outer:for(let d=0;d<=210;d+=8){
    for(let r=0;r<16;r++){
     const angle=r*Math.PI/8;
     const x=Math.round(Math.min(w-width-5,Math.max(6,ax-width/2+Math.cos(angle)*d)));
     const y=Math.round(Math.min(h-33,Math.max(6,ay-15+Math.sin(angle)*d)));
     if(!overlap(x,y)){best=[x,y];break outer}
    }
   }
   if(!best){hits.push({ids,x:ax,y:ay,r:15});continue}
   const [x,y]=best;
   labels.push([x,y,width,30]);a.rect=[x,y,width,30];
   c.beginPath();c.moveTo(ax,ay);c.lineTo(x+width*.5,y+15);c.strokeStyle='#e9d897';c.lineWidth=1;c.stroke();
   c.beginPath();c.arc(ax,ay,3,0,Math.PI*2);c.fillStyle='#f6d08a';c.fill();
   hits.push({x:ax,y:ay,r:8,ids,label:a.rect,plate:true});
  }
  for(const a of list){
    if(!a.rect)continue;
    const {ids,label,rect:[x,y,width]}=a;
    c.beginPath();c.roundRect(x+.5,y+.5,width,30,6);c.fillStyle='rgba(16,28,27,.9)';c.strokeStyle='#c2ab77b8';
    c.shadowColor='#03090780';c.shadowBlur=5;c.shadowOffsetY=2;c.fill();c.shadowColor='transparent';c.lineWidth=1;c.stroke();
    c.font='600 14px "Microsoft YaHei UI",sans-serif';c.fillStyle='#f4eddc';c.fillText(label,x+10,y+15);
    c.font='600 12px Georgia,serif';c.fillStyle='#eed198';c.textAlign='right';c.fillText(ids.length,x+width-10,y+16);c.textAlign='left';
  }
  c.restore();
 }
 terrainNames(c){
  const unit=this.k*this.frames[this.layer][0];
  if(unit<.19)return;
  const occ=[...this.labels.taken,[0,this.h-128,this.w,128]];
  for(const h of this.hits){occ.push([h.x-h.r-2,h.y-h.r-2,h.r*2+4,h.r*2+4]);if(h.label)occ.push(h.label)}
  const m=this.m.pos;
  if(m&&m[0]===this.layer){const [x,y]=this.screen(this.uv(m));occ.push([x-45,y-24,90,65])}
  c.save();c.font='600 12px "Microsoft YaHei UI",sans-serif';c.textBaseline='middle';
  let shown=0;
  for(const h of [...this.hits].sort((a,b)=>Number(gracesOnly.has(b.ids[0]))-Number(gracesOnly.has(a.ids[0])))){
   if(h.ids.length!==1||h.label)continue;
   const n=this.d.nodes[h.ids[0]],named=gracesOnly.has(n.i),at=A.pin3(n);
   if(!named&&unit<1.5||this.relief.isolate&&Math.abs(at.xyz?.[1]-this.relief.focus)>7)continue;
   if(this.relief.world&&this.relief.mapKey(at.block)!==this.relief.world)continue;
   let title=n.i===this.target&&activeStep()?activeStep().title:shortPlace(n);if(title.length>15)title=title.slice(0,14)+'…';
   const width=c.measureText(title).width+12;
   for(const [x,y]of [[h.x+17,h.y-10],[h.x-width-17,h.y-10],[h.x-width/2,h.y+18],[h.x-width/2,h.y-38]]){
     if(x<4||y<3||x+width>this.w||y+20>this.h||occ.some(([a,b,w,z])=>x+width+2>a&&a+w+2>x&&y+23>b&&b+z+2>y))continue;
     h.label=[x,y,width,20];occ.push(h.label);
     c.fillStyle='#0c1b1be0';c.beginPath();c.roundRect(x,y,width,20,4);c.fill();
     c.fillStyle=named?'#f5d792':'#e4ecdd';c.fillText(title,x+6,y+10);
     shown++;break;
   }
   if(shown>30)break;
  }
  c.restore();
 }
 draw(){
  if(this.closed)return;
  if(typeof gamePanel!=='undefined'&&gamePanel?.drawMap(this))return;
  // Failed levels, a moved window or a changed DPR can reduce the limit.
  if(this.relief.original&&this.zoom>this.relief.limit())this.clamp();
  this.matchPixels();
  const c=this.ctx,{w,h,dpr,zoom,layer}=this;
  c.setTransform(dpr,0,0,dpr,0,0);
  if(!this.m){this.backdrop(c);return}
  if((layer===0||layer===2)&&zoom>=2.35&&!this.texture.has(layer)&&!this.high[layer]&&!this.loading.has(layer)){
    this.loading.add(layer);this.notify('hi',layer)
  }
  // An opaque, ready terrain sheet covers the entire frame. Loading and
  // resampling the painted atlas behind it costs most at full 4K resolution.
  if(!this.relief.paint(c))this.backdrop(c);
  this.relief.inset();this.hits=[];this.renderPath(c);
  if(this.focusPins?.(this,c)){
    Pad.onMap(this);
    this.reportScale(this.hits.length,this.hits[0]?.ids[0]??-1);
    return;
  }
  // Widen spatial bins on a large atlas. No points are discarded: clicking
  // a group still resolves the complete set of underlying locations.
  const nominalSize=zoom<2?72:zoom<4?60:zoom<10?47:zoom<30?39:31;
  const bins=new Map(),sz=this.groupSize?.(nominalSize)??nominalSize;
  const focused=new Set([this.selected,this.target,this.suggest].filter(i=>Number.isInteger(i)&&i>=0));
  const main=this.d.nodes[this.selected]?.travel?this.selected:this.target;
  const pair=this.d.nodes[main]?.travel?.pair;
  if(pair>=0&&this.m.pin(main)[0]===layer){
    const a=this.screen(this.nd(main)),b=this.screen(this.nd(pair));
    if(Math.hypot(a[0]-b[0],a[1]-b[1])>=42)focused.add(pair);
  }
  const local=[],overview=zoom<1.89&&layer!==3&&this.layerCounts[layer]>100&&this.w>=620;
  const macro={'候王礼拜堂':'史东薇尔城','漂流墓地':'宁姆格福','灰城罗德尔':'王城罗德尔','黄金树内部':'王城罗德尔',
   '王城下水道':'王城罗德尔','逐渐崩毁的法姆·亚兹拉':'天空城','魔法学院':'湖之利耶尼亚','火山官邸':'格密尔火山',
   '安瑟尔河与诺克史黛拉':'安瑟尔河','物种保藏库':'幽影城','艾尼尔·伊利姆':'艾尼尔·伊利姆',
   '卡罗隐藏墓地与龙飨大祭坛':'卡罗墓地','指头产房':'波尼村','波尼村与教区大道':'波尼村','幽影城后方':'幽影城'};
  let visible=0,minDist=Infinity,nearest=-1;
  const consider=(i,active)=>{
    const p=this.m.pin(i);if(!p||p[0]!==layer)return;
    const uv=this.nd(i),[x,y]=this.screen(uv);
    if(x<-25||x>w+25||y<-25||y>h+25)return;
    if(this.relief.focus!=null&&this.relief.isolate&&this.relief.filterPins&&i!==this.target&&i!==this.selected){
      const n=A.pin3(this.d.nodes[i]);
      if(!n.xyz||this.relief.mapKey(n.block)!==this.relief.world||Math.abs(n.xyz[1]-this.relief.focus)>5.5)return;
    }
    if(!active&&this.mini&&x>this.mini[0]-6&&x<this.mini[0]+this.mini[2]+6&&y>this.mini[1]-6&&y<this.mini[1]+this.mini[3]+6)return;
    const dd=(x-w*.5)**2+(y-h*.5)**2;
    if(dd<minDist){nearest=i;minDist=dd}
    if(active){local.push({x,y,r:16,ids:[i],paired:i===pair});return}
    visible++;
    const cell=overview?(macro[this.d.nodes[i].area]||this.d.nodes[i].area):Math.floor(uv[0]*this.k/sz)+'/'+Math.floor(uv[1]*this.k/sz);
    let item=bins.get(cell);if(!item){item={sx:0,sy:0,ids:[]};bins.set(cell,item)}
    item.sx+=x;item.sy+=y;item.ids.push(i);
  };
  const rx=(w/2+26)/this.k,ry=(h/2+26)/this.k;
  for(const cell of this.sectors[layer]){
    if(cell.x>this.x+rx||cell.y>this.y+ry||cell.x+30<this.x-rx||cell.y+30<this.y-ry)continue;
    for(const i of cell.ids)if(!focused.has(i))consider(i,false);
  }
  for(const i of focused)consider(i,true);
  if(overview)this.plates(c,bins,local);
  else AtlasClusters.distribute(bins,w,this.hits,this.groupSize&&zoom<6?6:undefined);
  for(const h of this.hits)if(!h.plate)this.marker(c,h);
  for(const h of local.slice().reverse()){this.marker(c,h);this.hits.push(h)}
  const me=this.m.pos,layout=this.labels=new AtlasLabels(w,h,this.mini);
  const marker=(p,r)=>{if(p?.[0]===layer){const [x,y]=this.screen(this.uv(p));layout.taken.push([x-r,y-r,2*r,2*r])}};
  const owner=this.selected>=0?this.selected:this.target;
  const stance=(!this.via||owner!==this.target)&&this.d.nodes[owner]?.stand;
  marker(me,19);marker(this.via?.p,20);marker(stance?.p,13);
  for(const h of this.hits){
    if(h.label)layout.taken.push(h.label);
    if(local.includes(h))layout.taken.push([h.x-21,h.y-21,42,42]);
    else layout.dot(h.x,h.y,h.r+1);
  }
  for(const h of local)this.activeName(c,h);
  if(stance?.p?.[0]===layer){
    const [x,y]=this.screen(this.uv(stance.p)),[u,v]=this.screen(this.nd(owner));
    const spread=Math.hypot(u-x,v-y);
    if(x>=-25&&x<w+25&&y>=-25&&y<h+25){
      const r=spread<32?21:10;
      // A separate ring, without a line that suggests walking to a floating spawn.
      c.save();c.translate(x,y);
      for(const [color,lw] of [['#0c3334',5],['#94ffe8',2]]){
        c.strokeStyle=color;c.lineWidth=lw;c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.stroke();
      }
      if(spread>=32){
        c.fillStyle='#0c3334';c.beginPath();c.arc(0,0,8.5,0,Math.PI*2);c.fill();
        c.fillStyle='#adfff0';c.beginPath();c.arc(0,0,3.3,0,Math.PI*2);c.fill();
      }
      c.restore();
      const rect=layout.add(x,y,64,20,r+11,false,true);
      if(rect)this.label(c,rect[0]+32,rect[1]+14,stance.halt?'停步位置':'操作站位','','#adfff0');
    }
  }
  if(me&&me[0]===layer){
    const [x,y]=this.screen(this.uv(me));c.save();c.translate(x,y);
    c.fillStyle='#7cdec138';c.strokeStyle='#c1ffef';c.lineWidth=1;c.beginPath();c.arc(0,0,18,0,Math.PI*2);c.fill();c.stroke();
    c.fillStyle='#84ecca';c.strokeStyle='#0e322e';c.lineWidth=2.5;
    c.beginPath();c.arc(0,0,7,0,Math.PI*2);c.fill();c.stroke();c.restore();
    const name=this.m.sample.source==='live'?'当前位置':this.m.precise?'存档位置':'休息赐福';
    const rect=layout.add(x,y,64,20,24,true);
    if(rect)this.label(c,rect[0]+32,rect[1]+14,name,'','#bcffe7');
  }
  if(this.via?.p?.[0]===layer){
    const [x,y]=this.screen(this.uv(this.via.p));
    if(x>-10&&x<w+10&&y>-10&&y<h+10){
      c.save();c.translate(x,y);c.rotate(Math.PI/4);
      c.strokeStyle='#13221e';c.lineWidth=5;c.fillStyle='#f4cd79';c.strokeRect(-13,-13,26,26);c.fillRect(-13,-13,26,26);
      c.rotate(-Math.PI/4);c.lineWidth=2;c.strokeStyle='#18322e';
      c.beginPath();c.moveTo(-6,6);c.lineTo(-6,-2);c.arc(0,-2,6,Math.PI,2*Math.PI);
      c.lineTo(6,6);c.moveTo(-8,6);c.lineTo(8,6);c.moveTo(0,6);c.lineTo(0,-1);c.stroke();c.restore();
      const text='① '+this.via.name+' · '+this.via.kind,font='600 13px "Microsoft YaHei UI",sans-serif';
      c.save();c.font=font;const ww=Math.ceil(c.measureText(text).width)+8;c.restore();
      const rect=layout.add(x,y,ww,20,23,false,true);
      if(rect)this.label(c,rect[0]+ww/2,rect[1]+14,text,font,'#ffdc93');
    }
  }
  this.routeNames(c);
  if(this.relief.active)this.terrainNames(c);
  Pad.onMap(this);
  this.reportScale(visible+local.length,nearest);
 }
 reportScale(visible,nearest){
  const layer=this.layer;
  let perMeter=this.k*this.frames[layer][0],nominal=72/perMeter;
  const unit=10**Math.floor(Math.log10(nominal));
  const scale=[1,2,5,10].map(a=>a*unit).reduce((a,b)=>Math.abs(nominal-a)<Math.abs(nominal-b)?a:b);
  const label=scale>=1000?scale/1000+' 千米':Math.round(scale*10)/10+' 米';
  const info={terrain:this.relief.status,visible,nearest,scale:Math.round(scale*perMeter),label,zoom:this.zoom,high:this.crisp,level:this.crisp?this.texture.level:-1,layer,atLimit:this.atLimit(),fallback:this.relief.original&&!!texturePyramid.guide&&!this.texture.source(layer)?.directory};
  const key=JSON.stringify(info);if(key!==this.report){this.report=key;this.notify('report',info)}
 }
}
