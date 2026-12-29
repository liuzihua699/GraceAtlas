// Standalone guide. Keep one recommendation visible while the full atlas,
// collections and detailed walkthroughs remain one deliberate choice away.
function createDesk(){
 const tabs=['map','side','loot','explore','more'],labels=['目标','支线','收集','地图','更多'];
 const panels=['detail','group','filters'];
 const openPane=()=>panels.some(id=>!$(id).hidden);
 const simple=()=>!term&&atlas.preview==null&&['map','side','loot','more'].includes(tab);
 const section=()=>tabs.includes(tab)?tab:tab==='npc'?'side':['items','list'].includes(tab)?'loot':tab==='route'?'map':'more';
 let pin=-1,anchor='',quiet=false,lastView='',lastExploration=null,wasExploring=false,wasQuiet=false;
 let lastSize='',aim=null,priorCamera=null,padReturn=null;
 const chosen=(action,label,k,cls='')=>button(action,esc(label)+icon('right',15),cls||'desk-link',k);
 const cells=(rows)=>'<div class="desk-cells">'+rows.join('')+'</div>';
 function option(a,g,title,key='',active=false){
  return button(a,icon(g,19)+'<span>'+esc(title)+'</span>'+icon(active?'check':'right',16),'desk-option'+(active?' current':''),key);
 }
 function mount(){
  document.body.classList.add('desk');
  const bar=document.querySelector('.searchbar');
  document.querySelector('.utilities').prepend(bar);
  $('query').placeholder='搜索地点、人物或物品';
  document.querySelector('.brand').title='回到当前目标';
  const controls=document.createElement('div');controls.id='mapShortcuts';
  controls.innerHTML=ib('desk-center','focus','回到目标')+ib('desk-zoom','plus','放大地图','in')+ib('desk-zoom','minus','缩小地图','out');
  document.querySelector('.field').append(controls);
  atlas.focusPins=focusPins;
  atlas.zoomPin=()=>selected>=0?model.pin(selected):quiet?aim:tracked()>=0?model.pin(tracked()):null;
  atlas.groupSize=base=>{
   const {w,h,zoom:z}=atlas;
   if(atlas.relief.original&&atlas.atLimit())return 30;
   const span=Math.min(w/8.5,h/5,235);
   return Math.max(base,span/(z<5?1:z<11?1.56:z<24?2.45:4));
  };
  // A layout change may make the current marker unreachable under the mobile panel.
  // ResizeObserver also fires on the first grid layout; never re-center on a wheel frame.
  const sizeObserver=new ResizeObserver(()=>{
    const size=atlas.w+'x'+atlas.h;
    if(size===lastSize)return;
    lastSize=size;
    if(quiet&&!openPane())center(true);
  });
  sizeObserver.observe($('atlas'));
  window.addEventListener('pagehide',e=>{if(!e.persisted)sizeObserver.disconnect()});
 }
 function reset(){
  anchor='';pin=-1;lastExploration=null;wasExploring=false;priorCamera=padReturn=null;
  clearTimeout(toastTimer);show('toast',false);
  tab='map';filterSub='';stepView=-1;
  if(touchLayout())toggleRail(true);
 }
 function header(){
  const active=atlas.preview!=null?'explore':section(),read=sample.slot>=0;
  fill('tabs',tabs.map((key,j)=>button('nav',labels[j],active===key&&!term?'active':'',key,'',
    active===key&&!term?'aria-current="page"':'')).join(''));
  fill('sourceButton',icon(read?'npc':'save',17)+'<span class="truncate">'+esc(read?sample.name:'读取存档')+'</span>');
  $('sourceButton').title=read?sample.name+' · '+sample.level+' 级 · 第 '+(sample.cycle+1)+' 周目'+(fileInfo.watch?' · 自动重读':' · 存档快照'):'选择 ER0000.sl2 或直接拖入存档';
  $('sourceButton').classList.toggle('connected',read);
  $('sourceButton').setAttribute('aria-label',read?'存档与角色，'+$('sourceButton').title:'读取存档');
 }
 function bottom(){
  if(!quiet)return false;
  for(const name of ['guidebar','location'])show(name,false);
  fill('railFooter','');return true;
 }
 function titleFor(n){
  // Some chapter names put a condition or reward after the divider.
  if(n.id==='birth.scion-introduction')return '初战接肢贵族';
  if(n.kind==='首领'&&n.name.includes('｜黄金种子'))return n.name.split('｜')[0];
  return shortPlace(n);
 }
 // Progress read from disk can jump a whole chapter. Skip an obsolete
 // direction without adding any skipped or completed items to the save model.
 function rememberItinerary(t,i){
  const job=nextPlan();
  if(job?.index===i&&!job.decision)t.itinerary={mode:prefs.mode,tag:job.tag,stage:job.stage};
 }
 function passedMilestone(t,i){
  const before=t.itinerary;
  if(!before||before.mode!==prefs.mode||sample.source!=='file'||!prefs.auto||t.checkpoint||t.revisit)return false;
  const stage=J.stages[before.tag]?.[before.stage],job=nextPlan();
  if(!stage||job?.index===i)return false;
  const original=stage.path.map(ref),rank=original.indexOf(i);
  const lift=[ref(76209),ref(76301)];
  const fork=before.tag==='main'&&before.stage===5;
  if(rank<0&&!(fork&&lift.includes(i)))return false;
  if(!job)return before.tag==='main'?planResult.phase>=J.stages.main.length:
   before.tag==='dlc'&&planResult.shadowPhase>=J.stages.dlc.length;
  if(before.tag!==job.tag)return before.mode==='beginner'&&before.tag==='main'&&before.stage===0&&job.tag==='beginner';
  if(before.stage!==job.stage)return job.stage>before.stage;
  if(fork&&job.ids[0]===lift[0]&&!lift.includes(i))return true;
  return rank>=0&&original.indexOf(job.index)>rank;
 }
 function cue(job,id,tracking){
  if(!tracking)return job?.label||'';
  const t=prefs.tracking,rs=activeStep();
  if(rs)return index.routeById.get(t.key)?.name||rs.title;
  if(t.revisit)return '重访';
  if(t.kind==='journey'&&job?.index===id)return job.label;
  return ({single:'单个目标',near:'附近收集',list:'收集清单',clip:'视频路线',chapter:'章节收集',passage:'开启通路'})[t.kind]||'路线引导';
 }
 function directions(job,n,id,tracking){
  const via=tracking&&approachNow(),step=tracking&&activeStep(),guide=tracking&&onPath(id)?.cue;
  const raw=paused()?checkpointText():!tracking&&job?.decision?job.note:
    via?(via.body||via.hint||'先到这里，再前往'+shortPlace(n)+'。'):step?step.body:pickupDirections(id,n.body);
  const text=String(raw||'打开详情查看出发点和到达条件。').trim();
  // Prefer a complete instruction. The full text is one click away.
  const sentence=text.match(/^.{12,54}?[。！？]/u)?.[0];
  const copy=paused()?text:sentence&&text.length>54?sentence:
    text.length<=84?text:text.slice(0,81).replace(/[，。；、 ]+$/,'')+'…';
  let content='<p class="desk-copy">'+esc(copy)+'</p>';
  const warning=tracking&&paused()?'':step?.caution||n.limit||(!tracking&&job?.warning&&
   (job.ids.indexOf(id)>=job.ids.length-2||['beginner','dlc'].includes(job.tag))?job.warning:'');
  const alert=model.risksAt(id,true)[0];
  if(alert&&!paused())content+=button('risk-list',icon('alert',17)+esc(alert.short)+icon('right',14),'desk-risk',id);
  else if(warning&&warning!==text)content+='<p class="desk-caution">'+esc(warning)+'</p>';
  if(guide)content+='<p class="desk-origin">'+esc(guide.now+(guide.remaining>.5?' · 余 '+AtlasWalk.meters(guide.remaining):''))+'</p>';
  else if(tracking&&atlas.path?.record){
    const path=atlas.path,origin=path.origin||shortPlace(N[path.start]);
    const how=path.gap?'估算至附近':path.walkOnly||path.actionEstimate||path.branch!=null?'步行估算':'参考路线';
    content+=button('path-fit',icon('route',17)+esc(how+' · 从'+origin+'出发')+icon('focus',15),'desk-origin');
  }
  return content;
 }
 function actions(job,id,tracking){
  const via=tracking&&approachNow(),decision=!tracking&&job?.decision;
  const main=(a,g,t,k='')=>button(a,icon(g,18)+t,'primary desk-cta',k);
  let bar='';
  if(decision)bar+=main('endings','book','查看结局条件');
  else if(!tracking)bar+=main('follow-plan','arrow','开始引导',id);
  else if(paused())bar+=main('tracked','alert','核对支线');
  else if(via)bar+=main('via-end','next','已到达，继续');
  else if(prefs.tracking.revisit)bar+=main('cancel','check','结束重访');
  else if(activeStep()||!model.observed[id])bar+=main('desk-done','check','已完成',id);
  else bar+=main('tracked','pin','查看位置');
  if(tracking&&!paused()&&!via&&!prefs.tracking.revisit)bar+=button('skip-track','跳过','desk-link');
  if(!decision&&!paused())bar+=chosen('inspect','详情',id);
  return '<div class="desk-actions">'+bar+'</div>';
 }
 function foot(job,id,tracking){
  if(prefs.detour)return button('return-route',icon('back',16)+(prefs.detour.prepGate?'返回入口准备':'返回原路线'),'desk-link');
  const revert=undo?button('undo',icon('reload',15)+'撤回上一步','desk-link'):'';
  const walk=tracking&&atlas.path?.record&&atlas.path.reference===id?button('desk-walk',icon('play',17)+'三维预览','desk-link',id):'';
  if(revert||walk)return revert+walk;
  if(sample.slot<0&&!tracking)return button('connect',icon('save',17)+'拖入存档，按你的进度推荐'+icon('right',13),'desk-hint');
  if(!tracking&&job)return button('basis',icon('flag',16)+(positionNotice()?'推荐依据 · 无精确位置':'为什么推荐这里？'),'desk-hint',id);
  return '';
 }
 function goal(job){
  const tracking=tracked()>=0,id=tracking?tracked():job?.index,n=N[id];
  const line=tracking?button('cancel',icon('close',15)+(paused()?'取消引导':'停止引导'),'desk-link stop'):
   button('desk-mode',esc(modes[prefs.mode])+icon('down',15),'desk-link route-select');
  const segment=cue(job,id,tracking);
  let html='<article class="desk-page desk-goal"><div class="desk-eyebrow">'+line+
    (segment?'<i aria-hidden="true"></i><span>'+esc(segment)+'</span>':'')+'</div>';
  if(!n)return html+'<h1>这条路线已走完</h1><p class="desk-copy">换一条路线，或看看还有哪些支线和物品。</p>'+
   '<div class="desk-actions">'+button('desk-mode','切换路线','primary desk-cta')+chosen('nav','查看收集','loot')+'</div>'+
   (undo?button('undo',icon('reload',15)+'撤回上一步','desk-link'):'')+'</article>';
  const via=tracking&&approachNow(),step=tracking&&activeStep();
  const title=via?'先到'+via.name:step?step.title:!tracking&&job?.decision?'选择本周目的结局':titleFor(n);
  const range=model.range(id),area=via?via.kind:step?.where?.[0]||n.area;
  let place=area||layers[model.pin(id)[0]][0];
  if(step&&['near','grace'].includes(step.basis))place+=' · 附近地标';
  else if(!via&&model.pos&&Number.isFinite(range))place+=' · '+(model.precise?'直线 ':'距休息赐福 ')+distanceText(range);
  html+='<h1 class="'+(title.length>12?'long':title.length>7?'middle':'')+'">'+esc(title)+'</h1>'+
   button('desk-center',icon('pin',17)+esc(place),'desk-place',id,'在地图上定位 '+place)+directions(job,n,id,tracking)+
   actions(job,id,tracking)+'</article>';
  const note=foot(job,id,tracking);
  return html+(note?'<div class="desk-note">'+note+'</div>':'');
 }
 function shortlist(title,rows,links,kicker=''){
  return '<section class="desk-page desk-directory">'+(kicker?'<div class="desk-eyebrow">'+esc(kicker)+'</div>':'')+
   '<h1>'+esc(title)+'</h1>'+cells(rows)+(links?'<div class="desk-links">'+links+'</div>':'')+'</section>';
 }
 function side(job){
  const choices=model.sideRanks(job?.side).filter(rs=>rs.next&&!rs.ended&&!rs.stop&&
    (!['old_capital','stormveil','shadow','melina'].includes(rs.r.id)||rs.stage<2)).slice(0,4);
  return {ids:[],pin:choices[0]?.next.pin??-1,html:()=>shortlist('顺路支线',choices.length?choices.map(s=>npcRow(s,true)):
    ['<p>暂时没有可推进的支线，可以从人物目录查看前置条件。</p>'],
    chosen('nav','全部人物','npc')+button('choices','分支选择','desk-link'))};
 }
 // A grace, boss or door can unlock loot but isn't itself a pickup.
 const errands=new Set(['story_and_quests','optional_graces','optional_bosses','mechanism','trade']);
 const collectible=i=>!errands.has(N[i].cat);
 function loot(job){
  const choices=seqCandidates('near').filter(i=>!prefs.omit.includes(N[i].cat));
  const ids=choices.filter(i=>model.canQueue(i)&&!model.missing(i).length).slice(0,4);
  const later=ids.length?[]:choices.filter(i=>!model.passed(i)&&model.missing(i).length).slice(0,3);
  const place=model.nearArea||N[tracked()]?.area||N[job?.index]?.area||'';
  const rows=ids.length?ids.map(i=>row(i,'inspect','',titleFor(N[i]))):later.length?
   later.map(i=>row(i,'inspect','',titleFor(N[i]),'需先完成前置步骤')):['<p>附近暂无可直接拾取的物品。可以按地点或物品查找。</p>'];
  return {ids:[],pin:ids[0]??later[0]??-1,html:()=>shortlist(later.length?'稍后收集':'附近收集',rows,
    (ids.length?button('follow-near',icon('arrow',16)+'连续收集','desk-link'):'')+
    chosen('list','全部地点','')+chosen('items','物品图鉴',''),place)};
 }
 function more(){
  return shortlist('更多',[
   option('nav','route','路线总览','route'),option('nav','stats','进度与成就','stats'),
   option('nav','play','视频攻略','video'),option('connect','save','存档与角色'),
   option('settings','gear','导航设置'),option('help','help','使用说明')
  ],'');
 }
 function modesDialog(){
  modal('切换路线',cells(Object.entries(modes).map(([key,title])=>
   option('desk-switch',({main:'grace',beginner:'book',region:'map',dlc:'tree'})[key],title,key,key===prefs.mode)))+
   '<div class="desk-links">'+(nextPlan()?chosen('basis','推荐依据',''):'')+chosen('nav','查看完整路线','route')+'</div>');
 }
 function saves(){
  const has=slots.length>0;
  const pick=button('choose-save',icon('save',18)+(has?'更换存档':'选择 PC 存档'),has?'desk-link':'primary desk-cta');
  const refresh=fileInfo.watch?button('refresh',icon('reload',16)+'重读','desk-link'):'';
  let html='<div class="desk-save">';
  if(has){
    html+='<div class="between"><small class="truncate">'+esc(fileInfo.watch?'自动重读':'本次读取')+' · '+
      esc(new Date(fileInfo.changed).toLocaleString('zh-CN'))+'</small>'+refresh+'</div>';
    html+=cells(slots.map((s,i)=>button('pick-slot','<span class="column"><strong>'+esc(s.name)+
     '</strong><small>'+s.level+' 级 · 第 '+(s.cycle+1)+' 周目 · '+duration(s.playTime)+(A.project(data,s.map,s.xyz)?'':index.grace.get(data.rests?.[s.rested])?' · 休息赐福':' · 暂无坐标')+'</small></span>'+
     icon(sample.slot===s.slot?'check':'right',17),'slot'+(sample.slot===s.slot?' on':''),i)));
    if(positionNotice())html+='<p class="mini mt">'+esc(positionNotice())+'</p>';
    html+='<div class="desk-links">'+pick+button('manual','手动探索','desk-link')+'</div>';
  }else{
    html+='<p>把 <b>ER0000.sl2</b> 拖到页面上，或在这里选择文件。</p>'+
     '<div class="desk-links">'+pick+'</div>';
  }
  if(issues.length)html+=tipBox(issues.join('。'),true,'部分角色未读取');
  if(native&&!fileInfo.auto)html+=button('default-save','自动选择最新的标准存档','desk-link mt');
  const location='<p>在文件窗口的地址栏粘贴下方路径，打开数字文件夹，选择 <b>ER0000.sl2</b>。</p>'+
    '<div class="save-path"><code id="saveLocation">'+esc(saveFolder)+'</code>'+button('copy-folder','复制路径','soft')+'</div>'+
    '<p class="mini">也可选择 .co2 或 .bak 文件。备份只反映备份时的进度。</p>';
  html+=has?'<details><summary>存档在哪里？</summary>'+location+'</details>':location;
  if(!native){
    html+='<p class="mini mt">要自动跟踪原存档，打开同目录的「局外攻略-赐福行旅.bat」。不会启动游戏。</p>';
    if(window.showOpenFilePicker)html+='<details><summary>其他目录的自动重读</summary><p class="mini mt8">仅适用于普通文件夹。系统目录请用上面的单次读取，或直接拖入。</p>'+
     button('watch-save','授权自动重读','soft mt8')+'</details>';
  }
  modal(has?'选择角色':'读取存档',html+'<p class="mini mt">仅读取本机文件，不写入游戏存档。</p></div>');
 }
 function help(){
  modal('使用说明','<div class="desk-help">'+
   '<p><b>目标</b>　拖入存档或点右上角读取。选择角色后，首页会按进度推荐下一站。没有存档也能手动记录。</p>'+
   '<p><b>跟随路线</b>　点「开始引导」标记目的地。完成或跳过后，行旅会按设置推荐下一站。需要先核对分支时会暂停。</p>'+
   '<p><b>地图</b>　金色星标指向目标，青色圆点标出存档位置或上次休息的赐福。拖动平移，滚轮缩放，按 / 搜索，按 Esc 返回。</p>'+
   '<p><b>三维预览</b>　参考线从标出的起点出发。局外页面显示上次保存的进度，不能实时跟随角色。</p>'+
   '<div class="desk-links">'+chosen('example','预览一条路线',7)+chosen('pad-config','手柄设置','')+'</div></div>');
 }
 // Browsing has its own camera. A profile switch or an intentional target
 // change may move the destination view; opening a menu must not lose a zoom.
 function page(job){
  const exploring=tab==='explore'&&!term&&atlas.preview==null;
  if(!exploring&&wasExploring&&!term&&atlas.preview==null)lastExploration=[atlas.layer,atlas.x,atlas.y,atlas.zoom];
  quiet=simple();
  const view=term?'search':atlas.preview!=null?'preview':tab;
  const pane=openPane(),newPage=lastView!==view;
  document.body.dataset.view=view;
  document.body.classList.toggle('quiet',quiet);
  document.body.classList.toggle('pane-open',pane);
  if(newPage)$('railBody').scrollTop=0;
  if(quiet&&!pane&&touchLayout()&&newPage)toggleRail(true);
  if(quiet!==wasQuiet||newPage||pane)anchor='';
  if(!quiet)priorCamera=null;
  lastView=view;wasQuiet=quiet;
  // The expanded map fills the old sidebar immediately. Navigation and
  // wheel events can arrive before the next ResizeObserver delivery.
  if(exploring!==wasExploring)atlas.measure();
  if(exploring&&!wasExploring&&!pane&&lastExploration){
    const [layer,x,y,z]=lastExploration;
    atlas.setLayer(layer);atlas.x=x;atlas.y=y;atlas.zoom=z;atlas.clamp();
  }
  wasExploring=exploring;
  if(!quiet){
    pin=-1;aim=null;
    if(exploring)return {html:()=>'<div class="desk-map-caption">'+
      button('map-key',icon('map',17)+'地图图例','desk-link')+button('list',icon('list',17)+'地点清单','desk-link')+'</div>'};
    if(atlas.preview!=null&&!term)return {ids:[],html:()=>''};
    return null;
  }
  const id=tracked()>=0?tracked():job?.index??-1;
  const result=tab==='side'?side(job):tab==='loot'?loot(job):
    {ids:[],pin:id,html:tab==='more'?more:()=>goal(job)};
  pin=result.pin;
  if(pane&&selected>=0)result.pin=-1;
  if(!$('filters').hidden)result.ids=listForMap();
  return result;
 }
 // Opening a detail card offsets its marker to make space for the card.
 // Return to the previous framing only if the destination has not advanced.
 function rememberView(){
  if(!quiet||openPane()||!anchor)return;
  const {x,y,zoom,layer,w,h}=atlas;
  priorCamera={view:tab,key:anchor,x,y,zoom,layer,w,h};
 }
 function center(force=false){
  if(!quiet||openPane())return;
  aim=(pin===tracked()&&pin>=0&&approachNow()?.p)||model.pin(pin)||model.pos;
  if(!aim)return;
  const key=pin+'|'+aim.join(',')+'|'+(pin===tracked()&&tracked()>=0);
  const saved=priorCamera;
  priorCamera=null;
  if(!force&&key===anchor)return;
  anchor=key;
  const m=atlas,layer=aim[0],me=model.pos;
  m.setLayer(layer);m.relief.anchor=pin;
  if(!force&&saved&&saved.key===key&&saved.view===tab&&saved.layer===layer&&saved.w===m.w&&saved.h===m.h){
    m.x=saved.x;m.y=saved.y;m.zoom=saved.zoom;m.clamp();m.request();return;
  }
  if(pin>=0&&pin===tracked()&&m.path?.layer===layer&&m.path.reference===pin){
    if(!m.fitRemainder(null))m.fitRoute();
    return;
  }
  let [x,y]=m.uv(aim),zoom=layer===3?1.2:layer===1?2.8:3.8;
  if(me&&layer===me[0]){
    const [u,v]=m.uv(me);
    const fit=Math.min(m.w*.54/(Math.abs(u-x)+.001),m.h*.64/(Math.abs(v-y)+.001))/m.base;
    if(fit>=1.06){x=(u+x)/2;y=(v+y)/2;zoom=Math.min(fit,zoom)}
  }
  m.zoom=Math.min(m.relief.limit(),zoom);
  m.x=x-(touchLayout()?0:m.w*.045)/m.k;m.y=y;m.clamp();m.request();
 }
 // Keep only the destination and player marker in the guide. At
 // Roundtable Hold the separate indoor plan has its own floor labels.
 function focusPins(m,c){
  if(!quiet||openPane()||m.relief.active||m.path&&pin===tracked())return false;
  const screen=p=>p?.[0]===m.layer?m.screen(m.uv(p)):null;
  const here=screen(model.pos),there=pin>=0&&screen(aim);
  const near=here&&there&&Math.hypot(here[0]-there[0],here[1]-there[1])<36;
  if(there){
    const [x,y]=there;
    if(x>=-32&&y>=-32&&x<m.w+32&&y<m.h+32){
      const r=m.h<335?17:22;
      c.save();c.translate(x,y);
      const glow=c.createRadialGradient(0,0,r*.2,0,0,r*3.9);
      glow.addColorStop(0,'#ffec94ec');glow.addColorStop(.37,'#fdc85677');glow.addColorStop(1,'#eab25200');
      c.fillStyle=glow;c.fillRect(-4*r,-4*r,8*r,8*r);
      c.fillStyle='#302719e6';c.strokeStyle='#ffecb1';c.lineWidth=1.55;
      c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.fill();c.stroke();
      c.lineWidth=1;c.strokeStyle='#ffedb8eb';
      for(let i=0;i<4;i++){
       c.beginPath();c.arc(0,0,r+6,.13,Math.PI/2-.13);c.stroke();
       c.beginPath();c.moveTo(r+2,0);c.lineTo(r+13,0);c.stroke();c.rotate(Math.PI/2);
      }
      c.fillStyle='#ffe699';c.beginPath();c.moveTo(0,-r*.8);
      for(const [u,v] of [[.19,-.18],[.57,0],[.19,.18],[0,.8],[-.19,.18],[-.57,0],[-.19,-.18]])c.lineTo(r*u,r*v);
      c.closePath();c.fill();
      if(near){c.strokeStyle='#92f6db';c.lineWidth=1.8;c.beginPath();c.arc(0,0,r-4,0,2*Math.PI);c.stroke()}
      c.restore();m.hits.push({x,y,r:r+8,ids:[pin]});
    }
  }
  if(here&&!near){
    const [x,y]=here;c.save();c.translate(x,y);
    c.fillStyle='#133f35';c.strokeStyle='#fffbe8';c.lineWidth=1.65;
    c.beginPath();c.arc(0,0,9,0,Math.PI*2);c.fill();c.stroke();
    c.strokeStyle='#dcfff6';c.lineWidth=1;c.beginPath();c.arc(0,0,13,0,Math.PI*2);c.stroke();
    c.fillStyle='#8af2d1';c.beginPath();c.arc(0,0,4,0,Math.PI*2);c.fill();c.restore();
  }
  return true;
 }
 function mapEvent(what,arg){
  if(!quiet||openPane())return false;
  if(what==='clear'){show('hover',false);return true}
  if(what==='pin'&&arg===pin){inspect(arg);return true}
  return false;
 }
 function home(){
  hideModal();atlas.preview=null;anchor='';tabTo('map');
 }
 function action(a,k){
  const i=Number(k);
  switch(a){
   case 'home':home();return true;
   case 'nav':
    if(!tabs.includes(k))return false;
    hideModal();
    if(atlas.preview!=null){atlas.preview=null;atlas.path=null}
    if(k==='map')anchor='';
    if(k==='explore'&&tab!=='explore'&&!term&&!lastExploration&&tracked()<0&&atlas.zoom<=4)atlas.fit();
    tabTo(k);return true;
   case 'save':
    if(!slots.length&&!native){chooseSave();return true}
    return false;
   case 'desk-mode':modesDialog();return true;
   case 'desk-switch':
    if(Object.hasOwn(modes,k)){prefs.mode=k;savePrefs();home()}
    return true;
   case 'desk-center':center(true);return true;
   case 'desk-zoom':atlas.stepZoom(k==='in'?1.5:1/1.5);return true;
   case 'ground-view':
    if(!touchLayout()||selected<0||$('detail').hidden)return false;
    // A phone's full-height detail card would cover the enlarged map.
    // Keep the selected pin and switch to the unobstructed map.
    hideModal();show('detail',false);clearSearch();lastExploration=null;
    tab='explore';toggleRail(false);redraw();closerGround(true);return true;
   case 'desk-walk':{
    const p=atlas.path;
    if(i!==tracked()||p?.reference!==i||!p.record)return true;
    if(onPath(i))continueWalk(i);
    else{endStudy(true);examples.rows[exampleCount]=p.record;exampleMenu(exampleCount)}
    return true;
   }
   case 'follow-plan':{
    if(!quiet||tab!=='map'||tracked()>=0||game)return false;
    const job=nextPlan();
    if(!job||k!==''&&job.index!==i||job.decision){redraw();return true}
    const id=job.index;
    if(N[id].markerOnly||haltNeedsPassage(id))return false;
    assignTrack(id,'journey','',-1,undefined,false,true);
    hideSide();anchor='';redraw();return true;
   }
   case 'desk-done':{
    if(i!==tracked()||paused()||prefs.tracking?.revisit||approachNow())return true;
    if(activeStep())markStep(prefs.tracking.key,prefs.tracking.step,'yes');
    else mark(i,'yes');
    return true;
   }
   case 'follow-near':{
    if(!quiet||tab!=='loot')return false;
    const next=nextIn('near');
    if(next){assignTrack(next.index,'near','',-1,undefined,false,true);home()}
    else toast('附近没有可继续收集的目标。');
    return true;
   }
   case 'filters':
    if(quiet){tab='explore';hideSide();clearSearch();panelFocus('filters');redraw();return true}
    return false;
   case 'manual':goManual();center(true);return true;
   case 'close-side':
    if(quiet){hideSide();if(touchLayout())toggleRail(true);anchor='';redraw();return true}
    return false;
   case 'reset-search':
    if(touchLayout())toggleRail(true);
    hideSide();return false;
   default:return false;
  }
 }
 function onGoal(){
  return !game&&quiet&&tab==='map'&&!openPane()&&$('scrim').hidden&&pin>=0;
 }
 function canHold(){
  if(game)return true;
  if(paused()||!$('scrim').hidden)return false;
  return (onGoal()||selected===tracked()&&!$('detail').hidden)&&tracked()>=0;
 }
 function padRoot(){
  return (tab==='explore'||atlas?.preview!=null)&&!term&&!$('guidebar').hidden?$('guidebar'):$('railBody');
 }
 function padZone(open){
  if(game)return;
  if(open){
   if(!quiet)return;
   rememberView();
   padReturn={tab,camera:priorCamera};
   tab='explore';lastExploration=null;
   redraw();
  }else if(padReturn){
   const previous=padReturn;padReturn=null;
   if(tab==='explore'&&!term&&atlas.preview==null){priorCamera=previous.camera;tabTo(previous.tab)}
  }
 }
 function shortcuts(entries){
  const priority=['return-route','swap-site','undo','cancel','current-space','legendary','connect','pad-config','theme'];
  const all=new Map(entries.map(v=>[v[0],v]));
  all.set('connect',['connect','save','存档与角色']);
  const top=priority.slice(0,6).map(k=>all.get(k)).filter(Boolean).slice(0,2);
  return top.concat([all.get('connect'),all.get('pad-config'),all.get('theme'),['all-tools','sliders','所有工具']]).filter(Boolean);
 }
 function back(){
  if(tab==='npc'&&!npc){tabTo('side');return true}
  if(tab==='list'||tab==='items'&&!selItem){tabTo('loot');return true}
  if(tab==='stats'||tab==='video'&&chapter<0||tab==='route'){tabTo('more');return true}
  return false;
 }
 return {mount,reset,header,bottom,page,center,rememberView,mapEvent,action,back,saves,help,tabs,section,rememberItinerary,passedMilestone,padRoot,padZone,shortcuts,onGoal,canHold,collectible};
}
desk=createDesk();
