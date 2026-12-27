// Installed only in the controller-first game panel. The host is the sole
// source of live positions and the only recipient of 3D target changes.
function createGamePanel(){
 const map=new JourneyMap(),names={goal:'目标',side:'支线',loot:'收集'};
 let page='goal',history=[],rows=[],current=0,detail=null,menuFrom=null,step=0,clusterIds=[];
 // Each spread fits one gamepad screen. Character and video state stay local to Back.
 const split=items=>Array.from({length:Math.ceil(items.length/5)},(_,i)=>items.slice(i*5,i*5+5));
 const cast=[...new Set(data.routes.map(r=>r.group))].flatMap(area=>split(data.routes.filter(r=>r.group===area)).map(entries=>({area,entries})));
 const volumes=groups.map((_,i)=>split(videos.filter(v=>v.group===i)));
 let book=1,episode=0,spreads=1;
 let mapPin=null,hero=null,opened=false,fit=false,waiting=false,painting=false,recipient='',searchFrom='',focusKey='';
 const isTop=()=>Object.hasOwn(names,page),modalUp=()=>!$('scrim').hidden||!$('padChoice').hidden;
 const sideUp=()=>!$('detail').hidden||!$('filters').hidden||!$('group').hidden;
 const focusItem=()=>page==='goal'?hero:page==='note'||page==='gate'?detail:page==='film'?target(videos[episode]?.pin):rows[current]?.dest||null;
 const it=(name,cmd,sub='',dest=null)=>({name,cmd,sub,dest});
 const compact=(text,n=35)=>{
  const s=String(text||'').replace(/\s+/g,' ').trim();
  if(s.length<=n)return s;
  const clipped=s.slice(0,n),pos=Math.max(...['。','！','？'].map(k=>clipped.lastIndexOf(k)));
  if(pos>5)return clipped.slice(0,pos+1);
  const at=Math.max(clipped.lastIndexOf('，'),clipped.lastIndexOf('、'),clipped.lastIndexOf(' · '));
  return clipped.slice(0,at>n*.56?at:n-1)+'…';
 };
 const target=(id,kind='single',key='',stage=-1,title='',note='')=>{
   const n=N[id];if(!n)return null;
   return {id,kind,key,stage,title:title||shortPlace(n),note:note||n.body,place:n.area,kindName:n.kind};
 };
 const forNpc=rs=>target(rs.next.pin,'npc',rs.r.id,rs.offer,rs.r.name,rs.next.body);
 function now(){
  const job=nextPlan(),i=tracked();
  if(i>=0){
   const t=prefs.tracking,s=activeStep(),via=approachNow();
   const dest=target(i,t.kind,t.key,t.step,s?.title,s?.body);
   if(via){dest.via=via;dest.title=via.name;dest.note=via.body||dest.note;dest.place='前往'+shortPlace(N[i])}
   dest.active=true;
   if(paused()){dest.guard=true;dest.note=checkpointText()}
   return dest;
  }
  const prior=prefs.detour;
  if(prior?.kind==='npc'){
    const route=model.routeStates.get(prior.key);
    if(route?.next&&!route.ended&&!route.stop){
      const d=forNpc(route);d.resume=true;d.title=route.next.title;d.place=route.r.name;return d;
    }
  }
  if(!job)return null;
  const dest=target(job.index,'journey');
  dest.decision=job.decision;dest.job=job;
  return dest;
 }
 function area(d){
   const p=d?.via?.p||model.pin(d?.id),from=model.pos;
   if(!p||!from||p[0]!==from[0]||!model.precise)return '';
   const relative=d.via?null:model.offsetFrom(d.id,-1);
   const v=relative?.meters??A.distance(p,from);if(!Number.isFinite(v))return '';
   const rise=relative?.height??0,vertical=Math.abs(rise);
   if(v<3&&vertical<3)return '就在附近';
   if(vertical>=4&&v<Math.max(7,vertical*.65))return (rise>0?'上方约 ':'下方约 ')+distanceText(vertical);
   const angle=relative?.angle??Math.atan2(p[1]-from[1],p[2]-from[2])*180/Math.PI;
   const dir=['北','东北','东','东南','南','西南','西','西北'][(Math.round(angle/45)+8)%8];
   return dir+' · '+distanceText(v)+(vertical>=8&&v<80?' · '+(rise>0?'高 ':'低 ')+distanceText(vertical):'');
 }
 function arrival(i){
   const n=N[i];
   if(!n||!model.precise||n.trap||n.markerOnly||n.halt?.previewOnly||i===tracked()&&(approachNow()||paused())||pastFloorStop(i))return '';
   if(n.stand&&model.atStand(i)){
     if(n.halt||n.stand.halt){
       const dy=n.stand.dy;
       if(n.halt?.floorStop)return '前方地板会上升，先看头顶';
       if(Math.abs(dy)>=2)return '在附近停步，查看'+(dy>0?'上方':'下方')+'约 '+Math.round(Math.abs(dy))+' 米';
       return '已到附近，先确认落脚处';
     }
     return compact(standHeading(i),20);
   }
   if(n.stand||n.halt||n.stop)return '';
   const v=model.offsetFrom(i,-1);
   if(!v||v.meters>5.1||Math.abs(v.height)>2.2)return '';
   if(n.id==='story.torrent')return '在赐福坐下，与梅琳娜交谈';
   if(n.kind==='赐福')return model.done(i)?'可在赐福休息':'靠近赐福并触碰';
   if(n.kind==='主线支线'||n.limit||n.choice)return '';
   if(n.extraType===0||n.extraType===1)return '在身边查找可采集的光点';
   return '';
 }
 function viewOnly(i){
   const n=N[i];
   return !n?.xyz||n.markerOnly||n.halt?.previewOnly||n.trap||n.inStorm&&model.inStorm||pastFloorStop(i);
 }
 // A milestone (e.g. defeating Margit) can open the next stretch without
 // lighting the last grace. Follow the itinerary without recording a pickup.
 function rememberItinerary(t,i){
   const job=nextPlan();
   if(job?.index===i&&!job.decision)t.itinerary={mode:prefs.mode,tag:job.tag,stage:job.stage};
 }
 function passedMilestone(t,i){
   const from=t.itinerary;
   if(!from||!prefs.auto||sample.source!=='live'||t.checkpoint||t.revisit||from.mode!==prefs.mode)return false;
   const same=J.stages[from.tag]?.[from.stage],job=nextPlan();
   if(!same||job?.index===i)return false;
   const rank=same.path.map(ref),old=rank.indexOf(i);
   const detour=from.tag==='main'&&from.stage===5&&[ref(76209),ref(76301)].includes(i);
   if(old<0&&!detour)return false;
   if(!job)return from.tag==='main'?planResult.phase>=J.stages.main.length:
     from.tag==='dlc'&&planResult.shadowPhase>=J.stages.dlc.length;
   if(from.tag!==job.tag)return from.mode==='beginner'&&from.tag==='main'&&from.stage===0&&job.tag==='beginner';
   if(job.stage!==from.stage)return job.stage>from.stage;
   if(detour)return false;
   if(rank.indexOf(job.index)>old)return true;
   // With both medallion halves, the lift replaces the precipice path.
   return from.tag==='main'&&from.stage===5&&job.ids[0]===ref(76209)&&!job.ids.includes(i);
 }
 // Two successive conversations can share a pin. A displayed decision belongs to
 // one specific step, even if an incoming update keeps the same map coordinate.
 function matchesStep(d){
   const t=prefs.tracking;
   return !!d?.active&&!!t&&d.id===tracked()&&d.kind===t.kind&&d.key===(t.key??'')&&d.stage===(t.step??-1)&&
     (d.via?.wire||'')===(approachNow()?.wire||'')&&!!d.guard===paused();
 }
 function staleSuggestion(d){
   if(!d?.job||d.kind!=='journey'||d.active)return false;
   const plan=nextPlan();
   return !plan||plan.index!==d.id||!!plan.decision!==!!d.decision;
 }
 function canHold(){
   return page==='goal'&&!sideUp()&&!modalUp()&&!waiting&&!paused()&&matchesStep(hero);
 }
 function checkpointHint(){
   const i=tracked();
   if(N[i]?.id==='story.ranni.fingerslayer-safe'&&!model.risksAt(i).length)
     return '交出猎杀指头刀会结束赛尔维斯的任务。先确认拿到魔力对蝎，再找菈妮交刀。';
   return checkpointText();
 }
 function canConfirm(d){
   if(!matchesStep(d)||paused()||approachNow()||prefs.tracking.revisit)return false;
   if(prefs.tracking.kind==='npc'){
     const t=prefs.tracking,rs=model.routeStates.get(t.key);
     return !!rs&&t.step===rs.offer&&!rs.stop&&!rs.ended&&!rs.evidence[t.step]&&!rs.manual[t.step];
   }
   const n=N[d.id];
   return !n.markerOnly&&!n.trap&&!model.done(d.id)&&model.observed[d.id]!==true&&
     (n.test?.[0]==='confirm'||n.test?.[0]==='geo'||model.observed[d.id]==null);
 }
 function uncertain(n){
   const caution=n.body?.split('。').filter(Boolean).at(-1);
   return '位置待核对。'+(n.spot?n.spot+'。':'')+(caution?caution+'。':'可以换个地点采集。');
 }
 function locationNote(i){
   const n=N[i],place=n.spot||N[n.near]?.name?.split('｜').at(-1)||n.area;
   const distance=area(target(i));
   const limit=n.markerOnly?'位置待核对':n.halt||n.stop?'只到附近':n.trap?'危险位置':'';
   return [place,distance||n.kind,limit].filter(Boolean).join(' · ');
 }
 function brief(d){
   if(!d)return '可在支线或收集中挑选目标。';
   if(d.guard)return compact(checkpointHint(),44);
   if(d.decision)return '先核对结局条件，再做选择。';
   if(pastFloorStop(d.id))return '先离开升降地板，不必折返。';
   if(d.via)return '先到'+d.via.kind+'，再前往'+shortPlace(N[d.id])+'。';
   const n=N[d.id];
   if(n.trap||n.limit)return compact(n.limit||n.body,35);
   const here=arrival(d.id);
   if(here&&!d.via){
     if(n.id==='story.torrent')return '坐下休息，答应梅琳娜的提议。没遇到她就再点亮几处野外赐福。';
     if(n.stand&&!n.halt)return compact(n.stand.body||here,41);
     if(n.halt){
       if(n.halt.floorStop)return here+'，及时离开地板。';
       if(n.spot==='水车底层')return '在固定岩台找拾取提示，留意掳人少女人偶。';
       return Math.abs(n.stand.dy)>=2?'先停在落脚处，沿边缘找路。看到拾取提示再靠近。':'在落脚处环顾四周，看到拾取提示再靠近。';
     }
     return here+'。';
   }
   if(n.halt)return compact(n.halt.body,35);
   if(d.active&&signal.ready&&signal.target===wireTarget()&&signal.action)return compact(signal.action,32);
   const hint=d.note||d.job?.note||'';
   return compact(hint,39);
 }
 const theater=()=>!!$('gpCinema')&&!$('gpCinema').hidden;
 function cinema(row,len,unlocked){
   if(page!=='note'||!preview||!row.cached||row.legs||!$('projection'))return;
   const from=N[ref(row.start)],to=N[ref(row.to)];
   if(!from||!to)return;
   const dlg=$('dialog'),warn=dlg.querySelector('.warning strong')?.textContent||'';
   const path=row.halt||row.partial||row.gap?'到附近':row.actionEstimate||row.walkOnly||row.groundEstimate?'地形估算':'三维预览';
   const a=row.originCaption||shortPlace(from),b=row.doorName||shortPlace(to);
   const intro=warn?compact(warn,26):row.landmark||row.transfer||!gracesOnly.has(from.i)||unlocked?'':'起点赐福未确认开启';
   const heading=path+'　·　'+distanceText(len);
   dlg.insertAdjacentHTML('afterbegin','<div id="gpCinema"><div class="gp-film-label">'+esc(heading)+'</div><h2>'+esc(a)+' <span>→</span> '+esc(b)+'</h2>'+
     (intro?'<div class="gp-film-note">'+esc(intro)+'</div>':'')+'<div class="gp-film-progress"><i id="gpFilmPos"></i></div></div>');
   dlg.scrollTop=0;prompts();Pad.refresh();
 }
 function filmUpdate(pct){
   const pos=$('gpFilmPos');if(pos)pos.style.transform='scaleX('+Math.max(0,Math.min(1,pct))+')';
 }
 function expandFilm(){
    if(!$('gpCinema')||!preview)return;
    preview.pause();$('gpCinema').hidden=theater();$('dialog').scrollTop=0;
    $('dialog').focus({preventScroll:true});preview.resize();prompts();Pad.refresh();
 }
 function filmAction(code){
   if(!$('gpCinema')||!preview)return false;
   if(!theater()){if(code==='menu'||code==='back'){expandFilm();return true}return false}
   if(code==='accept'){preview.toggleReplay();return true}
   if(code==='x'){preview.next();return true}
   if(code==='y'){preview.camera();return true}
   if(code==='back'){hideModal();prompts();return true}
   if(code==='menu'){expandFilm();return true}
   if(['up','down','left','right','lb','rb'].includes(code)){
     preview.segment(['left','up','lb'].includes(code)?-1:1);return true
   }
   return false;
 }
 const bind=(key,text)=>Pad.binding(key,text);
 function row(label,key,style='',attrs=''){
   return button('gp',label,style,key,'',attrs);
 }
 function setStage(){
   const b=document.body;
   b.dataset.screen=page;b.dataset.size=Pad.options.size;
   b.classList.toggle('travelling',isTop());
   const head=$('journeyTabs');
   show(head,isTop()||page==='map');
   const inMap=page==='map';
   const tabs=inMap?layers.map(([n],i)=>row(esc(n),'layer-'+i,'gp-tab'+(atlas.layer===i?' here':''))):
    Object.entries(names).map(([k,v])=>row(v,'tab-'+k,'gp-tab'+(page===k?' here':'')));
   if(!head.hidden)fill(head,(Pad.enabled()&&Pad.options.hints?Pad.badge('lb'):'')+tabs.join('')+(Pad.enabled()&&Pad.options.hints?Pad.badge('rb'):''));
   b.classList.toggle('gp-subpanel',sideUp()||page==='library');
   b.classList.toggle('gp-popover',modalUp());
 }
 function prompts(){
   if(!opened)return;
   setStage();
   const strip=$('journeyFoot'),enabled=Pad.enabled(),hide=enabled&&!Pad.options.hints;
   const contextual=sideUp()||modalUp();
   let keys;
   if($('padScope'))keys=[['b','长按返回']];
   else if($('padGrid'))keys=[['a','输入'],['x','删除'],['y','结果'],['b','返回']];
   else if(theater())keys=[['a',$('autoLabel')?.textContent?.includes('暂停')?'暂停':'播放'],['x','下个动作'],['y','视角'],['menu','更多'],['b','返回']];
   else if(preview)keys=[['ls','进度'],['rs','视角'],['y','跟随'],['b','返回']];
   else if(contextual)keys=[['a','确认'],['b','返回']];
   else if(page==='map')keys=[['lt/rt','缩放'],['x','筛选'],['b','返回']];
   else if(page==='goal'&&hero?.active&&enabled&&!hero.guard)keys=[['y','地图'],['x',hero.via?'长按结束入口段':prefs.tracking?.revisit?'长按停止重访':'长按跳过'],['menu','更多'],['b','回游戏']];
   else if(isTop())keys=[['y','地图'],['r3','搜索'],['menu','更多'],['b',page==='goal'?'回游戏':'返回']];
   else if(rows[current]?.choices&&page!=='library')keys=[['dpad','左右调整'],['b','返回']];
   else if(page==='library')keys=[['a','选择'],['y','地图'],['b','返回']];
   else keys=[['a','选择'],['b','返回']];
   if((page==='side'||page==='loot'||page==='alternate'||page==='cluster'||page==='results')&&!contextual&&!modalUp()){
     const cmd=rows[current]?.cmd;
     keys=[[ 'a',hoveringRow()?(viewOnly(rows[current].dest.id)?'查看':'引导'):cmd==='near'?'开始':'选择' ],...(hoveringRow()?[['x','详情']]:[]),['y','地图'],['b','返回']];
   }
   if(!contextual&&['people','episodes'].includes(page)){
     const lead=page==='episodes'?[['a','查看']]:hoveringRow()?[['a','引导'],['x','详情']]:[['a','人物步骤']];
     keys=[...lead,...(spreads>1?[['lb/rb','翻页']]:[]),['b','返回']];
   }
   if(hide)keys=[];
   const keyNames={a:'回车',b:'Esc',menu:'Tab',x:'X',y:'Y',r3:'/',ls:'← →',rs:'鼠标','lt/rt':'滚轮','lb/rb':'Q / E',dpad:'← →'};
   fill(strip,keys.map(([k,title])=>row(enabled?bind(k,title):'<kbd>'+keyNames[k]+'</kbd>'+esc(title),'key-'+k,'gp-hint')).join(''));
   if(page==='goal'){
      const el=$('actKey');if(el)fill(el,hide?'':enabled?Pad.badge('a'):'<kbd>回车</kbd>');
      const opt=$('detailsKey');if(opt)fill(opt,hide?'':enabled?Pad.badge('x'):'<kbd>X</kbd>');
   }
 }
 function hoveringRow(){return page!=='goal'&&page!=='note'&&!!rows[current]?.dest}
 function topCard(d){
   const live=d?.active,entry=d?.via;
   const label=!d?'自由探索':d.guard?'出发前核对':d.decision?'结局选择':d.resume?'原来的支线':live?entry?'先到入口':'正在引导':modes[prefs.mode]||'下一步';
   const name=d?.title||'本段已完成';
   const sub=brief(d);
   const place=d?.place&&d.place!==name?d.place:'';
   const range=area(d);
   const verb=!d?'查看收集':d.guard?'核对支线':d.decision?'查看结局':viewOnly(d.id)&&!d.via?'查看走法':d.resume?'接回支线':live?'继续引导':'开始引导';
   const stamp=info=>'<span>'+esc(info)+'</span>';
   const stage=d?.job?.label;
   const words=[label,stage&&!d.decision&&stage.length<=13?stage:place].filter(Boolean);
   const tag=name.length>17?'long':name.length>10?'two':'';
   return '<article id="destination">'+
     '<div class="gp-byline">'+words.map(stamp).join('<i></i>')+'</div>'+
     '<h1 class="'+tag+'">'+esc(name)+'</h1>'+
     (range?'<p class="gp-range">'+esc(range)+'</p>':'')+
     (sub?'<p class="gp-brief">'+esc(sub)+'</p>':'')+
     '<div class="gp-actions">'+row('<span id="actKey"></span>'+verb,'go','gp-start','data-first')+
     (d?row('<span id="detailsKey"></span>'+(live?'路线':'详情'),'note','gp-more'):'')+'</div>'+
     '</article>';
 }
 const onOff=[[true,'开'],[false,'关']];
 function option(name,key,choices=onOff,local=false){
   const value=(local?prefs:Pad.options)[key];
   const index=Math.max(0,choices.findIndex(([v])=>value===v));
   return {...it(name,'pref-'+key),key,local,choices,index,label:choices[index][1]};
 }
 function adjust(item,step=1){
   if(!item?.choices)return;
   const {key,choices,index,local}=item,value=choices[(index+step+choices.length)%choices.length][0];
   if(local){
     prefs[key]=value;savePrefs();
     if(key==='style')send({type:'style',style:value});
   }else Pad.setOption(key,value);
   redraw();focus(current);
 }
 function setRows(keepRow){
   let list=[],heading='',intro='',counter='';spreads=1;
   const d=now(),cur=tracked(),choosing=menuFrom||d;
   switch(page){
    case 'side':{
     heading='顺路支线';
     const suggested=model.sideRanks(nextPlan()?.side).filter(s=>!['old_capital','stormveil','shadow','melina'].includes(s.r.id)||s.stage<2);
     list=suggested.slice(0,4).map(s=>it(s.r.name,'npc',s.next.title,forNpc(s)));
     list.push(it('全部人物','people'));
     break;
    }
    case 'people':{
     spreads=cast.length;step=Math.max(0,Math.min(spreads-1,step));
     const {area,entries}=cast[step];heading=area;counter=(step+1)+' / '+spreads;
     for(const r of entries){
        const rs=model.routeStates.get(r.id);
        const d=rs.next&&!rs.stop&&!rs.ended?forNpc(rs):null;
        list.push({...it(r.name,'person',rs.stop?.short||(rs.ended?'已到结尾':rs.next?.title||r.group),d),person:r.id});
     }
     break;
   }
   case 'videos':
     heading='视频攻略';
     list=groups.map((g,i)=>({...it(g,'volume'),volume:i}));
     break;
   case 'episodes':{
     heading=groups[book];spreads=volumes[book].length;step=Math.max(0,Math.min(spreads-1,step));counter=(step+1)+' / '+spreads;
     for(const v of volumes[book][step]){
       list.push({...it(v.name,'film',[v.area,duration(v.duration)].filter(Boolean).join(' · '),target(v.pin)),episode:v.i});
     }
     break;
   }
   case 'film':{
     const v=videos[episode];heading=v.name;
     intro=compact(v.tip||v.area,78);
     if(v.clip.length)list.push(it('按视频顺序引导','film-clip'));
     if(v.pins?.length)list.push(it('按地图清单引导','film-list'));
     list.push(it('章节与出处','film-info'));
     break;
   }
   case 'loot':{
     heading='附近收集';
     const near=seqCandidates('near').filter(i=>model.canQueue(i)&&!prefs.omit.includes(N[i].cat)&&!model.missing(i).length);
     if(near.length)list.push(it('连续收集','near','从最近的可用目标开始'));
     const ids=near.filter(i=>!gracesOnly.has(i)&&i!==tracked()).slice(0,3);
     for(const i of ids)list.push(it(shortPlace(N[i]),'pickup',area(target(i)),target(i)));
     if(!near.length)intro='此处没有可连续引导的目标。';
     list.push(it('更多收集','browse'));
     break;
    }
    case 'menu':{
     heading='更多';
     if(prefs.detour){
       const prior=prefs.detour,place=N[ref(prior.id)];
       list.push(it(prior.prepGate?'返回入口准备':'返回原路线','detour',activeStep(prior)?.title||(place?shortPlace(place):'')));
     }
     if(cur>=0)list.push(it('当前引导','route'));
     list.push(it('旅程','paths'),it('收集与图鉴','browse'),it('标记记录','marks'),it('设置','options'));
     break;
    }
    case 'paths':
     heading='旅程';
     list=Object.entries(modes).map(([k,t])=>it(t,'mode-'+k,k===prefs.mode?'当前路线':''));
     list.push(it('查看阶段','stages'),it('视频攻略','videos'));break;
    case 'route':
     heading='当前引导';
     if(cur>=0)list=[it('查看走法','current'),it(approachNow()?'结束入口段':'跳过这一步','skip'),it('停止引导','stop')];
     if(undo)list.push(it('撤回上次操作','undo'));
     if(!list.length)list.push(it('选择目标','home'));break;
    case 'browse':
     heading='收集与图鉴';
     list=[it('按地点查找','places'),it('收集清单','all'),it('物品图鉴','catalog'),it('强化与铃珠','gear'),it('白金攻略','achieve')];
     break;
    case 'gear':
     heading='强化与铃珠';
     list=[it('武器强化','smith'),it('强化铃珠','bells'),it('传说物品','legendary')];break;
    case 'marks':
     heading='标记记录';
     if(undo)list.push(it('撤回上次操作','undo'));
     if(prefs.detour)list.push(it('不再保留原路线','drop-detour'));
     if(choosing)list.push(it(prefs.stars[N[choosing.id].id]?'取消收藏':'收藏当前目标','bookmark',choosing.title));
     list.push(it('我的收藏','favorites'),it('进度一览','stats'),it('已跳过','skips'));break;
    case 'options':
     heading='设置';
     list=[it('手柄','controller'),it('地面导航','settings'),it('界面显示','overlay'),it('地图与楼层','ground'),it('操作说明','help')];
     break;
   case 'controller':{
     heading='手柄';
     const ps=Pad.layout()==='ps';
     list=[
       option('按键图标','symbol',[['auto','自动'],['xbox','Xbox'],['ps','PlayStation']]),
       option('唤出面板','opener',[['view',ps?'长按触摸板':'长按 View'],['menu',ps?'长按 Options':'长按 Menu'],['sticks','L3 + R3'],['chord',ps?'触摸板 + △':'View + Y'],['off','只用 F6']]),
       option('确认键','flip',[[false,ps?'×':'A'],[true,ps?'○':'B']]),
       option('摇杆死区','dead',[18,25,33,42].map(v=>[v,v+'%'])),
       option('地图移速','speed',[[.65,'慢'],[1,'标准'],[1.5,'快']]),
       it('检测手柄','scope')
     ];break;
   }
   case 'settings':
     heading='地面导航';
     list=[
       option('路线样式','style',[['starry_grace','星光'],['cyan_arrows','青色箭头'],['grace_guidance','赐福'],['grace_particles','金色粒子'],['off','关闭']],true),
       option('完成后自动继续','auto',onOff,true),option('支线冲突时暂停','riskStop',onOff,true),
       option('地图选点即引导','clickNav',onOff,true),option('自动衔接入口','autoEntry',onOff,true),
       it('连续收集类型','omit')
     ];break;
   case 'overlay':
     heading='界面显示';
     list=[
       option('面板字号','size',[['auto','标准'],['large','大'],['small','小']]),
       option('游玩时显示目标','hud'),option('显示默认动作键','gameGlyphs'),option('显示操作提示','hints')
     ];break;
   case 'filters':
     heading='地图显示';
     list=[it('攻略目标','show-guide'),it('赐福','show-grace'),it('收集物','show-gear'),it('采集材料','show-gather'),it('全部点位','show-all'),it('更多筛选','filter-advanced')];
     break;
    case 'gate':{
     heading='出发前核对';intro=compact(checkpointHint(),84);
     if(model.risksAt(cur).length)list.push(it('查看相关支线','warnings'));
     else list.push(it('查看完整说明','more-detail'));
     list.push(it('已核对，继续引导','continue'),it('停止引导','stop'));
     break;
   }
   case 'alternate':{
     const n=detail?.id,item=fieldItem(n);
     heading=item?.name||'换一处采集';
     if(item){
       for(const {j,start}of otherFields(n)){
         const dest=target(j),status=model.done(start)?'已开赐福':'参考赐福';
         list.push({...it(graceNames.get(start)||shortPlace(N[start]),'other-field',[status,area(dest)].filter(Boolean).join(' · '),dest),origin:n});
       }
       if(!list.length)intro='暂无已核对的替代路线。';
       list.push({...it('全部来源','field-book'),itemId:item.id});
     }
     break;
   }
   case 'confirm':{
     heading='已完成这一步？';
     intro=(detail?.title||'')+'。只改攻略记录，可在「更多」的标记记录里撤回。';
     list=[it('返回','abort-mark'),it('确认记录','commit-mark')];
     break;
   }
   case 'reason':{
     const job=nextPlan(),view=job&&J.explain(model,planResult,job);
     if(!view){heading='这段已完成';list=[it('返回目标','home')];break}
     heading=view.label;intro=compact((view.goal||'')+' '+(view.route||''),109);
     if(!job.decision)list.push(it(shortPlace(N[job.index]),'planned',compact(view.reason,24)));
     if(view.urgent.length)list.push(it('容易错过的支线','why-warn'));
     list.push(it('顺路支线','why-side'),it('当前阶段','stages'));
     break;
   }
   case 'note':{
     if(!detail){heading='未选目标';list=[it('返回','home')];break}
     const n=N[detail.id];
     heading=detail.title;
     const hint=pastFloorStop(detail.id)?'离开升降地板，站稳后再找上层材料。不要折返穿过机关。':
       n.trap?n.limit:n.markerOnly?uncertain(n):n.halt?.previewOnly?'这处只提供预览。'+n.halt.body:detail.note;
     intro=compact(detail.guard?checkpointHint():hint,102);
     if(detail.kind==='npc')list.push(it('人物步骤','npc-stage'));
     if(detail.kind==='journey'&&nextPlan()?.index===detail.id)list.push(it('为什么先到这里','reason'));
     if(!n.markerOnly&&n.xyz&&cachedPaths.read(detail.id))list.push(it('三维路线','path'));
     if(fieldSite(detail.id)&&fieldItem(detail.id)?.field?.length>1)list.push(it('换一处采集','swap'));
     if(canConfirm(detail))list.push(it('手动记为完成','confirm'));
     list.push(it('完整说明','more-detail'));
     if(detail.active){
       if(paused())list.unshift(it('核对支线','check'));
       list.push(it('停止引导','stop'));
     }else if(!viewOnly(detail.id))list.unshift(it('开始引导','guide-note'));
     break;
    }
    case 'cluster':case 'results':{
     const ids=page==='cluster'?clusterIds:resultIds;
     heading=page==='cluster'?'同一带的目标':'搜索结果';
     const pages=Math.max(1,Math.ceil(ids.length/5));step=Math.max(0,Math.min(pages-1,step));
     for(const i of ids.slice(step*5,step*5+5)){
       const n=N[i],dest=target(i);
       list.push(it(dest.title,'lookup',locationNote(i),dest));
     }
     if(!ids.length)list.push(it('换个关键词','search'));
     if(pages>1)list.push(it('下一页','next-set',(step+1)+' / '+pages));
     if(page==='results')list.push(it('更多结果','all-results'));
     break;
    }
   }
   rows=list;
   if(keepRow){
     const pos=rows.findIndex(v=>v.cmd===keepRow.cmd&&v.dest?.id===keepRow.dest?.id&&v.dest?.key===keepRow.dest?.key);
     if(pos>=0)current=pos;
   }
   if(current>=rows.length||current<0)current=0;
   const items=list.map((v,i)=>row('<span class="gp-name">'+esc(v.name)+'</span>'+(v.choices?'<span class="gp-value">'+esc(v.label)+'</span>':'')+(v.sub?'<small>'+esc(compact(v.sub,26))+'</small>':''),
     'row-'+i,'gp-row'+(i===current?' pointed':''),'data-slot="'+i+'" data-cmd="'+v.cmd+'"'+(v.dest?' data-id="'+v.dest.id+'"':'')+(i===current?' data-first':''))).join('');
   return '<section class="gp-list"><h2 class="'+(heading.length>11?'gp-long':'')+'">'+esc(heading)+(counter?'<span class="gp-count">'+counter+'</span>':'')+'</h2>'+
    (intro?'<p class="gp-note">'+esc(intro)+'</p>':'')+
    '<div class="gp-lines">'+items+'</div></section>';
 }
 function point(){
   const t=tracked(),pin=t>=0?now():null;
   if(sideUp()&&selected>=0)return target(selected);
   if(page==='map')return mapPin||pin;
   return focusItem()||menuFrom||hero;
 }
 function paintMap(free=page==='map'){
   const picked=point(),id=picked?.id??-1;
   let p=picked?.via?.p||model.pin(id);
   if(picked?.active&&approachNow()?.p)p=approachNow().p;
   map.center(atlas,id,p,free,fit);fit=false;
   atlas.selected=id;
   atlas.request();
 }
 function focus(i,move=true){
   if(i<0||i>=rows.length||!$('railBody').querySelector('.gp-row'))return;
   current=i;
   let active;
   for(const r of $('railBody').querySelectorAll('.gp-row')){
    const on=i===Number(r.dataset.slot);
    r.classList.toggle('pointed',on);r.toggleAttribute('data-first',on);
    if(on)active=r;
   }
   if(move&&active&&document.activeElement!==active)Pad.focus(active);
   paintMap();prompts();
 }
 function preferred(root,controls){
  if(root===$('railBody')&&page!=='library')
    return controls.find(b=>b.hasAttribute('data-first'))||controls[0];
 }
 function drawMap(m){
    if(!opened||!m.m)return false;
    const free=page==='map'&&!sideUp(),id=m.selected;
    return map.draw(m,free,id,page==='goal');
 }
 function render(){
   if(!opened)return false;
   const key=keyFor(sample);
   if(key!==recipient){
     recipient=key;history=[];current=step=0;waiting=false;focusKey=searchFrom='';clusterIds=[];page='goal';mapPin=detail=menuFrom=null;map.anchor='';clearSearch();resetFilters();
     if(Pad.mapZone())Pad.setZone('list');
   }
   if(term&&term!==searchFrom&&page!=='library'){
     if(page!=='results')pushFrame();
     searchFrom=term;page='results';step=current=0;hideSide();
   }
   if(page==='library'){
     if(tab==='map'&&!term&&!sideUp()&&!modalUp()&&!selItem){page='goal';history=[];menuFrom=null}
   }
   if(page==='library'){
     rows=[];focusKey='';prompts();map.aim=selected>=0?model.pin(selected):model.pin(tracked());
     return false;
   }
   const free=page==='map',t=tracked(),beforeKey=focusKey;
   const outdated=detail?.active&&!matchesStep(detail)||staleSuggestion(detail);
   if(page==='confirm'&&!canConfirm(detail)||page==='gate'&&(!paused()||!matchesStep(detail))||page==='note'&&outdated){
     page='goal';history=[];detail=null;current=0;
   }
   const keepRow=beforeKey===page+':'+step?rows[current]:null;
   hero=now();
   const html=free?'':page==='goal'?topCard(hero):setRows(keepRow);
   if(page==='goal'||free){rows=[];current=0}
   focusKey=page+':'+step;
   painting=true;
   try{fill('railBody',html)}finally{painting=false}
   if(beforeKey!==focusKey)$('railBody').scrollTop=0;
   if(selected>=0&&!$('detail').hidden)fill('detail',detailHtml(selected));
   if(!$('filters').hidden)fill('filters',filtersHtml());
   const access=approachNow();atlas.via=access;
   const pick=point(),loc=pick?.id??-1;
   visibleList=free?listForMap():loc<0?[]:[loc];
   atlas.set(model,visibleList,t,loc,-1);
   paintMap(free);pushTarget();prompts();
   if(!free&&rows.length){
      const f=document.activeElement;
      if(Pad.enabled()&&f?.classList?.contains('gp-row')&&Number(f.dataset.slot)!==current)focus(current);
   }
   Pad.refresh();
   return true;
 }
 function frame(){
   const viewport=page==='map'?{layer:atlas.layer,x:atlas.x,y:atlas.y,z:atlas.zoom,anchor:atlas.relief.anchor}:null;
   return {page,current,step,detail,menuFrom,term,searchFrom,tab,clusterIds,mapPin,viewport};
 }
 function restoreView(state){
   const v=state?.viewport;if(!v)return;
   atlas.setLayer(v.layer);atlas.x=v.x;atlas.y=v.y;atlas.zoom=v.z;atlas.relief.anchor=v.anchor;
   fit=false;atlas.clamp();atlas.request();
 }
 function pushFrame(){history.push(frame());if(history.length>14)history.shift()}
 function reset(){document.body.classList.remove('gp-typing');$('query').blur();hideSide();hideModal();map.anchor='';$('railBody').scrollTop=0;atlas.preview=null;atlas.relief.anchor=-1;show('padTarget',false)}
 function visit(where,remember=true){
   if(remember)pushFrame();
   show('toast',false);
   reset();
   current=0;step=0;page=where;tab='map';npc='';chapter=-1;routePage='';
   if(where!=='results'&&term){clearSearch();searchFrom=''}
   if(where==='map')fit=true;
   if(where==='goal')menuFrom=null;
   redraw();
   if(Pad.enabled()){
     Pad.setZone(where==='map'?'map':'list');
     if(where!=='map'&&!modalUp()&&!sideUp())Pad.focus(preferred($('railBody'),[...$('railBody').querySelectorAll('button')]));
   }
   prompts();
 }
 function top(where='goal'){
   history=[];mapPin=detail=menuFrom=null;clusterIds=[];searchFrom='';clearSearch();visit(where,false);
 }
 function library(open){
   if(page!=='library')pushFrame();
   reset();page='library';if(Pad.mapZone())Pad.setZone('list');
   setStage();open();redraw();Pad.refresh();
 }
 function goBack(){
   if(!$('padChoice').hidden){Pad.dismiss();return}
   if(!$('scrim').hidden){if(filmAction('back'))return;hideModal();prompts();return}
   if(sideUp()){hideSide();map.anchor='';redraw();if(page==='map'&&Pad.enabled())Pad.setZone('map');return}
   if(page==='library'&&!['note','people','film'].includes(history.at(-1)?.page)&&(selItem||npc||chapter>=0||term&&searchFrom!==term)){
     back();return;
   }
   const old=history.pop();
   if(!old){if(page!=='goal')top();else exitGame();return}
   reset();
   ({page,current,step,detail,menuFrom,tab,clusterIds,searchFrom,mapPin}=old);
   if(old.term){term=old.term;resultIds=searchIds(term);$('query').value=term}
   else clearSearch();
   if(page==='map')restoreView(old);
   redraw();
   if(Pad.enabled()){
     Pad.setZone(page==='map'?'map':'list');
     if(rows.length)focus(current);
   }
   prompts();
 }
 function menu(){
   if(page==='menu'&&!sideUp()&&!modalUp())return goBack();
   const source=point();
   menuFrom=source;visit('menu');
 }
 function closeView(kind,id){
   const item=kind==='preview-map'?ref(examples.rows[id]?.to):id;
   const dest=item>=0&&N[item]?target(item):point();
   const pin=kind==='via-focus'?approachNow()?.p:kind==='stand-focus'?N[id]?.stand?.p:dest?.via?.p||model.pin(dest?.id);
   const anchor=dest?.id??-1;
   if(page!=='map'){
     mapPin=dest;visit('map');
   }else{
     hideModal();hideSide();mapPin=dest;redraw();
     if(Pad.enabled())Pad.setZone('map');
   }
   if(kind==='preview-map'){previewMap(id);return}
   if(!pin)return;
   if(atlas.relief.mode==='art'){atlas.relief.mode='auto';put(stateKey+'ground','auto')}
   const side=pin[0],scale=Math.max(.0001,Math.hypot(...atlas.frames[side].slice(0,2))*atlas.base);
   atlas.focus(pin,Math.max(4,3.8/scale));atlas.relief.anchor=anchor;atlas.request();
 }
 function mapMode(){
   if(page==='map')return goBack();
   if(page==='library'&&term)searchFrom=term;
   mapPin=point();if(mapPin?.active)mapPin=null;
   visit('map');
 }
 function exitGame(depart=false){
   if(waiting)return;
   if(!native){toast('请在局内插件中返回游戏');return}
   waiting=true;send({type:'return',pad:Pad.enabled(),...(depart?{depart:true,target:wireTarget(),slot:sample.slot,cycle:sample.cycle}:{})});
   setTimeout(()=>{waiting=false},2600);
 }
 function onOpen(){
   waiting=false;map.anchor='';
   if(!opened)return;
   // Reset stick mode as well, even after the host suspended input on the map.
   top();Pad.setZone('list');
 }
 function checkpoint(){
   if(!paused()||tracked()<0)return top();
   const pick=now();top();detail=pick;visit('gate');
 }
 // A one-off collection or side visit should not erase a continuing quest.
 function rememberRoute(old){
    const next=prefs.tracking;
    if(!next||old===next)return;
    const stored=prefs.detour;
    if(stored?.prepGate)return;
    // Keep one main itinerary behind an NPC while collecting on the way.
    // There is no growing history of waypoints or extra top-level action.
    if(stored?.kind===next.kind&&stored.key===next.key&&
        (stored.id===next.id||next.kind==='npc'||next.kind==='journey'&&stored.itinerary?.mode===next.itinerary?.mode)){
      prefs.detour=readTrack(stored.beforeQuest);savePrefs();return;
    }
    if(next.kind==='journey'&&stored?.beforeQuest?.kind==='journey'){
      prefs.detour=null;savePrefs();return;
    }
    if(!old||old.revisit||old.checkpoint)return;
    const pickup=['single','near','list'].includes(next.kind);
    if(old.kind==='npc'&&pickup&&stored?.kind==='journey'){
      const quest=readTrack(old);
      if(quest?.kind==='npc'){quest.beforeQuest=readTrack(stored);prefs.detour=quest;savePrefs()}
      return;
    }
    if(stored)return;
    if(old.kind==='journey'&&next.kind==='npc'||['npc','journey','clip','chapter'].includes(old.kind)&&pickup){
       prefs.detour=readTrack(old);savePrefs();
    }
 }
 function resume(){
   if(!prefs.detour)return top();
   const old=prefs.tracking;top();returnRoute();
   if(!modalUp()&&old!==prefs.tracking&&tracked()>=0)launched();
 }
 function start(d){
    if(!d||waiting)return;
    if(staleSuggestion(d)){top();toast('已根据进度更新目标。');return}
    if(d.guard){checkpoint();return}
    if(d.decision){endings();return}
    if(d.resume)return resume();
    if(d.active){
      if(!matchesStep(d)){top();toast('这一步已更新，请重新确认。');return}
      if(viewOnly(d.id)&&!d.via){note(d);return}
      if(paused())checkpoint();
      else launched();
      return;
    }
    if(!N[d.id])return;
    if(sample.source!=='live'||!signal.ready){toast('等待离线角色载入');return}
    if(d.kind==='npc'){
      const r=model.routeStates.get(d.key);
      if(!r?.next||r.ended||r.stop||r.offer!==d.stage||r.next.pin!==d.id){
        redraw();toast('人物进度有变化，请重新选择。');return;
      }
    }
    const n=N[d.id];
    if(viewOnly(d.id)){hideModal();note(d);return}
    const old=prefs.tracking;
    inspect(d.id,true,true,d.kind,d.key,d.stage);
    rememberRoute(old);launched();
 }
 function launched(){
   if(paused()&&!modalUp())return checkpoint();
   if(modalUp()||tracked()<0||!wireTarget()||!signal.ready||sample.source!=='live'){
     if(Pad.mapZone())Pad.setZone('list');
     if(!signal.ready||sample.source!=='live')toast('等待离线角色载入');
     return;
   }
   pushTarget();
   // The game may be waiting on a lift, a passage, or an unsafe landing.
   // Suggestions do not authorize closing the panel over a route change.
   let sent;try{sent=JSON.parse(linkKey)}catch{}
   if(sent?.type!=='target'||sent.id!==wireTarget()||!sent.id){
     if(Pad.mapZone())Pad.setZone('list');
     if(!sideUp())inspect(tracked());
     toast(sent?.label||'请先确认前往方式。',2500);
     return;
   }
   show('toast',false);exitGame(true);
 }
 function note(d=focusItem()){
   if(!d)return;
   detail=d;visit('note');
 }
 function filterMap(mode){
   mapPin=null;resetFilters();clearSearch();searchFrom='';
   if(mode==='show-all')filter.source='all';
   else if(mode==='show-gather')filter.source='gather';
   else if(mode==='show-grace'){filter.states='any';filter.kinds=['赐福']}
   else if(mode==='show-gear')filter.kinds=[...new Set(allCounted.map(i=>N[i].kind))].filter(s=>!['赐福','主线支线','头目','地点','入口'].includes(s));
   const i=history.findLastIndex(e=>e.page==='map');
   if(i>=0){restoreView(history[i]);history.length=i}
   reset();page='map';tab='map';current=0;fit=false;redraw();
   if(Pad.enabled())Pad.setZone('map');
 }
 function act(r){
   if(!r)return;
   const k=r.cmd;
   if(r.choices)return adjust(r);
   if(k.startsWith('mode-')){
     prefs.mode=k.slice(5);savePrefs();top();if(tracked()>=0)toast('已切换旅程。保留当前引导。');return;
   }
   if(k.startsWith('show-'))return filterMap(k);
   switch(k){
    case 'npc':case 'pickup':case 'lookup':return start(r.dest);
    case 'near':{
      if(!signal.ready||sample.source!=='live')return toast('等待离线角色载入');
      const old=prefs.tracking;if(trackNext('near')){rememberRoute(old);redraw();launched()}break;
    }
    case 'person':if(r.dest)return start(r.dest);return library(()=>showNpc(r.person));
    case 'volume':book=r.volume;return visit('episodes');
    case 'film':episode=r.episode;return visit('film');
    case 'film-clip':case 'film-list':
      if(!signal.ready||sample.source!=='live')return toast('等待离线角色载入');
      if(trackNext(k==='film-clip'?'clip':'chapter',episode)){redraw();launched()}
      return;
    case 'film-info':return library(()=>showVideo(episode));
    case 'npc-stage':return library(()=>showNpc(detail.key));
    case 'all':return library(()=>{resetFilters();tabTo('list')});
    case 'places':return listSpaces(siteScope);
    case 'catalog':return library(()=>navigateAction('items',''));
    case 'achieve':return navigateAction('trophies','');
    case 'favorites':case 'skips':return library(()=>navigateAction('marked',k==='favorites'?'star':'skip'));
    case 'legendary':return library(()=>navigateAction(k,''));
    case 'smith':case 'bells':return navigateAction(k,'');
    case 'stats':return library(()=>tabTo('stats'));
    case 'stages':return library(()=>{routePage=prefs.mode;tabTo('route',false)});
    
    case 'all-results':return library(()=>{tab='map';redraw()});
    case 'bookmark':{const d=menuFrom||now();if(d)navigateAction('star',String(d.id));return}
    case 'scope':return Pad.scope();
    case 'omit':return omitDialog();
    case 'ground':return navigateAction('relief','');
    case 'help':return controlsHelp();
    
    case 'detour':return resume();
    case 'drop-detour':prefs.detour=null;savePrefs();top();return;
    case 'planned':return top();
    case 'abort-mark':return goBack();
    case 'commit-mark':{
      if(!canConfirm(detail)||!signal.ready||sample.source!=='live')return top();
      const id=detail.id,track=prefs.tracking;
      if(track.kind==='npc')markStep(track.key,track.step,'yes');else mark(id,'yes');
      top();toast('已记在攻略里，可在「标记记录」撤回。');return;
    }
    case 'why-warn':if(nextPlan())riskDialog(nextPlan().index+'|here');return;
    case 'why-side':return top('side');
    case 'undo':restoreUndo();top();return;
    case 'skip':skipTracked();top();return;
    case 'stop':clearTarget(false);top();return;
    case 'home':return top();
    case 'current':return note(now());
    case 'warnings':if(paused()&&detail?.id===tracked())riskDialog(String(tracked()));return;
    case 'check':return checkpoint();
    case 'continue':{
      if(!paused()||!matchesStep(detail))return top();
      if(!signal.ready||sample.source!=='live')return toast('等待离线角色载入');
      const before=tracked();resumeRoute(before);if(tracked()===before&&!paused())launched();return;
    }
    case 'path':return openCached(detail.id);
    case 'guide-note':return start(detail);
    case 'swap':return visit('alternate');
    case 'other-field':
      if(!eligibleField(r.origin,r.dest.id)){redraw();toast('采集点状态有变化，请重新选择。');return}
      return start(r.dest);
    case 'field-book':return library(()=>navigateAction('item-open',r.itemId));
    case 'more-detail':return inspect(detail.id);
    case 'next-set':step=(step+1)%Math.ceil((page==='cluster'?clusterIds:resultIds).length/5);current=0;redraw();focus(0);return;
    case 'search':return search();
    case 'filter-advanced':goBack();if(Pad.mapZone())Pad.setZone('list');panelFocus('filters');redraw();prompts();return;
    default:return visit(k);
   }
 }
 function controlsHelp(){
   const list=[['lb/rb','切换目标、支线、收集'],['a','开始引导，松开按键后回到游戏'],['x','查看详情，长按 0.7 秒跳过当前引导'],['y','打开或收起地图'],['lt/rt','缩放地图'],['dpad','选目标，地图上吸附到相邻标记'],['r3','拼音首字母搜索，地图中回到全图'],['menu','更多操作，停止引导或撤回跳过'],['view','返回游戏']];
   modal('手柄操作','<p class="mb">在安全处打开面板。游戏仍会运行，唤出按键也可能触发游戏操作。</p>'+list.map(([key,text])=>'<div class="tableline">'+Pad.badge(key)+'<span>'+esc(text)+'</span></div>').join(''));
 }
 function search(){
   if(Pad.enabled())Pad.search();
   else{
     visit('results');document.body.classList.add('gp-typing');
     $('query').focus();
   }
 }
 function press(code){
   if(waiting)return true;
   if(modalUp())return filmAction(code);
   if(code==='menu'){menu();return true}
   if(code==='back'){goBack();return true}
   if(sideUp()){
    if(code==='x'&&fieldSite(selected)&&fieldItem(selected)?.field?.length>1){detail=target(selected);visit('alternate');return true}
    if(code==='y'){hideSide();mapMode();return true}
    return false;
   }
   if(code==='y'){mapMode();return true}
   if(page==='map'){
     if(code==='x'){visit('filters');return true}
     if(code==='r3'){atlas.fit();return true}
     if(code==='l3'){const p=model.pos||model.pin(tracked());if(p)atlas.focus(p,Math.max(4,atlas.zoom));return true}
     if(code==='lb'||code==='rb'){changeLayer((atlas.layer+(code==='rb'?1:3))%4);return true}
     return false;
   }
   if(code==='r3'){search();return true}
   if(page==='library'){
      if(code==='lb'||code==='rb'){top(code==='lb'?'loot':'side');return true}
      return false;
   }
   if(code==='lb'||code==='rb'){
     const keys=Object.keys(names),s=code==='rb'?1:-1,at=Math.max(0,keys.indexOf(page));
     if(isTop())top(keys[(at+s+3)%3]);
     else if(['results','cluster','people','episodes'].includes(page)){
       const count=['people','episodes'].includes(page)?spreads:Math.ceil((page==='results'?resultIds:clusterIds).length/5);if(count>1){step=(step+s+count)%count;current=0;redraw();focus(0)}
     }
     return true;
   }
   if(rows[current]?.choices&&(code==='left'||code==='right')){adjust(rows[current],code==='left'?-1:1);return true}
   if(code==='accept'){
      if(page==='goal'){hero?start(hero):top('loot')}
      else act(rows[current]);
      return true;
   }
   if(code==='x'){
     if(page==='episodes')act(rows[current]);else if(page==='goal'||hoveringRow())note();
     return true;
   }
   if(['up','down','left','right','pageUp','pageDown'].includes(code)){
     if(page==='goal')return true;
     if(rows.length){
       const delta=(['down','right','pageDown'].includes(code)?1:-1)*(code.startsWith('page')?4:1);
       focus(Math.min(rows.length-1,Math.max(0,current+delta)));
     }
     return true;
   }
   return false;
 }
 function changeLayer(i){
   if(i<0||i>=4)return;
   atlas.setLayer(i);atlas.relief.anchor=-1;atlas.request();
   if(Pad.enabled())Pad.setZone('map');
   prompts();
 }
 function action(a,k){
   if(a!=='gp'){
     if(a==='item-field-other'&&fieldSite(+k)){detail=target(+k);visit('alternate');return true}
     if(['stand-focus','via-focus','ground-view','preview-map'].includes(a)){
       closeView(a,a==='via-focus'?tracked():k===''?-1:+k);return true;
     }
     if(a==='pad-config'||a==='settings'){hideModal();visit(a==='pad-config'?'controller':'settings');return true}
     if(a==='pad-quick'){Pad.quick(k);return true}
     if(a==='home'){top();return true}
     if(a==='close-side'&&sideUp()){goBack();return true}
     if(a==='follow'&&N[+k]){start(target(+k));return true}
     if(a==='pin'&&N[+k]&&clickFollows()){start(target(+k));return true}
     if(['item-suggest','item-field-go','item-next','spring-go','spring-first','track-step','follow-plan','follow-near','follow-list','follow-chapter','follow-clip','passage-start','via-start','chamber-start','resume-route','risk-npc'].includes(a)){
       const old=prefs.tracking,prior=paused();
       queueMicrotask(()=>{
          if((old!==prefs.tracking||prior&&!paused())&&tracked()>=0){
            if(['track-step','follow-near','follow-list','item-suggest','item-field-go','item-next'].includes(a))rememberRoute(old);
            launched();
          }
        });
     }
     if(['nav','list','npc','video','items','item-kind','item-open','item-search','legendary','site','site-part','journey','current-space','marked'].includes(a)&&page!=='library'){
       pushFrame();page='library';setStage();
     }
     return false;
   }
   if(waiting)return true;
   if(k.startsWith('tab-'))top(k.slice(4));
   else if(k.startsWith('layer-'))changeLayer(+k.slice(6));
   else if(k.startsWith('key-')){
     const key=k.slice(4);
     if(filmAction(key==='a'?'accept':key==='b'?'back':key))return true;
     if(key==='b')goBack();
     else if(key==='menu')menu();
     else if(key==='y'&&!modalUp())mapMode();
     else if(key==='r3')search();
     else if(key==='lt/rt')atlas.scale(1.45);
     else if(key==='lb/rb')press('rb');
     else if(key==='a'&&!Pad.enabled()&&rows.length&&!sideUp()&&!modalUp())act(rows[current]);
     else Pad.dispatch(({a:'accept'})[key]||key);
   }
   else if(k.startsWith('row-'))act(rows[+k.slice(4)]);
   else if(k==='go')hero?start(hero):top('loot');
   else if(k==='note')note();
   return true;
 }
 function mapEvent(kind,arg){
    if(!opened)return false;
    if(kind==='layer'){setStage();return true}
    if(kind==='pin'){
     const pick=point(),d=pick?.id===arg?pick:target(arg);
     if(page!=='map')note(point()||d);
     else if(clickFollows())start(d);
     else note(d);
     return true;
    }
    if(kind==='group'){
       clusterIds=[...new Set(arg)].filter(i=>N[i]).map(i=>[i,model.proximity(i,-1)]).sort((u,v)=>u[1]-v[1]||u[0]-v[0]).map(([i])=>i);
       if(clusterIds.length)visit('cluster');return true;
    }
    if(kind==='zoomGroup')return true;
    if(kind==='clear'&&!sideUp())return true;
    if(kind==='hover'&&page!=='map')return true;
    return false;
 }
 function mount(){
   game=true;opened=true;
   // These gathering locations have no verified footpath, even for individual selections.
   for(const i of pointGroups.untraced)if(!N[i].trap)N[i].markerOnly=true;
   document.body.insertAdjacentHTML('beforeend','<nav id="journeyTabs" aria-label="切换栏目"></nav><nav id="journeyFoot" aria-label="常用操作"></nav>');
   document.addEventListener('focusin',e=>{
     if(!painting&&e.target?.classList?.contains('gp-row')&&+e.target.dataset.slot!==current)focus(+e.target.dataset.slot,false);
   });
   document.addEventListener('pointermove',e=>{
     if(Pad.enabled())return;
     const r=e.target.closest?.('.gp-row');if(r&&+r.dataset.slot!==current&&(e.movementX||e.movementY))focus(+r.dataset.slot,false);
   },{passive:true});
   document.addEventListener('keydown',e=>{
    if(e.isComposing||e.metaKey||e.altKey)return;
    if(e.ctrlKey&&e.key.toLowerCase()!=='k')return;
    if(Pad.enabled()){Pad.suspend();prompts()}
    if(e.ctrlKey){e.preventDefault();e.stopImmediatePropagation();if(!modalUp())search();return}
    if(e.key==='Escape'){
       e.preventDefault();e.stopImmediatePropagation();goBack();return;
    }
    if(theater()){
       const key=({Enter:'accept',' ':'accept',x:'x',y:'y',Tab:'menu',ArrowLeft:'left',ArrowRight:'right'})[e.key.length===1?e.key.toLowerCase():e.key];
       if(key&&filmAction(key)){e.preventDefault();e.stopImmediatePropagation()}
       return;
    }
    if(modalUp()||sideUp())return;
    const typing=e.target===$('query');
    if(typing&&e.key!=='Enter'&&e.key!=='ArrowDown')return;
    if(typing){
      e.preventDefault();e.stopImmediatePropagation();$('query').blur();document.body.classList.remove('gp-typing');focus(0);
      if(e.key==='Enter'&&page==='results'&&resultIds.length)note(rows[0]?.dest);
      return;
    }
    const code=({Enter:'accept',ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',Tab:'menu',q:'lb',e:'rb',x:'x',y:'y','/':'r3'})[e.key.length===1?e.key.toLowerCase():e.key];
    if(!code||page==='map'&&code==='accept')return;
    if(press(code)){e.preventDefault();e.stopImmediatePropagation()}
   },true);
   new MutationObserver(()=>prompts()).observe($('scrim'),{attributes:true,attributeFilter:['hidden']});
   for(const type of ['pointerup','keyup'])document.addEventListener(type,()=>{if(!Pad.enabled())setTimeout(prompts,0)},{passive:true});
   window.addEventListener('resize',()=>{map.anchor='';if(atlas.m)requestAnimationFrame(()=>paintMap())});
   Pad.report();
 }
 function status(){
   if(!opened)return false;
   if(document.hidden)return true;
   if(page==='library'||sideUp())return false;
   if(page==='goal'&&hero?.active)redraw();
   return true;
 }
 function stay(message){waiting=false;linkKey='';top();toast(message||'请重新确认目标。',2600)}
 return {mount,render,drawMap,mapEvent,onOpen,action,press,preferred,menu,prompts,arrival,canHold,rememberItinerary,passedMilestone,viewOnly,cinema,theater,filmUpdate,signal:status,stay};
}
gamePanel=createGamePanel();
