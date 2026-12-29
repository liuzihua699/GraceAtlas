// On-device rendering of actual navigation contours, with a reference floor.
// A band's extent describes sampled terrain. It does not assert that a shortcut
// through the band is passable, or that a particular lift/gate is available.
const terrainDb=JSON.parse(document.getElementById('atlasRelief').textContent);
const floorEdges=new Set(terrainDb.edges||[]);
document.getElementById('atlasRelief').remove();
class ReliefMap {
 constructor(atlas,keepMaps=false){
   // The standalone guide keeps the original map at every scale. The
   // separate in-game panel retains its own terrain preferences.
   this.keepMaps=keepMaps;
   this.a=atlas;this.raster=new TerrainRenderer(atlas);this.overview=new TextureAtlas(()=>atlas.request(),10);this.queue=[];this.needed=new Set();this.pending=0;this.memo=new Map();this.failed=new Set();
   this.byLayer=[[],[],[],[]];this.preview=null;this.active=false;this.world='';this.name='';this.status='';
   this.mini=getLocal(stateKey+'inset',!keepMaps)!==false;
   this.filterPins=getLocal(stateKey+'floor-pins',true)!==false;
   this.mode=keepMaps?'original':getLocal(stateKey+'ground','auto');
   if(!keepMaps&&!['auto','art','ground'].includes(this.mode))this.mode='auto';
   this.isolate=false;this.shift=0;this.lock='';this.fixed=null;this.pivot=null;this.anchor=-1;
   const warm=()=>{if(!document.hidden&&this.mode!=='art')this.raster.start()};
   if(!keepMaps){
     if('requestIdleCallback'in window)window.requestIdleCallback(warm,{timeout:1200});else setTimeout(warm,180);
   }
   for(const [key,world,l,x,z,x0,z0,x1,z1,y0,y1] of terrainDb.rows){
     const p=atlas.uv([l,x,z]),q=atlas.uv([l,x+x0*.25,z+z1*.25]),r=atlas.uv([l,x+x1*.25,z+z0*.25]);
     this.byLayer[l].push({key,world,x,z,p,q,r,y0,y1});
   }
   this.names={m60:'交界地野外',m61:'幽影之地野外'};
   for(const n of atlas.d.nodes){
     const id=this.mapKey(n.block);
     if(this.names[id]||!id)continue;
     const g=atlas.d.graces.find(s=>atlas.d.nodes[s[2]].block===n.block);
     this.names[id]=g&&(id.startsWith('m3')||id.startsWith('m4'))?g[0].replace(/赐福$/,''):n.area;
   }
   this.names.m11_10_00_00='圆桌厅堂';
 }
 mapKey(v){return v?.startsWith('m60_')||v?.startsWith('m61_')?v.slice(0,3):v}
 // Roundtable Hold has only an indoor plan, with no world-map image.
 get original(){return this.keepMaps&&!!this.a.d.maps[this.a.layer]}
 limit(){
   if(!this.a.base)return 170;
   const a=this.a,l=a.layer;
   if(l===3)return Math.max(2,32/(a.base*a.frames[3][0]));
   // Never stretch a detail texel over more than 1.25 physical pixels.
   // A tiny fallback may still fill the initial overview.
   if(this.original)return Math.max(1.09,Math.min(170,a.pixelZoom()*1.25));
   if(this.mode==='art'||typeof DecompressionStream==='undefined'){
      const map=a.d.maps[l],width=texturePyramid.layers[l]?.[0][0]||a.images[l]?.naturalWidth||1002;
      return Math.max(1.15,width*1.42/(map.image_rect[2]-map.image_rect[0])/a.base);
   }
   return Math.min(170,25/(a.base*a.frames[l][0]));
 }
 inset(){
   const a=this.a,l=a.layer,img=a.images[l];
   const showIt=this.mini&&l!==3&&(this.active||this.original&&!document.body.classList.contains('quiet'))&&(!a.moving||a.mini)&&a.w>=715&&a.h>510&&a.zoom>=5.2&&img?.complete&&img?.naturalWidth;
   show('overviewBox',!!showIt);
   a.mini=null;
   if(!showIt)return;
   a.mini=[20,78,178,154];
   const [x,y,u,v]=a.previewRect(l);
   const el=$('overview'),c=el.getContext('2d',{alpha:false}),w=170,h=121,dpr=a.dpr;
   if(el.width!==Math.round(w*dpr)||el.height!==Math.round(h*dpr)){
     el.width=Math.round(w*dpr);el.height=Math.round(h*dpr);
   }
   const scale=Math.min(.88,Math.max(.35,a.k*.113));
   c.setTransform(dpr,0,0,dpr,0,0);c.fillStyle='#253a35';c.fillRect(0,0,w,h);
   const ox=w*.5-a.x*scale,oy=h*.5-a.y*scale;
   c.imageSmoothingQuality=a.moving?'low':'medium';c.drawImage(img,ox+x*scale,oy+y*scale,(u-x)*scale,(v-y)*scale);
   if(!img.guide&&this.overview.has(l)){
     const [left,top,right,bottom]=this.overview.source(l).rects?.[l]||a.d.maps[l].image_rect;
     this.overview.draw(c,{w,h,layer:l,dpr,moving:a.moving},[ox+left*scale,oy+top*scale,(right-left)*scale,(bottom-top)*scale]);
   }
   const px=a.w*scale/a.k,pz=a.h*scale/a.k;
   const lft=(w-px)/2,tp=(h-pz)/2;
   c.beginPath();c.rect(0,0,w,h);c.rect(lft,tp,px,pz);c.fillStyle='#0c18186e';c.fill('evenodd');
   c.strokeStyle='#101e1c';c.lineWidth=3.2;c.strokeRect(lft,tp,px,pz);
   c.strokeStyle='#ffe09a';c.lineWidth=1.4;c.strokeRect(lft,tp,px,pz);
   const dot=(uv,color)=>{
     if(!uv)return;
     c.beginPath();c.arc(ox+uv[0]*scale,oy+uv[1]*scale,3.9,0,Math.PI*2);
     c.fillStyle=color;c.strokeStyle='#10211f';c.lineWidth=1.3;c.fill();c.stroke();
   };
   const n=a.selected>=0?a.selected:a.target;
   if(n>=0&&a.m.pin(n)[0]===l)dot(a.nd(n),'#ffe485');
   if(a.m.pos?.[0]===l)dot(a.uv(a.m.pos),'#8de9ce');
 }
 reset(){this.shift=0;this.isolate=false;this.lock='';this.fixed=null}
 async load(key){
   // Stylesheets are an inert carrier, and work on file:// without a local
   // HTTP listener, executable tile scripts, file-system grants or fetch().
   if(!/^[a-z0-9_]{6,45}$/.test(key))throw Error('tile id');
   const link=document.createElement('link'),probe=document.createElement('span');
   try{
     link.rel='stylesheet';link.href='GraceAtlas/tiles/relief/'+key+'.css';
     probe.id='relief-'+key;probe.hidden=true;
     const done=new Promise((resolve,reject)=>{link.onload=resolve;link.onerror=reject});
     document.body.append(probe);document.head.append(link);await done;
     const chunk=getComputedStyle(probe).getPropertyValue('--atlas-data').trim();
     if(!chunk.startsWith('"')||chunk.length>4000000)throw Error('tile format');
     return {key,bytes:chunk.length,packed:chunk.slice(1,-1)};
   }finally{link.remove();probe.remove()}
 }
 dispose(){
   this.closed=true;this.raster.dispose();this.overview.dispose();
   this.queue=[];this.needed.clear();this.memo.clear();
 }
 require(visible){
   const keys=new Set(visible);
   this.needed=keys;this.queue=visible.filter(k=>!this.memo.has(k)&&!this.failed.has(k));
   if(this.memo.size>19){
     let size=0;
     const entries=Array.from(this.memo.entries()).reverse();
     for(const [k,v] of entries){
       size+=v?.bytes||0;
       if(v&&!keys.has(k)&&(size>3800000||this.memo.size>42))this.memo.delete(k);
     }
   }
   this.next();
 }
 next(){
   while(this.queue.length&&this.pending<(this.a.moving?2:4)){
     const k=this.queue.shift();
     if(this.memo.has(k))continue;
     this.memo.set(k,null);this.pending++;
     this.load(k).then(v=>{
       if(this.closed)return;
       this.memo.set(k,v);if(this.needed.has(k))this.a.request();
     }).catch(()=>{this.failed.add(k);this.memo.delete(k);this.a.request()})
       .finally(()=>{this.pending--;this.next();if(!this.pending&&this.needed.size)this.a.request()});
   }
 }
 choose(){
    const a=this.a,l=a.layer,m=a.m;
    const match=(p,block,xyz,label)=>{
      if(!p||p[0]!==l||!block||!xyz)return;
      const [x,y]=a.screen(a.uv(p));
      if(x< -65||y< -65||x>a.w+65||y>a.h+65)return;
      return {world:this.mapKey(block),floor:xyz[1],label};
    };
    const loc=i=>{const n=a.d.nodes[i],s=n?.stand,at=s||A.pin3(n);return n&&match(s?.p||m.pin(i),at.block,at.xyz,s?.name||shortPlace(n))};
    const dest=a.preview!=null?examples.rows[a.preview]:null;
    const via=a.via&&(a.selected<0||a.selected===a.target)&&match(a.via.p,a.via.map,a.via.xyz,a.via.kind);
    let spot=via||loc(a.selected)||(dest&&loc(ref(dest.to)))||loc(a.target)||loc(this.anchor)||
        (m.precise&&match(m.pos,m.sample.map,m.sample.xyz,m.sample.source==='live'?'角色位置':'存档位置'));
    this.pinned=!!spot||!!this.lock;
    const visible=[];
    for(const group of this.byLayer[l]){
      const [x1,y1]=a.screen(group.q),[x2,y2]=a.screen(group.r);
      if(x1>a.w+2||x2< -2||y1>a.h+2||y2< -2)continue;
      const dist=Math.hypot(Math.max(x1-a.w/2,a.w/2-x2,0),Math.max(y1-a.h/2,a.h/2-y2,0));
      visible.push({group,dist});
    }
    visible.sort((x,y)=>x.dist-y.dist);
    const maps=[...new Set(visible.map(s=>s.group.world))];
    this.maps=maps;
    if(this.lock&&!maps.includes(this.lock)){this.reset()}
    let world=this.lock||spot?.world;
    if(!maps.includes(world)){
       const near=visible.find(i=>i.dist<6&&(i.group.world==='m60'||i.group.world==='m61'));
       world=near?.group.world||visible[0]?.group.world;
    }
    if(!spot||spot.world!==world){
       spot=null;let best=Infinity;
       for(const n of a.d.nodes){
         if(n.extra)break;
         const at=A.pin3(n);if(!at.xyz||this.mapKey(at.block)!==world)continue;
         const [x,y]=a.screen(a.nd(n.i));const distance=Math.hypot(x-a.w/2,y-a.h/2);
         if(distance<best){best=distance;spot={world,floor:at.xyz[1],label:shortPlace(n)}}
       }
    }
    if(!spot)spot={world,floor:0,label:'附近参考高度'};
    if(this.pivot&&this.pivot.world!==world&&!this.lock){this.shift=0;this.isolate=false;this.fixed=null}
    this.pivot=this.fixed||spot;this.world=world||'';this.name=this.names[world]||'坐标参考';
    return visible;
 }
 paint(c){
   const a=this.a,l=a.layer,off=this.mode==='art',unit=a.frames[l][0]*a.k;
   this.active=false;this.status='';this.focus=null;
   if(this.original){
     // Never blend, substitute or request a contour sheet, even for an
     // interior, an old 'ground' preference or a very short active route.
     this.queue=[];this.needed.clear();this.raster.skip();
     if(this.isolate){
       this.choose();
       if(this.isolate&&this.pivot){
         this.focus=this.pivot.floor+this.shift;
         this.status=this.name+' · 仅附近高度 '+Math.round(this.focus)+' 米'+(this.filterPins?' · 同层标记':'');
       }
     }
     return false;
   }
   const scale=unit/(l===2?1.5:l===1?.25:l===3?.1:.82);
   // Keep the hand-painted map near native resolution. Use geometry earlier
   // for a selected interior, where the world art only depicts its roof.
   const site=tab==='list'&&filter.site&&!filter.site.startsWith('out/')&&a.zoom>=4&&unit>.38;
   const factor=l<3?a.texture.projectedScale(l,a.d.maps[l]?.image_rect,a.k):0;
   const close=l===3||scale>.82||site||factor>1.17;
   if(!a.m||off||(!close&&this.mode!=='ground')||typeof DecompressionStream==='undefined'){
     this.queue=[];this.needed.clear();this.raster.skip();return;
   }
   const visible=this.choose();
   if(!visible.length||!this.pinned&&visible[0].dist>Math.min(a.w,a.h)*.35){this.raster.skip();return}
   const level=(!a.moving&&unit>=1.7)||this.isolate?'f':'l';
   let chosen=visible.filter(({group:g})=>g.world===this.world||(!this.lock&&l===1));
   if(this.mode==='ground'&&unit<.33&&l!==1&&l!==3){this.raster.skip();return}
   chosen=chosen.slice(0,58);
   const keys=chosen.map(t=>level+t.group.key);
   this.require(keys);
   const patches=[];
   for(const {group:g}of chosen){
     const key=level+g.key,t=this.memo.get(key);
     if(t){this.memo.delete(key);this.memo.set(key,t);patches.push({g,t})}
     else if(level==='f'&&this.memo.get('l'+g.key))patches.push({g,t:this.memo.get('l'+g.key)});
   }
   if(!patches.length){a.c.dataset.terrain='pending';return}
   this.active=true;
   const alpha=this.mode==='ground'||l===3||site&&filter.site===this.world?1:Math.min(1,Math.max(.14,(scale-.76)*1.78,(factor-1.12)*1.93));
   const focus=this.pivot.floor+this.shift;
   this.focus=focus;
   const label=this.name+(this.isolate?' · 仅附近高度 '+Math.round(focus)+' 米':this.world.length>3?' · 参考高度 '+Math.round(focus)+' 米':'');
   this.status=label+(this.isolate&&this.filterPins?' · 同层标记':'');
   if(alpha<1)a.backdrop(c);
   const ready=this.raster.draw(c,this,unit,alpha,focus,patches);
   if(ready&&alpha===1){
      a.crisp=false;a.texture.queue.clear();a.texture.covered=false;a.texture.level=-1;a.texture.scale=factor;
   }
   return alpha<1||ready;
 }
}
function closerGround(force=false){
 const l=atlas.layer,perMeter=atlas.frames[l][0]*atlas.k;
 if(atlas.relief.original){
   // A first close-up should still include the area around the pin.
   // Additional steps can magnify the full-resolution picture further.
   if(force&&selected>=0&&model.pin(selected)[0]===l)atlas.focusNode(selected,true,true);
   atlas.stepZoom(Math.max(1.48,2*atlas.nativeZoom()/atlas.zoom));
   if(touchLayout())toggleRail(false);
   return;
 }
 if(force&&atlas.relief.mode==='art'){atlas.relief.mode='auto';put(stateKey+'ground','auto')}
 if(force&&selected>=0&&model.pin(selected)[0]===l){
   atlas.focusNode(selected,true,true);
   const [x,y]=atlas.screen(atlas.nd(selected));
   atlas.scale(Math.max(1,3.8/perMeter),x,y);atlas.relief.anchor=selected;
 }else if(perMeter<1.9)atlas.scale(1.9/perMeter);
 if(touchLayout())toggleRail(false);
 atlas.request();
}
function changeFloor(k){
 const g=atlas.relief;
 if(k==='reset'){g.reset();g.choose()}
 else{
    if(g.mode==='art'){g.mode='auto';put(stateKey+'ground','auto')}
    if(!g.isolate){g.isolate=true;g.fixed=g.pivot;g.lock=g.world}
    g.shift+=Number(k)||0;
    g.shift=Math.min(500,Math.max(-500,g.shift));
    if(!g.original)closerGround();
 }
 atlas.request();reliefDialog();
}
function reliefDialog(){
 const g=atlas.relief;g.choose();
 const pivot=g.pivot,dest=g.world,cur=pivot?Math.round(pivot.floor+g.shift):null;
 const id=atlas.layer;
 const options=g.maps.map(k=>'<option value="'+esc(k)+'" '+(k===g.lock?'selected':'')+'>'+esc(g.names[k]||k)+'</option>').join('');
 const has=id===3||g.maps.length;
 const res=texturePyramid.layers[id]?.[0];
 const styles=g.keepMaps?'':'<div class="segments">'+[['auto','自动切换'],['art','保留底图'],['ground','地形优先']].map(([k,t])=>button('ground-mode',t,k===g.mode?'active':'',k)).join('')+'</div>'+
    '<p class="mini mt8">'+(res?layers[id][0]+' · '+res[0]+' × '+res[1]+' 原图分块。':id===1?'地下的全景底图分辨率有限。':'圆桌使用室内坐标。')+'自动模式会在放大时显示地形轮廓。「保留底图」会按原图清晰度限制放大倍数。</p>';
 modal(g.keepMaps?'楼层标记':'地形与楼层',styles+
    (id===3?'':'<label class="check mt8"><input type="checkbox" id="miniLocator" '+(g.mini?'checked':'')+'>在近景显示区域小地图</label>')+
    titlebar(line('relief','当前区域'),g.name)+
    (has?'<select id="groundSelect" aria-label="查看哪个区域" class="full"><option value="">自动选择区域</option>'+options+'</select>'+
     '<p class="mt8">高度参考　'+esc(pivot?.label)+'　<span class="gold">'+cur+' 米</span></p>'+
     '<p class="mini mt8">叠层较多时可独立查看参考高度附近的地面，再上下调整。高度在各自区域内计算。</p>'+
     '<label class="check mt8"><input type="checkbox" id="floorPins" '+(g.filterPins?'checked':'')+'>仅看附近高度时隐藏其他楼层的标记</label>'+
     '<p class="mini mt8">保留已选择和正在引导的目标。商店、存档位置和路线的实际高度请看提示。</p>'+
     '<div class="actiongrid">'+button('ground-floor','下移 5 米','soft',-5)+button('ground-floor','上移 5 米','soft',5)+
        button('ground-floor','仅看附近高度',g.isolate?'secondary':'soft',0)+button('ground-floor','恢复所有楼层','soft','reset')+'</div>':
        tipBox(g.original?'附近没有可筛选的楼层。先选择一个目标。':'当前视野里没有地形。先选择一个地图目标，再放大到该位置。'))+
    (g.original?'':tipBox('根据寻路数据绘制。浅色区域表示采样到的地面。重叠、落差、门、陷阱和升降机请结合实际情况判断。'))+
    '<div class="actiongrid">'+button('ground-view',g.original?icon('plus')+'放大地图':icon('relief')+'查看近景','primary')+button('close-modal','返回','soft')+'</div>');
}
