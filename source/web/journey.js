// Hand-authored milestones. A late-game boss may prove a route is open, never a pickup.
(function(out){
'use strict';
const goal=(label,path,note,side=[],warning='')=>({label,path,note,side,warning});
const origin=goal('走出漂流墓地',['birth.wizened-finger','birth.chapel-door','birth.scion-introduction','birth.arrive-graveyard',71801,'birth.leave-graveyard',76101],
  '拾取老指，推开礼拜堂的门。初战可以输。醒来后，右边跳下去是教学区，正面上升降机通往宁姆格福。',['varre','melina']);
const horse=goal('先解锁升级和灵马',[76100,76111,'story.torrent'],
  '出门先绕开金甲骑士。沿路经过艾雷教堂和林间营地，在关卡前方坐赐福，答应梅琳娜同行。',['melina','varre','boc']);
const main=[
 origin,horse,
 goal('攻入史东薇尔城',[71002,'stormveil.margit',71008,71004,71005,71006,71007,'stormveil.godrick'],
  '从通城隧道上坡。击败玛尔基特后走左边断崖，沿外墙到城墙塔。先开升降机捷径，再从巨人身旁进入深处小房间。',['roderika','rogier','nepheli','gostoc'],'进葛瑞克雾门前，可以在黄金种子旁的屋子结识涅斐丽。'),
 goal('到圆桌见双指',[71190,'story.godrick.enia-audience'],
  '在地图左下角传送到大赐福，进新打开的双指房间与恩雅交谈。若圆桌尚未开放，先去新区域地表赐福休息，接受梅琳娜邀请。',['varre','roderika','rogier','fia']),
 goal('拿钥匙进魔法学院',[76200,'native.pickup.1034457100',76206,71402,71403,'liurnia.academy.14000850',71401,'liurnia.academy.14000800'],
  '从城后到傍湖断崖。学院西侧的小岛有一头辉石龙，钥匙在龙身后的尸体上，可以骑马取走。用钥匙通过南门封印。',['thops','hyetta','varre','rya','ranni'],'拿到两枚大卢恩就可以准备进王城。此处推荐葛瑞克与满月女王，其他有效组合也会识别。'),
 goal('前往亚坛高原',[76229,73901,73902,'continuation.39200800',76300,76303],
  '推荐从湖区北端沿峡谷上古遗迹断崖，经过矿洞、蝙蝠和升降台，击败熔岩土龙。集齐迪可达斯符节也可从大道乘大升降机。',['rya','ranni','seluvis','alexander','millicent'],'在高原休息可能触发碎星祭典，红狮子城暂时换成祭典布局。'),
 goal('由王城东北入城',[76309,76312,'outskirts.530315',76314,71102],
  '顺大道进外廓，靠北绕行至城墙。击败龙装大树守卫后过桥入城。若封印还在，检查大卢恩数量和圆桌觐见。',['corhyn_goldmask','boggart','dung_eater','yura']),
 goal('沿龙翼登上黄金树大道',[71104,71105,'boss.11000850',71101,71107,'boss.11000800'],
  '从大道旁露台往下，绕过射手踩上石龙翼，沿斜面爬上城墙，再从巨大树根走到黄金树大教堂。出门沿树枝去女王闺阁。',['old_capital','corhyn_goldmask','dung_eater','nepheli']),
 goal('取得洛德符节',['story.erdtree.thorns-touch',71100,'story.melina.rold-medallion'],
  '走到宝座后最里面触碰封路荆棘，再回赐福坐下。与梅琳娜交谈拿到符节，回王城主干道往东出城。',['melina','nepheli','kenneth','gostoc']),
 goal('穿过禁域去巨人山顶',[76500,76502,76501,76503,76504,76506,76508,'boss.1052520800'],
  '搭王城东端升降机到禁域，从洛德大升降机上山。过长链桥后绕结冰湖向南，到火焰大锅下方，再从铁链进战场。',['latenna','tanith','millicent','corhyn_goldmask','alexander']),
 goal('在巨人火焰大锅做决定',[76510,'story.melina.burn-erdtree'],
  '沿锁链登上锅沿，贴左边缘走到赐福。在赐福菜单选择与梅琳娜交谈。若已受赐癫火，菜单会不同。',['melina','hyetta','cure','old_capital','corhyn_goldmask'],'点火前核对圆桌对话、柯林和金面具。王城变灰还要等到击败黑剑。'),
 goal('穿过逐渐崩毁的法姆·亚兹拉',[71303,71304,71305,71306,'farum.bosses.godskin-duo',71309,71310,'farum.bosses.maliketh'],
  '从碎石平台落到下层，经过渐毁野兽墓与龙卷旁露台。龙教堂打完神皮双人组后沿屋顶去大桥侧边，桥上坡通向黑剑。',['old_capital','corhyn_goldmask','bernahl','alexander','gurranq'],'击败黑剑会使王城变成灰城。先查古兰桑克斯的雷电、仿圆桌房间、温床诅咒和金面具谜题。'),
 goal('从灰城登上艾尔登宝座',[71123,'ashen.bosses.gideon',71121,'ashen.bosses.godfrey','ending.final.radagon','ending.final.elden-beast'],
  '灰城地势已经改变，沿灰坡回黄金树大教堂。击败百智和初始之王，进入黄金光芒，再连续挑战拉达冈与艾尔登之兽。',['corhyn_goldmask','fia','ranni','dung_eater','cure']),
 goal('先确认结局，再做选择',[71900],
  '先点亮濒毁玛莉卡。想走群星结局就确认菈妮线和蓝色记号。想选修复卢恩就检查各支线结尾。暂不互动也可以先离开补收集。',['ranni','fia','corhyn_goldmask','dung_eater','cure'],'受赐癫火会锁定结局，除非先用米凯拉的针解除。选定结局后仍可留在当前周目。')
];
const dlc=[
 goal('让碎星祭典开启',['festival.radahn'],'到亚坛高原休息，或从菈妮线打听祭典。经不破大桥的传送门进红狮子城，找杰廉开始祭典，从城后乘升降机去沙滩。',['ranni','blaidd','alexander','jerren']),
 goal('击败鲜血君王',[71252,71253,'mohgwyn.extras.mohg'],'从白面具支线拿纯血骑士勋章，或走化圣雪原西边传送门。沿山道进入黑暗灵庙，出洞上升降机。',['varre','white_mask','yura'],'先拿无名白面具的入侵奖励，击败蒙格后入侵会消失。'),
 goal('从茧前进入幽影之地',['npc.leda.cocoon-first-talk','dlc.entry.touch-arm',76800],'需已安装黄金树幽影。到神人坠眠之茧，与蕾妲交谈并触碰枯萎手臂。',['leda','ansbach','freyja']),
 goal('沿十字记号探索墓地平原',[76802,76803,76813,76821,76822,'boss.2048440800',76900],
  '先在三叉口和塔镇入口找同伴，沿路收集幽影树碎片，在赐福提升庇佑。回大桥正面经过恩希斯城，通过双月骑士去幽影亚坛。',['ansbach','freyja','moore','thiollier','grandam'],'太靠近幽影城或东边教区会触发大卢恩破碎。先处理穆尔与休里耶间的黑色浓浆。'),
 goal('进入幽影城与物种保藏库',[72102,'boss.21000850',72101,72111,72114,'boss.21010800'],
  '从正门进城，经过黄金河马和燃烧的小船，再乘升降机去保藏库。到上层先找弗蕾亚，回下层问安帕赫，再交卷轴。',['hornsent','leda','freyja','ansbach','moore'],'进梅瑟莫雾门前检查蕾妲与角人的召唤记号，以及保藏库的信件。'),
 goal('穿越劳弗古遗迹',['boss.2044450800','story.m61_44_45.sealing-tree-330'],
  '从保藏库一楼侧门往西出城，过高架桥，沿遗迹穿过腐败区，在花蕾教堂打败萝蜜娜。用梅瑟莫的火种烧封印树。',['thiollier','ansbach','freyja','hornsent','moore'],'烧树将推进同伴对决。先检查圣女托莉娜、休里耶、穆尔和保藏库线。'),
 goal('从螺旋塔前往神之门',[72012,'mechanism.m20_01_00_00.door-20018540','mechanism.m20_01_00_00.leda-red-sign.7630','boss.20010850','boss.20010800','story.m20_01.radiant-crown-20017981'],
  '沿外墙和屋顶爬升到净身厅。触碰红色召唤记号前确认支线援军，战后拾取遗物，登阶挑战最后的对手。',['leda','dane','ansbach','thiollier'])
];
const beginner=[
 goal('灵马、召魂与灵药',[76100,76111,'story.torrent','native.pickup.62010','native.pickup.60130','story.renna','native.pickup.60020'],
  '在关卡前拿地图和地窖里的砥石小刀。夜里回艾雷教堂找蕾娜领召魂铃，若她已离开可找圆桌孪生老妪。第三教堂的灵药可在赐福调配。',['melina','boc','varre']),
 goal('请布莱泽帮打猎犬骑士',['story.blaidd-howl','story.finger-snap','story.blaidd-first','field.darriwil','story.blaidd-after'],
  '雾林听到狼嚎，回艾雷教堂学弹指，在废墟下使用。到无主猎犬监牢找金色召唤记号。猎犬长牙单手需求为力气 18、灵巧 17，双手持握可把力气降到 12。',['blaidd','kale','iji']),
 goal('到湖区把长牙升至 +4',[76213,'preparation.somber34.obtain','preparation.somber34.reinforce','native.pickup.540218'],
  '从史东薇尔城东侧断桥绕去湖区。西岸贴着山壁走，穿过王室领地废墟的幻影墙找伊吉，购买缺少的失色锻造石。血焰刀刃需圣印记、信仰 12、感应 10。',['iji','thops','rya']),
 goal('从陨石坑拿仿身泪滴',['festival.radahn',71271,'nokron.follow.12020850',71224,'nokron.follow.12027880'],
  '击败碎星后到海德要塞西侧陨石坑，从北缘落下，经诺克隆恩大桥到祖灵森林。从屋顶跳到黑夜神域，带一把石剑钥匙开雾门拿骨灰。',['ranni','seluvis','blaidd']),
 goal('火山官邸的前两封信',[71602,'gelmir.manor-quest.istvan-invasion','gelmir.manor-quest.istvan','gelmir.manor-quest.letter2','gelmir.manor-quest.rileigh-invasion','gelmir.manor-quest.rileigh','gelmir.manor-quest.letter3'],
  '先在湖区帮菈雅取回项链，去亚坛后由她带进官邸，或沿火山山路上去。加入后开客房拿信，每次狩猎回来都找塔妮丝领赏。第三封信要等巨人山顶。',['tanith','rya','patches','bernahl']),
 goal('做完委托再换亵渎圣剑',['gelmir.manor-quest.juno-invasion','gelmir.manor-quest.juno','gelmir.manor-quest.audience','native.pickup.16007690','gelmir.manor-quest.rykard'],
  '到山顶完成红色信件，确认贝纳尔和帕奇委托后再去觐见。拾起大蛇狩猎矛打两阶段。回圆桌找恩雅，用追忆兑换亵渎圣剑。需求为力气 22、灵巧 15、信仰 21。',['tanith','rya','patches','bernahl'],'击败拉卡德会中止未交的官邸委托。')
];
const region=[
 ['宁姆格福西部',76111,'沿碎片石碑开图，在关卡前解锁灵马，向北探到风暴山丘。','varre melina boc roderika'],
 ['宁姆格福东部',76104,'第三教堂拿灵药，再去雾林听狼嚎，清海德要塞取半枚符节。','kenneth blaidd kale alexander'],
 ['啜泣半岛',76158,'过献祭大桥先接信，沿路南下进摩恩城，西侧教堂补圣杯露滴。','irina'],
 ['圆桌厅堂',71190,'在新地区休息接受邀请。辨认铁匠、孪生老妪和菲雅所在的三个房间。','fia roderika d_hunter'],
 ['史东薇尔城','stormveil.godrick','断崖侧门进城，屋顶和地下分开清。离开前开升降机与正门近路。','stormveil gostoc rogier nepheli'],
 ['利耶尼亚南岸',76203,'从断崖到湖边，沿灯火到远眺岛。先帮菈雅取项链，再看白金村。','rya boggart latenna albus'],
 ['雷亚卢卡利亚学院','liurnia.academy.14000800','西侧取钥匙，学院水车上行。先扫屋顶再去大书库，备用钥匙交托普斯。','thops sellen yura'],
 ['利耶尼亚东岸',76217,'沿大道过结缘教堂。在画家的破屋附近找伸出悬崖的石板，分层跳到壶村。','miriel jar_bairn'],
 ['安瑟尔河下游',71211,'从湖区东部井口下去，经过乌鲁王朝遗迹到龙人士兵。主流是另一条入口。','ranni'],
 ['湖西与卡利亚城寨',76228,'找伊吉进入城寨。经上部庭院击败禁卫骑士，再到三姊妹塔加入菈妮。','ranni seluvis iji pidia'],
 ['希芙拉河下层',71222,'雾林井下点燃八座火盆。找布莱泽，再从北侧井梯上到盖利德峡谷。','blaidd ranni'],
 ['盖利德南部','festival.radahn','看瑟利亚、黄金针任务和红狮子城。祭典结束后与杰廉谈完再刷新城内。','millicent gowry alexander jerren'],
 ['龙墓与法洛斯要塞',76453,'取符节右半，沿龙墓北侧去野兽神殿。敌人伤害很高，可延后再来。','gurranq deathroot',1],
 ['永恒之城诺克隆恩',71224,'由陨石坑下行。祖灵森林通往黑夜神域，水母附近岔路通往导水桥。','ranni seluvis d_brother'],
 ['深根底层',71232,'从导水桥双石像鬼身后的石棺进入。沿树根到死王子宝座，留意菲雅。','fia d_brother',1],
 ['安瑟尔河主流和腐败湖',71216,'蕾娜之塔传送后捡娇小菈妮，在赐福多次对话。下游经过腐败湖到大回廊。','ranni blaidd'],
 ['亚坛高原中部',76303,'从古遗迹断崖或大升降机上高原。先走三叉口、风车村与日荫城。','corhyn_goldmask millicent rya'],
 ['格密尔火山',71602,'客房接信，支线收尾后再杀拉卡德。第三封信的地点要到山顶才可访问。','tanith rya patches bernahl'],
 ['王城罗德尔','boss.11000800','龙翼登城，打金色残影与恶兆王。下水道从井口进入，可留到稍后探索。','old_capital dung_eater corhyn_goldmask'],
 ['禁域',76502,'碰荆棘、坐赐福拿符节。由王城东出，穿过浓雾去洛德大升降机。','melina latenna'],
 ['巨人山顶',76508,'北去索尔城拿秘密符节，南去火焰大锅。先不要急着点火。','tanith alexander corhyn_goldmask'],
 ['化圣雪原',76550,'切换升降机的动作提示，使用秘密符节。北边解仪典镇谜题，西边有王朝传送门。','latenna albus'],
 ['蒙格温王朝','mohgwyn.extras.mohg','先清血池和白面具入侵，再去灵庙深处。也可由梵雷支线提前进入。','varre white_mask',1],
 ['米凯拉的圣树','haligtree.bosses.malenia','仪典镇点四火，经树冠和祈祷室下行。排水通道先收米莉森结局。','millicent cure',1],
 ['天空城','farum.bosses.maliketh','点火后来到天空城，过龙教堂到大桥。逆方向下坡能找贝纳尔，黑剑留到最后。','old_capital bernahl alexander'],
 ['灰城与濒毁玛莉卡','ending.final.elden-beast','灰城回到大教堂，连续挑战末段首领，先点赐福再选结局。','ranni fia corhyn_goldmask dung_eater cure']
].map(([label,anchor,note,side,optional])=>({...goal(label,[anchor],note,side.split(' ')),optional:!!optional}));
const stages={main,beginner,region,dlc};
function planner(m){
  const {ref,f,d}=m;
  // Manual milestone completion informs suggestions only. It never changes the
  // observed event table, opens a lock, or makes a mutually exclusive choice.
  const manual=new Set();
  for(const [id,v] of Object.entries(m.prefs.mark||{})){
    if(v!=='yes')continue;
    const t=d.nodes[ref(id)]?.test;
    if(t?.[0]==='f'||t?.[0]==='all')for(const k of t.slice(1))manual.add(k);
  }
  const yes=(...ids)=>ids.some(k=>f[k]===true||manual.has(k));
  const got=k=>m.passed(ref(k));
  const two=[[10000800],[14000800],[1252380800],[16000800,9122],[12050800],[15000800]].filter(x=>yes(...x)).length>=2;
  const audience=yes(11109358,3188,3189,3190)||got('story.godrick.enia-audience');
  const reachedCapital=yes(71102,71104,71105,11000850,11000800,11050800);
  const high=reachedCapital||yes(76300,76301,76302,76303,76309,76312,76314,530315,71602);
  let s=0;
  // The current area can prove that the opening is behind us, never that
  // the player looted the chapel or lit a particular grace. Do not infer
  // progression from a stale last-rest point across cycles.
  const outside=m.precise&&m.sample?.map?.startsWith('m60_');
  const grave=m.precise&&m.sample?.map?.startsWith('m18_00_');
  if(yes(1042368540,76101,76100,76111,4680,105)||outside&&m.range(ref(76101))>130)s=1;
  if(yes(4680,10000850,10000800)||got('story.torrent'))s=2;
  if(yes(10000800,14000800,16000800,9122,12050800,1252380800)||got('stormveil.godrick'))s=3;
  if(s>=3&&audience)s=4;
  if(s===4&&!two&&!got('stormveil.godrick')&&!yes(10000800))s=2;
  if(two&&audience)s=5;
  if(s>=5&&high)s=6;
  if(reachedCapital)s=7;
  if(yes(11000800,11000500,71100))s=8;
  if(yes(400001,76500,76501,76502,76503,76504,76508))s=9;
  if(yes(1052520800,76509,76510))s=10;
  if(yes(110,118,71303,71304,71305,71306,71309,71310,13000850))s=11;
  if(yes(13000800,71123,11050850,11050800,19000802))s=12;
  if(yes(19000800,71900))s=13;
  if(yes(120))s=14;
  let ds=0;
  if(yes(1252380800))ds=1;
  if(ds&&yes(12050800))ds=2;
  if(yes(4926,76800,76802,76803)||m.precise&&m.pos[0]===2)ds=3;
  if(yes(2048440800,76900,76902,76911,72102,72101,72111,72114,21000850))ds=4;
  if(yes(21010800))ds=5;
  if(yes(330,72012,20010850,20010800))ds=6;
  if(yes(20017981))ds=7;
  function choose(list,start,tag){
    for(let i=start;i<list.length;i++){
      const a=list[i];
      let keys=a.path;
      if(a===origin&&outside)keys=[76101];
      if(a===origin&&grave)keys=keys.slice(4);
      if(a===main[5]&&yes(1046367500)&&yes(1051397900))keys=[76209,76301];
      if(a===main[3]&&yes(105))keys=['story.godrick.enia-audience'];
      if(a===main[4]&&yes(76203,76204,76205,76206,76213,76214,1034457100))keys=keys.slice(1);
      if(a===main[2]&&yes(10000850))keys=keys.slice(2);
      if(a===main[9]&&yes(76501,76503,76504,76506,76508))keys=keys.slice(3);
      if(a===main[8]&&yes(11000500))keys=keys.slice(1);
      if(a===beginner[1]&&yes(1044350800,530130))keys=keys.slice(4);
      if(a===beginner[1]&&yes(400391,1252380800))keys=['field.darriwil'];
      const ids=keys.map(ref).filter(x=>x>=0);
      let first=0;
      for(let j=0;j<ids.length;j++)if(m.done(ids[j])&&tag!=='beginner'&&tag!=='region')first=j+1;
      const next=ids.slice(first).find(x=>!m.passed(x)&&!['other','cycle','lost'].includes(m.state[x]));
      if(next!=null)return {...a,tag,stage:i,index:next,ids};
      if(i===13&&list===main&&s<14)return {...a,tag,stage:i,index:ref(71900),ids,decision:true};
    }
    return null;
  }
  const current=choose(main,s,'main');
  function forMode(mode){
    if(mode==='dlc')return choose(dlc,ds,'dlc');
    if(mode==='region')return choose(region,0,'region');
    if(mode==='beginner'){
      if(s===0&&current?.stage===0)return current;
      const bracket=s<3?0:s<5?2:s<=7?3:s<=10?4:6;
      const guide=choose(beginner,bracket,'beginner');
      if(guide&&((guide.stage<3)||(guide.stage===3&&s>=5&&(high||yes(1252380800)))||(guide.stage===4&&high&&!yes(9122,16000800))||
          (guide.stage===5&&s>=9&&yes(76501,76503,76504,76506,76508,76509,76510,1052520800)&&!yes(9122,16000800))))return guide;
      return current;
    }
    return current;
  }
  return {forMode,main:current,phase:s,shadowPhase:ds,high,two};
}
// Show the actual milestones that influenced the selected itinerary. A late
// checkpoint is evidence for access, never proof of an earlier item or quest.
function explain(m,plan,job){
  if(!job)return null;
  const {d,ref}=m,N=d.nodes,idx=job.index,st=stages[job.tag],label=job.label;
  const passed=[],skipped=[],seens=new Set();
  function take(i){
    const n=N[i];
    if(!n||i===idx||seens.has(n.event))return;
    seens.add(n.event);
    if(m.done(i))passed.push(i);else if(m.state[i]==='skip')skipped.push(i);
  }
  const before=job.ids.indexOf(idx);
  for(let j=before-1;j>=0;j--)take(job.ids[j]);
  // Stage-specific shortcuts can remove already-cleared steps from job.ids.
  const full=st[job.stage].path.map(ref),cursor=full.indexOf(idx);
  for(let j=cursor-1;j>=0;j--)take(full[j]);
  for(let a=job.stage-1;a>=0&&passed.length<3;a--){
    const path=st[a].path;
    for(let j=path.length-1;j>=0;j--)take(ref(path[j]));
  }
  let goal='';
  if(job.tag==='main'){
    const great=['stormveil.godrick','liurnia.academy.14000800','festival.radahn','gelmir.manor-quest.rykard','mohgwyn.extras.mohg','haligtree.bosses.malenia'].map(ref).filter(i=>m.done(i));
    if([3,4,5,6].includes(job.stage)){
      if(great.length)great.forEach(take);
      goal=plan.two?'已记录至少两位大卢恩持有者的战果。入城前确认见过圆桌的双指。':
       job.stage===3?'到圆桌找恩雅交谈，可以继续城门和白面具的相关剧情。':'进王城需要两枚大卢恩。消灭其他持有者后，行程会随记录更新。';
    }else if(job.decision)goal='可以先离开补收集。选择修复、召唤或触碰雕像前，再确认结局条件。';
    else if(job.stage<2&&m.precise&&m.sample.map?.startsWith('m60_'))goal='你已经离开开场区域，到达交界地地表，行旅会从地表赐福开始推荐。此前尚未核实的物品仍在收集清单内。';
    else if(job.stage===2&&m.done(ref('stormveil.margit')))goal='恶兆已倒下，可以继续进城。走侧门会经过断崖，再沿外墙到城墙塔。';
    else if(job.stage===2&&m.done(ref('story.torrent')))goal='已能骑马和升级。沿风暴山丘主路进城，先找赐福，再挑战城门前的恶兆。';
    else if(job.stage===11)goal='打完黑剑后王城的地形会改变，先确认需要的武器和人物任务。';
  }else if(job.tag==='dlc'&&job.stage<3)goal='进入幽影之地需先打败碎星拉塔恩和鲜血君王蒙格，两人的顺序可以互换。';
  else if(job.tag==='region')goal='按推荐区域顺序找第一个未完成的路标。选去区域可以跳过，之后仍能单独查看。';
  else if(job.tag==='beginner')goal='优先补齐当前阶段能拿到的装备与强化材料，之后继续主线。';
  const here=m.pos&&m.pin(idx),crossLayer=!!here&&here[0]!==m.pos[0],g=m.suggestedGrace(idx);
  const start=g?.open||g?.reference;
  const urgent=m.risksAt(idx,true);
  const reason=job.decision?'已到结局选择点':passed.length?'已确认 · '+N[passed[0]].name.split('｜').pop():
    skipped.length?'跳过了前面的路标':m.sample.slot>=0?'根据当前角色进度':'按路线顺序推荐';
  return {idx,reason,label,goal,crossLayer,passed:passed.slice(0,3),skipped:skipped.slice(0,3),
    route:job.note,start:start?.[2],opened:!!g?.open,urgent,following:job.ids.slice(before+1).filter(i=>m.actionable(i)).slice(0,2)};
}
Object.assign(out,{planner,stages,explain});
})(typeof module!=='undefined'&&module.exports?module.exports:globalThis.AtlasJourney={});
