// Draw the very same path in the map canvas, legend and controller lists.
Object.assign(glyphs,{
 wind:'M3 8H13A3 3 0 1 0 10 5M2 12H19A2.5 2.5 0 1 0 17 8M5 16H13A3 3 0 1 1 10 19',
 cairn:'M8 8L9 5L14 4L16 8ZM5 14L7 10H16L19 14ZM2 21L5 16H18L22 21Z',
 talisman:'M3 2L9 10M21 2L15 10M12 8L19 15L12 22L5 15ZM12 12L15 15L12 18L9 15Z',
 helmet:'M4 13V10A8 8 0 0 1 20 10V19L15 22V15L19 12M4 12L9 15V22L4 19ZM12 8V16M4 10H20',
 shield:'M12 2L21 5V11C21 16 17 20 12 22C7 20 3 16 3 11V5ZM12 3V21M4 9H20',
 bell:'M8 6Q12 1 16 6Q19 8 19 14L21 18H3L5 14Q5 8 8 6ZM10 21H14M12 4V2M6 14H18',
 gesture:'M15 6A3 3 0 1 1 9 6A3 3 0 1 1 15 6ZM2 6L7 12H17L22 6M12 12V17L7 22M12 17L17 22',
 picture:'M3 4H21V20H3ZM4 17L10 11L15 16L18 13L21 16M16 9A1.6 1.6 0 1 1 12.8 9A1.6 1.6 0 1 1 16 9Z',
 steel:'M3 18L16 5H21V10L9 22ZM9 16L17 8M3 5H9M6 2V8',
 flask:'M8 3H16M9 3V8C3 11 3 19 8 21H16C21 19 21 11 15 8V3M6 13Q10 11 13 13T19 13',
 seed:'M12 22C3 19 4 11 12 7C20 11 21 19 12 22ZM12 21Q10 14 12 8M12 9Q6 10 4 3Q11 2 12 9Q12 2 20 2Q20 8 12 9Z',
 tear:'M12 2C10 6 5 11 5 15A7 7 0 0 0 19 15C19 11 14 6 12 2ZM9 15Q9 18 12 18',
 prayer:'M12 2V6M3 11H7M17 11H21M5 4L8 7M19 4L16 7M15 11A3 3 0 1 1 9 11A3 3 0 1 1 15 11ZM3 17Q7 21 12 21Q17 21 21 17M12 14V21',
 ashes:'M4 12Q12 5 20 12Q23 18 15 22H9Q1 18 4 12ZM4 14H20M12 3Q17 6 12 8Q7 7 12 3Z',
 ashwar:'M7 16L4 20M11 12L8 9L16 2L22 8L15 16L12 13M4 11L13 20M3 6Q4 2 9 2M18 22Q22 21 22 16',
 lily:'M12 22V9Q12 3 18 3M12 15Q5 8 3 13M12 19Q6 17 3 20M12 19L18 15M18 3L15 10H22L19 3ZM4 11L1 17H7L5 11Z',
 rune:'M5 14Q3 6 12 2Q21 6 19 14Q18 20 12 22Q6 20 5 14ZM9 12Q9 8 12 6Q15 8 15 12T12 18Q9 16 9 12Z',
 herb:'M3 21Q9 15 14 10M6 17Q2 9 13 6Q18 5 21 2Q22 19 6 17ZM10 14V10M11 13L16 13',
 crystal:'M6 14L9 4L14 2L16 13L21 8L22 15L13 22H8L2 17L2 10ZM9 5L11 11V21M15 14L12 21',
 ladder:'M5 2V22M19 2V22M5 5H19M5 10H19M5 15H19M5 20H19',
 door:'M4 22V10A8 8 0 1 1 20 10V22M12 3V22M8 13V15M16 13V15M2 22H22',
 lift:'M4 2V22M20 2V22M4 18H20M12 3V14M8 7L12 3L16 7M8 11L12 15L16 11',
 shrine:'M3 21H21M6 18L8 7H16L18 18ZM7 7L12 2L17 7ZM11 13H13M12 10V16',
 portal:'M2 21H22M5 21V11A7 9 0 1 1 19 11V21M8 16L12 10L16 16M12 10V20',
 shadow:'M12 22V8M5 17L12 11L19 17M5 10L12 4L19 10M12 2V4M7 21H17',
});
const pinLegend={
 grace:'赐福',npc:'人物与剧情',boss:'首领',map:'地图碎片',bag:'商人',flag:'敌人掉落',sword:'武器与套装',helmet:'防具',shield:'盾牌',talisman:'护符',
 ashwar:'战灰',prayer:'祷告',magic:'魔法',ashes:'骨灰',tear:'结晶露滴',seed:'黄金种子',flask:'圣杯露滴',shadow:'幽影庇佑',cross:'其他成长',
 gem:'锻造石',lily:'墓地铃兰',bell:'铃珠',book:'制作笔记',key:'关键道具',gesture:'动作',picture:'绘画',steel:'砥石刀',rune:'卢恩',chest:'消耗品与拾取',
 herb:'可采集素材',crystal:'限量采集',wind:'灵魂气流',cairn:'封印石堆',ladder:'梯子',lift:'升降机',door:'门与封印',portal:'传送装置',gear:'其他机关'
};
const pinSymbol={
 '护符':'talisman','防具':'helmet','盾牌':'shield','制作笔记':'book','地图碎片':'map','铃珠':'bell','绘画':'picture','动作':'gesture','砥石刀':'steel',
 '骨灰':'ashes','战灰':'ashwar','祷告':'prayer','结晶露滴':'tear','幽影庇佑':'shadow','可采集素材':'herb','限量采集':'crystal',
 '人物位置':'npc','商人位置':'bag','灵魂气流':'wind','封印石堆':'cairn'
};
function markerIcon(n){
 if(n.id==='river.map')return 'map';
 const k=pinSymbol[n.kind];if(k)return k;
 if(n.kind==='强化石'&&n.name.includes('铃兰'))return 'lily';
 if(n.kind==='圣杯强化')return n.name.includes('黄金种子')?'seed':n.name.includes('圣杯露滴')?'flask':'cross';
 if(n.kind==='消耗品与材料'&&/黄金卢恩|稀人卢恩|英雄卢恩|王之卢恩|边境地卢恩|卢恩弯弧|玛莉卡的卢恩|破碎卢恩|战士卢恩|未颂英雄的卢恩/.test(n.name))return 'rune';
 if(n.kind==='机关通路'){
    if(/升降机|升降梯|电梯/.test(n.name))return 'lift';
    if(/梯子|爬梯|软梯|长梯/.test(n.name))return 'ladder';
    if(/传送|传送门/.test(n.name))return 'portal';
    if(/门|封印/.test(n.name))return 'door';
 }
 return kinds[n.cat][1];
}
function mapKey(){
 const groups=new Map();
 for(const i of scopedIds()){
   const n=N[i];
   if(filter.site&&zoneAt[i]!==filter.site||filter.section&&n.module!==filter.section||filter.area&&n.area!==filter.area)continue;
   const k=markerIcon(n);
   if(!groups.has(k))groups.set(k,{tone:kinds[n.cat][2],total:0,left:0});
   const e=groups.get(k);e.total++;if(['todo','wait','choose'].includes(model.state[i]))e.left++;
 }
 const where=spaces.get(filter.site)?.title||filter.area||'全地图';
 const links=Object.entries(pinLegend).filter(([k])=>groups.has(k)).map(([k,name])=>{
   const g=groups.get(k);
   return button('map-kind','<span style="color:'+g.tone+'">'+icon(k,20)+'</span><span>'+name+'</span><small>'+g.left+' / '+g.total+'</small>',filter.symbol===k?'active':'soft',k);
 }).join('');
 modal('地图图例',legendPages(false)+'<p class="mt8">'+esc(where)+' · '+esc(sourceNames[filter.source])+'。数字是范围内待探索数和总数。选一个图标查看对应清单，保留状态和收藏条件。</p>'+
 '<div class="legendGrid mt">'+links+'</div>'+button('map-kind','查看全部图标','secondary full mt','')+
 '<p class="mini mt8">金色外圈标记当前目标，数字圆圈代表多处重叠，绿色对勾代表已完成。想看可重复的素材，在地图筛选的点位来源里切换。</p>',true);
}
function legendPages(byItem){
 return '<div class="segments">'+button('map-key','地点图标',byItem?'':'active')+button('item-types','按物品找来源',byItem?'active':'')+'</div>';
}
function itemKinds(){
 const groups=new Map();
 for(const r of bookItems.rows){
    if(!groups.has(r.cat))groups.set(r.cat,{n:0,known:0});
    const h=groups.get(r.cat);h.n++;if(haveItem(r))h.known++;
 }
 const cards=Object.entries(Catalog.categories).filter(([k])=>groups.has(k)).map(([k,label])=>{
    const h=groups.get(k),pic=Catalog.icons[k]||'chest';
    return button('item-kind','<span class="'+(h.known===h.n?'good':'gold')+'">'+icon(pic,19)+'</span><span>'+esc(label)+'</span><small>'+h.known+' / '+h.n+'</small>',k===category?'active':'soft',k);
 }).join('');
 modal('按物品找来源',legendPages(true)+'<p class="mt8">全地图图鉴 · 已收集种类数 / 总种类数。合计持有、历史获得与手动确认。点击分类可查对应地点、商店、人物和制作笔记。</p>'+
   '<div class="legendGrid mt">'+cards+'</div>'+button('items','查看全部 '+bookItems.rows.length+' 件物品','secondary full mt')+
   '<p class="mini mt8">一个地点可能有多个奖励。物品种类数与地图图标数量分别统计。</p>',true);
}
function showKind(k){
 if(k&&!Object.hasOwn(pinLegend,k))return;
 filter.symbol=k;filter.cat=[];filter.kinds=[];limits.list=45;
 hideModal();tabTo('list');
 if(!visibleList.length)toast('当前状态下没有匹配项。可调整筛选或切换到所有状态。');
 else if(filter.site){
   const focus=visibleList.find(i=>model.pin(i)?.[0]===atlas.layer)??visibleList.find(i=>model.pin(i));
   if(focus!=null)atlas.fitPins(visibleList,focus);
 }
 else if(!visibleList.some(i=>model.pin(i)?.[0]===atlas.layer))atlas.focusNode(visibleList[0]);
}
