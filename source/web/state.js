const $=id=>document.getElementById(id),A=AtlasProgress,J=AtlasJourney;
const data=JSON.parse($('atlasBook').textContent),videoData=JSON.parse($('atlasVideo').textContent);
$('atlasBook').remove();$('atlasVideo').remove();
const N=data.nodes,index=A.catalog(data),ref=index.ref,videos=videoData.rows;
const groups=['演示与开荒','箱庭 76 集','白金流程','首领与补充'];
const modes={main:'本体主线',beginner:'萌新开荒',region:'区域顺序',dlc:'幽影之地'};
const statuses={read:'已读取',manual:'已手动完成',skip:'已跳过',lost:'状态已变',cycle:'其他周目',other:'其他分支',choose:'待选分支',wait:'待前置',todo:'待探索'};
const allIds=N.map(n=>n.i);
const gracesOnly=new Set(data.graces.map(g=>g[2]));
const allCounted=allIds.filter(i=>index.group.get(N[i].event)[0]===i);
const related=new Map();
for(const v of videos){
 v.clip=Object.keys(v.moments||{}).map(Number).sort((a,b)=>v.moments[a]-v.moments[b]||a-b);
 v.search=A.fold(v.name+v.tip+v.area+v.marks.map(q=>q[1]).join(' ')+v.pins.map(i=>N[i].name).join(' '));
 for(const id of v.pins){
  if(!related.has(id))related.set(id,[]);
  related.get(id).push(v.i);
 }
}
const browserHost=window.chrome?.webview;
function send(o){if(browserHost)browserHost.postMessage(o)}
function esc(t){return String(t??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]))}
function show(el,value=true){if(typeof el==='string')el=$(el);el.hidden=!value}
function fill(el,html){if(typeof el==='string')el=$(el);if(el._last!==html){const saved=hasInit?Pad.before(el):null;el.innerHTML=html;el._last=html;if(saved)Pad.after(el,saved)}}
function button(action,caption,classes='',key='',hint='',attr=''){
 return '<button type="button" class="'+classes+'" data-action="'+action+'" data-key="'+esc(key)+'"'+(hint?' title="'+esc(hint)+'" aria-label="'+esc(hint)+'"':'')+' '+attr+'>'+caption+'</button>';
}
const ib=(a,g,t,k='',sz=18)=>button(a,icon(g,sz),'iconbutton',k,t);
const line=(g,t)=>'<span class="subhead">'+icon(g,17)+esc(t)+'</span>';
const tag=(s,cl='')=>'<span class="tag '+cl+'">'+esc(s)+'</span>';
const titlebar=(a,t='',opt='')=>'<div class="labelrow">'+a+(opt||'<small>'+esc(t)+'</small>')+'</div>';
function tipBox(text,warning=false,title=''){
 return text?'<div class="'+(warning?'warning':'note')+' mt">'+(title?'<strong>'+icon(warning?'alert':'flag',15)+esc(title)+'</strong>':'')+esc(text)+'</div>':'';
}
function standHeading(i){
 const n=N[i],s=n.stand,q=A.project(data,n.block,n.xyz),a=s.p;
 const meters=A.distance(a,q);
 let h=s.name;
 if(/瞄准|引出|向上看|向下看|射壶|射击|目标|泉起跳/.test(h)){
   if(meters>5&&Number.isFinite(meters)&&s.name!=='灵马泉起跳')h+=' · '+AtlasWalk.compass(Math.atan2(q[1]-a[1],q[2]-a[2])*180/Math.PI)+'方';
   if(Math.abs(s.dy)>=3)h+=' · '+(s.dy>0?'上方':'下方')+'约 '+Math.round(Math.abs(s.dy))+' 米';
 }
 return h;
}
function standTip(i,preview=false){
 const s=N[i]?.stand;if(!s)return '';
 const where=preview?'路线终点':s.halt?(model.atStand(i)?'已到停步位置附近':'停步位置'):model.atStand(i)?'已在站位附近':'操作站位';
 return tipBox(s.body,!!s.halt,where+' · '+standHeading(i));
}
function duration(sec){sec=Math.floor(sec||0);return (sec>=3600?Math.floor(sec/3600)+':':'')+String(Math.floor(sec%3600/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0')}
function distanceText(d){
 if(!Number.isFinite(d))return '';
 return d<.5?'不到 1 米':d<10?Math.round(d*10)/10+' 米':d>=1000?(d/1000).toFixed(1)+' 千米':Math.round(d)+' 米';
}
let toastTimer;
function toast(message,time=3000){clearTimeout(toastTimer);$('toast').textContent=message;show('toast');toastTimer=setTimeout(()=>show('toast',false),time)}
const normal={slot:-1,name:'手动探索',source:'manual',flags:{},cycle:0};
let sample=normal,slots=[],fileInfo={},issues=[],saveHandle=null,heldBuffer=null,reading=false,readAt=0,lastReadStamp=0,token=0;
let gamePanel=null,desk=null;
let native=false,game=false,testing=false,signal={},liveSeen=false,linkKey='',liveUpdated=0,hasInit=false;
let tab='map',term='',selected=-1,atlas,preview,chapter=-1,npc='',routePage='',videoSection=1,filterSub='',stepView=-1;
let visibleList=[],resultIds=[],cluster=[],planResult,model,prefs,undo=null,storageWarned=false;
let filter={source:'guide',states:'todo',area:'',site:'',section:'',kinds:[],cat:[],symbol:'',favorites:false},listMode='near',limits={list:45,npc:28,video:20,items:40,fields:30};
let touchLayout=()=>matchMedia('(max-width:720px)').matches;
const stateKey='grace-atlas.v2.',defaultState=()=>({mark:{},collected:{},awards:{},choices:{},stars:{},steps:{},mode:'main',tracking:null,detour:null,riskStop:true,style:'starry_grace',omit:[],auto:true,nearby:false,autoEntry:true,clickNav:true,webClick:false});
function lightweightId(s){
 let h=2166136261;
 for(const c of String(s)){h^=c.codePointAt(0);h=Math.imul(h,16777619)}
 return (h>>>0).toString(36);
}
function keyFor(s){
 if(s.slot===-1)return stateKey+'manual';
 return stateKey+(s.sid||'native')+'.'+s.slot+'.'+s.cycle;
}
function getLocal(k,def){try{return JSON.parse(localStorage.getItem(k))??def}catch{return def}}
function put(k,val){
 try{if(!testing)localStorage.setItem(k,JSON.stringify(val))}catch{if(!storageWarned){toast('当前浏览器没有开放本地记录，关闭页面前请导出勾选。');storageWarned=true}}
}
function savePrefs(){put(keyFor(sample),prefs)}
function sanitize(s){
 const p=defaultState();
 if(!s||typeof s!=='object')return p;
 if(Object.hasOwn(modes,s.mode))p.mode=s.mode;
 if(['cyan_arrows','off','grace_particles','grace_guidance','starry_grace'].includes(s.style))p.style=s.style;
 for(const k of ['auto','nearby','autoEntry','clickNav','webClick','riskStop'])if(typeof s[k]==='boolean')p[k]=s[k];
 p.omit=Array.isArray(s.omit)?s.omit.filter(x=>Object.hasOwn(kinds,x)):[];
 for(const id of AtlasGoals.awardIds)if(s.awards?.[id]===true)p.awards[id]=true;
 for(const id of Object.keys(s.collected||{}))if(bookItems.items.has(id)&&s.collected[id]===true)p.collected[id]=true;
 for(const n of N){
  if(['yes','skip'].includes(s.mark?.[n.id]))p.mark[N[index.group.get(n.event)[0]].id]=s.mark[n.id];
  if(s.stars?.[n.id]===true)p.stars[n.id]=true;
 }
 for(const r of data.routes)for(let i=0;i<r.steps.length;i++){
  const v=s.steps?.[r.id]?.[i];if(v==='yes'||v==='skip')(p.steps[r.id]??={})[i]=v;
 }
 for(const c of data.choices)if(c.options.some(opt=>opt.id===s.choices?.[c.id]))p.choices[c.id]=s.choices[c.id];
 p.tracking=readTrack(s.tracking);
 p.detour=readTrack(s.detour);
 if(gamePanel&&p.detour?.kind==='npc'&&s.detour.beforeQuest?.kind==='journey'){
   const prior=readTrack(s.detour.beforeQuest);
   if(prior?.kind==='journey'&&!prior.prepGate)p.detour.beforeQuest=prior;
 }
 return p;
}
function readTrack(t){
 if(t&&typeof t==='object'&&typeof t.id==='string'&&ref(t.id)>=0){
  const p={};
  let kind=['single','journey','near','chapter','clip','npc','list','passage'].includes(t.kind)?t.kind:'single';
  let key=kind==='npc'&&index.routeById.has(t.key)||['chapter','clip'].includes(kind)&&Number.isInteger(t.key)&&videos[t.key]?t.key:'';
  if(!key&&key!==0&&(['npc','chapter','clip'].includes(kind)))kind='single';
  if(kind==='npc'){
    const routeStep=Number.isInteger(t.step)&&index.routeById.get(key)?.steps[t.step];
    if(routeStep&&routeStep.oldPin===ref(t.id))t={...t,id:N[routeStep.pin].id,via:null};
    if(!routeStep||routeStep.pin!==ref(t.id))kind='single';
  }
  if(kind==='passage'){
    if(typeof t.key==='string'&&N[ref(t.key)]?.passage?.includes(ref(t.id)))key=t.key;
    else kind='single';
  }
  if(kind==='list'&&!Array.isArray(t.queue))kind='single';
  p.tracking={kind,key,id:t.id,revisit:!!t.revisit,step:kind==='npc'?t.step:-1};
  if((gamePanel||desk)&&kind==='journey'&&t.itinerary){
    const {mode,tag,stage}=t.itinerary;
    if(Object.hasOwn(modes,mode)&&(tag===mode||mode==='beginner'&&tag==='main')&&Number.isInteger(stage)&&J.stages[tag]?.[stage])
      p.tracking.itinerary={mode,tag,stage};
  }
  if(typeof t.via==='string'&&portals.resolve(ref(t.id),t.via)){p.tracking.via=t.via;p.tracking.fromSame=!!t.fromSame}
  if(portals.rooms.current(ref(t.id),t)){
    p.tracking.chamber=t.chamber;delete p.tracking.fromSame;
  }else if(p.tracking.via&&portals.resolve(ref(t.id),p.tracking.via)?.stage){
    delete p.tracking.via;delete p.tracking.fromSame;
  }
  if(!p.tracking.chamber&&!p.tracking.via&&typeof t.landed==='string'){
     const i=ref(t.id),k=portals.resolve(i,t.landed);
     if(k&&(k.handoff||k.shaft||k.exit||k.continues?.includes(i)||k.waypoint!=null||k.id==='farum'))p.tracking.landed=k.id;
  }
  if(typeof t.prepGate==='string'&&portals.resolve(ref(t.id),t.prepGate)?.checks?.length)p.tracking.prepGate=t.prepGate;
  const seal=N[ref(t.id)];
  if(kind==='single'&&seal.extraType===6&&t.springBack===N[seal.travel.pair]?.id)p.tracking.springBack=t.springBack;
  if(kind==='list')p.tracking.nearest=t.nearest===true;
  if(t.checkpoint===true&&!p.tracking.revisit)p.tracking.checkpoint=true;
  if(kind==='list')p.tracking.queue=[...new Set(t.queue.filter(i=>Number.isInteger(i)&&N[i]))].slice(0,N.length);
  return p.tracking;
 }
 return null;
}
function buildModel(){
 inventoryUpdate();model=A.model(index,sample,prefs);planResult=J.planner(model);
}
function positionNotice(){
 if(sample.slot<0||sample.source!=='file'||model.precise)return '';
 if(model.rested)return '没有精确坐标。地图只标出上次休息的赐福「'+model.rested[0]+'」，不能据此判断所在楼层。';
 const map=model.nearArea;
 return (map?'存档只记录了载入区域「'+map+'」。':'存档里没有可定位的坐标。')+
     '进度和装备已读取。地图显示攻略目标，暂不标记角色。可从赐福预览路线。';
}
function switchProfile(s,notify=true){
 const key=keyFor(s),changed=key!==keyFor(sample);
 if(changed&&hasInit){endStudy(true);hideModal();atlas.preview=null;atlas.path=null;atlas.via=null;atlas.relief.reset();atlas.relief.anchor=-1}
 if(changed||!prefs){selItem='';itemBack=[];itemQuery='';prefs=sanitize(getLocal(key,null));undo=null;selected=-1;linkKey='';if(changed){hideSide();npc='';chapter=-1;routePage='';clearSearch()}}
 if(changed)desk?.reset();
 sample=s;buildModel();
 if(model.prefs.tracking)advanceIfRead();
 if(atlas&&(changed||notify)){
   const job=nextPlan(),fallback=sample.source==='file'&&N[job?.index]?model.pin(job.index):null;
   const p=model.pos||(tracked()>=0?model.pin(tracked()):null)||fallback;
   if(p)atlas.focus(p,p[0]===3?1.3:3.5);
   else if(changed){atlas.setLayer(0);atlas.fit()}
 }
 if(sample.source==='live'&&!signal.ready)signal.ready=true;
 if(notify)hideModal();
 redraw();
 if(changed||notify)send({type:'style',style:prefs.style});
 if(notify&&s.slot>=0)toast('已读取 '+s.name+' · 第 '+(s.cycle+1)+' 周目'+(positionNotice()?' · 暂无精确坐标':''));
}
function nextPlan(){return planResult.forMode(prefs.mode)}
function clickFollows(){return game?prefs.clickNav:prefs.webClick}
function tracked(){return prefs.tracking?ref(prefs.tracking.id):-1}
function searchIds(q){
 const words=q.trim().split(/\s+/).map(A.fold).filter(Boolean);
 if(!words.length)return [];
 let hits=[];
 for(const i of allIds.concat(pointGroups.spring)){
   const n=N[i],rank=index.searchScore(n,words);
   if(rank<0)continue;
   hits.push([n.i,rank+(model.actionable(n.i)?6:0)+(n.kind==='赐福'?1:0)]);
 }
 // A location plus an item name narrows the field layer without filling
 // single-word queries with all the repeatable resources in that area.
 if(words.length>1){
   const seen=new Set();
   for(const r of bookItems.rows){
     if(!r.field?.length||!words.some(t=>r.tokens.some(v=>v.includes(t))))continue;
     for(const i of r.field){
       if(seen.has(i)||i<bookItems.base||N[i].travel)continue;
       seen.add(i);const rank=index.searchScore(N[i],words);
       if(rank>=0)hits.push([i,rank+(model.actionable(i)?6:0)]);
     }
   }
 }
 hits.sort((a,b)=>b[1]-a[1]||a[0]-b[0]);
 const main=hits.map(h=>h[0]);
 const unique=new Set(main);
 const matches=bookItems.matches(q,12);
 for(const r of matches){
   if(!r.tokens.some(k=>words.includes(k))&&hits.length>20)continue;
   if(r.pins.length>80&&matches.length>1&&!r.tokens.some(k=>words.includes(k)))continue;
   for(const i of sortedPins(r))unique.add(i);
 }
 return [...unique];
}
function passes(i){
 const n=N[i],s=model.state[i];
 if(filter.site&&zoneAt[i]!==filter.site||filter.section&&n.module!==filter.section)return false;
 if(filter.symbol&&markerIcon(n)!==filter.symbol)return false;
 if(filter.area&&n.area!==filter.area||filter.cat.length&&!filter.cat.includes(n.cat)||
  filter.kinds.length&&!filter.kinds.includes(n.kind)||filter.favorites&&!prefs.stars[n.id])return false;
 switch(filter.states){
  case 'todo':return ['todo','wait','choose'].includes(s);
  case 'done':return model.done(i);
  case 'skip':return s==='skip';
  case 'other':return ['other','cycle','lost','wait','choose'].includes(s);
  default:return true;
 }
}
const sourceNames={guide:'攻略与地图目标',all:'全部点位（含采集）',gather:'只看可重复采集',limited:'只看限量采集',trade:'只看商店及人物',spring:'灵魂气流与封印石堆',caution:'需自行确认的采集点',halts:'只看有停步位置的采集点',untraced:'只看尚无参考线的采集点'};
function manualGroup(source=filter.source){return source==='caution'||source==='halts'||source==='untraced'}
function scopedIds(source=filter.source){
 if(source==='guide'&&(filter.favorites||['skip','done'].includes(filter.states)))return allCounted.concat(extraMarked());
 return pointGroups[source]||allCounted;
}
function listForMap(){
 if(term)return resultIds;
 if(tab==='items')return itemMap();
 if(tab==='video'&&chapter>=0)return videos[chapter].pins.filter(passes);
 if(tab==='npc'&&npc)return [...new Set(index.routeById.get(npc).steps.map(s=>s.pin))];
 if(tab==='route'&&routePage)return [...new Set(J.stages[routePage].flatMap(s=>s.path.map(ref)))];
 const scope=scopedIds();
 if(!filter.site&&!filter.section&&!filter.symbol&&!filter.area&&!filter.cat.length&&!filter.kinds.length&&!filter.favorites&&filter.states==='any')return scope;
 return scope.filter(passes);
}
function extraMarked(){return [...new Set([...Object.keys(prefs.stars),...Object.keys(prefs.mark)])].map(id=>ref(id)).filter(i=>N[i]?.extra)}
function seqCandidates(kind,key=''){
 if(kind==='chapter')return videos[key]?.pins||[];
 if(kind==='clip')return videos[key]?.clip||[];
 if(kind==='near'||kind==='list'){
  const items=kind==='near'?allCounted:visibleList;
  const pos=model.pos||model.pin(tracked())||model.pin(selected)||model.pin(nextPlan()?.index);
  const here=sample.map||N[tracked()]?.block||N[selected]?.block||N[nextPlan()?.index]?.block;
  const nearby=items.filter(i=>{
   if(kind!=='near')return true;
   const n=A.pin3(N[i]);
   if(!pos||model.pin(i)[0]!==pos[0]||A.distance(pos,model.pin(i))>=750)return false;
   if(here&&n.block&&here!==n.block&&(!A.inWorld(here)||!A.inWorld(n.block)||here.slice(0,3)!==n.block.slice(0,3)))return false;
   return desk&&!game?desk.collectible(i):N[i].kind!=='主线支线';
  });
  const origin=model.pos?-1:tracked()>=0?tracked():selected>=0?selected:nextPlan()?.index;
  return kind==='near'||listMode==='near'?nearby.map(i=>[i,model.proximity(i,origin)]).sort((a,b)=>a[1]-b[1]).map(a=>a[0]):nearby;
 }
 return [];
}
function activeStep(track=prefs.tracking){
 return track?.kind==='npc'?index.routeById.get(track.key)?.steps[track.step]:null;
}
function mustCheck(t){
 if(!t||t.revisit||!prefs.riskStop)return false;
 const i=ref(t.id),n=N[i];if(!n)return false;
 const explicit=A.decisionSites[t.id];
 if(n.limit||n.choice||explicit&&model.risksAt(i).some(a=>explicit.includes(a.id)))return true;
 return ['choose','other','lost','cycle'].includes(model.state[i])&&t.kind!=='npc';
}
function paused(){return !!prefs.tracking?.checkpoint}
function checkpointText(){
 const i=tracked(),n=N[i];if(!n||!paused())return '';
 const cases=A.decisionSites[n.id];
 const alert=cases&&model.risksAt(i).find(a=>cases.includes(a.id));
 return alert?alert.short+'。'+alert.body:n.limit||activeStep()?.caution||'此步涉及分支选择或支线变化，请核对前置条件。';
}
function resumeRoute(i){
 if(!paused()||i!==tracked())return;
 delete prefs.tracking.checkpoint;savePrefs();linkKey='';
 inspect(i,false,true);toast('继续原路线，剧情选择由你在游戏里完成。');
}
function returnRoute(){
 const saved=prefs.detour;if(!saved)return;
 const i=ref(saved.id);if(i<0)return;
 if(saved.prepGate){showAccess(i,saved.prepGate);return}
 const rs=saved.kind==='npc'?model.routeStates.get(saved.key):null;
 if(rs?.stop){toast('原支线状态已变，请先查看人物页。');return}
 prefs.detour=gamePanel&&saved.kind==='npc'?readTrack(saved.beforeQuest):null;
 delete saved.beforeQuest;
 prefs.tracking=saved;linkKey='';atlas.path=null;atlas.preview=null;
 if(mustCheck(saved))saved.checkpoint=true;else delete saved.checkpoint;
 savePrefs();advanceIfRead();
 if(tracked()>=0)inspect(tracked(),false);
 else {hideSide();redraw();toast('原目标已有进度记录，本段已完成。')}
}
function nextIn(kind,key,avoid=-1){
 if(kind==='journey'){
   const job=nextPlan();
   if(!job||job.decision||job.index===avoid)return null;
   return {kind,index:job.index,key:''};
 }
 if(kind==='npc'){
   const rs=model.routeStates.get(key);
   if(!rs||rs.ended||rs.stop||!rs.next)return null;
   return {kind,index:rs.next.pin,key,step:rs.offer};
 }
 let ids=avoid>=0&&kind==='list'&&prefs.tracking?.queue?prefs.tracking.queue:seqCandidates(kind,key);
 const ok=i=>i!==avoid&&model.canQueue(i)&&!prefs.omit.includes(N[i].cat);
 if(kind==='clip'&&avoid>=0&&ids.includes(avoid))ids=ids.slice(ids.indexOf(avoid)+1);
 const nearest=kind==='list'&&(avoid>=0?prefs.tracking?.nearest:listMode==='near');
 let i;
 if(nearest&&avoid>=0){
   const origin=model.pos?-1:avoid;
   let score=Infinity;
   for(const id of ids){
    if(!ok(id)||model.missing(id).length)continue;
    const v=model.proximity(id,origin);
    if(i==null||v<score){i=id;score=v}
   }
 }else i=kind==='clip'?ids.find(ok):ids.find(j=>ok(j)&&model.missing(j).length===0);
 if(i==null&&kind==='chapter')i=ids.find(ok);
 if(i==null)return null;
 return {index:i,kind,key,queue:kind==='list'?ids:undefined,nearest};
}
function assignTrack(i,kind='single',key='',step=-1,queue,nearest=false,automatic=false){
 const n=N[i];if(!n)return;
 const q=kind==='npc'?model.routeStates.get(key):null;
 const revisit=q?!!(q.evidence[step]||step<q.stage||q.manual[step]):model.passed(i)&&kind==='single';
 prefs.tracking={id:n.id,kind,key,step,revisit,queue};
 if(kind==='journey')(gamePanel||desk)?.rememberItinerary(prefs.tracking,i);
 if(kind==='list')prefs.tracking.nearest=!!nearest;
 if((automatic||gamePanel)&&mustCheck(prefs.tracking))prefs.tracking.checkpoint=true;
 if(game&&prefs.autoEntry&&sample.source==='live'){
   const via=portals.automatic(i,model);
   if(via)prefs.tracking.via=via.id;
   else enterChamber(i,prefs.tracking);
 }
 savePrefs();linkKey='';if(atlas){atlas.preview=null;atlas.path=null;}
}
function trackNext(kind,key='',start=true,avoid=-1){
 const n=nextIn(kind,key,avoid);
 if(!n){
  if(!start)clearTarget(false);
  toast(kind==='journey'?'当前路线到达收尾，请在旅程中核对后续选择。':'没有更多可连续引导的目标。可以核对前置条件、分支或跳过项。');
  return false;
 }
 assignTrack(n.index,kind,key,n.step??-1,n.queue,n.nearest,true);
 if(start||selected===avoid){selected=n.index;if(atlas){if(approachNow())focusAccess(approachNow());else atlas.focusNode(n.index,true,!start);openDetail()}}
 return true;
}
function advanceIfRead(){
 const t=prefs.tracking;if(!t)return;
 const i=tracked();
 const rs=t.kind==='npc'?model.routeStates.get(t.key):null;
 const via=approachNow();
 if(via&&model.precise&&!paused()){
    if(t.fromSame&&model.sample.map!==via.dest){t.fromSame=false;savePrefs()}
    if((!t.fromSame||via.handoff||via.shaft||via.battle||via.stage||via.waypoint!=null)&&portals.confirmed(via,model,i))finishAccess();
 }else if(!via&&!t.chamber&&!paused()&&enterChamber(i,t)){linkKey='';savePrefs()}
 if(t.revisit)return;
 if(t.kind==='passage'){advancePassage(t,i);return}
 if(rs?.stop){clearTarget(false);return}
 const done=rs?rs.ended||rs.stage>t.step||rs.evidence[t.step]===true||!!rs.manual[t.step]:model.passed(i);
 if(!done&&!(t.kind==='journey'&&(gamePanel||desk)?.passedMilestone(t,i)))return;
 if(t.springBack&&N[i]?.extraType===6){
   const target=ref(t.springBack);
   if(target===N[i].travel.pair){
     assignTrack(target);
     if(selected===i&&atlas){selected=target;atlas.focusNode(target,true,true);openDetail()}
     toast(model.done(i)?'已解封，接着前往灵魂气流。':'已跳过石堆。使用气流前请确认封印已解除。');
     return;
   }
 }
 if(t.kind!=='single'&&prefs.auto){trackNext(t.kind,t.key,false,i)}
 else {clearTarget(false);toast('已完成当前目标')}
}
function clearTarget(rerender=true){
 prefs.tracking=null;savePrefs();linkKey='';if(atlas)atlas.path=null;
 send({type:'clear'});if(rerender)redraw();
}
function saveUndo(){
 undo={collected:{...prefs.collected},mark:{...prefs.mark},steps:JSON.parse(JSON.stringify(prefs.steps)),tracking:prefs.tracking?{...prefs.tracking}:null};
}
function restoreUndo(){
 if(!undo)return;
 Object.assign(prefs,undo);undo=null;savePrefs();buildModel();linkKey='';
 if(tracked()>=0&&!desk?.onGoal()){selected=tracked();atlas.focusNode(selected,true,true);openDetail()}
 redraw();toast('已撤回上次手动操作');
}
function mark(i,op){
 const n=N[i];if(!n)return;
 if(model.observed[i]===true&&op!=='reset'){toast('该项已有游戏记录，可以选择重新前往。');return}
 saveUndo();
 const mk=model.manualKey(i);
 if(op==='reset')delete prefs.mark[mk];else prefs.mark[mk]=op;
 savePrefs();buildModel();
 const follow=tracked()===i;
 if(op!=='reset'&&follow){
  if(prefs.tracking?.revisit)clearTarget(false);
  if(prefs.tracking?.kind==='npc'){
    const q=prefs.tracking;(prefs.steps[q.key]??={})[q.step]=op;savePrefs();buildModel();
  }
  advanceIfRead();
 }
 if(follow&&tracked()<0&&selected===i&&op!=='reset')hideSide();
 redraw();
 toast(op==='skip'?'已跳过，不计入完成数。可在进度页恢复。':op==='yes'?'已记在攻略里，仅影响手动进度。':'已恢复自动判断');
}
function markStep(key,j,op){
 if(!index.routeById.get(key)?.steps[j])return;
 saveUndo();
 const rows=prefs.steps[key]??={};
 if(op==='reset')delete rows[j];else rows[j]=op;
 savePrefs();buildModel();if(op!=='reset')advanceIfRead();redraw();
}
function pastFloorStop(i){
 const halt=N[i]?.halt;
 if(!halt?.floorStop||!model.precise||sample.map!==halt.map||!sample.xyz)return false;
 const [x,y,z]=sample.xyz;
 // The entrance grace is also high, but far away from this chamber.
 return Math.abs(x+103)<12&&z>50&&z<91&&(y>778||z<78);
}
function pushTarget(){
 if(!game||sample.source!=='live'||!signal.ready)return;
 const t=prefs.tracking,i=tracked();
 if(paused()){
   const prompt={type:'suggestion',slot:sample.slot,cycle:sample.cycle,title:'出发前核对 · '+(activeStep()?.title||N[i].name),
    label:'路线已暂停 · 打开行旅查看支线',advice:checkpointText()};
   const k=JSON.stringify(prompt);if(k!==linkKey){linkKey=k;send(prompt)}return;
 }
 if(pastFloorStop(i)){
   const cue={type:'suggestion',slot:sample.slot,cycle:sample.cycle,title:N[i].name,label:'已在升降地板附近 · 不折返穿越机关',advice:'先离开尖刺下方，站稳后找上层标记。无法到达时，可换一处采集。'};
   const k=JSON.stringify(cue);if(k!==linkKey){linkKey=k;send(cue)}return;
 }
 if(haltNeedsPassage(i)){
   const cue={type:'suggestion',slot:sample.slot,cycle:sample.cycle,title:N[i].name,label:'需先完成通路准备',advice:'先确认「'+shortPlace(N[passageNext(i)])+'」，再从赐福出发。'};
   const k=JSON.stringify(cue);if(k!==linkKey){linkKey=k;send(cue)}return;
 }
 if(N[i]?.markerOnly||N[i]?.halt?.previewOnly){
   const cue={type:'suggestion',slot:sample.slot,cycle:sample.cycle,title:N[i].name,label:'位置待核对 · 可换同种采集点',advice:N[i].halt?.body||N[i].body};
   const k=JSON.stringify(cue);if(k!==linkKey){linkKey=k;send(cue)}return;
 }
 if(N[i]?.trap&&!approachNow()){
   const cue={type:'suggestion',slot:sample.slot,cycle:sample.cycle,title:'候王礼拜堂 · 蜕生蝶',label:'停在崖边前 · 不要追向蝴蝶',advice:N[i].limit};
   const k=JSON.stringify(cue);if(k!==linkKey){linkKey=k;send(cue)}return;
 }
 if(model.inStorm&&N[i]?.inStorm){
   // No line to the centre of a live boss arena. Use the item on the spot.
   const cue={type:'suggestion',slot:sample.slot,cycle:sample.cycle,title:'已在龙王竞技场 · 使用米凯拉的针',
    label:'无需靠近龙王 · 安全处打开道具栏',advice:N[i].limit};
   const k=JSON.stringify(cue);if(k!==linkKey){linkKey=k;send(cue)}return;
 }
 if(i<0){
  const job=nextPlan(),n=job&&N[job.index],warning=model.risksAt(job?.index,true)[0];
  const suggestion={type:'suggestion',slot:sample.slot,cycle:sample.cycle,title:job?.decision?'查看结局前置':n?.name||'本段旅程已完成',
   label:(job?'下一步 · '+job.label:'切换路线或查看遗漏')+(model.pos&&n&&Number.isFinite(model.range(n.i))?' · 直线 '+distanceText(model.range(n.i)):''),
   advice:warning?warning.short+'。'+warning.body:job?.decision?job.note:n?.body||'可以检查人物支线和附近尚未收集的目标。'};
  const k=JSON.stringify(suggestion);if(k!==linkKey){linkKey=k;send(suggestion)}return;
 }
 const n=N[i],s=activeStep(),warning=model.risksAt(i,true)[0];
 const reminder=warning?warning.short+'。'+warning.body:'';
 const timing=t.kind==='clip'&&Number.isFinite(videos[t.key]?.moments?.[i])?duration(videos[t.key].moments[i])+' · ':'';
 const via=approachNow();
 const interaction=!via&&n.stand&&(model.atStand(i)?'已到附近 · ':'')+standHeading(i)+'。'+n.stand.body;
 const stop=n.stop&&!via;
 if(stop&&(!wireTarget()||model.sample?.map===n.block&&model.sample?.xyz?.[1]<22)){
   const cue={type:'suggestion',slot:sample.slot,cycle:sample.cycle,title:n.area+' · '+n.name,label:'上层有尖刺 · 先在下层找出口',advice:n.body};
   const k=JSON.stringify(cue);if(k!==linkKey){linkKey=k;send(cue)}return;
 }
 const payload={type:'target',id:n.xyz?wireTarget()||'':via?.wire||'',title:via?'先到'+via.kind+' · '+via.name:stop?n.name+' · 只到石沿':n.halt?n.name+' · 只到附近':timing+(s?.title||n.name),
  slot:sample.slot,cycle:sample.cycle,warning:reminder||s?.caution||n.limit||'',advice:(reminder||s?.caution||n.limit||via?.body||interaction||s?.body||n.body),revisit:via||stop||t.revisit||s?.basis==='near'||s?.basis==='grace'||model.observed[i]===true?0:-1};
 if(gamePanel)payload.arrival=gamePanel.arrival(i);
 const k=JSON.stringify(payload);if(k===linkKey)return;linkKey=k;send(payload);
}
function openDetail(){
 show('filters',false);show('group',false);show('detail');$('detail').scrollTop=0;
 if(touchLayout())toggleRail(false);
}
function inspect(i,follow=false,keep=false,trackKind='single',key='',step=-1){
 if(!N[i])return;
 desk?.rememberView();
 const goal=N[i],travel=goal.travel;
 if(follow&&(goal.markerOnly||game&&goal.halt?.previewOnly)){selected=i;atlas.focusNode(i,true,keep);openDetail();redraw();fieldAlternatives(i);return}
 if(follow&&haltNeedsPassage(i)){inspect(i,false,keep);showPassage(i);return}
 const detour=follow&&trackKind==='single'&&goal.extraType===5&&travel.flag&&key!=='direct'&&
   (key==='seal'||model.f[travel.flag]===false&&!model.passed(travel.pair));
 if(detour)i=travel.pair;
 selected=i;cluster=[];show('hover',false);
 if(follow){
   assignTrack(i,trackKind,trackKind==='single'?'':key,step);
   if(detour){prefs.tracking.springBack=goal.id;prefs.tracking.revisit=false;savePrefs()}
 }
 if(i===tracked()&&approachNow())focusAccess(approachNow());else atlas.focusNode(i,true,keep);
 openDetail();redraw();
 if(follow&&!keep&&onPath(i))atlas.fitRemainder($('detail'));
 if(follow)toast(pastFloorStop(i)?'先离开升降地板，确认安全后再采集。':detour?'先打碎封印石堆。解封后将自动接回灵魂气流。':approachNow()?'先到「'+approachNow().name+'」，再继续到目标。':!N[i].xyz?'仅有位置说明，请按提示确认。':game?(signal.ready?'已送往 3D 导航':'已标记，进入离线角色后可开始引导'):'已在地图上标记');
}
function hideSide(){
 selected=-1;cluster=[];show('filters',false);show('detail',false);show('group',false);show('hover',false);
}
function toggleRail(yes){$('rail').classList.toggle('closed',!yes);$('railBtn').textContent=yes?'查看地图':'查看攻略'}
function clearSearch(){term='';resultIds=[];$('query').value='';show('searchKbd');show('closeSearch',false)}
function tabTo(name,reset=true){
 if(reset){clearSearch();chapter=-1;npc='';stepView=-1;routePage='';hideSide();filterSub=''}
 if(name!=='items'){selItem='';itemBack=[]}tab=name;$('railBody').scrollTop=0;if(touchLayout())toggleRail(true);redraw();
}
function popupHead(title,glyph='pin',dismiss='close-side'){
 return '<div class="popup-head between">'+line(glyph,title)+ib(dismiss,'close','关闭')+'</div>';
}
function panelFocus(id){
 if(selected>=0&&id!=='detail')selected=-1;
 for(const el of ['filters','detail','group'])show(el,el===id);
 if(id)$(id).scrollTop=0;
 if(touchLayout())toggleRail(false);
}
