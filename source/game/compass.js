// The game page has two scales. The destination screen never draws the
// collection layer. The map retains all selectable points, grouped in space.
class JourneyMap {
 constructor(){this.anchor='';this.aim=null;this.layer=-1}
 center(m,id,p,free,fit=false){
  this.aim=p;const me=m.m.pos;
  if(free){
    if(fit){const place=p||me;if(place)m.focus(place,place[0]===3?1.3:4.6);m.relief.anchor=id}
    return;
  }
  const spot=p||me;
  if(!spot)return;
  const key=[id,spot[0],Math.round(spot[1]*2),Math.round(spot[2]*2),m.w,m.h].join('/');
  if(key===this.anchor&&m.layer===spot[0])return;
  this.anchor=key;
  m.setLayer(spot[0]);m.relief.anchor=id;
  const [x,y]=m.uv(spot);
  let z=m.layer===3?1.2:m.layer===1?2.85:3.55;
  let u=x,v=y;
  if(me&&p&&me[0]===p[0]){
   const [mx,my]=m.uv(me),dx=mx-x,dy=my-y;
   const contain=Math.min(m.w*.405/(Math.abs(dx)+.001),m.h*.515/(Math.abs(dy)+.001))/m.base;
   if(contain>.82){z=Math.min(z,contain);u+=dx*.5;v+=dy*.5}
  }
  m.zoom=Math.max(.82,Math.min(m.relief.limit(),z));
  m.x=u-(m.w*.191)/m.k;m.y=v+m.h*.014/m.k;m.clamp();m.request();
 }
 // Reuse the map's spatial buckets. A group is drawn at an actual member,
 // giving the stick an unambiguous point to snap to. No count badges.
 edges(m,c){
   if(m.layer>=3)return;
   const a=m.d.maps[m.layer],rect=m.texture.has(m.layer)||m.high[m.layer]?a.image_rect:a.fallback_rect||a.image_rect;
   if(!rect)return;
   const {w,h}=m,p=m.screen(rect),q=m.screen(rect.slice(2)),fade=Math.max(80,Math.min(200,h*.206));
   const shade=(x,y,u,v)=>{
     const g=c.createLinearGradient(x,y,u,v);
     g.addColorStop(0,'#0e1713');g.addColorStop(.3,'#0e1713b8');g.addColorStop(1,'#0e171300');
     c.fillStyle=g;c.fillRect(0,0,w,h);
   };
   if(p[0]>-fade)shade(p[0]+2,0,p[0]+fade,0);
   if(p[1]>-fade)shade(0,p[1]+2,0,p[1]+fade);
   if(q[0]<w+fade)shade(q[0]-2,0,q[0]-fade,0);
   if(q[1]<h+fade)shade(0,q[1]-2,0,q[1]-fade);
 }
 points(m,c,highlight){
  const {w,h,layer,k}=m,rx=(w/2+22)/k,ry=(h/2+22)/k;
  const groups=new Map(),cell=Math.max(48,Math.min(w/5.7,h/3.6)/(m.zoom<6?1:m.zoom<17?1.53:2.25));
  for(const page of m.sectors[layer]||[]){
   if(page.x>m.x+rx||page.y>m.y+ry||page.x+30<m.x-rx||page.y+30<m.y-ry)continue;
   for(const i of page.ids){
    if(i===highlight)continue;
    if(m.relief.active&&m.relief.isolate&&m.relief.filterPins){
      const n=A.pin3(N[i]);
      if(!n.xyz||m.relief.mapKey(n.block)!==m.relief.world||Math.abs(n.xyz[1]-m.relief.focus)>5.5)continue;
    }
    const p=m.nd(i),[x,y]=m.screen(p);
    if(x<16||y<19||x>w-16||y>h-19)continue;
    if(y<Math.max(85,h*.158)&&x<w*.56||y>h*.836)continue;
    const key=Math.floor(p[0]*k/cell)*1000000+Math.floor(p[1]*k/cell);
    let slot=groups.get(key);
    if(!slot)groups.set(key,slot={x,y,r:15,ids:[],priority:Infinity});
    slot.ids.push(i);
    const priority=(x-w/2)**2+(y-h/2)**2;
    if(priority<slot.priority){slot.x=x;slot.y=y;slot.priority=priority}
   }
  }
  const shown=[];
  for(const hit of [...groups.values()].sort((a,b)=>a.priority-b.priority)){
    const near=shown.find(v=>(v.x-hit.x)**2+(v.y-hit.y)**2<35*35);
    if(near){near.ids.push(...hit.ids);continue}
    shown.push(hit);
  }
  for(const hit of shown){
    const {x,y,ids}=hit;
    if(highlight>=0&&this.aim?.[0]===layer){
      const [u,v]=m.screen(m.uv(this.aim));
      if(Math.hypot(x-u,y-v)<34){
        // Keep all grouped pins reachable beside the active destination.
        const angle=Math.atan2(y-v,x-u);
        hit.x=u+43*Math.cos(angle);hit.y=v+43*Math.sin(angle);
      }
    }
    c.save();c.translate(hit.x,hit.y);
    c.globalAlpha=hit.priority<280*280?1:.76;
    const multi=ids.length>1;
    if(multi){
     const r=ids.length>12?8:6;
     c.rotate(Math.PI/4);c.fillStyle='#121510e6';c.strokeStyle='#ead8a4';c.lineWidth=1.35;
     c.fillRect(-r,-r,2*r,2*r);c.strokeRect(-r,-r,2*r,2*r);
     c.fillStyle='#f0db9c';c.fillRect(-2,-2,4,4);
    }else{
     c.fillStyle='#121610dc';c.beginPath();c.arc(0,0,13.5,0,Math.PI*2);c.fill();
     c.scale(.78,.78);c.translate(-12,-12);c.strokeStyle=gracesOnly.has(ids[0])?'#ffdb80':'#fff1c8';
     c.lineWidth=2;c.lineJoin='round';c.lineCap='round';c.stroke(m.paths[markerIcon(N[ids[0]])]||m.paths.pin);
    }
    c.restore();
  }
  m.hits=shown;
 }
 needle(c,x,y,focus,near){
   c.save();c.translate(x,y);
   const r=focus?21:13;
   const halo=c.createRadialGradient(0,0,1,0,0,r*3.3);
   halo.addColorStop(0,'#ffe59370');halo.addColorStop(.48,'#eab64a33');halo.addColorStop(1,'#c1933b00');
   c.fillStyle=halo;c.fillRect(-r*3.3,-r*3.3,r*6.6,r*6.6);
   const gold='#ffe29c';
   c.lineWidth=1.5;c.fillStyle='#191910c9';c.strokeStyle=gold;
   c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.fill();c.stroke();
   if(focus){
     c.strokeStyle='#ffe8afbb';c.lineWidth=.9;
     for(let n=0;n<4;n++){
       c.beginPath();c.arc(0,0,r+6,.13,Math.PI*.5-.13);c.stroke();
       c.beginPath();c.moveTo(r+2,0);c.lineTo(r+11,0);c.stroke();c.rotate(Math.PI*.5);
     }
   }
   c.beginPath();c.moveTo(0,-r*.72);c.lineTo(r*.19,-2.5);c.lineTo(r*.50,0);c.lineTo(r*.19,2.5);
   c.lineTo(0,r*.72);c.lineTo(-r*.19,2.5);c.lineTo(-r*.50,0);c.lineTo(-r*.19,-2.5);c.closePath();c.fillStyle=gold;c.fill();
   if(near){
    c.beginPath();c.arc(0,0,r-4,0,Math.PI*2);c.strokeStyle='#abeee4';c.lineWidth=1.5;c.stroke();
   }
   c.restore();
 }
 // A 4K software-backed surface can spend most of a frame blending
 // two identical, full-screen gradients. Keep one moving-size alpha layer.
 tone(m,c,free){
  const {w,h,dpr}=m;
  if(!free||!m.largeSurface||!m.moving)return this.shade(c,w,h,free);
  const px=m.c.width,py=m.c.height;
  if(!this.tint||this.tint.width!==px||this.tint.height!==py){
    const canvas=document.createElement('canvas');canvas.width=px;canvas.height=py;
    const brush=canvas.getContext('2d',{willReadFrequently:true});
    if(!brush)return this.shade(c,w,h,free);
    brush.setTransform(dpr,0,0,dpr,0,0);this.shade(brush,w,h,true);this.tint=canvas;
  }
  c.save();c.setTransform(1,0,0,1,0,0);c.drawImage(this.tint,0,0);c.restore();
 }
 shade(c,w,h,free){
  const vignette=c.createRadialGradient(w*(free?.5:.67),h*.48,h*.10,w*(free?.5:.67),h*.48,Math.max(h*.83,w*.63));
  vignette.addColorStop(0,free?'#10120c08':'#12140f08');vignette.addColorStop(.6,free?'#10120c28':'#0c0d0a52');vignette.addColorStop(1,'#080b09e3');
  c.fillStyle=vignette;c.fillRect(0,0,w,h);
  const fade=c.createLinearGradient(0,0,0,h);
  for(const [q,a]of [[0,.75],[.16,.07],[.4,0],[.75,0],[.91,.25],[1,.87]])fade.addColorStop(q,'rgba(8,10,9,'+a+')');
  c.fillStyle=fade;c.fillRect(0,0,w,h);
 }
 draw(m,free,highlight= -1,main=false){
  if(!m.m)return false;
  m.matchPixels();
  const {ctx:c,dpr,w,h,layer}=m;c.setTransform(dpr,0,0,dpr,0,0);
  if((layer===0||layer===2)&&m.zoom>=2.35&&!m.texture.has(layer)&&!m.high[layer]&&!m.loading.has(layer)){
   m.loading.add(layer);m.notify('hi',layer);
  }
  // Stay on the painted atlas for the quiet destination screen, switching
  // to relief only for free zoom, a selected building or Roundtable Hold.
  const terrain=free||layer===3||m.zoom>5.4;
  if(!terrain){m.relief.active=false;m.relief.raster.skip()}
  if(!terrain||!m.relief.paint(c)){m.backdrop(c);if(!free)this.edges(m,c)}
  m.mini=null;m.hits=[];
  this.tone(m,c,free);
  if(!free){
    const side=c.createLinearGradient(0,0,w*.71,0);
    for(const [q,a]of [[0,.986],[.22,.956],[.42,.91],[.55,.72],[.78,.2],[1,0]])side.addColorStop(q,'rgba(10,14,13,'+a+')');
    c.fillStyle=side;c.fillRect(0,0,w,h);
  }
  if(m.path&&(free||highlight===tracked()))m.renderPath(c);
  const me=m.m.pos?.[0]===layer?m.screen(m.uv(m.m.pos)):null;
  const aim=this.aim?.[0]===layer?m.screen(m.uv(this.aim)):null;
  const nearby=me&&aim&&Math.hypot(aim[0]-me[0],aim[1]-me[1])<(free?22:32);
  if(free)this.points(m,c,highlight);
  const stand=highlight>=0&&!(highlight===tracked()&&m.via)?N[highlight]?.stand?.p:null;
  if(free&&stand&&stand[0]===layer&&aim){
    const [u,v]=m.screen(m.uv(stand));
    if(Math.hypot(u-aim[0],v-aim[1])>33){
      c.save();c.translate(u,v);
      c.fillStyle='#0a3833df';c.strokeStyle='#94f4e0';c.lineWidth=2;
      c.beginPath();c.arc(0,0,12,0,Math.PI*2);c.fill();c.stroke();
      c.beginPath();c.arc(0,0,7,0,Math.PI*2);c.stroke();c.restore();
      m.hits.push({x:u,y:v,r:14,ids:[highlight],stand:true});
    }
  }
  if(aim&&highlight>=0){
    const [x,y]=aim;
    if(x>-25&&x<w+25&&y>-25&&y<h+25){
      this.needle(c,x,y,!free,nearby);
      m.hits.push({x,y,ids:[highlight],r:free?16:29});
    }
  }
  if(me&&!nearby){
    const [x,y]=me;
    c.save();c.translate(x,y);
    c.strokeStyle='#fffbe7';c.lineWidth=1.65;c.fillStyle='#19483f';c.beginPath();c.arc(0,0,8,0,Math.PI*2);c.fill();c.stroke();
    c.fillStyle='#b6f7e6';c.beginPath();c.arc(0,0,4,0,Math.PI*2);c.fill();
    c.strokeStyle='#d5fff2a6';c.lineWidth=1;c.beginPath();c.arc(0,0,13,0,Math.PI*2);c.stroke();c.restore();
  }
  if(free)Pad.onMap(m);
  return true;
 }
}
