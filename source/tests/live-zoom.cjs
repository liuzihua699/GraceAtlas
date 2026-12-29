// Synthetic, air-gapped WebView stream. Timings include the actual controller,
// progress model, 7k+ event flags, map filtering and navigation line messages.
const {chromium}=require('playwright'),path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const inject=()=>{window.lab={atlas,N,data,A,Pad,filter,hideSide,inspect,redraw,handleNative,ports:portals,model:()=>model,tracked,
    tab:()=>tab,open:()=>{filter.source='all';filter.states='any';tabTo('explore')}}};
(async()=>{
 const name=process.env.ATLAS_BENCH||'current';assert.match(name,/^[a-z0-9-]+$/);
 const pack=fs.readFileSync('../艾尔登法环·赐福行旅.html','utf8').replaceAll("'GraceAtlas/tiles/","'../../GraceAtlas/tiles/").replaceAll("'QuestTracker/QuestTracker/","'../../QuestTracker/QuestTracker/").replace('initPage();','initPage();('+inject.toString()+')();');
 const copy='work/local-live-zoom.html';
 fs.writeFileSync(copy,pack);
 const b=await chromium.launch({channel:'msedge',headless:true,args:['--disable-background-networking','--no-first-run']});
 const p=await b.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN'});
 const issues=[];
 p.on('pageerror',e=>issues.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url()))issues.push(r.resourceType())});
 try{
    await p.addInitScript(()=>{
      if(!window.chrome)Object.defineProperty(window,'chrome',{value:{}});
      Object.defineProperty(window.chrome,'webview',{value:{addEventListener:()=>{},postMessage:()=>{}}});
    });
    await p.goto(pathToFileURL(path.resolve(copy)).href);
    await p.waitForFunction(()=>window.lab?.atlas?.m!=null,null,{timeout:6300});
    const out=await p.evaluate(async()=>{
       const {N,atlas:a,open,handleNative:send,data,Pad}=lab;
       const rest=ms=>new Promise(resolve=>setTimeout(resolve,ms));
       const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
       send({type:'mode',game:true,testing:true});
       const flags=Object.fromEntries(data.signals.map(id=>[id,false]));
       for(let k=1;Object.keys(flags).length<7431;k++)flags[k+2100000000]=false;
       const hero=N.find(n=>n.id==='native.grace.76245'),goal=N.find(n=>n.id==='native.grace.76217');
       const row={type:'live',map:hero.block,xyz:hero.xyz,flags,geometry:{},slot:9,cycle:0,level:47,runes:1337};
       const signal={type:'signal',ready:true,connected:true,status:'离线模拟',target:goal.id};
       send(signal);send(row);open();
       lab.inspect(goal.i,true);lab.hideSide();lab.redraw();
       a.focus(hero.p,2);await rest(350);
       let t=300;
       const pad=(buttons,rx=0,rt=0,lt=0)=>Pad.accept({device:'xbox',t:t+=17,buttons,lx:0,rx,ly:0,ry:0,rt,lt});
       send({type:'hotkey',action:'show',pad:true,device:'xbox'});
       pad(0);pad(32768);pad(0);await rest(350);
       if(!document.body.classList.contains('pad-map'))throw Error('missing controller map');
       if(lab.tab()!=='explore'||a.ids.length!==23316)throw Error('full atlas not selected');
       const times=[],live=[],routes=[],modelCost=[],draw=[],flagsList=Object.keys(flags);
       const wrap=(obj,name,log)=>{const fn=obj[name];obj[name]=function(...args){const ms=performance.now();const v=fn.apply(this,args);log.push(performance.now()-ms);return v}};
       wrap(lab.A,'model',modelCost);wrap(a,'draw',draw);
       const points=Array.from({length:1260},(_,k)=>[hero.xyz[0]+k*.13,hero.xyz[1],hero.xyz[2]+k*.19]);
       let start=a.zoom,turn=0,f=0;
       for(let i=0;i<189;i++){
          const wall=performance.now();
          if(i%9===0){
             f++;
             // Some updates move only. Others change a previously unread flag.
             const ms=performance.now();
             const x=hero.xyz.map((v,j)=>j===0?v+i*.05:v);
             if(i%45===0)flags[flagsList[i]]=true;
             send({...row,flags:{...flags},xyz:x});
             send({...signal,action:'约 '+(189-i)+' 米后左转'});
             live.push(performance.now()-ms);
             if(lab.model().sample.xyz[0]!==x[0]||lab.model().flags[flagsList[0]]!==true)throw Error('live position or event stale');
             if(i%27===0){
                const then=performance.now();
                send({type:'path',target:goal.id,map:hero.block,actions:[],points});
                routes.push(performance.now()-then);
             }
          }
          if(i===121)turn=a.zoom;
          pad(0,.3,i<121?1:0,i>=121?1:0);
          await frame();
          times.push(performance.now()-wall);
       }
       pad(0);await rest(420);
       const stats=xs=>{
           const ys=xs.slice().sort((a,b)=>a-b);
           return {n:xs.length,p50:+ys[Math.floor(ys.length*.5)]?.toFixed(1)||0,p95:+ys[Math.floor(ys.length*.95)]?.toFixed(1)||0,max:+ys.at(-1)?.toFixed(1)||0,stalls:ys.filter(v=>v>50).length};
       };
       return {timing:stats(times),updates:stats(live),model:stats(modelCost),paint:stats(draw),routes:stats(routes),start,turn,end:a.zoom,count:a.ids.length,flags:flagsList.length,times,live,goal:lab.tracked()===goal.i,steps:f};
    });
    fs.writeFileSync('work/live-zoom-'+name+'.json',JSON.stringify(out));
    const {times,live,...brief}=out;console.log('telemetry',JSON.stringify(brief));
    assert.equal(out.timing.n,189);assert.equal(out.steps,21);assert.ok(out.flags>=7431&&out.count>=21000);
    assert.ok(out.turn>out.start*3&&out.end<out.turn*.6&&out.goal);assert.deepEqual(issues,[]);
    console.log('PASS controller trigger zoom through 21 live updates and 7 route packets');
 }catch(e){console.error(e.message.slice(0,430),issues.slice(0,2));process.exitCode=1}
 finally{await b.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1});
