// The page only receives read-only files. Record timing samples and boolean
// outcomes, never save bytes, filenames, player identity, game state or images.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url');
function fixture(){
  const dir=path.join(process.env.APPDATA,'EldenRing');
  return fs.readdirSync(dir,{withFileTypes:true}).filter(d=>d.isDirectory()&&!d.isSymbolicLink()&&/^\d{8,24}$/.test(d.name)).map(d=>path.join(dir,d.name,'ER0000.sl2'))
    .filter(f=>fs.existsSync(f)&&fs.lstatSync(f).isFile()).sort((a,b)=>fs.statSync(b).mtimeMs-fs.statSync(a).mtimeMs)[0];
}
const inject=()=>{
 document.addEventListener('change',e=>{if(e.target.id==='file')window.testFile=e.target.files[0]},true);
 window.measure={
  ready:()=>sample?.slot>=0&&!reading,
  async verify(){
    const f=window.testFile,meta={name:f.name,changed:f.lastModified,refresh:true,watch:true};
    const idle=keyFor(sample),backup=slots;
    // A malformed snapshot inside the worker may not replace the prior data.
    let rejected=false;
    try{await readBuffer(new ArrayBuffer(AtlasSave.bytes),meta)}catch{rejected=true}
    if(!rejected||slots!==backup||keyFor(sample)!==idle)return false;
    // Exercise the WebView2 path where the original buffer is owned by the host.
    const original=await f.arrayBuffer();
    const seen=new DataView(original).getUint32(0);
    if(!await readBuffer(original,meta)||original.byteLength!==AtlasSave.bytes||new DataView(original).getUint32(0)!==seen)return false;
    // Exercise a second *in-memory profile* even on systems with only one
    // occupied slot. This never constructs or writes another game save.
    if(!await readBuffer(original,meta))return false;
    const decode=profileReader.decode.bind(profileReader);
    try{
      const initial=slots.find(s=>s.slot===sample.slot);
      const other={...initial,slot:(initial.slot+1)%10,name:'离线测试角色',map:'m10_01_00_00',xyz:null,rested:0,flags:{}};
      profileReader.decode=async()=>({slots:[initial,other],issues:[]});
      if(!await readBuffer(original,meta)||slots.length!==2)return false;
      atlas.preview=0;atlas.path={preview:true};atlas.via={};
      const job=readBuffer(original,meta);slotSelect(1);
      if(model.pos||model.precise||atlas.preview!=null||atlas.via||atlas.path||!positionNotice().includes('候王礼拜堂'))return false;
      if(!$('railBody').textContent.includes('无精确位置'))return false;
      saveDialog();if(!$('dialog').textContent.includes('暂无坐标'))return false;hideModal();
      const chosen=keyFor(sample);
      if(!await job||chosen!==keyFor(sample)||sample.slot!==other.slot)return false;
      profileReader.decode=async()=>({slots:[initial],issues:['测试中的写入']});
      if(await readBuffer(original,meta)||chosen!==keyFor(sample))return false;
      slotSelect(0);
    }finally{profileReader.decode=decode}
    if(!await readBuffer(original,meta))return false;
    let release;
    const slow={name:'slow.sl2',size:f.size,lastModified:f.lastModified,
      arrayBuffer:()=>new Promise(resolve=>{release=resolve})};
    const previous=readFile(slow,true),queued=readFile(slow),stored=slots;
    await readFile({name:'invalid.sl2',size:7});release(original);
    if(await previous||await queued||stored!==slots||reading)return false;
    const before=readFile(slow,true);
    const early=readFile(slow);
    const latest=readFile(f);
    release(original);
    if(await before||await early||!await latest||reading||sample.slot<0)return false;
    const hold=readFile(slow),cancelled=readFile(f);
    goManual();release(original);
    if(await hold||await cancelled||reading||slots.length||sample.slot!==-1)return false;
    if(!await readBuffer(original,meta))return false;
    const superseded=readBuffer(original,meta);goManual();
    if(await superseded||sample.slot!==-1||slots.length)return false;
    const transfer=new DataTransfer();transfer.items.add(f);
    const event=new DragEvent('drop',{dataTransfer:transfer,bubbles:true,cancelable:true});
    document.dispatchEvent(event);
    for(let k=0;k<60&&reading;k++)await new Promise(r=>setTimeout(r,40));
    if(!event.defaultPrevented||sample.slot<0||!slots.length||reading||!fileInfo.name)return false;
    goManual();
    // A terminated worker after a successful transfer must fall back using
    // the same File, never a different account or the newest file on disk.
    const bytes=await f.arrayBuffer(),job=readBuffer(bytes,meta,undefined,f);
    if(bytes.byteLength!==0||profileReader.failed)return false;
    profileReader.breakWorker();
    if(!await job||sample.slot<0)return false;
    goManual();
    return await readBuffer(original,meta)&&sample.slot>=0;
  },
  async measure(host){
   hideModal();hideSide();
   const a=atlas,id=535;
   a.relief.reset();a.relief.anchor=id;a.focus(a.m.pin(id),8,0);
   await new Promise(r=>setTimeout(r,780));
   const frame=()=>new Promise(requestAnimationFrame);
   const values=[],durations=[],success=[],active=[],timestamps=[];
   const n=96,f=window.testFile;
   const refresh=async seq=>{
     const buf=await f.arrayBuffer();
     const now=performance.now();
     const ok=await readBuffer(buf,{name:f.name,changed:f.lastModified+seq,refresh:true,watch:true},undefined,host?null:f);
     durations.push(Math.round(performance.now()-now));
     success.push(!!ok);
   };
   for(let j=0;j<n;j++){
     await frame();timestamps.push(performance.now());
     const rect=a.c.getBoundingClientRect();
     a.c.dispatchEvent(new WheelEvent('wheel',{clientX:rect.x+rect.width*.4,clientY:rect.y+rect.height*.52,deltaY:j%36<18?-17:17,bubbles:true,cancelable:true}));
     if(j===8||j===40||j===72)active.push(refresh(j));
   }
   await Promise.all(active);
   await frame();timestamps.push(performance.now());
   for(let k=1;k<timestamps.length;k++)values.push(Math.round((timestamps[k]-timestamps[k-1])*10)/10);
   values.sort((a,b)=>a-b);
   return {inputs:n,reads:durations,valid:success.every(Boolean),stalls:values.filter(v=>v>50).length,median:values[n/2],p95:values[Math.floor(n*.95)],max:values.at(-1)};
  },
 };
};
(async()=>{
 const name=process.env.ATLAS_BENCH||'drag';
 assert.match(name,/^[a-z0-9-]+$/);
 const copy='work/atlas-measure.html';
 const pack=fs.readFileSync('../艾尔登法环·赐福行旅.html','utf8').replaceAll("'GraceAtlas/tiles/","'../../GraceAtlas/tiles/").replaceAll("'QuestTracker/QuestTracker/","'../../QuestTracker/QuestTracker/").replace('initPage();','initPage();('+inject.toString()+')();');
 fs.writeFileSync(copy,pack);
 const b=await chromium.launch({channel:'msedge',headless:true,args:['--disable-background-networking','--no-first-run']});
 const p=await b.newPage({viewport:{width:1440,height:900},locale:'zh-CN'});
 let trouble=0,net=0,workerCount=0;
 p.on('pageerror',()=>trouble++);
 p.on('request',r=>{if(/^https?:/.test(r.url()))net++});
 p.on('worker',()=>workerCount++);
 try{
   const f=fixture(),stat=fs.statSync(f);
   await p.goto(pathToFileURL(path.resolve(copy)).toString());
   await p.waitForFunction(()=>window.measure!=null,null,{timeout:7500});
   const choice=p.waitForEvent('filechooser');
   await p.locator('#sourceButton').click();
   await (await choice).setFiles(f);
   await p.waitForFunction(()=>window.measure.ready(),null,{timeout:8000});
   const mark=await p.evaluate(()=>measure.measure(false));
   const host=await p.evaluate(()=>measure.measure(true));
   if(!host.valid||!await p.evaluate(()=>measure.verify()))throw Error('snapshot lifecycle');
   console.log('PASS shared buffer, file drop, superseded reads, two slots, missing position, invalid snapshot, worker interruption, fallback');
   console.log('Shared input refresh cost',JSON.stringify(host));
   if(!mark.valid||mark.reads.length!==3||trouble||net||fs.statSync(f).mtimeMs!==stat.mtimeMs)throw Error('local re-read check failed');
   mark.workers=workerCount;
   fs.writeFileSync('work/timing-read-'+name+'.json',JSON.stringify(mark));
   console.log('PASS import and 3 local profile refreshes during zoom',JSON.stringify(mark));
 }finally{await b.close()}
})().catch(e=>{console.error('Local timing test failed. No private data retained.',e.stack?.match(/import-drag\.cjs:\d+/g));process.exitCode=1});
