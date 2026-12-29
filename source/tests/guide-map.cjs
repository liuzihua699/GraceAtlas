'use strict';
// Check the actual image source and its geographic registration on the map canvas.
// No game, saves, network or access to the user's browser profile.
const {openGuide}=require('./guide-simple.cjs'),assert=require('node:assert/strict');

function probe(){
 const a=atlas,base=a.backdrop,blit=a.ctx.drawImage;
 let images=[];
 a.backdrop=function(ctx){images=[];return base.call(this,ctx)};
 a.ctx.drawImage=function(img,...args){
   const match=tileSource(img).match(/\/tiles\/guide-[0-9a-f]+\/(\d)\/(\d)\/(\d+)-(\d+)\.webp$/);
   if(match)images.push({l:+match[1],z:+match[2],tx:+match[3],ty:+match[4],args});
   if(tileSource(img).endsWith('/maps/underground.png'))throw Error('used the old screenshot');
   return blit.call(this,img,...args);
 };
 window.viewMap={
   focus(id,z){a.focus(a.m.pin(id),z)},
   jump(x,y){a.x=x;a.y=y;a.clamp();a.request()},
   seam(offset){
     const [x0,y0,x1,y1]=a.mapRect();
     const [w,h]=texturePyramid.guide.layers[a.layer][0];
     // Place a four-tile junction at a fractional device pixel.
     a.zoom=a.relief.limit();
     this.jump(x0+(x1-x0)*texturePyramid.guide.step*4/w+offset/a.k,
       y0+(y1-y0)*texturePyramid.guide.step*4/h-offset/a.k);
   },
   ready(){
     if(a.raf||a.moving||a.relief.active||a.c.dataset.terrain!=='off')return false;
     return a.crisp&&a.texture.level===a.texture.wanted&&images.some(q=>q.l===a.layer&&q.z===a.texture.wanted);
   },
   read(){
     const anchor=a.zoomPin(),xy=anchor&&a.screen(a.uv(anchor));
     const [x0,y0,x1,y1]=a.mapRect();
     const {layers,step,gutter}=texturePyramid.guide;
     const level=a.texture.level,[tw,th]=layers[a.layer][level];
     // Invert each drawImage source rectangle at its centre. This detects
     // shifts from bad tile gutters, wrong layers or a stale lower-resolution image.
     let drift=0,area=0,pixelRatio=0;
     for(const {l,z,tx,ty,args} of images){
       if(l!==a.layer||z!==level)throw Error('incorrect or stale map tile');
       const [sx,sy,sw,sh,x,y,w,h]=args;
       const u=(Math.max(0,tx*step-gutter)+sx+sw/2)/tw;
       const v=(Math.max(0,ty*step-gutter)+sy+sh/2)/th;
       const [px,py]=a.screen([x0+u*(x1-x0),y0+v*(y1-y0)]);
       drift=Math.max(drift,Math.hypot(px-x-w/2,py-y-h/2));
       area+=w*h;
       pixelRatio=Math.max(pixelRatio,a.dpr*w/sw,a.dpr*h/sh);
     }
     // At each horizontal strip, neighbouring crop edges must meet.
     const rects=images.map(i=>i.args.slice(4));
     const ys=[...new Set(rects.flatMap(([,y,,h])=>[y,y+h]))].sort((a,b)=>a-b);
     let gap=0;
     for(let j=1;j<ys.length;j++){
       const mid=(ys[j]+ys[j-1])/2;
       const band=rects.filter(([,y,,h])=>y<=mid&&y+h>mid).sort((a,b)=>a[0]-b[0]);
       for(let k=1;k<band.length;k++){
         gap=Math.max(gap,Math.abs(band[k][0]-band[k-1][0]-band[k-1][2]));
       }
     }
     return {xy,zoom:a.zoom,layer:a.layer,limit:a.relief.limit(),pixelRatio,level,drift,gap,blocks:images.length,coverage:area/(a.w*a.h),
       sourceScale:a.zoom/a.nativeZoom(),active:a.relief.active,worker:!!a.relief.raster.worker,
       selected,route:a.path?.reference,points:a.path?.points?.length||0};
   }
 };
}
(async()=>{
 const initial=()=>localStorage.setItem('grace-atlas.v2.ground','ground');
 const {b,p,errors,act,nav,shot}=await openGuide({width:1440,height:900},1,initial,probe);
 const original=async(minCoverage=.998)=>{
   await p.waitForFunction(()=>viewMap.ready(),null,{timeout:5400});
   const v=await p.evaluate(()=>viewMap.read());
   assert.ok(v.pixelRatio>0&&v.pixelRatio<=1.25001,'visible pixels per loaded texel: '+v.pixelRatio);
   assert.equal(v.active,false);assert.equal(v.worker,false);
   assert.ok(v.drift<.03,'source and display differ by '+v.drift+' px');
   assert.ok(v.gap<.001,'gap between adjacent tiles '+v.gap+' px');
   assert.ok(v.coverage>minCoverage,'covered area '+v.coverage);
   return v;
 };
 const fixed=(from,to)=>assert.ok(Math.hypot(from.xy[0]-to.xy[0],from.xy[1]-to.xy[1])<.03,'target drift');
 try{
   const start=await original();
   for(let j=0;j<6;j++)await act('desk-zoom','in');
   const near=await original();fixed(start,near);assert.ok(near.zoom>start.zoom*10);
   await act('desk-center');fixed(start,await original());
   await p.locator('#query').fill('钩爪护符');await act('inspect',535,'#railBody');
   const detail=await original();await act('ground-view',535,'#detail');
   const close=await original();fixed(detail,close);
   assert.ok(close.zoom>detail.zoom);
   await act('zoom-in');fixed(close,await original());
   await act('zoom-out');fixed(close,await original());
   await act('follow',535,'#detail');await nav('map');
   const following=await original(.6);
   assert.equal(following.route,535);assert.ok(following.points>1);
   assert.ok(following.sourceScale<=1.551,'short route was enlarged beyond the recognizable map');
   await p.waitForFunction(()=>document.getElementById('toast').hidden);
   await shot('castle-route');
   for(let j=0;j<3;j++)await act('desk-zoom','in');
   const enlarged=await original();fixed(following,enlarged);
   assert.equal(enlarged.route,535);assert.equal(enlarged.points,following.points);
   assert.ok(enlarged.sourceScale>=4.5&&enlarged.sourceScale<=5.00001,'detail level should be reachable and bounded');
   assert.equal(enlarged.level,0);
   await shot('castle-zoom');
   console.log('PASS button and goal alignment, active route stays on original map',following.zoom,enlarged.zoom,following.points);
   await nav('explore');
   for(const [id,layer] of [[751,0],[535,0],[1395,1],[4824,2]]){
     for(const z of [9,25,75,170]){
       await p.evaluate(([id,z])=>viewMap.focus(id,z),[id,z]);
       const frame=await original();
       assert.equal(frame.layer,layer);assert.ok(Math.abs(frame.zoom-Math.min(z,frame.limit))<.0001);
       if(z===170)assert.ok(frame.level===0&&Math.abs(frame.pixelRatio-1.25)<.001);
     }
     {
       for(const offset of [.37,-.63]){
         await p.evaluate(x=>viewMap.seam(x),offset);
         const frame=await original();
         assert.equal(frame.blocks,4);
       }
     }
     // At a close-up the original picture must fill the screen, even after
     // dragging beyond any of its four corners.
     for(const x of [-3000,3000])for(const y of [-3000,3000]){
       await p.evaluate(([x,y])=>viewMap.jump(x,y),[x,y]);
       await original();
     }
   }
   console.log('PASS 16 source-coordinate checks including maximum zoom, 8 tile junctions and 16 corner drags');
   await p.setViewportSize({width:390,height:844});await nav('map');
   await act('inspect',535,'#railBody');await act('ground-view',535,'#detail');
   assert.ok(await p.locator('#detail').isHidden());
   const phone=await original();assert.equal(phone.selected,535);
   assert.ok(phone.xy[0]>=0&&phone.xy[0]<=390&&phone.xy[1]>=0&&phone.xy[1]<=844);
   await shot('mobile-map-zoom');
   assert.deepEqual(errors,[]);
   console.log('PASS mobile close-up shows the selected point and original map');
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack?.slice(0,650));process.exitCode=1});
