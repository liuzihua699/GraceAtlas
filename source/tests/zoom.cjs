// Local benchmark. Inject timing only into a work copy of the packed file.
// No save, process or Internet access. Exercise actual wheel events and Pad.accept.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const inject=()=>{
 window.lab={atlas,N,index,inspect,Pad,filter,redraw,setMode:source=>{filter.source=source;filter.states='any';tabTo('explore');if((source==='all'&&atlas.ids!==pointGroups.all)||pointGroups.all.length!==23316)throw Error('incomplete atlas')},clear:()=>{hideSide();redraw()}};
};
(async()=>{
 const name=process.env.ATLAS_BENCH||'run';
 assert.ok(/^[a-z0-9-]+$/.test(name));
 const dpr=Number(process.env.ATLAS_DPR)||1;
 const copy='work/atlas-measure.html',report='work/zoom-'+name+'.json';
 const pack=fs.readFileSync('../艾尔登法环·赐福行旅.html','utf8').replaceAll("'GraceAtlas/tiles/","'../../GraceAtlas/tiles/").replaceAll("'QuestTracker/QuestTracker/","'../../QuestTracker/QuestTracker/").replace('initPage();','initPage();('+inject.toString()+')();');
 const method='default';
 fs.writeFileSync(copy,pack);
 const b=await chromium.launch({channel:'msedge',headless:true,args:['--disable-background-networking','--no-first-run']});
 const preset=process.env.ATLAS_VIEW||'desktop';
 const viewport={desktop:{width:1440,height:900},hd:{width:1920,height:1080},uhd:{width:3840,height:2160},small:{width:1280,height:720}}[preset];
 assert.ok(viewport&&viewport.width*dpr<=3840);
 const p=await b.newPage({viewport,deviceScaleFactor:dpr,locale:'zh-CN'});
 const errors=[],net=[];
 p.on('pageerror',e=>{errors.push(e.message);console.log('ERROR',e.message,e.stack?.slice(0,170))});
 p.on('request',r=>{if(/^http/.test(r.url()))net.push(r.resourceType())});
 try{
   await p.addInitScript(require('./observe-tiles.cjs'));
   await p.goto(pathToFileURL(path.resolve(copy)).toString());
   await p.waitForFunction(()=>window.lab?.atlas?.m!=null,null,{timeout:5500});
   await p.waitForTimeout(350);
   await p.evaluate(()=>{
    const {atlas:a,Pad}=lab;
    let metrics=null,t=300;
    for(const [obj,key]of [[a,'draw'],[a,'backdrop'],[a.relief,'paint'],[a.relief,'drawLayer'],[a.relief,'inset'],[a,'notify'],[a,'marker']]){
      if(!obj[key])continue;
      const fn=obj[key];obj[key]=function(...args){
       const st=performance.now();let ret=fn.apply(this,args);
       if(metrics){metrics[key]=(metrics[key]||0)+performance.now()-st;if(key==='draw')metrics.frames++;if(key==='marker')metrics.dots++}
       return ret
      };
    }
    // Count source types without looking at any actual pixels or save data.
    const blit=a.ctx.drawImage;
    a.ctx.drawImage=function(img,...args){
      const url=metrics&&tileSource(img);
      if(!url)return blit.call(this,img,...args);
      const kind=url.includes('/tiles/')&&!url.endsWith('/overview.webp')?'tiles':'fallback',at=performance.now();
      const ret=blit.call(this,img,...args);
      metrics[kind]=(metrics[kind]||0)+performance.now()-at;
      metrics[kind+'N']=(metrics[kind+'N']||0)+1;
      return ret;
    };
    const painter=a.relief.raster,post=painter.post,finish=painter.finish;
    const draws=[];
    painter.post=function(){
      const prev=this.busy;post.call(this);
      if(!prev&&this.busy)draws.push({start:performance.now(),n:this.latest.patches.length,wait:a.relief.pending,moving:this.busy.moving});
    };
    painter.finish=function(data){
      const last=draws[draws.length-1];if(last)last.end=performance.now();
      finish.call(this,data);
    };
    lab.pad=(buttons=0,rt=0,lt=0,lx=0)=>Pad.accept({device:'xbox',t:t+=17,buttons,rt,lt,lx,ly:0,rx:0,ry:0});
    lab.run=async(kind,id,source,steps,start,change,settle=530)=>{
      const sleep=t=>new Promise(r=>setTimeout(r,t));
      const tick=()=>new Promise(requestAnimationFrame);
      lab.clear();lab.setMode(source);
      a.relief.reset();a.relief.anchor=id;a.focus(a.m.pin(id),start,0);
      await sleep(510);
      // Distinguish initial local file loading from a regression to the
      // overview after a complete starting frame has been rendered.
      const deadline=performance.now()+3400;
      while(!a.crisp||a.moving||a.raf){
        if(performance.now()>deadline)throw Error('starting view did not load');
        await tick();
      }
      const beginPixels=[a.c.width,a.c.height,a.dpr];
      const r=a.c.getBoundingClientRect(),x=r.left+a.w/2,y=r.top+a.h/2;
      if(kind==='pad'){
        lab.pad(32768);lab.pad();await sleep(150);
        // At rest a native controller can go seconds without sending samples.
        // One trigger nudge after that gap gets a single frame, never a jump.
        t+=1500;
        const z=a.zoom;lab.pad(0,1,0);
        if(Math.abs(a.zoom/z-Math.exp(.00172*16))>1e-7)throw Error('idle trigger nudge');
        lab.pad();a.focus(a.m.pin(id),start,0);await sleep(190);
      }
      if(kind==='drag')a.c.dispatchEvent(new Event('pointerleave'));
      const out=[];
      for(let i=0;i<steps;i++){
       await tick();metrics={frames:0,dots:0,start:performance.now(),z:+a.zoom.toFixed(1)};out.push(metrics);
       if(kind==='pad')lab.pad(0,change>0?1:0,change<0?1:0);
       else if(kind==='drag')lab.pad(0,0,0,.81);
       else a.c.dispatchEvent(new WheelEvent('wheel',{clientX:x,clientY:y,deltaY:change,bubbles:true,cancelable:true}));
      }
      await tick();const moved=performance.now();metrics=null;
      if(kind==='pad'||kind==='drag')lab.pad();
      let done=0;const until=moved+3400;
      do{
        await tick();
        if(!a.moving&&!a.raf&&a.c.dataset.terrain==='off'&&a.crisp&&a.texture.level===a.texture.wanted)done=performance.now();
      }while(!done&&performance.now()<until);
      const tail=[];let last=performance.now();
      for(let n=0;n<8;n++){await tick();const stamp=performance.now();tail.push(Math.round(stamp-last));last=stamp}
      if(performance.now()-moved<settle)await sleep(settle-(performance.now()-moved));
      for(let i=0;i<out.length;i++)out[i].dt=(out[i+1]?.start??moved)-out[i].start;
      // Entering pad mode adds the button legend and resizes the viewport.
      const fullPixels=[a.c.width,a.c.height,a.dpr],actual=a.c.getBoundingClientRect();
      if(Math.abs(actual.width-a.w)>.1||Math.abs(actual.height-a.h)>.1||beginPixels[2]!==a.dpr||Math.abs(a.c.width-a.w*a.dpr)>.50001||Math.abs(a.c.height-a.h*a.dpr)>.50001||Math.abs(a.dpr-devicePixelRatio)>.00001)throw Error('pixel density did not return to native '+JSON.stringify({beginPixels,fullPixels,actual,w:a.w,h:a.h,dpr:devicePixelRatio}));
      const stats={};
      for(const key of ['dt','draw','backdrop','paint','drawLayer','inset','notify','marker','dots']){
        const t=out.map(s=>s[key]||0).sort((a,b)=>a-b);
        stats[key]=[.5,.95,1].map(q=>+t[Math.ceil(t.length*q)-1].toFixed(1));
      }
      return {kind,id,source,stats,beginPixels,fullPixels,large:a.largeSurface,tail,jobs:draws.filter(d=>d.start>=out[0].start).map(d=>[Math.round(d.start-moved),Math.round(d.end-d.start),d.n,d.wait,d.moving]),wanted:a.texture.wanted,ratio:a.texture.scale*a.dpr,limit:a.relief.limit(),settled:done?Math.round(done-moved):-1,worker:!!a.relief.raster?.worker,wall:Math.round(moved-out[0].start),start,end:+a.zoom.toFixed(2),terrain:a.relief.active,texture:a.texture.level,
       scale:+a.k.toFixed(2),loaded:a.relief.memo.size,waiting:a.relief.pending,errors:a.relief.failed.size,frames:out.reduce((n,r)=>n+r.frames,0),
       stall:out.filter(r=>r.dt>50).length,details:out};
    };
   });
   const results=[];
   for(const test of [['wheel',751,'guide',50,1,-33],['wheel',535,'all',54,1.2,-32],['pad',535,'all',72,6,1],['drag',535,'all',42,26,0],['wheel',4824,'guide',48,1.1,-36]]){
    let timer,v;
    try{v=await Promise.race([p.evaluate(q=>lab.run(...q),test),new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('stalled zoom '+test[1]+' '+method)),18500))])}finally{clearTimeout(timer)}
    results.push(v);
    fs.writeFileSync(report,JSON.stringify(results));
    const {stats:s}=v;
    console.log(v.kind,v.id,v.start,v.end,'dt',s.dt.join('/'),'draw',s.draw.join('/'),'paint',s.paint.join('/'),'bkg',s.backdrop.join('/'),'maxdot',s.dots.at(-1),'stall',v.stall,'of',v.details.length,'image level',v.texture,v.waiting,'ready',v.settled,'ms','worker',v.worker);
    assert.equal(v.errors,0);
    assert.equal(v.worker,false);assert.equal(v.jobs.length,0);assert.ok(v.settled>0&&v.settled<3400,'high detail did not settle');
    assert.equal(v.terrain,false,'contours replaced original map');
    assert.equal(v.texture,v.wanted,'wrong map detail level');
    assert.ok(v.texture>=0&&v.ratio<=1.25001,'oversampled finest tiles');
    if(v.kind==='wheel'){
       assert.equal(v.texture,0,'closest layer not loaded');
       // At a fixed centre, zooming in never needs to expose the overview
       // after the starting view is loaded, including at a DPI transition.
       assert.ok(v.details.every(f=>!f.frames||f.tilesN>0&&!f.fallbackN),'overview flash during zoom');
     }
    assert.equal(v.waiting,0);
    assert.ok(v.details.some(f=>f.tilesN>0),'background disappeared during movement');
    if(v.kind!=='drag')assert.ok(v.end>=Math.min(v.start*3.1,v.limit-.05),'zoom did not move');
   }
   assert.deepEqual(errors,[]);assert.deepEqual(net,[]);
   console.log('PASS zoom input and native full-resolution world map',dpr);
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack?.slice(0,550));process.exitCode=1});
