const portals=AtlasAccess.catalogue(data,JSON.parse($('atlasEntrances').textContent),A);
$('atlasEntrances').remove();
function approachNow(){
 const t=prefs?.tracking;
 return t?.via&&!paused()?portals.resolve(tracked(),t.via):null;
}
function wireTarget(){
 const stop=N[tracked()]?.stop;
 return approachNow()?.wire??N[tracked()]?.halt?.wire??(stop?portals.keys.get(stop)?.wire:prefs.tracking?.id);
}
function approachTools(i,k){
 const r=cachedPaths.at(i,k),key=i+'|'+k.id;
 let html=r?button('via-path',icon('route',16)+(r[6]?(k.exit?'到出口附近':'到入口附近'):r[4]===3?'动作估算':r[4]?'步行估算':'三维预览')+' · 从'+esc(shortPlace(N[r[0]]))+'出发','soft full mt8',key):'';
 if(r)html+=graceStart(i,k);
 if((k.rim||k.ledge||k.climb)&&k.balcony)html+=button('sill',icon('route',16)+'从'+esc(k.origin)+'出发 · 三维预览','soft full mt8',key);
 if(k.annex)html+=button('sill',icon('route',16)+'第二段 · 长阶到双柱窗台','soft full mt8',key);
 if(k.crater)html+=button('descent',icon('route',16)+'浮石下行 · 北缘到洞口前','secondary full mt8',key);
 if(k.waypoint!=null)html+=button('inspect',icon('pin',16)+(k.ritual?'查看龙王竞技场的入口':'查看平台上的飞刀'),'link mt8',k.waypoint);
 if(k.atGoal===i)html+=tipBox(k.atGoalNote,false,'到达后就近检查');
 html+=landmarkButton(i,k);
 if(k.handoff&&cachedPaths.landing(i,k))html+=button('landing-view',icon('route',17)+(k.climb?'落稳后 · 从高处走到目标':k.fieldGate?'到达后 · 从落脚处走到目标':'换层后 · 从落脚处走到目标'),'secondary full mt8',key);
 const inside=!k.battle&&!k.exit&&!k.fieldGate&&network.viaDoor(i,k,g=>model.approachGrace(i,g)&&model.canQueue(g)&&!model.missing(g).length);
 if(inside){
   const goal=inside.at(-1).i,from=inside[0].via?'从'+shortPlace(N[inside[0].start])+'经入口':'进门之后';
   html+=button('via-inside',icon('route',17)+'<span class="column"><strong>入内到'+esc(shortPlace(N[goal]))+'</strong><small>'+esc(from)+' · '+inside.length+' 段'+(inside.some(v=>v.walk)?' · 含地形估算':'')+'</small></span>'+icon('right',14),'linkrow mt8',key);
 }
 if(native&&!game)html+=button('via-study',icon('grace',15)+'从赐福或存档位置算到这里','link mt8',key);
 return html;
}
function openApproachRoute(key,study){
 const [v,id]=key.split('|'),i=Number(v),k=portals.options(i,model).find(a=>a.id===id);
 if(!k||!N[i])return;
 if(study)studyMenu(i,'','',k);
 else openCached(i,k);
}
function openInsideRoute(key){
 const [v,id]=key.split('|'),i=Number(v),k=portals.options(i,model).find(a=>a.id===id);
 if(!k||!N[i])return;
 const legs=network.viaDoor(i,k,g=>model.approachGrace(i,g)&&model.canQueue(g)&&!model.missing(g).length);
 if(legs)graceHop(0,legs);
}
function entryChecks(i,k){
 const rows=k.checks;if(!rows?.length)return '';
 let html=titlebar(line('route',k.exit?'出发准备':'入口准备'))+'<p class="mini">选择一步先去，回到这里再继续。可选项不影响进入。</p>';
 for(const [j,mode,title,note]of rows){
   const done=model.done(j),skipped=model.state[j]==='skip';
   const label=done?(model.observed[j]===true?'已读取':'已确认'):skipped?'已跳过 · 仍需核对':({way:'路标',need:'前置',risk:'先核对',option:'可选'})[mode];
   const showOnly=done||i===j||['other','cycle','lost'].includes(model.state[j]);
   const status=done?'good':mode==='risk'?'alerttext':'gold';
   html+=button('via-prepare',icon(done?'check':mode==='risk'?'flag':mode==='way'?'grace':'pin',17)+'<span class="column"><strong>'+tag(label,status)+' '+esc(title)+'</strong><span class="sub">'+esc(note)+'</span></span>'+icon(showOnly?'right':'arrow',14),'linkrow',i+'|'+k.id+'|'+j);
 }
 return html;
}
function prepareAccess(key){
 const [num,id,slot]=key.split('|'),i=Number(num),j=Number(slot);
 const k=portals.options(i,model).find(t=>t.id===id);
 if(!k?.checks?.some(r=>r[0]===j)||!N[j]?.xyz)return;
 const keep=prefs.detour;
 if(keep&&(keep.id!==N[i].id||!keep.prepGate)){
   toast('已保留一条其他路线。先返回原路线或在首页取消保留，再切换准备步骤。',4600);return;
 }
 hideModal();
 if(i===j||model.done(j)||['other','lost','cycle'].includes(model.state[j])){inspect(j);return}
 const original=keep||readTrack(tracked()===i?prefs.tracking:{id:N[i].id,kind:'single'});
 original.prepGate=k.id;
 prefs.detour=original;
 // Preserve list order, NPC step, chapter and branch choice in the original.
 // A preparatory trip always stops after its own step. Only an explicit
 // return can start the entrance leg, particularly before a quest handoff.
 assignTrack(j);
 const risk=k.checks.find(r=>r[0]===j)[1]==='risk';
 if((risk||mustCheck(prefs.tracking))&&prefs.riskStop&&!prefs.tracking.revisit)prefs.tracking.checkpoint=true;
 savePrefs();inspect(j);toast(paused()?'这一步可能改变剧情，请先核对。':'已保留原目标。完成后选“返回入口准备”。');
}
function showAccess(i,priority=''){
 const options=portals.options(i,model),n=N[i];if(!n)return;
 if(priority)options.sort((a,b)=>Number(b.id===priority)-Number(a.id===priority));
 const start=model.suggestedGrace(i)?.open;
 let text='<div class="eyebrow">'+icon('pin',16)+'最终目标 · '+esc(n.name)+'</div>';
 if(start&&N[start[2]].block===n.block&&!A.inWorld(n.block))text+=titlebar(line('grace','已开通的室内赐福'))+row(start[2]);
 const waypoint=options.find(k=>k.waypoint!=null),crater=options.find(k=>k.crater);
 const climb=options.find(k=>k.climb),nextClimb=climb&&portals.climbStart(i,model);
 const crossing=options.find(k=>k.handoff),battle=options.find(k=>k.battle),exit=options.find(k=>k.exit);
 if(climb){
    const seal=options.find(q=>q.breakSeal),flag=seal&&model.f[seal.breakSeal];
    const step=nextClimb?'建议先去「'+nextClimb.name+'」。':'位置靠近目标侧，可从当前楼层继续。';
    text+=tipBox(step+'地面引导停在气流中央。骑上托雷特再跳，落稳后切换到下一段。请先确认游戏里能骑马。',false,(seal?flag===true?'已解封 · ':flag===false?'未解封 · ':'封印待确认 · ':'')+options.length+' 段骑乘路线');
    if(nextClimb)text+=button('via-start',icon('arrow',17)+'从建议的步骤开始引导','primary full mt',i+'|'+nextClimb.id);
 }else if(options.some(k=>k.annex))text+=tipBox('从艾尼尔·伊利姆的螺旋塔赐福走隐藏路线。先到长阶前的石台，落稳后再经屋顶跳进窗洞。进入塔之镇的雕像房间后才算通过。',true,'从螺旋塔返回塔之镇');
 else if(waypoint?.ritual)text+=tipBox(n.inStorm?'进入竞技场后，无需打倒龙王或靠近中央。在安全处使用米凯拉的针。使用后本周目不能再走癫火结局。':'躺下后等过场结束。龙王被击败后才能点亮中央赐福。两层位置相距很远，不可按地图直线跳下。',true,'龙王竞技场');
 else if(options.some(k=>k.towerLift))text+=tipBox('从学院结晶洞窟的头目房间出发。正门、校舍和大书库均不通塔顶。',false,'独立塔楼');
 else if(waypoint)text+=tipBox('飞刀平台只是中途位置。靠近平台后继续前往雕像，无需拾取飞刀。',false,'先登高，再分两次下落');
 else if(crater)text+=tipBox('从海德要塞西方前往陨石坑。未击败碎星时先核对入口准备。陨石坑和井底虽在同一片区域，却通向不同楼层。',false,'诺克隆恩上层');
 else if(exit?.toBattle!=null)text+=tipBox(model.done(exit.toBattle)?'已击败这里的头目，按目标检查掉落或点亮赐福。':'路线先到战场入口。通过出口后会接回原目标，进场前先整备。抵达入口不会自动完成战斗。',false,'战前出口');
 else if(exit)text+=tipBox(portals.arrived(exit,model)?'已在出口外。可以直接引导到最终目标。':'这条路从场景内向外走。标记在离开前的位置，穿过出口或完成转场后再接回目标。',false,'单向出口');
 else if(crossing?.ledge)text+=tipBox(portals.arrived(crossing,model)?'已在下层落点附近，可直接前往目标。':'上段会在落差之前停下。下层路线从另一处落点开始。亲眼确认能落脚后再继续。',true,'上下两段分开看');
 else if(crossing?.manualGap)text+=tipBox('梯脚与坡面的路线分开预览。只在已站上西南侧岩坡后看最后一段。不会推测两个位置之间的跳跃。',true,'需要现场确认');
 else if(crossing?.rim)text+=tipBox('上层路线停在落差之前。先核对下一层落点，再手动下行。'+(crossing.total>1?'共 '+crossing.total+' 处大落差。每层落稳后再继续，别越层跳。':'请勿朝远处的目标直接跳下。'),true,'分层下降');
 else if(crossing?.fieldGate)text+=tipBox(options.some(k=>k.fieldGate&&portals.arrived(k,model))?'已在转场后的落点附近，可以向目标前进。':options.some(k=>k.arena)?'先用不破大桥的传送门进城，听杰廉宣告，再去海滩传送门。已经进城可以从海滩这一段开始。':'先到交互位置，再完成传送或乘升降机。只有落点附近的位置和高度都符合时，才会自动切换到目标。',false,options.some(k=>k.arena)?'祭典与战场分两段':'转场前后分开引导');
 else if(crossing?.topLift)text+=tipBox(portals.arrived(crossing,model)?'已到目标高度，确认梯子停稳后再向墙边跳。':crossing.body,true,'先在双梯旁停步');
 else if(crossing?.temporary)text+=tipBox(portals.arrived(crossing,model)?'你已在积水层，沿下层通道继续前往目标。':'这块地板会复位。先到门口石沿，等机关抬起后再查看下层路线。下层尽头的梯子通往头目门拉杆。',true,'先退回门口，再下到积水层');
 else if(crossing)text+=tipBox(portals.arrived(crossing,model)?'已在目标一侧。可以直接引导到目标。':'目标和换层处共用同一张地图。抵达传送前的位置后先完成交互或过场，换到目标一侧再继续。',false,'分段换层');
 else if(battle&&options[0].battle)text+=tipBox('战前入口在场景内。先到门外备战，进入战斗后以现场为准。');
 else if(sample.map===n.block)text+=tipBox('你已经在该场景内。通常可以直接引导到目标，遇到分隔的楼层或区域再查看其他入口。');
 for(const [j,k]of options.entries()){
   const dist=A.distance(model.pos,k.p),layer=layers[k.p[0]][0];
   text+='<article class="hero mt"><small>'+esc(layer)+' · '+(k.climb?'第 '+k.stop+' 段 · ':'')+esc(k.kind)+(k.rise?' · 上升约 '+k.rise+' 米':'')+
        (Number.isFinite(dist)?' · 直线 '+distanceText(dist):'')+'</small><h2 class="mt8">'+esc(k.name)+'</h2>'+
        (k.rim?'<p class="gold">第 '+k.stop+' / '+k.total+' 处 · 记录高差约 '+k.stepHeight+' 米</p>':'')+
       '<p>'+esc(k.body)+'</p>'+(k.climb?'':entryChecks(i,k))+(k.battle&&k.needs?.length?passageLink(i):'')+button('via-start',icon('arrow',17)+(game?'先引导到这里':'在地图上跟随这段'),(j||climb?'secondary':'primary')+' mt full',i+'|'+k.id)+approachTools(i,k)+'</article>';
 }
 if(climb)text+=tipBox('手动操作时，完成一段再选下一段。长按手柄跳过键只会切换本段，不会勾选物品、击败头目或把气流记作已解封。');
 else text+=tipBox((options.some(k=>k.annex)?'到窗台先停下。等进入下方的雕像房间再继续。':exit?'在出口外的落脚处识别到位置后，会接回最终目标。':battle?'战前段抵达门外才会切回最终目标。':crossing?.ledge?'在下层落点附近识别到位置后才会接回目标。':crossing?.topLift?'确认站到梯顶后才会接回目标。':crossing?.temporary?'识别到下层积水区的位置后才会接回目标。':crossing?'换层路线将在识别到传送后的区域时接回目标。':'到达标记附近或进入目标场景后会接回最终目标。')+'也可点「继续到目标」或长按跳过键，只结束当前这段，不会把物品记为已拿。');
 if(!game&&sample.slot<0)text+='<p class="mini mt8">手动探索没有位置记录，请自行切换到下一段。</p>';
 modal(climb?'骑马与气流':exit?'出口与走法':'入口与走法',text);
}
function focusAccess(k,withSide=true){
 if(!k||!atlas)return;
 atlas.relief.reset();atlas.relief.anchor=-1;
 atlas.focus(k.p,Math.max(5.3,Math.min(atlas.zoom,14)),withSide&&atlas.w>680?Math.min(205,atlas.w*.215):0);
}
function startAccess(key){
 const [v,id]=key.split('|'),i=Number(v),k=portals.options(i,model).find(a=>a.id===id);
 if(!k||!N[i])return;
 const original=prefs.detour?.prepGate&&prefs.detour.id===N[i].id?prefs.detour:null;
 if(original?.kind==='npc'){
   const rs=model.routeStates.get(original.key);
   if(!rs||rs.stop||rs.ended||rs.stage>original.step){toast('人物阶段已变化，请回到支线页核对。');return}
 }
 hideModal();
 if(original){
    prefs.detour=null;delete original.prepGate;prefs.tracking=original;
    if(!original.revisit&&model.passed(i)){clearTarget(false);toast('原目标已有记录，请在旅程页查看下一步。');redraw();return}
    if(mustCheck(original))original.checkpoint=true;
 }else if(tracked()!==i)assignTrack(i);
 delete prefs.tracking.chamber;delete prefs.tracking.landed;prefs.tracking.via=id;prefs.tracking.fromSame=!k.handoff&&!k.battle&&!k.shaft&&!k.exit&&!k.chainTo&&!k.annex&&k.waypoint==null&&!k.island&&sample.map===k.dest;savePrefs();linkKey='';atlas.path=null;atlas.preview=null;
 selected=i;if(paused())atlas.focusNode(i,true);else focusAccess(k);openDetail();redraw();toast(paused()?'已保留入口，先核对剧情。':(k.climb?'第 '+k.stop+' 段 · ':'第一段 · ')+k.name);
}
function finishAccess(manual=false){
 const t=prefs.tracking,k=approachNow();if(!t||!k)return false;
 if(k.stage)return chamberNext(tracked(),k,manual);
 if(k.onward){
    const next=portals.resolve(tracked(),k.onward);
    if(next&&!portals.arrived(next,model)){
       t.via=next.id;delete t.fromSame;linkKey='';savePrefs();
       if(atlas){atlas.path=null;atlas.preview=null;focusAccess(next)}
       if(manual)redraw();
       toast(k.legToast|| (k.island?'确认已传送到孤立崖台，再沿岩石下行到断桥前。':k.rim?'在「'+k.lowerName+'」站稳后，继续到下一处停步点。':'先在广场与杰廉交谈。教堂开放后，再乘升降机去海滩。'),4800);return true;
    }
 }
 if(k.chainTo){
    const next=portals.resolve(tracked(),k.chainTo);
    if(next&&!portals.arrived(next,model)){
       t.via=next.id;delete t.fromSame;linkKey='';savePrefs();
       if(atlas){atlas.path=null;atlas.preview=null;focusAccess(next)}
       if(manual)redraw();
       toast('下到长阶后继续前往双柱间的窗台。');return true;
    }
 }
 if(k.nextVia){
   const next=portals.resolve(tracked(),k.nextVia);
   if(next&&!portals.arrived(next,model)&&(manual||model.f[1252380800]===true)){
      t.via=next.id;delete t.fromSame;linkKey='';savePrefs();
      if(atlas){atlas.path=null;atlas.preview=null;focusAccess(next)}
      if(manual)redraw();
      toast('下一段前往陨石坑北缘。先确认已打倒碎星，再逐层下行。');return true;
   }
 }
 if(!manual&&game&&prefs.autoEntry&&sample.source==='live'&&!k.handoff&&!k.battle&&!k.shaft&&!k.exit){
    const next=portals.automatic(tracked(),model);
    if(next?.temporary){
       t.via=next.id;delete t.fromSame;linkKey='';savePrefs();
       if(atlas){atlas.path=null;atlas.preview=null;focusAccess(next)}
       toast('先到升降地板门口。踏一下就退回，等地板抬起。');return true;
    }
 }
 delete t.via;delete t.fromSame;
 if(enterChamber(tracked(),t)){updateChamber(tracked(),manual);return true}
 if(k.handoff&&cachedPaths.landing(tracked(),k)||(k.continues?.includes(tracked())||k.temporary||k.topLift||k.ledge||k.rim||k.annex||k.shaft||k.exit||k.id==='warp-pillar'||k.id==='farum'||k.towerLift||k.waypoint!=null)&&cachedPaths.landmark(tracked())?.[7]===k.id)t.landed=k.id;
 linkKey='';savePrefs();
 const i=tracked();
 if(atlas){
   atlas.path=null;atlas.preview=null;
   if(manual||selected===i||selected<0)atlas.focusNode(i,selected===i);
 }
 if(manual)redraw();
 toast(k.climb?'已结束骑乘引导，落稳后继续前往'+shortPlace(N[i]):k.battle?'战前引导结束。进入战斗后按游戏记录更新进度。':(k.exit?'已结束出口引导，继续前往':'入口引导已结束，继续前往')+shortPlace(N[i]));
 return true;
}
function accessHint(i){
 const via=tracked()===i&&approachNow(),n=N[i];
 if(via?.stage)return chamberCard(i,via);
 if(via){
    return '<article class="hero mt"><small>'+(via.climb?'第 '+via.stop+' 段 · ':'第一段 · ')+esc(via.kind)+'</small><h2 class="mt8">'+esc(via.name)+'</h2><p>'+esc(via.body)+'</p>'+(via.fieldGate?entryChecks(i,via):'')+approachTools(i,via)+
     '<div class="row mt">'+button('via-end',icon('next',16)+(via.nextVia?'下一段 · 陨石坑':via.onward&&portals.resolve(i,via.onward)?via.legLabel?esc(via.legLabel):via.island?'已传送 · 前往断桥':via.rim?'落稳后 · 下一层':'下一段 · 海滩传送门':via.climb?'落稳后 · 继续到目标':via.topLift?'梯顶停稳 · 继续到目标':via.shaft?'木架上落稳 · 继续':'继续到目标'),'primary spread')+ib('via-focus','axis','定位出发点')+'</div>'+button('access',via.climb?'查看骑乘路线':via.exit?'查看出口与走法':'查看入口与走法','link mt8',i)+'</article>';
 }
 if(n.block==='m11_10_00_00')return tipBox('在大地图左下角选择「大赐福」传送。还没解锁时，先在新的地表区域坐赐福，接受梅琳娜的邀请。');
 const list=portals.options(i,model),opts=list.filter(k=>!k.battle),gate=list.find(k=>k.battle);
 const battle=gate?button('access-fog',icon('flag',17)+'<span class="column"><strong>战前入口</strong><small>先到门外 · '+esc(shortPlace(n))+'</small></span>'+icon('right',16),'linkrow mt8',i):'';
 if(!opts.length)return battle;
 if(opts[0].climb){
    const k=portals.climbStart(i,model);
    return button('access',icon('route',17)+'<span class="column"><strong>骑马与气流</strong><small>'+esc(k?.name||'查看上山走法')+' · '+opts.length+' 段</small></span>'+icon('right',16),'linkrow mt8',i)+battle;
 }
 return button('access',icon('route',17)+'<span class="column"><strong>'+(opts[0].exit?'出口与走法':'入口与走法')+'</strong><small>'+esc(opts[0].name)+' · '+(opts.length>1?opts.length+' 个入口':esc(opts[0].kind))+'</small></span>'+icon('right',16),'linkrow mt8',i)+battle;
}
