// Orthographic floor model for route previews. The same local quarter-metre
// contours drive both the overhead map and this projected view. Bands are
// visually separated to study elevation; paths themselves retain their XYZ.
class SurfaceView {
 constructor(map,points,redraw,alive){
   this.items=[];this.visible=true;this.ready=false;this.failed=false;this.serial=0;
   this.redraw=redraw;this.alive=alive;this.requested=null;
   if(!map||!points.length||!window.DecompressionStream){this.failed=true;return}
   const origin=A.project(data,map,[0,0,0]);
   if(!origin){this.failed=true;return}
   const [l,X,Z]=origin,r=atlas.relief,world=r.mapKey(map);
   const all=terrainDb.rows.filter(t=>t[1]===world&&t[2]===l);
   const chosen=[];
   for(const [key,,layer,x,z,x0,z0,x1,z1,lo,hi]of all){
     const u=x-X,v=z-Z,left=u+.25*x0,right=u+.25*x1,bottom=v+.25*z0,top=v+.25*z1;
     let d=Infinity,low=1e6,high=-1e6;
     for(const [a,b,c]of points){
       const gap=Math.max(0,left-a,a-right,bottom-c,c-top);
       if(gap>52)continue;
       d=Math.min(gap,d);low=Math.min(low,b);high=Math.max(high,b);
     }
     if(d>52||lo>high+18||hi<low-25)continue;
     chosen.push({key:'l'+key,u,v,d,low,high});
   }
   this.pieces=chosen.sort((a,b)=>a.d-b.d).slice(0,13);
   this.prepare().catch(()=>{this.failed=true;this.refresh()});
 }
 refresh(){if(this.alive())this.redraw()}
 async prepare(){
   for(const g of this.pieces){
     if(!this.alive())return;
     let t=atlas.relief.memo.get(g.key);
     if(!t)try{t=await atlas.relief.load(g.key)}catch{continue}
     if(!this.alive())return;
     t=await ContourSheet.decode(t.packed);
     if(!this.alive())return;
     for(const band of t.bands){
       const h=band.y+t.step*.5;
       if(h<g.low-25||h>g.high+18)continue;
       this.items.push({path:band.path,x:g.u,z:g.v,y:h,step:t.step});
     }
   }
   this.items.sort((a,b)=>a.y-b.y);
   this.ready=!!this.items.length;this.failed=!this.ready;this.serial++;this.refresh();
 }
 draw(ctx,xy,camera){
   if(!this.visible||!this.ready)return;
   const {center,scale,pitch,yaw,focus,span,width,height,follow}=camera;
   // Cache the static background while the user seeks along a long route.
   const dawn=daylight(),key=[dawn,this.serial,width,height,ctx.canvas.width,ctx.canvas.height,...center,scale,pitch,yaw,follow,Math.round(focus/3)].join('/');
   if(!this.buffer)this.buffer=document.createElement('canvas');
   if(this.last!==key){
     this.last=key;
     const c=this.buffer.getContext('2d'),W=this.buffer.width=ctx.canvas.width,H=this.buffer.height=ctx.canvas.height;
     c.scale(W/width,H/height);
     const co=Math.cos(yaw),si=Math.sin(yaw),sp=Math.sin(pitch);
     const q=scale*.25*1024/1023;
     const dy=follow?15:Math.max(20,span);
     for(const e of this.items){
       const gap=Math.max(0,Math.abs(focus-e.y)-e.step*.5),near=gap<=2;
       if(follow&&gap>25)continue;
       const [x,y]=xy([e.x,e.y,e.z]);
       const under=e.y<focus;
       const tone=Math.max(-1,Math.min(1,(e.y-center[1])/dy));
       const alpha=follow?Math.max(.12,.88-gap*.038):near?.77:under?.58:.42;
       c.save();c.transform(q*co,-q*si*sp,-q*si,-q*co*sp,x,y);
       c.globalAlpha=alpha;c.lineJoin='round';c.lineCap='round';
       c.fillStyle=dawn?(near?'#97b58b':'hsl('+(103+tone*43)+' 17% '+(57+tone*10)+'%)'):near?'#577560':'hsl('+(160-25*tone)+' 18% '+(28+tone*6)+'%)';
       c.fill(e.path,'evenodd');
       c.beginPath();c.rect(.6,.6,1022,1022);c.clip();
       c.lineWidth=Math.min(4,(near?1.25:.65)/q);
       c.strokeStyle=dawn?(near?'#3e6b41':'#608271'):near?'#a9c286':'#689289';c.globalAlpha=alpha*.68;c.stroke(e.path);
       c.restore();
     }
     c.globalAlpha=1;c.globalCompositeOperation='destination-in';
     c.translate(width*.5,height*.51);c.scale(width*.57,height*.68);
     const fade=c.createRadialGradient(0,0,.34,0,0,1);
     fade.addColorStop(0,'rgba(0,0,0,.96)');fade.addColorStop(.7,'rgba(0,0,0,.61)');fade.addColorStop(1,'transparent');
     c.fillStyle=fade;c.fillRect(-2,-2,4,4);
   }
   ctx.drawImage(this.buffer,0,0,width,height);
 }
}
