const Catalog=AtlasCatalogue;
const bookItems=Catalog.indexItems(JSON.parse($('atlasItems').textContent),index,A);
$('atlasItems').remove();
const supplementIds=N.slice(bookItems.base).map(n=>n.i);
const pointGroups={
 guide:allCounted,all:allCounted.concat(supplementIds),
 spring:supplementIds.filter(i=>N[i].travel),
 gather:supplementIds.filter(i=>N[i].extraType===0),
 limited:supplementIds.filter(i=>N[i].extraType===1),
 trade:allCounted.filter(i=>N[i].cat==='trade').concat(supplementIds.filter(i=>[2,4].includes(N[i].extraType)))
};
let owned=new Map(),acquired=new Set(),lastPack,selItem='',category='',itemStatus='',onlyLegend=false,itemQuery='',itemOrder=[],itemBack=[],bookScroll=0;
const stock={bag:'随身',box:'木箱',bound:'已装配'};
function inventoryUpdate(){
 const current=sample.inventory;acquired=bookItems.acquired(sample);
 if(lastPack!==current){lastPack=current;owned=bookItems.inventory(current)}
}
function haveItem(r){return owned.has(r.id)||acquired.has(r.id)||!!prefs.collected[r.id]}
function holding(r,short=false){
 const q=owned.get(r.id);
 if(q?.gestures)return '已学会';
 if(q?.inactive)return '待恢复力量';
 if(q&&r.cat==='greatrune'&&r.id!=='g:10080')return '已恢复力量';
 if(q){
   const label=Object.keys(stock).filter(x=>q[x]).map(x=>stock[x]+(q[x]>1?' ×'+q[x]:'')).join(' · ');
   return label+(!short&&q.level?' · 最高＋'+q.level:'');
 }
 if(acquired.has(r.id))return '曾获得';
 if(prefs.collected[r.id])return '手动已收';
 if(!lastPack||r.cat==='gesture'&&!lastPack.gestures)return '待核对';
 if(r.cat==='gesture')return '尚未学会';
 return short?'未持有':'存档未见持有';
}
function itemRow(r,more=''){
 const yes=haveItem(r),tagline=more||Catalog.categories[r.cat]+(r.trophy?' · 传说':'')+(r.field?' · '+r.field.length+' 处采集点':'');
 return button('item-open','<span class="badge '+(yes?'good':'square')+'">'+icon(yes?'check':Catalog.icons[r.cat]||'chest',17)+'</span>'+
    '<span class="column"><strong>'+esc(r.name)+'</strong><span class="sub">'+esc(tagline)+'</span></span>'+
    '<small class="end '+(yes?'good':'')+'">'+esc(holding(r,true))+'</small>','linkrow',r.id);
}
function itemButtons(){
 const count=bookItems.legends.filter(haveItem).length;
 return '<div class="actiongrid item-calls">'+button('items',icon('book',16)+'物品图鉴','soft')+
    button('legendary',icon('star',16)+'传说 '+count+'/30','soft')+'</div>';
}
function itemSearch(){
 const found=bookItems.matches(term);
 if(!found.length)return '';
 return titlebar(line('book','物品图鉴'),'',button('item-search','查看 '+found.length+' 件 '+icon('right',14),'link'))+
   found.slice(0,3).map(r=>itemRow(r)).join('');
}
function mappedItem(r){
 return r?.prereq?bookItems.items.get(r.prereq.key):r;
}
function itemShortcut(r,ordered=null){
 if(r?.prereq){
   const need=mappedItem(r);
   if(!need||need.prereq||r.warning||owned.has(need.id)||owned.has(r.id))return -1;
   return itemShortcut(need,ordered);
 }
 if(!r||r.warning||!r.pins.length)return -1;
 const list=ordered||sortedPins(r),possible=new Set(r.field||[]);
 const src=smithData.supply[r.id],bear=bells.get(r.id);
 const allowed=i=>N[i]?.xyz&&N[i].extraType!==4&&!N[i].choice&&model.canQueue(i)&&!model.missing(i).length;
 if(src?.bell&&shopState(src).open&&allowed(src.seller))return src.seller;
 if(bear&&shopState(bear).carry&&allowed(bear.seller))return bear.seller;
 for(const [kind,,i]of r.src)if(kind==='pin'||kind==='legend')possible.add(i);
 const spot=list.find(i=>possible.has(i)&&allowed(i)&&(!fieldSite(i)||completeField(i)))??
   list.find(i=>possible.has(i)&&allowed(i));
 if(spot!=null)return spot;
 // Keep trade-ins, random drops, NPC rewards and gated shops for manual review.
 if(r.cat==='upgrade'||r.routes?.length)return -1;
 return list.find(i=>allowed(i)&&r.src.some(([kind,,j])=>j===i&&kind==='shop'&&N[j].extraType===2))??-1;
}
function itemSuggestion(r){
 if(r.prereq){
   const need=mappedItem(r),make=r.prereq.kind==='craft',i=itemShortcut(r);
   const type=make?'制作笔记':'原版衣装';
   const note=make?'取得笔记后，在「道具制作」中查看配方并备齐材料。':'取得对应衣装后，在赐福处查看「修改服装」。部分衣装需要特殊裁缝工具。';
   const status=owned.has(need.id)?'已持有'+type+'。':acquired.has(need.id)?'曾获得'+type+'，请核对当前持有情况。':'';
   const cue='<p class="bodycopy mt8">'+esc(status+note)+'</p><p class="mini mt8">地图标出的是'+type+'的来源。制作或改衣后再核对成品。</p>';
   if(i<0)return cue;
   const n=N[i],place=n.extraType===2?n.name:n.area;
   return cue+button('item-suggest',icon('arrow',19)+'<span class="column"><strong>先取'+type+'</strong><span>'+esc(need.name+' · '+place)+'</span></span>'+icon('right',15),'primary full mt suggested-item',r.id);
 }
 if(r.cat!=='upgrade'&&!bells.has(r.id))return '';
 const i=itemShortcut(r),n=N[i];if(!n)return '';
 const seller=n.extraType===2;
 const near=model.range(i),place=n.extra?N[n.near]?.name:n.grace?.[1];
 const title=seller?(r.cat==='upgrade'?'前往购买':'前往交付'):n.kind==='首领'?'前往挑战':'前往获取';
 const info=seller?n.name:[place||n.area,!n.extra&&n.kind==='首领'?n.name.split('｜').at(-1).split('（')[0]:'',Number.isFinite(near)?'直线 '+Math.round(near)+' m':''].filter(Boolean).join(' · ');
 return button('item-suggest',icon('arrow',19)+'<span class="column"><strong>'+title+'</strong><span>'+esc(info)+'</span></span>'+icon('right',15),'primary full mt suggested-item',r.id);
}
function itemAwards(i){
 const list=bookItems.awards.get(i);
 if(!list?.length)return '';
 return titlebar(line('chest',N[i].extraType===4?'人物相关物品':'图鉴与持有情况'))+list.slice(0,7).map(r=>itemRow(r)).join('');
}
// A switch is a new target, never evidence about the previous ingredient.
// Search on demand: panning, zooming and save refreshes need no item-wide sort.
function fieldSite(i){
 const type=N[i]?.extraType;
 return type===0||type===1;
}
function fieldItem(i){
 if(fieldSite(i))return bookItems.awards.get(i)?.find(r=>r.field?.includes(i));
}
function fieldCaution(i){
 const n=N[i];
 return n.trap?'坍塌危险':n.markerOnly?'位置待核对':n.stop?'只到石沿':n.halt?.previewOnly?'只作预览':n.approachOnly||'需确认';
}
function fieldWhere(i){
 const n=N[i],anchor=n.near,place=graceNames.get(anchor)||n.area;
 if(n.spot)return place+' · '+n.spot;
 const delta=model.offsetFrom(i,anchor);
 if(!delta)return place+' · '+n.kind;
 const compass=delta.meters<3?'附近':AtlasWalk.compass(delta.angle)+'侧 '+distanceText(delta.meters);
 const height=Math.abs(delta.height)<4?'':(delta.height>0?' · 高 ':' · 低 ')+Math.round(Math.abs(delta.height))+' 米';
 return place+' · '+compass+height;
}
function completeField(i){
 const path=cachedPaths.at(i);
 return !!path&&!path[6]&&!N[i]?.trap&&!N[i]?.markerOnly&&!N[i]?.stop;
}
function eligibleField(i,j){
 const r=fieldItem(i);
 return !!r&&i!==j&&fieldItem(j)===r&&fieldSite(j)&&completeField(j)&&model.canQueue(j)&&!model.missing(j).length&&
   graceNames.has(cachedPaths.at(j)[0])&&!N[j].passage?.some(k=>!model.done(k));
}
function otherFields(i){
 const list=fieldItem(i)?.field||[],origin=model.pos?-1:i,seen=new Set(),found=[];
 for(const j of list){
    if(!eligibleField(i,j))continue;
    const route=cachedPaths.at(j),start=route[0];
    const from=origin<0?sample.map:N[origin].block,to=N[j].block;
    const same=from===to||A.inWorld(from)&&A.inWorld(to)&&from.slice(0,3)===to.slice(0,3);
    const distance=model.proximity(j,origin);
    const rank=same&&distance<600?0:model.done(start)?1:Number.isFinite(distance)?2:3;
    found.push({j,start,distance,rank,route});
 }
 found.sort((a,b)=>a.rank-b.rank||a.distance-b.distance||a.j-b.j);
 // Offer different approaches first, then other points from the same grace.
 const choices=[],more=[];
 for(const v of found){
   (seen.has(v.start)?more:choices).push(v);seen.add(v.start);
   if(choices.length===4)break;
 }
 return choices.concat(more).slice(0,4);
}
function fieldAlternatives(i){
 const r=fieldItem(i);if(!r)return;
 const ids=otherFields(i);
 let html='<p>按'+(model.pos?'角色位置':'原标记')+'推荐有完整路线的采集点，略过已完成和已跳过的位置。切换引导会保留原点进度。</p>';
 for(const {j,start,route}of ids){
   const n=N[j],from=graceNames.get(start),d=model.pos?model.range(j):A.distance(model.pin(i),model.pin(j));
   const dist=Number.isFinite(d)?(model.pos?'距角色 ':'距原标点 ')+distanceText(d)+(model.pos&&model.rise(j)!=null?'（直线）':'（平面）'):'其他地图';
   const track=cachedPaths.read(j);let meters=0;
   for(let t=1;t<track.points.length;t++){
     const a=track.points[t-1],b=track.points[t];
     meters+=Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
   }
   const walk='从赐福沿线约 '+distanceText(meters);
   const gate=game&&prefs.autoEntry&&sample.source==='live'&&portals.automatic(j,model);
   const access=gate?'<p class="mini gold">'+esc('先到'+gate.kind+' · '+gate.name)+'</p>':'';
   html+='<article class="hero mt8"><div class="between">'+tag(n.area)+tag(model.done(start)?'已开赐福':'参考赐福',model.done(start)?'good':'')+'</div>'+
     '<h3 class="mt8">'+esc(from)+' 出发</h3><p class="mini">'+esc(walk)+' · '+esc(dist)+(track.walkOnly||track.actionEstimate||track.branch!=null?' · 含估算':'')+'</p>'+access+
     '<div class="actiongrid">'+button('item-field-go',icon('arrow',16)+'引导到这里','primary',i+'|'+j)+
     button('inspect',icon('pin',16)+'查看位置','soft',j)+'</div></article>';
 }
 if(!ids.length)html+=tipBox('暂时没有符合条件的采集点。可以打开图鉴查看已核对的地点。');
 html+=button('item-open',icon('book',16)+'查看'+esc(r.name)+'的全部来源','soft full mt',r.id);
 modal('换一处采集 · '+r.name,html);
}
function fieldOption(i){
 const r=fieldItem(i);
 if(!r)return '';
 const direct=completeField(i),partial=cachedPaths.at(i)?.[6];
 const known=direct||cachedPaths.landmark(i)||cachedPaths.passage(i)||portals.rooms.info(i);
 const note=N[i].halt?(N[i].halt.previewOnly?tipBox('这里只提供到附近的预览。想用地面导航，可换一个已连通的采集点。'):'' ):partial?tipBox(cachedPaths.read(i).hint,true,'仅到附近'):known||N[i].markerOnly||N[i].trap?'':tipBox('这个标记还没有连通的参考路线。可先看周边地形，或选取有完整路线的同种采集点。',false,'仅供定位');
 return note+(r.field.length>1?button('item-field-other',icon('route',17)+'换一处采集 · 同种材料','soft full mt8',i):'');
}
function sortedPins(r){
 const origin=model.pos?-1:tracked()>=0?tracked():selected;
 if(!r.field?.length&&r.pins.length<2)return r.pins;
 return [...r.pins].map(i=>[i,model.proximity(i,origin),model.passed(i)?1:0]).sort((a,b)=>a[2]-b[2]||a[1]-b[1]||a[0]-b[0]).map(a=>a[0]);
}
function itemResults(){
 const src=itemQuery?bookItems.matches(itemQuery):onlyLegend?bookItems.legends:bookItems.rows;
 return src.filter(r=>(!onlyLegend||r.trophy)&&(!category||category===r.cat)&&(!itemStatus||
     (itemStatus==='have'?haveItem(r):itemStatus==='need'?!haveItem(r):itemStatus==='manual'?!!prefs.collected[r.id]:
     itemStatus==='current'?owned.has(r.id):itemStatus==='history'?acquired.has(r.id)&&!owned.has(r.id):
      itemStatus==='stored'?!!owned.get(r.id)?.box:itemStatus==='field'?r.field?.length:false)));
}
function itemMap(){
 const r=bookItems.items.get(selItem);
 if(r)return mappedItem(r).pins;
 if(!onlyLegend&&!category&&!itemQuery&&!itemStatus)return allCounted.filter(passes);
 const items=itemResults(),multi=!category&&items.length>1;
 return [...new Set(items.map(mappedItem).flatMap(a=>multi&&a.field?.length>60?a.pins.filter(i=>i<bookItems.base):a.pins))];
}
function itemListPage(){
 if(selItem)return oneItem(bookItems.items.get(selItem));
 const list=itemResults(),all=bookItems.rows,lg=bookItems.legends;
 const opt=(o,k)=>Object.entries(o).map(([a,b])=>'<option value="'+a+'" '+(k===a?'selected':'')+'>'+b+'</option>').join('');
 const full=lg.filter(haveItem).length;
 let html='<div class="between">'+button('nav',icon('back')+'行旅地图','link','map')+button('connect',icon('save',16)+(lastPack?'角色进度':'读取存档'),'link')+'</div>'+
 '<div class="between mt"><h2>物品图鉴</h2>'+button('item-types',icon('list',15)+'分类进度','link')+'</div><p class="mini mt8">'+(lastPack?(lastPack.liveMaterials?'随身材料实时 · 其余按存档':game?'上次存档':'已读存档')+' · 持有 '+owned.size+' 项，另有 '+[...acquired].filter(k=>!owned.has(k)).length+' 项仅在获得记录中':'手动模式 · 读取存档可核对物品与动作')+'</p>'+
 '<div class="segments mt">'+button('items','全部 '+all.length,!onlyLegend?'active':'')+button('legendary','传说 '+full+' / 30',onlyLegend?'active':'')+'</div>';
 if(onlyLegend){
   html+='<div class="legend-counters">';
   for(const [label,types] of [['武器',['weapon']],['骨灰',['spirit']],['魔法与祷告',['sorcery','incantation']],['护符',['talisman']]]){
     const a=lg.filter(r=>types.includes(r.cat));
     html+='<div><small>'+label+'</small><b>'+a.filter(haveItem).length+'<small> / '+a.length+'</small></b></div>';
   }
   html+='</div><p class="mini">按传说物品记录、历史、持有和手动确认合并统计。可能包含同一角色的往周目记录，平台奖杯以实际解锁为准。</p>';
 }
 if(itemQuery)html+=button('item-search-clear',esc(itemQuery)+' '+icon('close',14),'chip mt8');
 const cats=Object.fromEntries(Object.entries(Catalog.categories).filter(([v])=>!onlyLegend||lg.some(r=>r.cat===v)));
 html+='<div class="row item-filters mt"><select id="itemCategory" aria-label="物品种类">'+opt({'':'全部种类',...cats},category)+'</select>'+
 '<select id="itemStatus" aria-label="持有状态">'+opt({'':'全部状态',need:'尚待核对',have:'已收集',current:'目前持有',history:'曾获得，现未持有',stored:'木箱中',manual:'手动已收',...(!onlyLegend?{field:'有采集点'}:{})},itemStatus)+'</select></div>';
 html+=titlebar(line('chest','符合条件'),list.length+' 件');
 if(!list.length)html+='<div class="empty">当前组合没有结果。'+button('items','重置条件','link')+'</div>';
 if(!onlyLegend&&list.some(r=>r.field?.length>60))html+='<div class="mini mb">选中一种素材后，地图会单独显示这件物品的全部采集点。</div>';
 return html+list.slice(0,limits.items).map(r=>itemRow(r)).join('')+(list.length>limits.items?button('more','查看更多','soft full mt','items'):'');
}
const craftBatches=new Map();
function craftCard(r){
 const plan=Catalog.craftPlan(r,craftBatches.get(r.id),lastPack?owned:null);if(!plan)return '';
 const {amount,cost,kind,book,withBag,withBox}=plan;
 const amounts=Array.from({length:99},(_,i)=>i+1);
 const note=withBag===null?'读取存档后可看用量缺口':(lastPack?.liveMaterials?'随身实时 · 木箱按存档。':game?'上次存档 · ':'')+'随身材料够做 '+withBag+' 次'+(withBox>withBag?'，含木箱够 '+withBox+' 次':'');
 let html='<div class="craft-card"><div class="between"><b>'+icon('herb',17)+' 制作备料</b><select id="craftAmount" aria-label="计划制作次数">'+amounts.map(n=>'<option value="'+n+'"'+(n===amount?' selected':'')+'>做 '+n+' 次</option>').join('')+'</select></div><p class="mini mt8">'+esc(note)+'</p>';
 for(const v of cost){
   const a=bookItems.items.get(v.key),extra=v.unknown?'查看来源':v.missing?'还缺 '+v.missing:v.take?'取出 '+v.take:'足够';
   const subtitle='每次 '+v.per+(v.unknown?' · 查看材料分布':' · 随身 '+v.bag+' · 木箱 '+v.box);
   html+=button('item-open','<span class="column"><strong>'+esc(a.name)+' × '+v.need+'</strong><span class="sub">'+esc(subtitle)+'</span></span><small class="end '+(v.unknown?'':v.missing?'alerttext':'good')+'">'+extra+'</small>'+icon('right',13),'linkrow',a.id);
 }
 if(kind)html+=itemRow(bookItems.items.get(kind),'每次需 1 个空容器，确认未被占用');
 if(!owned.get('g:8500')?.bag)html+=itemRow(bookItems.items.get('g:8500'),'解锁道具制作');
 if(book)html+=itemRow(bookItems.items.get(book),'解锁配方');
 html+='<div class="mini mt8">按制作次数计算。每次产量以游戏为准，材料上限未计笔记、工具和空容器。选材料可查看来源。</div></div>';
 return html;
}
function changeBatches(value){
 const r=bookItems.items.get(selItem);if(!r?.recipe)return;
 craftBatches.set(r.id,Math.max(1,Math.min(99,Math.floor(Number(value)||1))));
 const rail=$('railBody'),top=rail.scrollTop;
 redraw();rail.scrollTop=top;$('craftAmount')?.focus({preventScroll:true});
}
function oneItem(r){
 if(!r)return '';
 const ownedNow=owned.get(r.id),manual=prefs.collected[r.id];
 let html='<div class="between">'+button('item-back',icon('back',17)+'物品图鉴','link')+
   tag(Catalog.categories[r.cat]+(r.trophy?' · 传说':''),r.trophy?'gold':'')+'</div>'+
   '<div class="item-title"><span class="badge square">'+icon(Catalog.icons[r.cat]||'chest')+'</span><h2>'+esc(r.name)+'</h2></div>'+
   '<div class="inventory-card"><div class="between"><b class="'+(haveItem(r)?'good':'')+'">'+esc(holding(r))+'</b>'+
    button('item-manual',manual?'撤回勾选':'手动已收',manual?'link':'chip',r.id)+'</div>'+
   '<p class="mini">'+(r.cat==='gesture'?(lastPack?.gestures?'已核对存档中的肢体动作列表。获得动作与本周目事件分开记录。':'姿势请在菜单的肢体动作一栏确认。'):!lastPack?'读取存档后可核对物品。':(lastPack.liveMaterials&&bookItems.materialKeys.has(r.id)?'随身数量来自当前角色，木箱按上次存档。':game?'持有量来自上次存档。':'')+(ownedNow?'仅表示当前拥有，和本周目拾取位置分别记录。':acquired.has(r.id)?'存档里有获得记录，当前行囊和木箱未找到。可能已经消耗、交出、换装或来自往周目。':'未识别的物品可自行勾选。'))+'</p></div>';
 if(smithData.data[r.id])html+=button('smith',icon('sword',16)+'强化材料与能力要求','secondary full mt8',r.id);
 html+=itemSuggestion(r)+craftCard(r)+supplyPanel(r);
 if(r.warning)html+=tipBox(r.warning,true,'行动前确认');
 if(r.hint)html+='<p class="bodycopy">'+esc(r.hint)+'</p>';
 const fields=new Set(r.field||[]),seen=new Set();
 const order=new Map(itemOrder.map((i,j)=>[i,j]));
 const options=[...r.src].sort((a,b)=>a[0]==='pin'&&b[0]==='pin'?order.get(a[2])-order.get(b[2]):0);
 if(options.some(s=>s[2]>=0||s[0]!=='manual'))html+=titlebar(line('route','获取途径'));
 const methods={pin:'地图目标',legend:'传说物品',drop:'随机掉落',area:'位置参考',craft:'制作',alter:'改衣',shop:'兑换或购买',trade:'追忆兑换'};
 for(const [kind,text,i,other]of options){
   if(kind==='manual')continue;
   const label=methods[kind]||'参考';
   if(i>=0){
     const n=N[i];
     let detail=kind==='drop'?'随机掉落 · 附近赐福 '+n.name:n.kind==='赐福'?'参考赐福 · '+n.name:label+' · '+n.area;
     if(['area','shop','trade'].includes(kind)&&n.extraType!==2&&n.kind!=='赐福')detail=label+' · '+n.name;
     html+=row(i,'inspect','',kind==='legend'||!text||text==='附近位置'?n.name:text,detail);
     seen.add(i);
   }else html+='<p class="mini mt8">'+esc(label)+' · '+esc(text)+'</p>';
   if(other&&other!==r.id&&!(r.recipe&&kind==='craft'))html+=itemRow(bookItems.items.get(other),'查看所需物品');
 }
 if(options.some(s=>s[0]==='drop'))html+=tipBox('寻找相应敌人，装备掉落还要留意敌人的武器与穿着。标记为附近赐福，随机掉落不保证每次获得。');
 if(options.some(s=>s[0]==='shop'))html+=tipBox('注意商人的移动、铃珠、库存和任务前置。价格仅供参考。');
 if(r.routes?.length){
   html+=titlebar(line('people','人物支线'));
   for(const id of r.routes)html+=npcRow(model.routeStates.get(id),true);
 }
 if(fields.size){
    const ids=itemOrder.filter(i=>fields.has(i)&&!seen.has(i));
    html+=titlebar(line('pin','采集位置'),ids.length+' 处');
    const manual=ids.filter(i=>N[i].approachOnly||N[i].trap||N[i].stop||N[i].markerOnly).length;
    if(manual)html+='<p class="mini">'+manual+' 处需单独查看。连续采集会略过机关、危险落差及缺少完整参考线的点。</p>';
    html+='<p class="mini">按'+(model.pos?'当前位置、地图和高差':'地图顺序')+'排列。部分点可以反复采集，图鉴的补充地点单独记录。</p>';
    html+='<div class="actiongrid">'+button('item-next',icon('arrow',16)+'引导下一处','primary')+button('item-layer','切换到素材','soft')+'</div>';
    html+=ids.slice(0,limits.fields).map((i,z)=>{
      const n=N[i],place=fieldSite(i)?fieldWhere(i):N[n.near]?.name||n.grace?.[1]||n.area;
      return row(i,'inspect','',(z+1)+' · '+place,[n.area,'高度 '+Math.round(n.xyz[1]),model.state[i]!=='todo'?statusText(i):n.stop?'只到石沿':n.trap?'危险位置':n.approachOnly||n.kind].join(' · '));
    }).join('');
    if(ids.length>limits.fields)html+=button('more','显示更多地点','soft full mt','fields');
 }
 return html;
}
function itemsAction(a,k){
 const root=(legend=false,q='')=>{
   hideModal();category='';itemStatus='';onlyLegend=legend;selItem='';itemQuery=q;itemBack=[];bookScroll=0;limits.items=40;tabTo('items');
 };
 if(a==='item-field-other'){fieldAlternatives(Number(k));return}
 if(a==='item-field-go'){
   const [i,j]=k.split('|').map(Number);
   if(!eligibleField(i,j)){
     toast('可用位置已变化，请重新选择。');fieldAlternatives(i);return;
   }
   hideModal();inspect(j,true);return;
 }
 if(a==='item-types'){itemKinds();return}
 if(a==='item-kind'){
   if(!Object.hasOwn(Catalog.categories,k))return;
   hideModal();hideSide();category=k;itemStatus='';onlyLegend=false;selItem='';itemQuery='';itemBack=[];bookScroll=0;limits.items=40;tabTo('items');
   const focus=visibleList.find(i=>model.pin(i)?.[0]===atlas.layer)??visibleList.find(i=>model.pin(i));
   if(focus!=null)atlas.fitPins(visibleList,focus);
   return;
 }
 if(a==='items'){root();return}
 if(a==='legendary'){root(true);return}
 if(a==='item-search'){root(false,term);return}
 if(a==='item-search-clear'){root();return}
 if(a==='item-open'){
   const r=bookItems.items.get(k);if(!r)return;
   if(tab!=='items'||term){
     const query=term;root(false,query);
   }else if(selItem&&selItem!==k){
     itemBack.push([selItem,$('railBody').scrollTop]);
   }else if(!selItem)bookScroll=$('railBody').scrollTop;
   hideModal();hideSide();selItem=k;limits.fields=30;itemOrder=sortedPins(mappedItem(r));
   $('railBody').scrollTop=0;if(touchLayout())toggleRail(true);
   if(itemOrder.length){
     const aim=itemShortcut(r,itemOrder);
     atlas.focusNode(aim>=0&&itemOrder.includes(aim)?aim:(r.field&&itemOrder.find(i=>r.field.includes(i)))??itemOrder[0],false);
   }
 }else if(a==='item-back'){
    const [prior,pos]=itemBack.pop()||['',bookScroll];selItem=prior;
    if(selItem)itemOrder=sortedPins(mappedItem(bookItems.items.get(prior)));
    hideSide();redraw();$('railBody').scrollTop=pos;return;
 }else if(a==='item-manual'){
   saveUndo();
   if(prefs.collected[k])delete prefs.collected[k];else prefs.collected[k]=true;
   savePrefs();toast(prefs.collected[k]?'已在图鉴勾选，未改变地图和游戏记录。':'已撤回手动勾选');
 }else if(a==='item-suggest'){
   if(k!==selItem)return;
   const i=itemShortcut(bookItems.items.get(k));
   if(i===-1){redraw();toast('当前记录已变化，请重新核对获取条件。');return}
   inspect(i,true,true);return;
 }else if(a==='item-layer'){
   const layers=[...new Set(itemOrder.map(i=>N[i].p[0]))];
   const layer=layers[(layers.indexOf(atlas.layer)+1)%layers.length];
   const i=itemOrder.find(i=>N[i].p[0]===layer);if(i!==undefined)atlas.focusNode(i,true);
 }else if(a==='item-next'){
   const r=bookItems.items.get(selItem),allowed=new Set(r?.field||[]);
   const queue=sortedPins(r).filter(i=>allowed.has(i)&&model.canQueue(i)&&!model.missing(i).length);
   if(!queue.length){toast([...allowed].some(i=>model.actionable(i))?'剩余点位请逐个核对位置和前置。':'当前素材的点位已核对。');return}
   assignTrack(queue[0],'list','',-1,queue,true);inspect(queue[0]);return;
 }
 redraw();
}
