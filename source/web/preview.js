const examples=JSON.parse($('atlasSamples').textContent);$('atlasSamples').remove();
const cachedPaths=AtlasPaths.collection(JSON.parse($('atlasPaths').textContent),N,()=>model?.f);$('atlasPaths').remove();
cachedPaths.tagFieldAccess(bookItems.base);
for(const [i,stop] of portals.stops){
 const n=N[i],r=cachedPaths.at(i),q=A.project(data,n.block,n.xyz),p=stop.p;
 const gated=!!n.passage?.length;
 if(gated&&(![1,4].includes(r?.[4])||n.passage.length!==r[7]?.length||!n.passage.every((j,k)=>N[j]?.test?.[0]==='f'&&String(N[j].test[1])===r[7][k])))
     throw new Error('停步位置与通路准备不匹配');
 if(!r?.[6]||N[r[0]]?.id!==stop.start||n.stand||n.markerOnly||n.trap||n.stop)
     throw new Error('停步位置缺少对应的参考线');
 const horizontal=A.distance(p,q),dy=stop.dy;
 const dir=horizontal>=1.5?AtlasWalk.compass(Math.atan2(q[1]-p[1],q[2]-p[2])*180/Math.PI)+'侧':'';
 const vertical=Math.abs(dy)>=.6?(dy>0?'上方':'下方')+'约 '+Math.abs(dy).toFixed(1)+' 米':'';
 const place=vertical?vertical+(dir?'（'+dir+'）':''):dir||'附近';
 const detail='材料标记在终点'+place+'。'+(dy<=-1.5?'先找下行的路，不要直接跳下。':dy>=1.5?'请先找上行的路，别朝标记直接跳。':'请看清通路，别对着标记直穿障碍。');
 const close=stop.gap<2.5;
 const floorStop=r[9]==='before-floor',peak=r[9]==='slope';
 if(floorStop&&(i!==10597||stop.map!=='m30_07_00_00'||dy<4.7||dy>5.2))throw new Error('升降地板与停步位置不匹配');
 if(peak&&(![11711,11712].includes(i)||dy>=-3))throw new Error('火山口与停步位置不匹配');
 const note=(floorStop?'只到尖刺升降地板前的固定通道。材料标记在'+place+'。先看清机关，地板升起后要及时离开，别站在中央等它落下。':
     peak?'从第９休息站附近骑马乘灵魂气流上山。注意坠星成兽，停在岩台观察下层，别直接跳下。'+detail:
     '')+(floorStop||peak?'':(gated?'先完成通路准备，再从'+N[r[0]].name.split('｜').at(-1)+'出发。':'')+
     (close&&Math.abs(dy)<.6?'到青色圆环后观察脚边的金色标记，看到拾取提示再确认。':detail));
 const name=(floorStop?'机关前 · ':peak?'火山岩台 · ':'')+'距材料约 '+stop.gap.toFixed(1)+' 米';
 n.halt=n.stand={...stop,name,body:note,halt:true,gated,close,floorStop,peak};
 n.approachOnly='仅到附近';
}
pointGroups.caution=supplementIds.filter(i=>fieldSite(i)&&(N[i].approachOnly||N[i].markerOnly||N[i].stop||N[i].trap));
pointGroups.halts=pointGroups.caution.filter(i=>!!N[i].halt);
pointGroups.untraced=pointGroups.caution.filter(i=>N[i].approachOnly==='仅供定位'&&!N[i].stop);
const graceNames=new Map(data.graces.map(g=>[g[2],g[0]]));
const shortPlace=n=>graceNames.get(n?.i)||(n?.name||'目标').split('｜').pop();
const network=cachedPaths.network(gracesOnly);
function gracePlan(i,via=null){
 const r=cachedPaths.at(i,via);
 if(!r||model.done(r[0]))return null;
 const possible=g=>g!==i&&model.approachGrace(i,g)&&model.canQueue(g)&&!model.missing(g).length;
 const plan=network.fromOpen(r[0],r[1],g=>g!==i&&model.done(g),possible);
 if(!plan)return null;
 return [...plan,{start:r[0],i,via,walk:r[4]||0}];
}
function graceStart(i,via=null){
 const plan=gracePlan(i,via);if(!plan)return '';
 const name=graceNames.get(plan[0].start);
 const approach=plan.slice(0,-1).reduce((n,e)=>n+network.length(e),0);
 return button('grace-plan',icon('grace',17)+'<span class="column"><strong>从已开赐福出发</strong><small>'+esc(name)+' · 分 '+plan.length+' 段 · 先走约 '+distanceText(approach)+(plan.some(e=>e.walk)?' · 含地形估算':'')+'</small></span>'+icon('right',14),'linkrow mt8',i+'|'+(via?.id||''));
}
function openGracePlan(key){
 const [value,id]=key.split('|'),i=Number(value);
 const via=id?portals.options(i,model).find(q=>q.id===id):null;
 if(!N[i]||id&&!via)return;
 const legs=gracePlan(i,via);
 if(!legs)return toast('赐福记录有变化，重新查看目标即可。');
 graceHop(0,legs);
}
function graceHop(k,legs=examples.rows[exampleCount]?.legs){
 const leg=legs?.[k];if(!leg)return;
 const row=leg.scene?chamberRecord(leg):leg.record||leg.threshold?network.readLeg(leg):cachedPaths.read(leg.i,leg.via);
 if(!row)return;
 endStudy(true);examples.rows[exampleCount]={...row,legs,hop:k};
 exampleMenu(exampleCount);
}
function hopControls(row){
 if(!row.legs)return '';
 if(row.room)return chamberPicker(row);
 const c=row.hop,legs=row.legs,door=legs.some(v=>v.threshold),goal=legs.at(-1),title=goal.via?'入口 · '+goal.via.name:shortPlace(N[goal.i]);
 return '<div class="roadbook">'+(c?ib('grace-hop','left','上一段路线',c-1):'<span style="width:36px"></span>')+
    '<select id="graceLeg" aria-label="从已开赐福分段前往">'+legs.map((v,j)=>'<option value="'+j+'" '+(j===c?'selected':'')+'>'+esc((j+1)+' / '+legs.length+'　'+(v.threshold?'入口内侧':graceNames.get(v.start))+' → '+(v.via?'入口 · '+v.via.name:v.threshold?graceNames.get(v.i)+'赐福':shortPlace(N[v.i]))+(v.gap?'（到附近）':v.walk?'（含估算）':''))+'</option>').join('')+
    '</select>'+(c<legs.length-1?ib('grace-hop','right','下一段路线',c+1):'<span style="width:36px"></span>')+'</div>'+
    '<p class="mini mt8">目的地 · '+esc(title)+'。'+(door?(legs[0].via?'门外和门内分开预览，需自行通过入口。':'请先进入场景。')+'到达后请先触碰赐福。':'每一段都以赐福为起点，到达后请先触碰赐福。')+'仅预览，不改变当前引导。</p>';
}
// Fast offline reference only. A live navigation packet is always authoritative.
function referenceRoute(i){
 if(atlas.preview!=null)return;
 const p=atlas.path;
 if(game||i<0){
    if(p?.reference!=null)atlas.path=null;
    return;
 }
 const via=atlas.via,aim=via?via.p:N[i].halt?.p||(cachedPaths.stance(i)?N[i].stand.p:model.pin(i));
 // Keep hypothetical paths in a deliberate preview until the entrance is known open.
 if(((!via||via.battle)&&N[i]?.passage?.length&&passageNext(i)>=0)||(via?.exit&&via.needs.some(j=>!model.done(j)))){
   if(p?.reference!=null)atlas.path=null;
   return;
 }
 const crossed=!via&&prefs.tracking?.landed&&portals.resolve(i,prefs.tracking.landed);
 const transferred=crossed&&cachedPaths.landing(i,crossed);
 // For a new traveller the church is further ahead than the first field grace.
 // Other landmarks require an explicit preview. Never turn them into false starts.
 const initial=!via&&N[i].id==='native.grace.76101'&&!model.done(i)&&!model.done(ref('native.grace.76100'))&&cachedPaths.landmark(i);
 const room=portals.rooms.current(i,prefs.tracking);
 const origin=!via&&cachedPaths.landmark(i);
 const upper=origin&&origin[10]==='roofs'&&!cachedPaths.at(i)&&origin;
 const lower=origin&&origin[10]==='window'&&model.precise&&sample.map===origin[1]&&sample.xyz?.[1]<-572&&sample.xyz?.[1]>-604&&origin;
 const platform=origin&&origin[10]==='statue'&&prefs.tracking?.landed==='siofra-daggers'&&origin;
 const landed=origin&&crossed&&crossed.id===origin[7]&&(crossed.temporary||crossed.ledge||crossed.rim||crossed.annex||['pillar','bridge','spot','mechanism','shaft','valley','loft','arrival'].includes(origin[10]))&&origin;
 const landmark=initial||upper||lower||platform||landed||(origin?.[10]==='cellar'&&origin);
 const source=room?.code||via?.balcony||transferred||landmark||cachedPaths.at(i,via);
 if(p?.reference===i&&p.source===source&&p.viaId===via?.id&&A.distance(aim,p.goal)<.05)return;
 const record=room?chamberRecord(room):via?.balcony?sillRoute(i,via):transferred?cachedPaths.fromLanding(i,crossed):landmark?cachedPaths.fromLandmark(i):cachedPaths.read(i,via);
 if(!record){if(p?.reference!=null)atlas.path=null;return}
 const goal=A.project(data,record.map,record.points.at(-1));
 if(A.distance(goal,aim)>7.5){if(p?.reference!=null)atlas.path=null;return}
 atlas.route(record.map,record.points,record.actions);
 if(atlas.path){
    Object.assign(atlas.path,{reference:i,source,record,origin:record.originCaption,transfer:record.transfer,actionEstimate:record.actionEstimate,viaId:via?.id,start:ref(record.start),goal:aim.slice(),gap:record.gap,walkOnly:record.walkOnly,branch:record.branch});
 }
}
const outlineCache=new WeakMap();
function pickupDirections(i,body){
 if(typeof body!=='string'||!/^在.{1,25}拾取.{1,50}，检查发光的尸体和宝箱。$/.test(body))return body;
 const n=N[i],raw=cachedPaths.at(i);
 // Do not give a generic route before a lock, an exterior entrance, or
 // an event that changes the item location.
 if(!raw||n.approx||n.departure||n.places||n.passage?.length&&passageNext(i)>=0||raw[6])return body;
 let note=outlineCache.get(raw);
 if(note===undefined){
    const r=cachedPaths.read(i),from=N[raw[0]];
    if(!r||!from||r.partial)return body;
    const ds=AtlasWalk.lengths(r.points);
    const legs=AtlasWalk.route(r.points,ds,[...r.actions].sort((a,b)=>a[0]-b[0]||a[1]-b[1]),r.map,r.branch??-1);
    const outline=AtlasWalk.outline(legs,(k,y)=>AtlasElevation.caption(k,y));
    const basis=r.walkOnly?'按地形估算':r.actionEstimate?'含动作估算':r.branch!=null?'末段为估算':'沿参考线';
    const total=ds.at(-1);
    const intro=legs.length===2&&legs[0].type==='walk'&&total>=3?(basis==='沿参考线'?'沿参考线':basis+'，'):basis+(total<.5?'':'约 ')+AtlasWalk.meters(total)+'。';
    note=outline?'从「'+(graceNames.get(raw[0])||shortPlace(from))+'」赐福出发，'+intro+outline:'';
    outlineCache.set(raw,note);
 }
 return note?note+body.replace('在地图标注处拾取','到标记附近找拾取光点，拿到').replace('，检查发光的尸体和宝箱。','。'):body;
}
function onPath(i){
 const p=atlas?.path;
 return !game&&p?.reference===i&&!paused()&&p.progress&&p.record&&p.cue?p:null;
}
function walkingCard(i){
 const p=onPath(i);if(!p)return '';
 const c=p.cue,description=c.now+(c.next?'，'+c.next:'');
 const remaining=c.remaining>.5?' · 沿线余 '+AtlasWalk.meters(c.remaining):'';
 const label=p.gap?'附近估算':p.actionEstimate||p.walkOnly?'地形估算':p.branch!=null?'末段估算':'参考线';
 const origin=p.progress.score>2?'存档在路线附近':'从存档位置接着走';
 return button('walk-from-here',icon('arrow',18)+'<span class="column"><strong>'+esc(description)+'</strong><small>'+esc(origin+' · '+label+remaining)+'</small></span>'+icon('right',15),'linkrow mt8',i);
}
function continueWalk(i){
 const p=onPath(i);if(!p)return toast('存档位置已变化，请重新查看目标。');
 const r=p.record;
 endStudy(true);examples.rows[exampleCount]=r;
 exampleMenu(exampleCount);
 preview?.here();
}
function savedOnRoute(){
 const p=atlas.path;
 if(!p||game||p.reference==null)return;
 const xyz=AtlasWalk.localXYZ(data,A,model,p.map);
 if(!xyz){p.progress=null;p.cue=null;p.closestTo=null;return}
 const k=xyz.join(',')+'|'+Pad.gameKeys();
 if(p.closestTo===k)return;
 p.closestTo=k;
 p.progress=AtlasWalk.nearby(p.positions,p.lengths??=AtlasWalk.lengths(p.positions),xyz);
 p.cue=null;
 if(p.progress&&p.record){
   const steps=p.steps??=AtlasWalk.route(p.positions,p.lengths,[...p.record.actions].sort((a,b)=>a[0]-b[0]||a[1]-b[1]),p.map,p.branch??-1);
   p.cue=AtlasWalk.cue(steps,p.progress.at,(type,dy)=>AtlasElevation.caption(type,dy,Pad.gameKeys()),p.record.partial);
   if(p.cue&&p.progress.score>2){
      p.cue.now='先看清地形，回到参考线附近';p.cue.next='';
   }
 }
}
function fitFollowPath(){
 if(!atlas.path)return;
 hideSide();atlas.setLayer(atlas.path.layer);atlas.relief.reset();
 atlas.fitRoute();
 if(touchLayout())toggleRail(false);
 redraw();
}
function sillRoute(i,k){
 if(!k?.balcony||!k.only.includes(i))return null;
 if(k.climb)return {cached:true,manual:true,landmark:true,walkOnly:!!k.balcony.terrain,passageKind:'climb',originCaption:k.origin,originNote:'这段地面路线止于下一股气流，先落稳再寻找起跳处。',entrance:k.id,doorName:k.name,to:N[i].id,map:k.dest,points:k.balcony.points,actions:k.balcony.actions};
 if(k.ledge)return {cached:true,manual:true,landmark:true,passageKind:'shelf',originCaption:k.origin,originNote:k.body,entrance:k.id,doorName:k.name,to:N[i].id,map:k.dest,points:k.balcony.points,actions:k.balcony.actions};
 if(k.rim)return {cached:true,manual:true,landmark:true,passageKind:'shelf',originCaption:k.origin,originNote:'沿这一层到下一个停步点，先确认下方的落点。',entrance:k.id,doorName:k.name,to:N[i].id,map:k.dest,points:k.balcony.points,actions:k.balcony.actions};
 if(!k.annex)return null;
 return {cached:true,manual:true,landmark:true,passageKind:'sill',originCaption:'螺旋塔下方的长石阶',originNote:k.body,
    entrance:k.id,doorName:k.name,to:N[i].id,map:k.map,points:k.balcony.points,actions:k.balcony.actions};
}
function openSill(key){
 const [v,id]=key.split('|'),i=Number(v),r=sillRoute(i,portals.resolve(i,id));if(!r)return;
 endStudy(true);examples.rows[exampleCount]=r;exampleMenu(exampleCount);
}
function descent(i,k){
 if(!k?.crater||!k.descent||!portals.resolve(i,k.id))return null;
 return {cached:true,manual:true,partial:true,landmark:true,passageKind:'crater',originCaption:k.name,
   originNote:'击败碎星后沿浮石逐层下行。这里上下重叠，先检查下一层岩面与落点，切勿直接跳到线尾。',
   hint:'这段参考线在陨石坑北侧岩台结束。沿洞口走进破楼，进入地下地图后再接续屋顶路线。',
   map:k.descent.map,points:k.descent.points,actions:k.descent.actions,to:N[i].id,doorName:'陨石坑北侧岩台'};
}
function openDescent(key){
 const [v,id]=key.split('|'),i=Number(v);
 const r=descent(i,portals.resolve(i,id));if(!r)return;
 endStudy(true);examples.rows[exampleCount]=r;exampleMenu(exampleCount);
}
function cliffAhead(row){
 const i=ref(row.to),k=portals.resolve(i,row.entrance);
 if(row.passageKind==='window'){
    return button('landmark-view',icon('route',16)+'先看上层 · 破楼入口到唤勾指药','soft full mt8',1895);
 }
 if(row.passageKind==='crater')return landmarkButton(i,portals.resolve(i,'crater'));
 if(k?.crater){
   return button('descent',icon('route',16)+'下一段 · 沿浮石下到北侧岩台','soft full mt8',i+'|'+k.id);
 }
 if(k?.manualGap)return tipBox(k.body,true,'先到梯脚 · 中间约 11 米未连通')+landmarkButton(i,k);
 if(k?.rim){
    const next=k.onward&&portals.resolve(i,k.onward);
    return tipBox(k.body,true,'到此先停下 · 高差约 '+k.stepHeight+' 米')+
       (next?button('sill',icon('route',16)+'落稳后 · 从'+esc(k.lowerName)+'继续','soft full mt8',i+'|'+next.id):landmarkButton(i,k));
 }
 if(k?.island&&k.onward)return tipBox(k.body,false,'使用传送门')+upperButton(i,portals.resolve(i,k.onward));
 if(k?.atGoal===i)return tipBox(k.atGoalNote,false,'到达后就近检查');
 if(k?.continues?.includes(i))return landmarkButton(i,k);
 if(row.passageKind==='arrival')return upperButton(i,portals.resolve(i,row.originDoor));
 if(k?.id==='farum'||k?.id==='warp-pillar')return landmarkButton(i,k);
 if(k?.climb){
    const next=k.onward&&portals.resolve(i,k.onward);
    const kind=next?.balcony?'sill':next&&cachedPaths.at(i,next)?'via-path':null;
    return tipBox(k.body,!k.breakSeal,k.breakSeal?'看到解封提示后再出发':'上马跳到高处 · 约 '+k.rise+' 米')+
      (next?button(kind||'access',icon('route',16)+'下一段 · '+esc(next.name),'soft full mt8',kind?i+'|'+next.id:i):'')+
      (cachedPaths.landing(i,k)?button('landing-view',icon('route',16)+'落稳后 · 从高处走到目标','soft full mt8',i+'|'+k.id):'');
 }
 if(k?.fieldGate){
    const next=k.onward&&portals.resolve(i,k.onward);
    const route=next&&cachedPaths.at(i,next);
    return tipBox(k.body,!!k.arena||!!next,k.arena?'海滩到战场':k.kind)+
      (next?button(route?'via-path':'access',icon('route',16)+'第二段 · 从广场前房间到海滩','soft full mt8',route?i+'|'+next.id:i):'')+
      (cachedPaths.landing(i,k)?button('landing-view',icon('route',16)+'下一段 · 从落脚处走到目标','soft full mt8',i+'|'+k.id):'');
 }
 if(k?.nextVia&&cachedPaths.at(i,portals.resolve(i,k.nextVia))){
   return button('via-path',icon('route',16)+'下一段 · 从赐福前往陨石坑北缘','soft full mt8',i+'|'+k.nextVia);
 }
 if(k?.chainTo)return tipBox(k.body,true,'在长阶上方停步')+button('sill',icon('route',16)+'第二段 · 长阶到双柱窗台','soft full mt8',i+'|'+k.chainTo);
 if(k?.annex)return upperButton(i,portals.resolve(i,'spire-stop'))+landmarkButton(i,k);
 if(k?.topLift)return tipBox(k.body,true,'停在横梁上，不要往下跳')+landmarkButton(i,k);
 if(k?.shaft)return tipBox(k.body,true,'先检查井壁上的落脚点')+landmarkButton(i,k);
 if(k?.ledge)return tipBox(k.body,true,'到此先停下')+landmarkButton(i,k);
 if(['ledge','impaler','rim','loft','shaft'].includes(row.passageKind)){
   const before=portals.resolve(i,row.originDoor);
   if(before)return tipBox(before.body,true,'上层走法')+upperButton(i,before);
 }
 if(k?.temporary)return tipBox(k.body,true,'只到地板前的石沿')+landmarkButton(i,k);
 if(k?.ritual)return tipBox(N[i].inStorm?'本段停在躺下的位置。过场后在安全处使用米凯拉的针，无需先击败龙王或靠近中央。解除后本周目无法再选择癫火结局。':'在凹槽中躺下，等过场把你送入竞技场。打败龙王后，才能去中央点亮赐福。',true,'躺下进入风暴');
 if(k?.towerLift)return tipBox(k.body,false,'乘梯到塔内')+landmarkButton(i,k);
 if(k?.waypoint!=null)return landmarkButton(i,k);
 if(row.passageKind==='roofs'&&i===1895)return button('landmark-view',icon('route',16)+'看下层 · 到诺克隆恩首个赐福','soft full mt8',1899);
 return '';
}
function openLandmark(i){
 const r=cachedPaths.fromLandmark(i);if(!r)return;
 endStudy(true);examples.rows[exampleCount]=r;exampleMenu(exampleCount);
}
function exitPreview(i,id){
 const k=portals.resolve(i,id);
 const before=k.needs.length?'按已完成「'+k.needs.map(j=>shortPlace(N[j])).join(' → ')+'」的情况预览。':'';
 return tipBox(before+'此段止于离开前的「'+k.name+'」。'+k.body,k.needs.some(j=>!model.done(j)),'出口前半程')+landmarkButton(i,k);
}
function upperButton(i,k){
 if((k?.rim||k?.ledge)&&k.balcony)return button('sill',icon('route',16)+'上段 · '+esc(k.name),'soft full mt8',i+'|'+k.id);
 if(!k||!cachedPaths.at(i,k))return '';
 return button('via-path',icon('route',16)+'上段 · '+esc(k.name),'soft full mt8',i+'|'+k.id);
}
function landmarkButton(i,via=null){
 const r=cachedPaths.landmark(i);
 if(!r||via&&via.id!==r[7])return '';
 const prior=!via&&['ledge','impaler','rim','loft','shaft'].includes(r[10])?upperButton(i,portals.resolve(i,r[7])):'';
 const message={
   rim:'下段 · 落稳后继续',ledge:'下段 · 落稳后继续',impaler:'落到积水层后 · 三维预览',
   window:'落到下层后 · 三维预览',statue:'断裂雕像 · 两次下落',roofs:'破楼与屋顶 · 三维预览',
   well:'井底开门后 · 毒池路线',plaza:N[i].passage?.length?'雕花双开门开启后 · 祭台路线':'窗台之后 · 塔之镇路线',
   table:'从壁炉走到桌沿',arrival:'进入场景后 · 三维预览',loft:'梯顶停稳后 · 跳到凹室',shaft:'井内下层 · 两段落差',cellar:'开门后 · 宝箱房内',valley:'龙洞出口 · 山谷路线',
   mechanism:'通路开启后 · 三维预览',spot:'从地标出发 · 三维预览',
   nokstella:'上层石阶到窗洞 · 三维预览',column:'木梯到环形石柱 · 三维预览',buttress:'穿过飞扶壁 · 骑马路线',
   pillar:'从高地出发 · 三维预览',bridge:'初次抵达 · 长石桥路线'
 }[r[10]]|| (via?'到达后 · 步行预览':N[i].id==='native.grace.76101'?'初次到访 · 步行预览':'从地标出发 · 步行预览');
 return prior+button('landmark-view',icon('route',17)+'<span class="column"><strong>'+message+'</strong><small>从 '+esc(r[4])+' 出发</small></span>'+icon('right',15),'linkrow mt8',i);
}
function openLanding(key){
 const [v,id]=key.split('|'),i=Number(v);
 const k=portals.resolve(i,id);
 const r=cachedPaths.fromLanding(i,k);if(!r)return;
 endStudy(true);examples.rows[exampleCount]=r;exampleMenu(exampleCount);
}
function openCached(i,via=null,after=false){
 const r=after?cachedPaths.after(i):cachedPaths.read(i,via);if(!r)return;
 endStudy(true);
 examples.rows[exampleCount]=r;
 exampleMenu(exampleCount);
}
const acts=AtlasElevation.labels;
function entranceTitle(row){
 const k=portals.resolve(ref(row.to),row.entrance);
 if(k?.temporary||k?.ledge||k?.chainTo||k?.annex||k?.handoff||k?.waypoint!=null||k?.battle||k?.exit)return k.kind+' · '+row.doorName;
 return '入口 · '+row.doorName;
}
function exampleMenu(i=7){
 if(!examples.rows[i])return;
 const row=examples.rows[i],points=row.points,first=points[0],last=points.at(-1),actions=row.actions;
 const name=k=>shortPlace(N[ref(k)]);
 const distances=AtlasWalk.lengths(points);
 const len=distances.at(-1),extent=Math.max(1,Math.round(len*100));
 const from=N[ref(row.start)],unlocked=from&&gracesOnly.has(from.i)&&model.done(from.i);
 const gate=row.entrance&&portals.resolve(ref(row.to),row.entrance);
 const joint=Number.isInteger(row.branch)?row.branch:-1;
 const ordered=[...actions].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 const maneuvers=ordered.filter(q=>!AtlasElevation.passive(q[2]));
 const jumps=maneuvers.length?maneuvers:ordered;
 const steps=AtlasWalk.route(points,distances,ordered,row.map,joint);
 const here=AtlasWalk.nearby(points,distances,AtlasWalk.localXYZ(data,A,model,row.map));
 const legLabel=s=>AtlasWalk.describe(s,(type,dy)=>AtlasElevation.caption(type,dy,Pad.gameKeys()),row.partial);
 const el=last[1]-first[1],z=el<0?'净下降 ':'净上升 ';
 modal(row.room?'传送箱与楼层 · 分段预览':row.legs?(row.legs.some(v=>v.threshold)?'入口分段预览':'从已开赐福出发'):row.dynamic?'本机路线预览':row.gap?'估算到目标附近':row.actionEstimate?'地形与动作估算':row.walkOnly?'地形步行估算':row.cached?'三维路线预览':'离线三维路线示例',(row.legs?hopControls(row):'<select class="full" id="exampleSelect" aria-label="示例路线">'+examples.rows.map((r,j)=>
   '<option value="'+j+'" '+(i===j?'selected':'')+'>'+esc((r.threshold?'门内 · '+r.entryName:r.dynamic?'本机 · '+r.caption:(r.cached?'当前 · ':'')+(r.originCaption||name(r.start)))+' → '+(r.doorName?entranceTitle(r):name(r.to)))+'</option>').join('')+'</select>')+
  cliffAhead(row)+(row.stand?standTip(ref(row.to),true):'')+(row.landmark?tipBox(row.originNote+(row.walkOnly&&!row.originNote.includes('估算')?' 路线按相连的地面估算，请核对现场通路。':''),row.passageKind==='window','从'+row.originCaption+'出发')+
     (row.landmarkStep!=null?button('landmark-step',icon('pin',16)+' 查看起点步骤 · '+esc(shortPlace(N[row.landmarkStep])),'soft full mt8',row.landmarkStep):''):'')+
  (row.climb?tipBox('先借气流跃上平台。参考线从高处开始，落稳后核对路线和实际位置。',false,'骑马起跳之后'):row.transfer?tipBox('起点为「'+row.originCaption+'」的落脚位置。先完成传送或过场，再按这段参考线行走。',false,'换层以后'):'')+
  (row.groundEstimate?tipBox('原记录有一段采样点相距较远，已按相邻的可行走地面估算中间的步行路线。经过门洞或上下坡时注意现场状况。',false,'含地形估算'):'')+
  (row.cached&&!row.legs&&!row.transfer&&!row.landmark?'<div class="where mt8">'+icon('grace',15)+esc(name(row.start))+' · '+(sample.slot===-1?'假设已经到达起点':unlocked?'已开启起点':'尚未确认开启此处赐福')+'</div>':'')+
    (row.threshold?tipBox('从「'+row.entryName+'」内侧起步，'+(row.actions.some(v=>/^lift/.test(v[2]))?'留意升降平台的位置，勿直接跳入井道。':'请确认门和封印已开启。')+(row.walkOnly?'本段按相连地面估算。':''),false,'门内到赐福'):'')+
  (gate?.ledge||gate?.temporary||gate?.topLift||gate?.shaft||gate?.chainTo||gate?.annex||gate?.fieldGate?'':gate?.exit?exitPreview(ref(row.to),row.entrance):gate?.battle?tipBox('终点在战斗入口外。进入战斗后自行应对。'+(N[ref(row.to)]?.passage?.length?'预览按通路已开启计算。':''),false,'战前入口')+passageLink(ref(row.to)):row.entrance?tipBox('此段终点为「'+row.doorName+'」。抵达后再前往「'+name(row.to)+'」。',false,'前半程'):'')+
  (row.conditional?tipBox('按以下步骤已完成的情况计算。'+N[ref(row.to)].passage.map(j=>shortPlace(N[j])).join(' → ')+'。先核对现场条件。',passageNext(ref(row.to))>=0,'通路开启后')+passageLink(ref(row.to)):row.cached&&!row.entrance&&!row.threshold&&N[ref(row.to)]?.passage&&passageNext(ref(row.to))>=0?tipBox('这条路线可能经过尚未开启的机关。查看通路准备，先完成途中步骤。',true,'注意通行条件')+passageLink(ref(row.to)):'')+
  (row.actions.some(a=>a[2]==='collapse')?tipBox('走到标出的可坍塌地板上，停下等它自行塌落。没有触发就原路退回，切勿从边缘跳下。',true,'机关落差'):'')+
  (row.actions.some(a=>a[2]==='beam')?tipBox('沿横梁走到塌陷机关处，站稳等横梁塌落。没有触发就退回，别从横梁边缘起跳。',true,'横梁机关'):'')+
  (row.actions.some(a=>a[2]==='horn_pit')?tipBox('穿过拱门沿长阶登上牛头巨石，核对两角中间正前方的紫雾。只有这里是通往深紫花园的剧情入口，落地准备迎战融泥骑士。',true,'牛头双角之间'):'')+
  (row.actions.some(a=>a[2]==='dragon_pit')?tipBox('在龙洞尽头确认留言、火盆和雾气笼罩的剧情深坑。落到坑底后先找雾门旁的尸体。其他深坑不要试跳。',true,'龙洞特殊落点'):'')+
  (row.actions.some(([a,b,k])=>k==='spring_landing'||(['spring','spiritspring','torrent_spring_drop'].includes(k)&&points[b][1]-points[a][1]< -13))?tipBox('先在崖边停下。确认下方有可用的白色气流，再骑灵马对准气流中心下降。徒步或偏离气流都会有坠落风险。',true,'骑马借气流下行'):'')+
  (row.actions.some(a=>a[2]==='hall_wind')?tipBox('确认大厅开口下有白色风柱，骑上灵马利用气流降落。看不见风柱时先停下检查位置。',true,'灵马下行'):'')+
  (row.actions.some(a=>a[2]==='cage_roof')?tipBox('吊碗荡近后，先找下方悬挂铁笼的顶面。在笼顶站稳，转身找壶房地面，别从吊碗直接跳到底层。',true,'分两段落下'):'')+
  (row.actions.some(a=>a[2]==='ledge_check')?tipBox('这段存在大落差，不能据此判断落点是否安全。停下核对附近的机关、道路和其他入口。',true,'请勿盲跳'):'')+
  (row.actionEstimate&&!row.groundEstimate?tipBox('地形与已标注动作组合估算。'+(row.actions.some(a=>a[2]==='lift')?'到开关旁先呼叫升降机，等平台就位再上去，不要跳进井道。':'')+(row.actions.some(a=>a[2]==='mount_jump')?'含骑马跳跃，先确认能召唤托雷特。':'')+'请核对落点、门和机关。路线不通时，可在桌面版换起点计算。',true,'动作估算'):'')+
  (row.walkOnly&&!row.gap&&!row.threshold&&!row.landmark?tipBox('只按相连的地面估算，未核对现场障碍和机关。若实地不通，请按文字提示或在桌面版重新算路。',false,'步行参考'):'')+
  (joint>=0?tipBox('从约 '+distanceText(distances[joint])+' 处开始，蓝色线段沿相连的可走地面估算，无法预知机关状态。',false,'留意末段'):'')+
  (row.partial?tipBox(row.hint||'当前路线仅能走到中途或地图入口，接下来请按传送、机关或任务提示继续。',true,'只预览当前路段'):'')+
  '<div class="between wrap mt">'+tag('沿线约 '+(len<10?len.toFixed(1)+' 米':distanceText(len)),'gold')+tag(z+Math.abs(el).toFixed(1)+' 米')+tag(points.length+(row.cached?' 个预览点':' 个路径点'))+tag(actions.length+' 个动作')+'</div>'+
  '<canvas id="projection" aria-label="三维路线，拖动旋转，滚轮调整比例" style="display:block;width:100%;height:clamp(205px,35.5vh,420px);margin-top:14px;border-radius:8px;touch-action:none;cursor:grab"></canvas>'+
  '<div class="roadbook mt8">'+ib('leg-prev','left','上一段走法')+
  '<select id="legSelect" aria-label="分段走法">'+steps.map((s,n)=>'<option value="'+n+'">'+(n+1)+' / '+steps.length+'　'+(s.at>.5?Math.round(s.at)+' 米处':'起点')+' · '+esc(legLabel(s))+'</option>').join('')+'</select>'+ib('leg-next','right','下一段走法')+'</div>'+
  '<div class="between wrap mt8" id="cameraBar">'+button('camera-auto','<span id="autoLabel">播放路线</span>','soft','','沿参考线演示，不操作游戏')+
  button('camera-rate','<span id="autoRate">1×</span>','link','','改变演示速度')+button('camera',icon('axis',16)+'<span id="cameraLabel">跟随预览</span>','soft','', '切换全景与跟随视角')+
  button('camera-terrain',icon('relief',15)+'<span id="surfaceLabel">加载地形</span>','soft')+button('camera-reset','复位视角','link')+'</div>'+
  '<canvas id="heights" aria-label="沿途高度变化，点按或拖动查看对应位置" title="沿线高度相对于起点，点按或拖动跳转"></canvas>'+
  '<div class="row mt8"><span id="pointNo" class="small gold">起点</span><input style="accent-color:var(--gold)" type="range" class="spread" min="0" max="'+extent+'" id="seek" aria-label="沿路线移动" value="0">'+(ordered.length?ib('act-prev','left','上一个动作'):'')+button('act-next',(ordered.length?'下个动作':'到达终点'),'soft')+'</div>'+
  (here?button('leg-here',icon('focus',15)+(sample.source==='live'?'定位到角色附近':'跳到存档位置附近')+' · 沿线余 '+AtlasWalk.meters(here.remaining),'link mt8'):'')+
  '<div id="walkHint" class="small mt8"></div>'+
  '<p class="mini mt8">播放只在此预览中沿线移动。动作处稍停，移动进度可暂停。走法按地图上北下南和前进方向估算。选一段可定位，点按高度图可跳转。拖动旋转，滚轮缩放。手柄提示按游戏默认键位。金色为步行，橙色为跳跃或下落，青色为梯子和升降机。地形按高度分层示意。'+(row.dynamic?(row.manual?'按初始机关状态估算。':'按存档记录估算。')+'实际走法可能随现场变化。':row.landmark?'起点取自标出的地标，与角色实际位置无关。':row.transfer?'从换层出口按连通地面估算。':row.conditional?'按上方通路条件估算。请确认已经解锁。':row.cached?'从赐福按初始机关状态估算。请结合当前门锁、升降机和剧情进度。':'模拟起点，使用本机地图离线计算。')+'</p>'+
  (native&&!game&&!row.room?button(row.entrance?'via-study':'study','换一个起点','link mt8',row.entrance?ref(row.to)+'|'+row.entrance:ref(row.to)):'')+
  '<div class="actiongrid">'+button('preview-map',icon('map')+'放到地图上','primary',i)+(row.room?button('chamber-start',icon('arrow')+'从本段接着走','secondary',ref(row.to)+'|'+row.legs[row.hop].origin):row.entrance?button('via-start',icon('arrow')+(gate?.annex?'前往窗台':gate?.temporary?'先到石沿':gate?.chainTo||gate?.ledge?'先到落差前':gate?.exit?'先到出口':gate?.battle?'先到门外':'先到入口'),'secondary',ref(row.to)+'|'+row.entrance):button('inspect',icon('pin')+'查看终点','secondary',ref(row.to)))+'</div>',true);
 const c=$('projection'),ctx=c.getContext('2d'),seek=$('seek');let yaw=-.72,pitch=.59,size=1,j=0;
 const fixedCenter=first.map((_,k)=>{const a=points.map(p=>p[k]);return (Math.min(...a)+Math.max(...a))/2});
 const radius=Math.max(.1,...points.map(p=>Math.hypot(...p.map((q,k)=>q-fixedCenter[k]))));
 const bottom=Math.min(...points.map(p=>p[1]))-radius*.05;
 const dawn=daylight();
 const colors=Array(points.length).fill(dawn?'#98610e':'#f2c778');
 if(joint>=0)colors.fill(dawn?'#175b9d':'#80d0ff',joint+1);
 let follow=false,queued=false,lastTime=0,freeze=0,playing=false,rate=1,runId=0,at=0,current=first;
 let released=false;
 const onScreen=()=>!released&&$('projection')===c;
 const schedule=()=>{if(!queued){queued=true;requestAnimationFrame(()=>{queued=false;if(onScreen())draw()})}};
 const surface=new SurfaceView(row.map,points,schedule,onScreen);
 for(const [a,b,kind]of actions){
   if(kind==='walk_gap')continue;
   for(let k=a;k<=b;k++)colors[k]=['ladder','lift','lift_a','lift_b'].includes(kind)?(dawn?'#03776b':'#7fe6c5'):(dawn?'#c74019':'#fa8d60');
 }
 function stamp(){
   const playText=playing?'暂停播放':at>=len?'重新播放':at>0?'继续播放':'播放路线';
   const changed=$('autoLabel').textContent!==playText;
   $('autoLabel').textContent=playText;
   if(changed&&gamePanel?.theater())gamePanel.prompts();
   $('autoRate').textContent=rate+'×';
   $('autoLabel').closest('button').setAttribute('aria-pressed',String(playing));
 }
 function pause(){
   if(!playing)return;
   playing=false;runId++;
   if(onScreen())stamp();
 }
 function toMeter(m){
   ({current,j,at}=AtlasElevation.cursor(points,distances,m));
   seek.value=Math.round(at*100);
 }
 function toggleReplay(){
   if(playing)return pause();
   if(!onScreen()||len<.01)return;
   if(at>=len-.002)toMeter(0);
   playing=true;stamp();lastTime=0;freeze=0;
   if(c.getBoundingClientRect().bottom<90)c.scrollIntoView({block:'center'});
   const id=++runId;
   const advance=now=>{
     if(!onScreen()||!playing||runId!==id)return;
     if(document.hidden||!$('padChoice').hidden)return pause();
     if(!lastTime)lastTime=now;
     const elapsed=Math.min(.125,(now-lastTime)/1000);
     if(elapsed>=.036){
        lastTime=now;
        if(now>=freeze){
           const next=at+elapsed*rate*Math.min(7,Math.max(1.5,len*.19));
           const hold=maneuvers.find(([a])=>distances[a]>at+.0001&&distances[a]<=next);
           if(hold)freeze=now+1150;
           toMeter(hold?distances[hold[0]]:next);
           if(at>=len)pause();
           draw();
        }
     }
     if(playing)requestAnimationFrame(advance);
   };
   requestAnimationFrame(advance);
 }
 function selectPoint(k,immediate=false){
  pause();
  j=Math.min(points.length-1,Math.max(0,k));
  current=points[j];at=distances[j];seek.value=Math.round(at*100);if(immediate)draw();else schedule();
 }
 const legPicker=$('legSelect');
 let picked=-1;
 function showLeg(number){
   picked=Math.min(steps.length-1,Math.max(0,number));
   selectPoint(steps[picked].a,true);
   if(c.getBoundingClientRect().bottom<96)c.scrollIntoView({block:'center'});
 }
 legPicker.onchange=()=>showLeg(Number(legPicker.value));
 const drawHeights=AtlasElevation.graph($('heights'),points,distances,ordered,colors,selectPoint);
 function draw(){
  if(!onScreen())return;
  if(!playing)stamp();
  const compact=gamePanel?.theater();
  if(!compact)drawHeights(j,at,current[1]);else gamePanel.filmUpdate(at/Math.max(len,.01));
  seek.dataset.index=String(j);
  seek.setAttribute('aria-valuetext','已走 '+Math.round(at)+' 米，共 '+Math.round(len)+' 米');
  const dpr=Math.min(devicePixelRatio,compact?Math.max(1,Math.sqrt(3900000/Math.max(1,c.clientWidth*c.clientHeight))):2.5,2.5),W=c.clientWidth,H=c.clientHeight;
  if(c.width!==Math.floor(W*dpr)||c.height!==Math.floor(H*dpr)){c.width=W*dpr;c.height=H*dpr}
  ctx.setTransform(dpr,0,0,dpr,0,0);
  const center=follow?current:fixedCenter;
  const ct=Math.cos(yaw),st=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
  const r=follow?Math.min(radius,Math.max(9,Math.min(23,radius*.29))):radius;
  const s=Math.min(W*.43,H*.427)/r*size;
  function xy(p){
    const x=p[0]-center[0],y=p[1]-center[1],z=p[2]-center[2],u=x*ct-z*st,v=x*st+z*ct;
    return [W/2+u*s,H*.49-s*(y*cp+v*sp)];
  }
  const shade=ctx.createRadialGradient(W*.49,H*.48,H*.12,W*.5,H*.48,W*.62);
  shade.addColorStop(0,dawn?'#fffdf0':'#1a302c');shade.addColorStop(1,dawn?'#d3ded2':'#081312');
  ctx.fillStyle=shade;ctx.fillRect(0,0,W,H);ctx.lineCap='round';ctx.lineJoin='round';
  const line=(p,q,color,w)=>{ctx.strokeStyle=color;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(...xy(p));ctx.lineTo(...xy(q));ctx.stroke()};
  const floor=follow?center[1]-r*.65:bottom,foot=p=>[p[0],floor,p[2]];
  for(let k=-10;k<=10;k++){
    const t=k*r/8;
    line([center[0]+t,floor,center[2]-r*1.25],[center[0]+t,floor,center[2]+r*1.25],dawn?'#49695220':'#b1d8bc16',.8);
    line([center[0]-r*1.25,floor,center[2]+t],[center[0]+r*1.25,floor,center[2]+t],dawn?'#49695220':'#b1d8bc16',.8);
  }
  surface.draw(ctx,xy,{center,scale:s,pitch,yaw,focus:current[1],span:r,width:W,height:H,follow});
  const badge=$('surfaceLabel');
  if(badge)badge.textContent=surface.failed?'无地形数据':!surface.visible?'显示地形':surface.ready?'隐藏地形':'加载地形';
  c.dataset.surface=surface.failed?'missing':surface.ready&&surface.visible?'ready':'off';
  $('cameraLabel').textContent=follow?'查看全景':'跟随预览';
  $('cameraBar').querySelector('[data-action=camera]').setAttribute('aria-pressed',String(follow));
  if(!surface.visible||!surface.ready)for(let k=1;k<points.length;k++)line(foot(points[k-1]),foot(points[k]),'#62806e70',1.5);
  for(let k=1;k<points.length;k++)line(points[k-1],points[k],dawn?'#fffaf2':'#0f1716',5);
  for(let k=1;k<points.length;k++)line(points[k-1],points[k],k<j?(dawn?'#47665d':'#749887'):colors[k],2.5);
  line(foot(current),current,dawn?'#0f634a90':'#79d9b78c',1.3);
  let till=0;
  for(let k=1;k<points.length;k++){
    const [x,y]=xy(points[k]),[a,b]=xy(points[k-1]);
    const seg=Math.hypot(x-a,y-b);
    if(seg<.15)continue;
    till+=seg;
    if(till<41||x<9||x>W-9||y<28||y>H-8||Math.abs(distances[k]-at)*s<12)continue;
    till=0;
    ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(y-b,x-a));
    ctx.beginPath();ctx.moveTo(-4,-4);ctx.lineTo(1,0);ctx.lineTo(-4,4);
    ctx.lineWidth=3.75;ctx.strokeStyle=dawn?'#fffdf0':'#14221f';ctx.stroke();ctx.strokeStyle=k<j?(dawn?'#47665d':'#7aa795'):colors[k];ctx.lineWidth=1.95;ctx.stroke();ctx.restore();
  }
  const [cx,cy]=xy(current);ctx.fillStyle=dawn?'#0d614b37':'#fff8ca44';ctx.beginPath();ctx.arc(cx,cy,10,0,Math.PI*2);ctx.fill();
  for(const [q,label,tint] of [...(joint>=0?[[points[joint],'估算起点',dawn?'#124a80':'#80d0ff']]:[]),[first,'起点',dawn?'#774111':'#ffdf9e'],[last,row.stand?.halt?'停步位置':row.stand?'操作站位':row.gap?'参考线结束':row.partial?'路段终点':'终点',dawn?'#085941':'#95e3c9'],[current,'',dawn?'#103f36':'#fff']]){
    const [x,y]=xy(q);ctx.fillStyle=tint;ctx.beginPath();ctx.arc(x,y,label?4:5,0,Math.PI*2);ctx.fill();ctx.fillStyle=tint;ctx.font='bold 12px Microsoft YaHei UI';ctx.lineWidth=3;ctx.strokeStyle=dawn?'#fffdf6':'#0e1c1a';ctx.strokeText(label,x+7,y-6);ctx.fillText(label,x+7,y-6);
  }
  const part=maneuvers.find(([a,b])=>a<=j&&j<=b)||ordered.find(([a,b])=>a<=j&&j<=b);
  const nextAct=jumps.find(a=>a[0]>j);
  $('dialog').querySelector('[data-action=act-next]').textContent=j===points.length-1?'回到起点':nextAct?'下个动作':'到达终点';
  if(!compact){ctx.fillStyle=dawn?'#fffdf6ed':'#0a1414d9';ctx.fillRect(6,5,220,25);
  ctx.fillStyle=dawn?'#203e33':'#d1e2cd';ctx.font='12px Microsoft YaHei UI';ctx.fillText((part?acts[part[2]]||'交互':joint>=0&&j>=joint?'地形估算段':'沿路前行')+'   ·   相对起点 '+(current[1]-first[1]).toFixed(1)+' 米',14,22)}
  $('pointNo').textContent='第 '+(j+1)+' 点';
  if(picked<0||steps[picked].a!==j)picked=AtlasWalk.rowIndex(steps,j);
  if(legPicker.selectedIndex!==picked)legPicker.selectedIndex=picked;
  const meters=Math.round(at);
  const caption=([a,b,type])=>AtlasElevation.caption(type,points[b][1]-points[a][1],Pad.gameKeys());
  $('walkHint').textContent='已走 '+meters+' 米　·　'+(j===points.length-1?(row.stand?row.stand.body:row.halt?row.halt.body:row.offset?'参考线结束，标记还在'+(row.offset>0?'上':'下')+'方约 '+Math.abs(row.offset).toFixed(1)+' 米':row.gap?'参考线结束，距标记约 '+row.gap.toFixed(1)+' 米':row.partial?'本路段结束':'抵达预览终点'):
     part?'现在 '+caption(part):nextAct?'约 '+Math.max(1,Math.round(distances[nextAct[0]]-at))+' 米后 '+caption(nextAct):'前往'+(row.stand?row.stand.name:row.partial?'路段终点':row.doorName||name(row.to)));
 }
 let grab=null;
 c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);grab=[e.clientX,e.clientY,yaw,pitch]};
 c.onpointermove=e=>{if(grab){yaw=grab[2]+(e.clientX-grab[0])*.008;pitch=Math.max(-1.5,Math.min(1.56,grab[3]+(e.clientY-grab[1])*.008));schedule()}};
 c.onpointerup=c.onpointercancel=()=>grab=null;
 c.onwheel=e=>{e.preventDefault();size=Math.max(.45,Math.min(6,size*Math.exp(-e.deltaY*.002)));schedule()};
 seek.oninput=()=>{
  pause();const u=Number(seek.value);toMeter(u>=extent?len:u/100);
  schedule();
 };
 preview={
   dispose:()=>{
     released=true;playing=false;runId++;surface.items.length=0;
     if(surface.buffer)surface.buffer.width=surface.buffer.height=1;
     c.width=c.height=1;
   },
   toggleReplay,pause,changeRate:()=>{rate=rate===4?1:rate*2;stamp()},
   directions:!!(row.dynamic||row.cached),hasActions:!!ordered.length,
   segment:delta=>showLeg((picked+delta+steps.length)%steps.length),
   here:()=>{if(here){pause();picked=-1;toMeter(here.at);draw()}},
   camera:()=>{follow=!follow;size=1;draw()},
   terrain:()=>{surface.visible=!surface.visible;draw()},
   reset:()=>{pause();yaw=-.72;pitch=.59;size=1;follow=false;draw()},
   turn:(x,y)=>{yaw+=x;pitch=Math.max(-1.5,Math.min(1.56,pitch+y));schedule()},
   scale:f=>{size=Math.max(.45,Math.min(6,size*f));schedule()},
   seekBy:step=>{seek.value=Math.min(extent,Math.max(0,Number(seek.value)+step));seek.oninput()}, 
   previous:()=>selectPoint(jumps.findLast(([a])=>a<j)?.[0]??0,true),
   next:()=>selectPoint(jumps.find(([a])=>a>j)?.[0]??(j<points.length-1?points.length-1:0),true),
   resize:schedule
 };
 gamePanel?.cinema(row,len,unlocked);
 draw();
}
function previewMap(i){
 const r=examples.rows[i];hideModal();hideSide();clearSearch();tab='map';
 atlas.route(r.map,r.points,r.actions);
 if(!atlas.path)return toast('此路线缺少地图换算关系。');
 atlas.path.branch=r.branch;
 atlas.setLayer(atlas.path.layer);atlas.relief.reset();atlas.preview=i;atlas.fitRoute();
 if(touchLayout())toggleRail(false);redraw();
}
