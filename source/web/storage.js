let nativeStopped=false,queuedSelection=null;
async function readBuffer(buffer,meta,version=++token,file=null){
 if(buffer.byteLength!==AtlasSave.bytes)throw Error('文件长度不符合 PC 存档。');
 const extension=(meta.name||'').match(/\.(co2|sl2)/i)?.[1]?.toLowerCase()||'sl2';
 // Keep user data local. Hash a per-file account field in memory for a stable namespace.
 const account=Array.from(new Uint8Array(buffer,0x19003b4,8)).join('.');
 const byAccount=lightweightId(extension+'-'+account);
 const dataIn=await profileReader.decode(buffer,file);
 // A newer choice or a switch to manual exploration wins over old I/O.
 if(version!==token)return false;
 const priorKey=keyFor(sample),old=currentSlots();
 const list=dataIn.slots.map(s=>({...s,sid:lightweightId(byAccount+'|'+s.name)}));
 const prevSlot=getLocal(stateKey+'last.'+byAccount,-1);
 // Never swap to a different character just because a single slot is still committing.
 const pending=meta.refresh&&old.length&&dataIn.issues.length&&!list.some(s=>keyFor(s)===priorKey);
 if(pending){toast('正在写入当前角色，暂时保留上次读取结果。');return false}
 slots=list;issues=dataIn.issues;
 fileInfo={name:meta.name||'PC 存档',changed:Number(meta.changed)||Date.now(),byAccount,auto:!!meta.auto,watch:!!meta.watch};
 readAt=Date.now();
 if(sample.source==='live'&&game){renderHeader();return true}
 const same=slots.find(s=>keyFor(s)===priorKey),preferred=slots.find(s=>s.slot===prevSlot);
 const elected=same||preferred||[...list].sort((a,b)=>(b.slotTime||0)-(a.slotTime||0))[0];
 if(!meta.refresh||!same||!old.length||elected.playTime!==sample.playTime||fileInfo.changed!==lastReadStamp){
   switchProfile(elected,!meta.refresh);lastReadStamp=fileInfo.changed;
 }else renderHeader();
 if(!meta.refresh&&(list.length>1||issues.length)&&!testing&&!game)saveDialog();
 return true;
}
function currentSlots(){return slots}
async function readFile(f,refresh=false,handle=null){
 if(refresh&&reading)return;
 // A later rejected explicit choice must not allow a pending operation
 // to replace the visible character after a "progress retained" warning.
 const version=++token;
 if(queuedSelection){queuedSelection.resolve(false);queuedSelection=null}
 if(!/\.(sl2|co2|bak)$/i.test(f.name))return toast('请选择 .sl2、.co2 或 .bak 存档文件。');
 if(f.size!==AtlasSave.bytes)return toast('文件长度不符合 PC 存档，已保留现有进度。',5200);
 // Explicit choices supersede earlier reads, including a background refresh.
 // Retain at most one not-yet-read File. No additional buffers while busy.
 if(reading)return new Promise(resolve=>{
   queuedSelection={f,handle,version,resolve};
 });
 return readSelected(f,refresh,handle,version);
}
async function readSelected(f,refresh,handle,version){
 reading=true;
 try{
  const buf=await f.arrayBuffer();
  if(version!==token)return;
  if(!await readBuffer(buf,{name:f.name,changed:f.lastModified,refresh,watch:!!handle},version,f))return;
  if(version!==token)return false;
  saveHandle=handle;return true;
 }catch(err){
  if(version===token&&(!refresh||Date.now()-readAt>9000)){
   const why=err?.name==='NotReadableError'||err?.name==='NotAllowedError'||err?.name==='SecurityError'?'浏览器无法读取该文件。可直接拖入存档，或打开「局外攻略-赐福行旅.bat」。':err.message;
   toast(why+'　未改变上次有效进度。',5600);
  }
 }
 finally{
  reading=false;
  const queued=queuedSelection;
  if(queued){
    queuedSelection=null;
    queued.resolve(queued.version===token?readSelected(queued.f,false,queued.handle,queued.version):false);
  }
 }
}
// The standard input grants a single read. Unlike persistent handles it can
// be used with normal Windows save files under the user's AppData folder.
const saveFolder='%APPDATA%\\EldenRing';
async function copySaveFolder(){
 // Copy only the public Windows shortcut. Never expose a user name, account,
 // local file path or file contents via the clipboard.
 try{
  await navigator.clipboard.writeText(saveFolder);
  toast('路径已复制。点“选择 PC 存档”，依次按 Alt + D、Ctrl + V、回车。',4900);
 }catch{
  const text=$('saveLocation');
  if(!text)return;
  const range=document.createRange();range.selectNodeContents(text);
  const selected=getSelection();selected.removeAllRanges();selected.addRange(range);
  toast('路径已选中。按 Ctrl + C 复制，在文件选择框的地址栏粘贴。',5300);
 }
}
function chooseSave(){
 if(native){nativeStopped=false;send({type:'chooseSave'});return}
 const file=$('file');file.value='';file.click();
}
async function chooseWatchedSave(){
 if(native||game)return;
 if(!window.showOpenFilePicker)return chooseSave();
 try{
   const before=token;
   const [handle]=await window.showOpenFilePicker({multiple:false,types:[{description:'艾尔登法环 PC 存档',accept:{'application/octet-stream':['.sl2','.co2','.bak']}}]});
   if(before!==token)return;
   const file=await handle.getFile();
   if(before===token)await readFile(file,false,handle);
 }catch(err){
   if(err?.name==='AbortError')return;
   toast('无法获得持续读取权限。请点“选择 PC 存档”或拖入文件。',5400);
 }
}
async function refreshFile(manual=false){
 if(native){if(manual){if(!fileInfo.watch)return chooseSave();send({type:'refresh'})}return}
 if(saveHandle&&!reading){
   const before=token,handle=saveHandle;
   try{
    const f=await handle.getFile();
    if(handle!==saveHandle||before!==token)return;
    if(manual||f.lastModified!==lastReadStamp)await readFile(f,true,handle);
   }catch{
    if(handle!==saveHandle||before!==token)return;
    saveHandle=null;fileInfo.watch=false;toast('文件授权已失效，请重新选择存档。');
   }
 }else if(manual)chooseSave();
}
function slotSelect(i){
 const s=slots[i];if(!s||sample.source==='live')return;
 put(stateKey+'last.'+fileInfo.byAccount,s.slot);
 switchProfile(s);
}
function goManual(){
 if(game&&liveSeen)return;
 nativeStopped=true;token++;fileInfo={};issues=[];slots=[];saveHandle=null;lastReadStamp=0;normal.flags={};
 send({type:'stopSave'});switchProfile(normal);atlas.setLayer(0);atlas.fit();
}
function exportPrefs(){
 const payload=JSON.stringify({format:'grace-atlas-record',version:2,saved:new Date().toISOString(),progress:prefs},null,2);
 if(native){send({type:'export',content:payload});return}
 const url=URL.createObjectURL(new Blob([payload],{type:'application/json'}));const link=document.createElement('a');
 link.href=url;link.download='赐福行旅-手动记录.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
let pendingImport=null;
async function importPrefs(f){
 if(!f||f.size>2500000){toast('记录文件过大');return}
 try{
  const v=JSON.parse(await f.text());
  if(v.version!==2||v.format!=='grace-atlas-record'||!v.progress)throw new Error('format');
  pendingImport=sanitize(v.progress);
  modal('导入手动记录','<p>将使用文件中的 '+Object.keys(pendingImport.mark).length+' 个手动目标和 '+Object.keys(pendingImport.stars).length+' 个收藏，替换此角色在行旅中的勾选和偏好。游戏存档不受影响。</p><div class="actiongrid">'+button('close-modal','取消','soft')+button('confirm-import','使用这份记录','primary')+'</div>');
 }catch{toast('不是有效的行旅记录。')}
}
function acceptLive(s){
 if(!game||!Number.isInteger(s.slot)||s.slot<0||s.slot>9||s.cycle<0)return;
 const base=slots.find(q=>q.slot===s.slot&&q.cycle===s.cycle);
 const inventory=bookItems.livePack(base?.inventory,s.stock);
 const active=inventory?.liveMaterials;
 const runes=active&&Number.isInteger(s.runes)&&s.runes>=0&&s.runes<=999999999?s.runes:base?.runes;
 const payload={...s,source:'live',history:base?.history,trophies:base?.trophies,stats:base?.stats,runes,equipment:s.equipment?.length?s.equipment:base?.equipment,inventory,savedGeometry:base?.geometry,
  name:base?.name||'角色槽 '+(s.slot+1),sid:base?.sid,geoKnown:false};
 const first=sample.source!=='live'||sample.slot!==s.slot||sample.cycle!==s.cycle||payload.sid!==sample.sid;
 liveSeen=true;signal.ready=true;liveUpdated=Date.now();
 if(first){linkKey='';switchProfile(payload,false);send({type:'style',style:prefs.style});if(model.pos&&!gamePanel)atlas.focus(model.pos,model.pos[0]===3?1.1:4);return}
 sample=payload;buildModel();advanceIfRead();
 if(atlas&&game&&!document.hidden)redraw();else pushTarget();
}
function handleNative(m){
 if(!m||!browserHost)return;
 switch(m.type){
 case 'mode':
   native=true;game=!!m.game;testing=!!m.testing;
   document.body.classList.toggle('game',game);selectTheme(getLocal(stateKey+'theme','dawn'));Pad.report();
   if(testing){prefs=defaultState();buildModel()}
   if(hasInit)redraw();break;
 case 'stay':gamePanel?.stay(m.message);break;
 case 'pad':Pad.accept(m);break;
 case 'studyProgress':case 'studyDone':studyUpdate(m);break;
 case 'live':acceptLive(m);break;
 case 'error':toast(m.message||'没有可读取的数据',5500);break;
 case 'info':toast(m.message);break;
 case 'dialog':if(!game)saveDialog();break;
 case 'signal':
   signal=m;if(!m.ready){linkKey='';atlas.path=null}
   if(gamePanel?.signal())break;
   renderHeader();renderBottom();if(selected>=0&&!$('detail').hidden)fill('detail',detailHtml(selected));break;
 case 'path':if(!m.target||m.target===wireTarget()){atlas.preview=null;atlas.route(m.map,m.points,m.actions);renderBottom()}break;
 case 'hotkey':
   if(m.action==='skip')skipTracked();
   if(m.action==='show'){gamePanel?.onOpen();redraw();atlas.resize();Pad.show(m);gamePanel?.prompts()}
   if(m.action==='suspend'){preview?.pause();Pad.suspend()}
   if(m.action==='hud')Pad.hud(m.visible);
   if(m.action==='next')stepTarget(1);
   if(m.action==='previous')stepTarget(-1);
   if(m.action==='start'&&nextPlan())followPlan();
   if(m.action==='controller')Pad.dispatch(m.code);
   break;
 }
}
function installStorage(){
 if(browserHost){
  browserHost.addEventListener('message',e=>handleNative(e.data));
  browserHost.addEventListener('sharedbufferreceived',async e=>{
    const bytes=e.getBuffer(),m=e.additionalData;
    let version;
    try{
     if(m.type==='save'){
      if(nativeStopped||reading){send({type:'retry',receipt:m.receipt});return}
      version=++token;
      const ok=await readBuffer(bytes,m,version);
      send({type:ok?'readResult':'retry',receipt:m.receipt,slots:slots.length,issues:issues.length});
     }else if(m.type==='map'){atlas.hi(m.layer,bytes);send({type:'mapResult',layer:m.layer,ok:!!atlas.high[m.layer]})}
    }catch(err){
     if(m.type==='save')send({type:'retry',receipt:m.receipt});
     if(m.type!=='save'||version===token)toast(err.message||'读取失败，保留之前的进度。',5000);
    }
    finally{browserHost.releaseBuffer(bytes)}
  });
 }
 $('file').onchange=e=>{const f=e.target.files[0];if(f)readFile(f);e.target.value=''};
 $('import').onchange=e=>{const f=e.target.files[0];if(f)importPrefs(f);e.target.value=''};
 document.addEventListener('dragover',e=>{e.preventDefault();if(!game)show('dragHint')});
 document.addEventListener('dragleave',e=>{if(!e.relatedTarget)show('dragHint',false)});
 document.addEventListener('drop',async e=>{
   e.preventDefault();show('dragHint',false);if(game)return;
   const f=e.dataTransfer.files[0];if(f&&f.name.toLowerCase().endsWith('.json'))importPrefs(f);else if(f&&await readFile(f)&&native){nativeStopped=true;send({type:'stopSave'})}
 });
 window.addEventListener('storage',e=>{
   if(!game&&e.key===stateKey+'theme')selectTheme(getLocal(stateKey+'theme','dawn'));
   if(e.key===keyFor(sample)&&e.newValue){prefs=sanitize(getLocal(e.key,{}));undo=null;buildModel();advanceIfRead();if(game)send({type:'style',style:prefs.style});redraw()}
 });
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){refreshFile();redraw()}});
 if(!browserHost)setInterval(()=>{if(saveHandle&&!reading)refreshFile()},4500);
}
