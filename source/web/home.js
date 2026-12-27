function badge(i){
 const n=N[i],a=kinds[n.cat],done=model.done(i),isActive=tracked()===i;
 return '<span class="badge '+(done?'good':isActive?'target':'square')+'" '+(!done&&!isActive?'style="color:'+a[2]+'"':'')+'>'+icon(done?'check':isActive?'arrow':markerIcon(n),18)+'</span>';
}
function altitudeTag(i){
 if(!model.precise)return '';
 const y=model.rise(i);
 if(y==null||Math.abs(y)<4)return '';
 return tag((y>0?'上方 ':'下方 ')+Math.round(Math.abs(y))+' 米',Math.abs(y)>20?'alerttext':'');
}
function row(i,action='inspect',end='',customTitle='',meta=''){
 const n=N[i];if(!n)return '';
 const st=model.state[i],where=n.area;
 const state=st==='todo'?'':statuses[st]+' · ';
 const text=customTitle||(action==='tracked'&&activeStep()?.title)||n.name;
 const dist=distanceText(model.range(i));
 return button(action,badge(i)+'<span class="column"><strong>'+esc(text)+'</strong><span class="sub">'+esc(meta||state+(fieldSite(i)?fieldWhere(i):where+' · '+n.kind))+'</span></span>'+
   (end||((dist&&dist!=='附近')?'<small class="end">'+dist+'</small>':icon('right',15))),'linkrow',i);
}
function npcRow(s,compact=false){
 if(!s)return '';
 const {r,ended,offer,stage,stop,next}=s,detail=stop?stop.short:ended?'路线已到终点':next?.title;
 return button('npc','<span class="badge '+(ended?'good':'')+'">'+icon(ended?'check':stop?'alert':'npc')+'</span>'+
 '<span class="column"><strong>'+esc(r.name)+'</strong><span class="sub">'+esc(detail)+'</span></span>'+
 (compact?icon('right',15):'<small class="end">'+(stop?'有变化':Math.min(stage,r.steps.length)+' / '+r.steps.length)+'</small>'),'linkrow',r.id);
}
function summaryBar(ids,caption=''){
 const a=model.summary(ids),w=x=>100*x/(a.total||1);
 return '<div class="between"><small>'+esc(caption||'已完成')+'</small><span class="small"><em>'+a.count+'</em><span class="dim"> / '+a.total+'</span></span></div>'+
 '<div class="progress" title="游戏记录 '+a.auto+' · 手动 '+a.manual+' · 跳过 '+a.skip+'"><i style="width:'+w(a.auto)+'%"></i><i class="manual" style="width:'+w(a.manual)+'%"></i><i class="skipped" style="width:'+w(a.skip)+'%"></i></div>';
}
function modeSelector(){
 return '<div class="segments mb">'+Object.entries(modes).map(([id,t])=>button('mode',t,prefs.mode===id?'active':'',id)).join('')+'</div>';
}
function listNext(){
 return button('list',icon('list',17)+' 收集清单','link');
}
function makeHome(){
 const job=nextPlan(),idx=job?.index,n=N[idx],region=model.nearArea||n?.area;
 const alerts=model.risksAt(idx,true),alert=alerts[0];
 const local=model.sideRanks(job?.side).filter(rs=>!['old_capital','stormveil','shadow','melina'].includes(rs.r.id)||rs.stage<2);
 const seen=tracked()>=0?N[tracked()]:null;
 let html=modeSelector();
 if(paused()){
   html+='<div class="note mb"><strong class="alerttext">出发前核对</strong><p class="mt8">'+esc(checkpointText())+'</p>'+
    button('tracked','查看 '+esc(shortPlace(seen))+icon('right',14),'primary full mt8')+'</div>';
 }
 if(prefs.detour){
   const t=prefs.detour,original=N[ref(t.id)];
   html+='<div class="row mb">'+button('return-route',icon('route',18)+'<span class="column"><strong>'+(t.prepGate?'返回入口准备':'返回原路线')+'</strong><span class="sub">'+esc(activeStep(t)?.title||original.name)+'</span></span>','linkrow spread')+
     ib('dismiss-route','close','不再保留这条路线')+'</div>';
 }
 if(job&&n){
   let first=job.label;
   let second=n.name;
   const title=job.decision?'选择本周目的结局':second;
   const note=job.decision?job.note:n.body;
   const b=J.explain(model,planResult,job);
   const subtitle=job.decision?'暂不触发结局':first;
   html+='<article class="hero"><div class="between"><div class="eyebrow">'+icon('grace',18)+'下一步</div>'+
    button('journey',esc(subtitle)+icon('right',14),'link',job.tag)+'</div>'+
    '<h1>'+esc(title)+'</h1><div class="where">'+icon('pin',14)+esc(n.area)+
    (model.pos&&Number.isFinite(model.range(idx))?' · 直线 '+distanceText(model.range(idx)):'')+'</div><p>'+esc(note.length>119?note.slice(0,115)+'…':note)+'</p>'+
    '<div class="row mt">'+button(job.decision?'endings':'follow-plan',icon(job.decision?'book':'arrow',18)+
     (job.decision?'查看结局条件':tracked()===idx?'查看当前引导':game&&signal.ready?'开始 3D 引导':'开始引导'),'primary spread')+
     button('inspect',icon('focus',18),'secondary',idx,'查看位置和详情')+'</div>'+
    button('basis',icon('flag',14)+'<span class="truncate">'+esc(b.reason)+'</span><span>推荐依据</span>'+icon('right',13),'basis',idx,'查看推荐依据和出发点')+'</article>';
   if(job.warning&&(job.ids.indexOf(idx)>=job.ids.length-2||['dlc','beginner'].includes(job.tag)))html+=tipBox(job.warning,true,'继续之前');
 }else{
   html+='<div class="hero"><span class="eyebrow">'+icon('grace')+'当前路线已到终点</span><h2 class="mt8">回头看看还有哪些遗漏</h2><p>可以切换区域顺序、人物支线，或从附近寻找尚未收集的物品。</p>'+button('list','查看待办 '+icon('next'),'primary full mt')+'</div>';
 }
 if(positionNotice())html+=tipBox(positionNotice(),false,'进度已读取 · 暂无精确位置');
 if(seen&&!paused()&&tracked()!==idx)html+=titlebar(line('arrow','正在引导'))+row(tracked(),'tracked');
 if(alert)html+=riskLink(idx,true);
 if(local.length){
  html+=titlebar(line('people','顺路支线'),'',button('nav','所有人物 '+icon('right'),'link','npc'));
  html+=local.slice(0,3).map(s=>npcRow(s,true)).join('');
 }
 const space=currentSpace(),ids=allCounted.filter(i=>N[i].area===region);
 html+=titlebar(line('chest',region||'区域收集'),'',listNext());
 html+=space?siteLine(space,true):button('sites',icon('relief',17)+'地点清单 · '+placesInOrder.length+' 处','secondary full mt8');
 html+=itemButtons();
 if(!space||space.name!==region)html+=button('area','<div class="full">'+summaryBar(ids,'区域目标')+'</div>','full',region);
 const localIds=seqCandidates('near').filter(i=>!prefs.omit.includes(N[i].cat)&&model.actionable(i)&&!['主线支线','机关通路','赐福'].includes(N[i].kind)).slice(0,4);
 if(localIds.length)html+='<div class="mt8">'+localIds.map(i=>row(i)).join('')+'</div>'+button('follow-near',icon('route')+'连续收集附近目标','soft mt full');
 if(!sample.flags||sample.source==='manual'){
  html+='<div class="note mt"><strong>按自己的进度出发</strong>读取本地角色后，行旅会根据赐福、主线与支线状态重排建议。<div class="mt8">'+button('save','选择存档 '+icon('right'),'link')+'</div></div>';
 }
 return html;
}
function searchPage(){
 const t=A.fold(term),people=data.routes.filter(r=>r.search.includes(t)),matches=videos.filter(v=>v.search.includes(t));
 const ids=resultIds.slice(0,limits.list);
 let html='<div class="between">'+line('search','搜索结果')+button('reset-search','清空','link')+'</div>';
 html+=siteQuery(term)+itemSearch();
 if(people.length)html+=titlebar(line('people','相关支线'),people.length+' 条')+people.slice(0,4).map(r=>npcRow(model.routeStates.get(r.id))).join('');
 if(matches.length)html+=titlebar(line('play','相关视频'),matches.length+' 集')+matches.slice(0,2).map(v=>videoRow(v)).join('');
 html+=titlebar(line('pin','地图目标'),resultIds.length+' 项');
 if(!ids.length)html+='<div class="empty">没有匹配的地图点。可试试“长牙”“壶村”或“gouzhua”。</div>';
 html+=ids.map(i=>row(i)).join('');
 if(resultIds.length>ids.length)html+=button('more','再显示 45 项','soft full mt','list');
 return html;
}
