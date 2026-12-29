const navTabs={map:['map','行旅地图'],route:['route','旅程'],npc:['people','支线'],video:['play','视频'],stats:['stats','进度']};
function daylight(){return document.documentElement?.dataset?.theme==='dawn'}
function renderTheme(){
 const light=daylight(),el=$('themeBtn'),name=light?'深色':'浅色';
 fill('themeBtn',icon(light?'moon':'sun',18)+'<span>'+name+'</span>');
 el.title='切换至'+name+'主题';
 el.setAttribute('aria-label',el.title);
}
let paletteChange=0;
function selectTheme(next,remember=false){
 const choice=next==='night'||game?'night':'dawn';
 if(remember&&!game)put(stateKey+'theme',choice);
 const root=document.documentElement;
 if(root.dataset.theme!==choice){
    // Switch foreground and background together, including the first in-game frame.
    const version=++paletteChange;
    root.dataset.recolor='true';root.dataset.theme=choice;
    requestAnimationFrame(()=>requestAnimationFrame(()=>{if(version===paletteChange)delete root.dataset.recolor}));
 }
 renderTheme();
 if(atlas)atlas.request()
}
function renderHeader(){
 renderTheme();
 if(desk)return desk.header();
 fill('tabs',Object.entries(navTabs).map(([k,[g,t]])=>button('nav',icon(g,17)+t,tab===k||tab==='list'&&k==='map'||tab==='items'&&k==='stats'?'active':'',k)).join(''));
 const now=sample.slot>=0,status=game?(signal.ready?'离线角色已连接':'等待离线角色'):now?(fileInfo.watch?'自动重读':'本地快照'):'未读取存档';
 fill('connection','<i class="indicator '+(game?signal.ready?'ok':'warn':now?'ok':'')+'"></i><span class="truncate">'+esc(status)+'</span>');
 fill('sourceButton',icon(now?'npc':'save',17)+'<span class="truncate">'+esc(now?sample.name+' · '+sample.level+' 级':'读取存档')+'</span>');
 fill('aboutBtn',icon('help',19));
}
function renderBottom(){
 if(desk?.bottom())return;
 const i=tracked(),t=prefs.tracking,layer=atlas.layer;
 const previewOn=atlas.preview!=null;
 const held=prefs.detour;
 show('location',i<0&&!previewOn&&!held);show('guidebar',i>=0||previewOn||!!held);
 if(previewOn){
   const r=examples.rows[atlas.preview];
   fill('guidebar',icon('route',22)+'<span class="spread"><strong class="truncate">'+(r.legs?(r.hop+1)+' / '+r.legs.length:r.partial?'路段':r.dynamic||r.cached?'路线':'示例')+' · '+esc(r.doorName?'入口 · '+r.doorName:shortPlace(N[ref(r.to)]))+'</strong><small>'+(r.stand?'操作站位 · '+esc(r.stand.name):r.gap?'离标记约 '+r.gap.toFixed(1)+' 米':r.dynamic?'本机估算':r.conditional?'通路开启后':r.landmark?'从'+esc(r.originCaption)+'出发':r.transfer?'转场后步行':r.actionEstimate?'含动作估算':r.branch!=null?'蓝色末段为估算':r.walkOnly?'步行估算':r.cached?'赐福出发':'离线样本')+' · '+r.points.length+' 个三维节点</small></span>'+
    button('example','三维预览','link',atlas.preview)+ib('end-example','close','关闭示例'));
 }else if(i>=0){
   const via=approachNow(),name=via?'先到'+via.kind+' · '+via.name:activeStep(t)?.title||N[i].name;
   const start=!game&&atlas.path?.reference===i?N[atlas.path.start]:null;
   const origin=!game&&atlas.path?.reference===i&&atlas.path.origin;
   const anchored=onPath(i)?.cue;
   const msg=paused()?'引导已暂停 · 查看支线提醒':model.inStorm&&N[i]?.inStorm?'已进竞技场 · 在安全处使用针，无需靠近龙王':!via&&model.atStand(i)?'站位附近 · '+N[i].stand.body:anchored?'存档附近 · '+anchored.now+(anchored.remaining>.5?' · 余 '+AtlasWalk.meters(anchored.remaining):''):atlas.path?.transfer?'换层后 · 从落脚处开始步行':start&&atlas.path.gap?'估算到附近 · 线尾距标记约 '+atlas.path.gap.toFixed(1)+' 米 · 起点 '+shortPlace(start):origin?'从「'+origin+'」出发'+(atlas.path.walkOnly?' · 步行估算':' · 三维参考线'):via&&!start?(game&&signal.status||'之后前往'+shortPlace(N[i])):start?(atlas.path.actionEstimate?'含动作估算，从「':atlas.path.branch!=null?'蓝色末段为估算，从「':atlas.path.walkOnly?'步行估算，从「':'参考线从「')+shortPlace(start)+'」出发'+(sample.slot>=0&&!model.done(start.i)?' · 赐福未确认':''):game?signal.status||'等待连接离线游戏':(layers[model.pin(i)[0]][0]+' · '+(model.pos&&Number.isFinite(model.range(i))?'直线 '+distanceText(model.range(i)):'已在攻略中标记'));
   fill('guidebar',icon(paused()?'alert':'arrow',21)+button('tracked','<span class="column spread"><strong class="full truncate">'+esc(name)+'</strong><small class="full truncate">'+esc(msg)+'</small></span>','spread')+
    (atlas.path&&atlas.preview==null?ib('path-fit','map','查看整段路线'):'')+
    (via?ib('via-end','next',via.stage?'落地后继续下一段':via.nextVia?'下一段前往陨石坑':via.onward&&portals.resolve(tracked(),via.onward)?via.legLabel|| (via.island?'传送后前往断桥':via.rim?'落稳后去下一层':'下一段前往海滩传送门'):'继续到目标'):t.kind==='single'?ib('prev','left','上一个目标')+ib('next','right','下一个目标'):ib('skip-track','skip','跳过当前步骤'))+ib('cancel','close','停止当前引导'));
 }else if(held){
   const title=held.prepGate?'返回入口准备':'返回原路线';
   const text=activeStep(held)?.title||N[ref(held.id)].name;
   fill('guidebar',icon('route',22)+button('return-route','<span class="column spread"><strong class="full truncate">'+title+'</strong><small class="full truncate">'+esc(text)+'</small></span>','spread')+
    ib('dismiss-route','close','不再保留这条路线'));
 }else{
   const nearby=model.nearest,precise=model.precise;
   const location=model.pos?(precise?sample.source==='live'?'当前位置':'存档位置':'休息赐福'):'交界地手册';
   const name=nearby?nearby[0]+'附近':model.nearArea||layers[model.pos?.[0]??layer][0];
   const count=atlas.layerCounts?.[layer]??0;
   fill('location',icon(model.pos?'axis':'map',23)+'<div class="spread"><strong class="truncate">'+esc(model.pos?name:layers[layer][0])+'</strong><small class="truncate">'+esc(model.pos?location+' · '+layers[model.pos[0]][0]:count.toLocaleString('zh-CN')+' 个可见目标')+'</small></div>'+
      (model.pos?ib('locate','focus','移到我的位置'):button('example','三维示例 '+icon('right',14),'link',7)));
 }
 renderScale(atlas.info);
 let footer=game&&!signal.ready?'<div class="small alerttext">'+esc(signal.status||'等待游戏角色载入')+'</div>':'';
 const total=model.summary(allCounted);
 footer+='<div class="between">'+button('nav','<span class="dim small">'+(sample.slot<0?'手动记录':'已完成目标')+'</span><span class="small"><em>'+total.count+'</em> / '+total.total+'</span>','row','stats')+
   (undo?button('undo',icon('reload',14)+'撤回','link'):button('settings',icon('gear',16)+'导航设置','link'))+'</div>';
 fill('railFooter',footer);
}
function renderScale(info){
 if(!info)return;
 if(desk&&renderScale.atLimit!==info.atLimit){
   renderScale.atLimit=info.atLimit;
   for(const btn of document.querySelectorAll('[data-action="zoom-in"],[data-action="desk-zoom"][data-key="in"]')){
     btn.disabled=info.atLimit;
     btn.title=info.atLimit?'已放到最大比例':'放大地图';
     btn.setAttribute('aria-label',btn.title);
   }
 }
 const tip=info.terrain?(desk&&info.layer!==3?'楼层标记 · ':'地形参考 · ')+info.terrain:info.layer===3?'室内相对位置':
   desk?(info.fallback?'备用底图':''):info.high?'高清地图':game?(Pad.enabled()?'手柄操作中':'F6 返回游戏'):'滚轮缩放 · 拖动平移';
 fill('keyline','<span>'+(tip?tip+'　 /　':'')+'视野内 '+info.visible.toLocaleString('zh-CN')+' 项</span><span class="scale" style="--w:'+info.scale+'px">'+info.label+'</span>');
}
function layerUI(){
 fill('layers',layers.map(([t,g],i)=>button('layer',icon(g,15)+t,atlas.layer===i?'active':'',i)).join(''));
}
function mapEvent(what,arg){
 if(gamePanel?.mapEvent(what,arg)||desk?.mapEvent(what,arg))return;
 if(what==='layer'){if(atlas){layerUI();renderBottom()}return}
 if(what==='imageError'){toast('未载入底图，仍可按坐标查看。请保留同目录下的本机地图文件。',5000);return}
 if(what==='hi'){if(native)send({type:'map',layer:arg});return}
 if(what==='report'){atlas.info=arg;renderScale(arg);return}
 if(what==='hover'){
   const el=$('hover');if(!arg){show(el,false);return}
   const {hit,x,y}=arg,ids=hit.ids,n=N[ids[0]];
   const title=ids.length>1?ids.length+' 个目标 · 点击展开':n.name;
   const detail=ids.length>1?[...new Set(ids.map(i=>N[i].kind))].slice(0,4).join(' · '):n.area+' · '+statusText(ids[0]);
   fill(el,'<b>'+esc(title)+'</b><br><small>'+esc(detail)+'</small>');
   show(el);el.style.left=Math.max(6,Math.min(x+18,atlas.w-el.offsetWidth-6))+'px';el.style.top=Math.max(6,Math.min(y+13,atlas.h-el.offsetHeight-6))+'px';return;
 }
 show('hover',false);
 if(what==='pin'){inspect(arg,clickFollows(),true);return}
 if(what==='group'){
  cluster=arg;panelFocus('group');
  fill('group',popupHead('这里有 '+arg.length+' 个目标','list')+
    '<p class="mini">同处不同楼层时，按下方地点分别选择。</p>'+
    arg.map(i=>row(i,'pin','',null,'高度 '+Math.round(N[i].xyz?.[1]||0)+' · '+N[i].kind)).join(''));
  redraw();return;
 }
 if(what==='clear'||what==='zoomGroup'){hideSide();redraw()}
}
function redraw(){
 if(gamePanel?.render())return;
 renderHeader();
 const job=nextPlan(),page=desk?.page(job);
 visibleList=page?.ids??listForMap();
 atlas.via=atlas.preview==null?approachNow():null;
 referenceRoute(paused()?-1:tracked());savedOnRoute();
 const rail=page?.html?.()??(term?searchPage():tab==='npc'?makeNpcs():tab==='video'?makeVideos():tab==='route'?makeRoutes():tab==='items'?itemListPage():tab==='stats'?makeStats():tab==='list'?makeList():makeHome());
 fill('railBody',rail);
 if(selected>=0&&!$('detail').hidden)fill('detail',detailHtml(selected));
 if(!$('filters').hidden)fill('filters',filtersHtml());
 layerUI();legend();
 const suggest=['guide','all'].includes(filter.source)&&tab==='map'&&!term&&tracked()<0&&selected<0&&atlas.preview==null&&job&&passes(job.index)?job.index:-1;
 atlas.set(model,visibleList,tracked(),selected,page?.pin??suggest);
 desk?.center();
 renderBottom();pushTarget();Pad.refresh();
}
function initPage(){
 prefs=sanitize(getLocal(keyFor(sample),{}));buildModel();
 fill('magnifier',icon('search',18));
 fill('tools','<div class="panel">'+button('relief',icon('relief',21),'','',desk?'楼层标记':'地形与楼层')+'</div><div class="panel">'+button('zoom-in',icon('plus',18),'','','放大地图')+button('zoom-out',icon('minus',18),'','','缩小地图')+'</div>'+
  '<div class="panel">'+button('locate',icon('axis',20),'','','定位到我或当前目标')+button('fit',icon('focus',18),'','','查看全图')+'</div>');
 atlas=new AtlasMap($('atlas'),index,mapEvent,{keepMaps:!!desk});
 gamePanel?.mount();desk?.mount();
 // Back/forward cache restores the same page. Release resources only on a real exit.
 window.addEventListener('pagehide',e=>{
   if(e.persisted)return;
   token++;preview?.dispose?.();profileReader.dispose();atlas.dispose();
 });
 if(tracked()>=0){atlas.m=model;if(approachNow())focusAccess(approachNow(),false);else atlas.focusNode(tracked())}
 installStorage();installInputs();Pad.start();
 redraw();hasInit=true;
 document.documentElement.dataset.loaded='true';
 send({type:'ready',steps:allIds.length,items:bookItems.items.size,extra:N.length-allIds.length,videos:videos.length,examples:examples.rows.length});
}
