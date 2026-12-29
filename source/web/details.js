function legend(){
 const count=filter.cat.length+filter.kinds.length+!!filter.symbol+!!filter.area+!!filter.site+filter.favorites+(filter.source!=='guide')+(filter.states!=='todo');
 fill('filtersBtn',icon('sliders',17)+'筛选'+(count?'<span class="n">'+count+'</span>':''));
 $('filtersBtn').classList.toggle('on',!!count||!$('filters').hidden);
}
function filtersHtml(){
 const opts=(choices,value)=>choices.map(([key,name])=>'<option value="'+esc(key)+'" '+(value===key?'selected':'')+'>'+esc(name)+'</option>').join('');
 const pool=scopedIds(),groupCount={},types=new Set();
 for(const id of pool){const n=N[id];groupCount[n.cat]=(groupCount[n.cat]||0)+1;types.add(n.kind)}
 return popupHead('地图筛选','sliders')+button('sites',icon('relief',15)+esc(spaces.get(filter.site)?.title||'按地点查看')+icon('right',14),'soft full mb')+
 '<div class="row"><select id="statusSel" aria-label="完成状态">'+opts([['todo','待探索'],['any','所有状态'],['done','已完成'],['skip','已跳过'],['other','有条件']],filter.states)+'</select>'+
 '<select id="areaSel" aria-label="区域">'+opts([['','全部区域'],...[...index.areas.keys()].sort((a,b)=>a.localeCompare(b,'zh-Hans')).map(x=>[x,x])],filter.area)+'</select></div>'+
 '<select class="full mt8" id="sourceSel" aria-label="显示哪些点位">'+opts(Object.entries(sourceNames).map(([id,n])=>[id,n+' · '+pointGroups[id].length.toLocaleString('zh-CN')]),filter.source)+'</select>'+
 (filter.source==='halts'?'<p class="mini mt8">路线到青色圆环为止。金色图标保留材料原位。抵达后仍需自行核对。</p>':filter.source==='untraced'?'<p class="mini mt8">可查看标记和地形提示，连续收集会跳过这些位置。打开详情可换同种材料。</p>':filter.source==='caution'?'<p class="mini mt8">这里包括仅供定位、只引到附近、分层和有危险的采集点。连续收集会跳过这些位置。打开详情可换同种材料。</p>':filter.source!=='guide'?'<p class="mini mt8">补充点位单独记录，不计入地图完成率。找指定物品可用搜索或图鉴。</p>':'')+
 button('map-key',icon(filter.symbol||'pin',17)+'地图图例'+(filter.symbol?' · '+esc(pinLegend[filter.symbol]):'')+icon('right',14),'secondary full mt8')+
 titlebar(line('list','目标类型'),'',button('allCats','全部类型','link'))+
 Object.entries(kinds).filter(([k])=>groupCount[k]>0).map(([k,v])=>'<label class="switchrow"><input type="checkbox" value="'+k+'" data-filter="cat" '+(!filter.cat.length||filter.cat.includes(k)?'checked':'')+
 '><span style="color:'+v[2]+'">'+icon(v[1],16)+'</span><span>'+v[0]+'</span><small>'+groupCount[k]+'</small></label>').join('')+
 '<div class="mt8"><select aria-label="精细分类" id="kindSel">'+opts([['','全部细分类型'],...[...types].map(k=>[k,k])],filter.kinds[0]||'')+'</select></div>'+
 '<label class="check mt8"><input id="favoritesOnly" type="checkbox" '+(filter.favorites?'checked':'')+'>仅收藏目标</label>'+
 '<div class="row mt"><button class="soft" data-action="reset-filter">重置</button>'+button('list','查看 '+visibleList.length+' 项','primary spread')+'</div>';
}
function makeList(){
 let arr=visibleList,s=spaces.get(filter.site);
 if(listMode==='near'&&model.pos)arr=arr.map(i=>[i,model.proximity(i)]).sort((a,b)=>a[1]-b[1]).map(v=>v[0]);
 return '<div class="between">'+button('nav',icon('back')+'行旅地图','link','map')+button('filters',icon('sliders',16)+'筛选','link')+'</div>'+
 '<h2 class="mt">'+esc(s?.title||filter.area||'全地图')+'收集</h2><p class="mini mt8">'+esc((filter.favorites?'仅收藏 · ':'')+(filter.source==='guide'?'':sourceNames[filter.source]+' · ')+({todo:'待探索',skip:'已跳过',done:'已完成',other:'有条件',any:'全部状态'}[filter.states]))+' · '+arr.length+' 项</p>'+
 (filter.symbol?button('map-key',icon(filter.symbol,17)+esc(pinLegend[filter.symbol])+' · 换一种图标'+icon('right',15),'secondary full mt8'):'')+
 (s?siteTools(s):button('sites',icon('relief',16)+'地点清单 · '+placesInOrder.length+' 处','secondary full mt8')+itemButtons())+'<div class="segments mt">'+button('sort','攻略顺序',listMode==='order'?'active':'','order')+button('sort','同层就近',listMode==='near'?'active':'','near')+'</div>'+
 (listMode==='near'&&model.pos?'<p class="mini mt8">优先附近、同地图和高度相近的目标。每走完一处，按最新位置重新排序。</p>':'')+
 (manualGroup()?tipBox('这些位置不会自动加入连续引导。选中一处查看原因，也可以换成有完整参考线的同种采集点。',false,'需要手动查看'):button('follow-list',icon('route')+'连续引导筛选结果','primary full mt')+button('omit','自选连续收集类别 '+icon('right',13),'link mt8'))+
 (!arr.length?'<div class="empty">没有符合条件的目标。<br>'+button('reset-filter','清除筛选','link')+'</div>':'')+
 arr.slice(0,limits.list).map(i=>manualGroup()?row(i,'inspect',tag(fieldCaution(i)),N[i].name,fieldWhere(i)):row(i)).join('')+(arr.length>limits.list?button('more','显示更多','soft full mt','list'):'');
}
function paintingMenu(){
 const pairs=data.paintings;
 const progress=side=>pairs.filter(r=>model.done(r[side])).length+' / '+pairs.length;
 let html='<div class="between"><strong>已取画作 '+progress(0)+'</strong><strong>已领奖励 '+progress(1)+'</strong></div>'+
   '<p class="mini mt8">先调查画架，再去画家坐着的地方。靠近后等残影消失，拾取留下的奖励。两处分别记录，选任一行就能查看地图。</p>';
 for(const [order,[a,b,source,place,loot]] of pairs.entries()){
   if(order===0||order===7)html+=titlebar(line('book',order?'幽影之地 · 3 幅':'交界地 · 7 幅'));
   const named=(i,value,hint,role)=>{
     const done=model.done(i),skipped=model.state[i]==='skip',wait=i===b&&!model.done(a);
     return button('inspect',icon(done?'check':role?'pin':'book',17)+'<span class="column spread"><strong>'+esc(value)+'</strong><small>'+esc(hint)+'</small></span>'+
      tag(done?role?'已拾取':'已调查':skipped?'已跳过':wait?'先查画作':role?'待领取':'待调查',done?'good':'gold')+icon('right',13),'linkrow',i);
   };
   html+='<article class="hero mt8">'+named(a,N[a].name,source,false)+named(b,loot,place,true);
   if(a===3264&&!model.done(a))html+='<p class="mini mt8 gold">王城变为灰城前取画。</p>';
   if(a===4316&&!model.done(b)&&!model.done(5472))html+='<p class="mini mt8 gold">画家在烧掉封印之树后出现。烧树前先核对支线。</p>';
   html+='</article>';
 }
 modal('画作与画家',html);
}
function paintingPair(i){
 const r=data.paintings.find(([a,b])=>a===i||b===i);
 if(!r)return '';
 const [a,b,place,dest,loot]=r,j=i===a?b:a;
 const title=i===a?'画家奖励 · '+loot:'对应画作 · '+N[a].name.replace(/^绘画/,'');
 return button('inspect',icon(model.done(j)?'check':'pin',16)+'<span class="column"><strong>'+esc(title)+'</strong><small>'+
   esc((i===a?dest:place)+' · '+statusText(j))+'</small></span>'+icon('right',14),'linkrow mt8',j)+
   button('paintings',icon('book',14)+'查看 10 组画作与奖励','link mt8');
}
function makeStats(){
 const s=model.summary(allCounted),m=model.summary(data.graces.map(g=>g[2]));
 const active=data.routes.filter(r=>model.routeStates.get(r.id).ended).length;
 let html='<div class="list-page"><h2>行旅进度</h2><p class="lead mt8">按检测条件合并重复目标。互斥选择与暂时跳过分开记录。</p></div>'+
 '<div class="hero mt"><div class="between"><span class="eyebrow">'+icon('npc')+esc(sample.name||'离线角色')+'</span>'+
 tag(sample.source==='manual'?'未读档':'第 '+(sample.cycle+1)+' 周目','good')+'</div>'+
 (sample.level?'<h2 class="mt8">Lv. '+sample.level+(sample.playTime?'<small>　'+duration(sample.playTime)+'</small>':'')+'</h2>':'')+
 '<div class="mt">'+summaryBar(allCounted,'地图目标')+'</div>'+
 '<div class="between mt8"><small>游戏记录 '+s.auto+'</small><small>手动 '+s.manual+'</small><small>跳过 '+s.skip+'</small></div>'+
 '<div class="between mt"><span>赐福</span><em>'+m.count+' / '+m.total+'</em></div><div class="between"><span>路线到达结尾</span><em>'+active+' / '+data.routes.length+'</em></div>'+
 (sample.source==='live'?'':button('connect',icon('save')+'存档与角色','secondary mt full'))+'</div>'+
 button('sites',icon('relief',16)+'地点清单 · '+placesInOrder.length+' 处','secondary full mt')+itemButtons()+button('paintings',icon('book',16)+'画作与画家 · 已领奖励 '+data.paintings.filter(r=>model.done(r[1])).length+' / 10','soft full mt8')+masteryButtons()+'<div class="actiongrid">'+button('marked',icon('skip',15)+'已跳过 '+(s.skip+extraMarked().filter(i=>model.state[i]==='skip').length),'soft','skip')+button('marked',icon('star',15)+'收藏 '+Object.keys(prefs.stars).length,'soft','star')+
 button('marked','手动记录','soft','manual')+button('undo','撤回上次','soft','','',!undo?'disabled':'')+'</div>';
 if(filterSub==='manual'){
  html+=titlebar(line('list','可恢复的手动记录'));
  const keys=Object.keys(prefs.mark),st=Object.keys(prefs.steps).flatMap(k=>Object.keys(prefs.steps[k]).map(i=>[k,i]));
  if(!keys.length&&!st.length)html+='<div class="empty">还没有手动记录。</div>';
  for(const id of keys.slice(0,limits.list))html+=row(ref(id),'inspect',tag(prefs.mark[id]==='skip'?'跳过':'手动'));
  for(const [k,i]of st.slice(0,limits.list))html+=button('restore-step',esc(index.routeById.get(k).name+' · 第 '+(+i+1)+' 步')+tag('恢复'),'linkrow',k+'.'+i);
  if(Math.max(st.length,keys.length)>limits.list)html+=button('more','查看更多','soft full','list');
 }
 html+=titlebar(line('sliders','攻略偏好'))+
 button('choices',icon('route')+'剧情分支偏好','soft full')+button('omit',icon('list')+'连续收集过滤','soft full mt8')+
 button('settings',icon('gear')+'导航设置','soft full mt8')+
 '<div class="actiongrid">'+button('export',icon('download',15)+'导出记录','soft')+button('import',icon('save',15)+'导入记录','soft')+'</div>'+
 '<p class="mini mt8">导出仅含你的勾选、收藏与路线偏好。不会包含存档、角色名或游戏事件。</p>'+
 titlebar(line('globe','各地记录'));
 for(const [area,ids] of index.areas){
  const distinct=ids.filter(i=>index.group.get(N[i].event)[0]===i);
  if(distinct.length)html+=button('area','<div class="full">'+summaryBar(distinct,area)+'</div>','full mt8',area);
 }
 return html;
}
function statusText(i){
 const state=model.state[i],n=N[i];
 if(state==='read'&&sample.source==='live'&&n.test[0]==='geo'&&sample.geometry?.[n.test[1]]!==true)return '上次存档已确认';
 if(state==='read')return n.test[0]==='arrival'?'到达条件成立':sample.source==='live'?'游戏已确认':'存档已确认';
 return statuses[state];
}
function riskLink(i,nearby=false){
 const relevant=model.risksAt(i,nearby),first=relevant[0];if(!first)return '';
 return button('risk-list','<span class="alerttext">'+icon('alert',18)+'</span><span class="column"><strong class="alerttext">'+esc(first.short)+'</strong><span class="sub">'+esc(first.where[0])+' · 核对 '+relevant.length+' 条提醒</span></span>'+icon('right',15),'linkrow mt8',String(i)+(nearby?'|here':''));
}
function graceOffset(i,g){
 const n=N[i];
 if(!n?.xyz||n.projectionNote||n.departure||n.places||gracesOnly.has(i))return '';
 const route=cachedPaths.at(i);
 const refs=[g.reference?.[2],n.near,route?.[0],g.open?.[2]].filter(j=>gracesOnly.has(j));
 let best=null;
 for(const j of new Set(refs)){
   const q=model.offsetFrom(i,j);
   if(!q||q.meters>(A.inWorld(n.block)?850:350))continue;
   const grade=q.meters+2*Math.abs(q.height)-(j===route?.[0]?24:0)-(model.done(j)?16:0);
   if(best&&grade>=best.grade)continue;
   best={...q,grade,j};
 }
 if(!best)return '';
 const {j,meters,angle,height}=best;
 const level=Math.abs(height)<2?'':(height>0?'高约 ':'低约 ')+Math.round(Math.abs(height))+' 米';
 const where=meters<3?(level?'同一平面位置':'赐福旁'):AtlasWalk.compass(angle)+'方 · 平面约 '+distanceText(meters);
 const whereHeight=level?' · '+level:'';
 const mark=meters<3?icon('grace',17):'<span class="offset-arrow" style="transform:rotate('+(Math.round(angle)-45)+'deg)">'+icon('arrow',17)+'</span>';
 return '<div class="where offset mt8">'+mark+'<span>相对「'+esc(graceNames.get(j))+'」赐福<br><b>'+esc(where+whereHeight)+'</b></span></div>';
}
function detailHtml(i){
 const n=N[i];if(!n)return '';
 const state=model.state[i],action=tracked()===i,p=model.pin(i),g=model.suggestedGrace(i),gr=g.open||g.reference,t=action?activeStep():null;
 const via=action&&approachNow(),waiting=action&&paused();
 const q=t&&model.routeStates.get(prefs.tracking.key),step=t&&prefs.tracking.step;
 const nearby=t&&['near','grace'].includes(t.basis);
 const npcState=t?(q.evidence[step]?'已确认这一步':q.manual[step]==='yes'?'手动完成':q.manual[step]==='skip'?'已跳过':q.stage>step?'已过此阶段':'支线第 '+(step+1)+' 步'):'';
 const menu=visibleList.includes(i)?visibleList:allIds;
 const miss=model.missing(i),star=prefs.stars[n.id];
 let html='<div class="popup-head between">'+
  '<span class="row">'+badge(i)+esc(n.kind)+'</span><div class="row">'+
  ib('prev','left','上一个地图目标',-1,16)+ib('next','right','下一个地图目标',1,16)+
  button('star',icon('star',17),'iconbutton '+(star?'gold':''),i,star?'取消收藏':'加入收藏','aria-pressed="'+!!star+'"')+ib('close-side','close','关闭详情')+'</div></div>';
 html+='<h2>'+esc(t?.title||n.name)+'</h2><div class="meta">'+tag(n.area)+(t?tag(npcState,q.evidence[step]?'good':'gold'):tag(statusText(i),model.done(i)?'good':state==='todo'?'gold':'alerttext'))+
   (model.pos&&Number.isFinite(model.range(i))?tag((model.rise(i)==null?'平面 ':'直线 ')+distanceText(model.range(i))):'')+altitudeTag(i)+'</div>';
 if(t)html+='<div class="where mt8">'+icon('pin',15)+esc(t.where[0])+esc(t.basis==='grace'?' · 先到附近赐福':t.basis==='near'?' · 附近地标':'')+'</div>';
 if(waiting)html+=tipBox('连续导航停在这里。核对相关支线后，可继续引导或跳过此步。',true,'出发前核对');
 html+=riskLink(i);
 if(t?.caution&&t.caution!==n.limit)html+=tipBox(t.caution,true,'人物提醒');
 if(n.limit)html+=tipBox(n.limit,true,n.trap?'坍塌危险':'不可逆选择');
 if(game&&n.extraType===1)html+='<p class="mini mt8">引导这个限量点时会定期核对落盘记录。若提示未切换，可在安全处打开面板手动标记或跳过。</p>';
 if(n.travel?.flag){
  const {flag,pair,note}=n.travel,stone=n.extraType===6,opened=model.f[flag]===true||model.done(stone?i:pair);
  const locked=model.f[flag]===false&&!opened;
  const back=action&&stone&&prefs.tracking?.springBack;
  html+=tipBox(note+(back?' 解封后自动接回气流。':''),locked,opened?'封印已解除':locked?'气流仍被封印':'尚未读取封印状态');
  html+=button('inspect',icon(stone?'wind':'cairn',16)+(stone?'查看对应气流':'查看封印石堆'),'link mt8',pair);
  if(!stone&&!opened){
    const viaSeal=locked&&!model.passed(pair);
    html+=button(viaSeal?'spring-go':'spring-first',viaSeal?'直接去气流起点':'先解封，再去气流','link mt8',i);
  }
 }
 if(!nearby&&['lost','wait','other','cycle','choose'].includes(state)){
  const hint={lost:'当前事件状态已改变，可能需要在下一周目再来。',wait:'前置状态尚未满足。可先检查下方步骤。',cycle:'这一步属于指定周目。',other:'该目标位于另一条互斥路线。',choose:'这一步涉及互斥选择，确认路线后再行动。'}[state];
  html+=tipBox((state==='lost'||state==='wait')&&n.why?n.why:hint,true);
 }
 if(!nearby&&n.choice)html+=button('choices','查看相关分支 '+icon('right'),'link mt8',n.choice[0]);
 if(prefs.detour?.prepGate)html+=button('return-route',icon('route',16)+'返回入口准备 · '+esc(portals.resolve(ref(prefs.detour.id),prefs.detour.prepGate)?.name||'原目标'),'soft full mt8');
 if(via)html+=accessHint(i);
 const anchored=onPath(i);
 html+='<p class="bodycopy">'+esc(t?.body||(!via&&!nearby&&!anchored?pickupDirections(i,n.body):n.body))+'</p>';
 if(!via&&n.stand)html+=standTip(i)+button('stand-focus',icon('axis',16)+(n.halt?'定位停步位置 · 青色圆环':'定位操作站位 · 青色圆环'),'soft full mt8',i);
 if(anchored)html+=walkingCard(i);
 if(!via&&!nearby&&!n.stand)html+=graceOffset(i,g);
 if(t?.hint)html+=tipBox(t.hint);
 if(t&&prefs.tracking.key==='dung_eater'&&step===8&&!model.routeStates.get('curse')?.ended)html+=button('risk-npc',icon('route')+'先查温床的诅咒收集路线','soft full mt8','curse');
 if(n.id==='story.godrick.roderika-at-roundtable'){
   html+=titlebar(line('pin','按她目前所在的位置前往'));
   const round=ref('story.godrick.roderika-hewg'),hut=ref('story.godrick.roderika-seed');
   for(const j of (model.done(i)||sample.map==='m11_10_00_00'?[round,hut]:[hut,round])){
     html+=row(j,'inspect','',j===round?'圆桌厅堂 · 壁炉旁':'风暴山丘 · 破屋',j===round?'问修古和罗德莉卡关于调灵的事':'交还遗物或查看她留下的种子');
   }
 }
 if(n.projectionNote)html+=tipBox(n.projectionNote);
 else if(!n.stand&&!n.markerOnly&&floorEdges.has(i))html+=tipBox(n.travel?'气流或石堆与附近地面有高低差，注意观察岩壁和平台。':n.name.includes('空中漂浮物')?'目标在空中。先看上面的射击提示，再寻找安全的落脚处。':n.extra?'这里的地形采样与物品位置相差较大。留意上下层和崖壁，如果无法接近，可以换一个采集点。':'附近的地面与目标有落差。请结合位置说明，留意高台、入口和上下层。');
 if(!n.xyz||n.approx)html+=tipBox(!n.xyz?'此步需要检查人物状态。可参考标记位置，暂时没有独立的地面线。':'标注为参考位置，请同时核对附近地形。',true);
 if(waiting)html+=button('resume-route',icon('arrow',17)+'已核对，继续引导','primary full mt8',i);
 if(n.xyz&&(!n.markerOnly||action))html+='<div class="itemnav">'+button(action?'cancel':'follow',icon(action?'pause':'arrow',17)+(action?'停止引导':n.trap?'标出危险位置':n.stop?'只引到机关前的石沿':haltNeedsPassage(i)?'先确认通路，再到附近':n.halt?(game&&n.halt.previewOnly?'换一处采集':game?'地面导航 · 只到附近':'跟随到停步位置'):n.inStorm&&model.inStorm?'查看用针提醒':model.done(i)?'重新前往':n.extraType===5&&n.travel.flag&&model.f[n.travel.flag]===false&&!model.passed(n.travel.pair)?'先解封，再去气流':game&&signal.ready?'3D 地面导航':'在地图上跟随'),action?'secondary full':'primary full',i)+'</div>';
 if(fieldSite(i)&&!via)html+=fieldOption(i);
 if(!via&&!waiting&&!n.markerOnly)html+=((tracked()===i&&prefs.tracking?.chamber)?chamberCard(i,null):chamberLink(i))+passageLink(i)+accessHint(i)+fightLink(i);
 if(n.xyz)html+=button('ground-view',desk&&model.pin(i)[0]!==3?icon('plus',17)+'放大地图':icon('relief',17)+'放大查看地形','soft full mt8',i);
 html+=landmarkButton(i);
 const route=cachedPaths.at(i);
 if(cachedPaths.passage(i))html+=afterLink(i);
 else if(route)html+=button('path-view',icon('route')+'<span class="column"><strong>'+(cachedPaths.stance(i)?(route[4]===5?'站位预览 · 含地形估算':route[4]?'站位预览 · 步行估算':'到操作站位 · 三维预览'):route[6]?'估算到附近 · 余约 '+route[6].toFixed(1)+' 米':route[4]===3?'地形与动作估算':route[4]===2?'三维预览 · 末段估算':route[4]?'步行地形估算':'三维路线预览')+'</strong><small>从 '+esc(shortPlace(N[route[0]]))+' 出发</small></span>'+icon('right',15),'linkrow mt8',i);
 if(route)html+=graceStart(i);
 if(native&&!game&&n.xyz&&!n.stop&&!n.trap&&!n.markerOnly&&!n.halt?.previewOnly&&!(n.inStorm&&model.inStorm))html+=button('study',icon('route')+(n.halt?'从赐福或存档位置算到附近':'从赐福或存档位置算路'),'secondary full mt8',i);
 if(action&&prefs.tracking.kind==='clip'){
   const v=videos[prefs.tracking.key],time=v.moments?.[i]??0;
   html+='<div class="tableline">'+button('video',icon('play',15)+' '+esc(v.name),'spread',v.i)+videoLink(v,'约 '+duration(time),time)+'</div>';
 }
 const manual=t?q.manual[step]:prefs.mark[model.manualKey(i)];
 if(!via&&t&&manual)html+=button('restore-step',icon('reload')+'撤销本步手动记录','soft full mt8',prefs.tracking.key+'.'+step);
 else if(!via&&manual)html+=button('reset',icon('reload')+'撤销手动记录','soft full mt8',i);
 else if(!via&&(state!=='read'||t)&&!(action&&prefs.tracking.revisit))html+='<div class="actiongrid">'+button('mark',icon('check',16)+'手动完成','soft',i)+button('skip',icon('skip',15)+'暂时跳过','soft',i)+'</div>';
 const space=spaces.get(zoneAt[i]);
 if(space&&space.guide.length)html+=button('site',icon('relief',16)+esc(space.title)+' · 收集清单 '+icon('right',15),'soft full mt8',space.key);
 if(action&&signal.status&&game){
   html+='<div class="mt8 small good">'+esc(signal.status)+'</div>';
   if(signal.target===(via?.wire||n.id)){
     if(signal.action)html+='<div class="mt8 gold">'+esc(signal.action)+'</div>';
     if(signal.risk)html+=tipBox(signal.risk,true,'通路提醒');
     if(signal.hint&&signal.hint!==signal.status)html+=tipBox(signal.hint);
   }
 }
 if(!nearby)html+=paintingPair(i)+itemAwards(i);
 if(gr){
  const ver=gr[1]===g.reference?.[1]&&g.meters!=null;
  html+=titlebar(line('grace',g.open?'已开赐福参考':'就近赐福参考'));
  html+=button('inspect','<div class="column"><strong>'+esc(gr[0])+'</strong><small>'+
     (ver?'参考路线 '+distanceText(g.meters):'平面距离 '+distanceText(A.distance(p,gr[3]))+' · 注意楼层')+'</small></div>'+icon('right',16),'between full',gr[2]);
 }
 const others=n.tags.flatMap(k=>data.routes.filter(r=>r.tags.includes(k))).filter((r,j,a)=>a.indexOf(r)===j);
 if(others.length)html+=titlebar(line('people','相关支线'))+'<div class="chips">'+others.slice(0,6).map(r=>button('npc',esc(r.name),'chip',r.id)).join('')+'</div>';
 if(!nearby&&miss.length){html+=titlebar(line('flag','建议先核对'),miss.length+' 项');for(const j of miss.slice(0,7))html+=row(j)}
 const vids=(related.get(i)||[]).map(k=>videos[k]).sort((a,b)=>Number(Number.isFinite(b.moments?.[i]))-Number(Number.isFinite(a.moments?.[i])));
 if(vids.length){
   html+=titlebar(line('play','原片参考'));
   for(const v of vids.slice(0,5)){
     let t=v.moments?.[i];
     html+='<div class="tableline">'+button('video',esc(v.name),'spread',v.i)+videoLink(v,Number.isFinite(t)?'约 '+duration(t):'原片',t||0)+'</div>';
   }
 }
 if(n.places?.length>1)html+=tipBox('这一步有 '+n.places.length+' 个关联位置。已触发的部分会从待引导地点中排除。');
 if(sample.slot>=0&&typeof model.observed[i]!=='boolean')html+='<p class="mini mt">此项当前没有可确认的记录，可自行核对后勾选。</p>';
 const previewId=examples.rows.findIndex(v=>v.to===n.id&&!v.cached&&(v.dynamic||!route));
 if(previewId>=0)html+=button('example',icon('route')+(examples.rows[previewId].dynamic?'上次计算的路线':'查看离线三维路线示例'),'secondary full mt',previewId);
 return html;
}
