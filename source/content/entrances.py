"""Compile public-area approaches from installed navigation data.
Keys refer to WitcherGuide .34's fixed entrance list. Exits are never inverted.
Waypoints guide the player to an entrance, warp, lift or exterior landmark.
"""
from pathlib import Path
import json,re,math,collections
root=Path(__file__).resolve().parents[2];dst=root/'data'
lib=root/'engine/WitcherGuide/app/data/guides'
def read(f):return json.loads(f.read_bytes())
def db(name):return read(lib/(name+'.json'))
book=read(dst/'book.json');N=book['nodes']
grace={f:i for name,f,i,p in book['graces']}
entries=db('dungeon-entrances');titles=db('ernav-regions')['mapTitles']
lifts={int(t['id'].split(':')[1]):t for t in db('lift-links')['links']if re.fullmatch('lift:[0-9]+',t['id'])}
by={t['id']:i for i,t in enumerate(N)}
dest={};all_rows=[]
def add(k,inside,mapid,pos,name,body,kind='入口',limits=None,avoid=None):
    assert re.fullmatch('m[0-9]{2}_[0-9]{2}_[0-9]{2}_[0-9]{2}',mapid)and inside in titles
    assert mapid!=inside and len(pos)==3 and all(math.isfinite(a)and abs(a)<1e5 for a in pos)
    assert mapid.startswith(('m60_','m61_'))or mapid in book['frames']
    assert k not in [r['id']for r in all_rows]
    item=dict(id=k,dest=inside,map=mapid,xyz=[round(t,4)for t in pos],name=name,body=body,kind=kind)
    if limits:item['only']=limits
    if avoid:item['except']=avoid
    all_rows.append(item)
    dest.setdefault(inside,[]).append(item)
def ext(k,body,kind='入口',name='',scope=False,exclude=()):
    e=entries[k];m=e['interiorMap']
    assert e.get('entryEnabled',True)
    only=[by[t]for t in e.get('goalIds',())if t in by] if scope else None
    if scope:assert only,k
    add('e'+str(k),m,e['map'],e['position'],name or titles[m],body,kind,only,list(exclude))
def place(k,m,i,name,body,kind='出发点',only=None,avoid=None):
    a=N[i]
    add(k,'m'+m+'_00_00',a['block'],a['xyz'],name,body,kind,only,avoid)
def lift(k,m,name,body,reverse=False):
    t=lifts[k];s='to' if reverse else 'from'
    add('l'+str(k),'m'+m+'_00_00',t[s+'Map'],t[s+'Position'],name,body,'升降机')
# Use actual exterior spawn or collision overlap. Exact entry mode is opt-in,
# so an unlocked interior grace always remains available for fast travel.
notes={
0:'到山脚后找石门。进去摸赐福再下楼，沿墙搜索通往机关拉杆的岔路。',
1:'从山坡绕到崖脚进墓。走到尖刺升降地板前先踩动它，退回通道观察下方入口。',
2:'从教堂附近沿山脚贴墙找门。进入后留意会喷火的石柱，躲进壁龛再前进。',
3:'沿蒙流河床往上游走到底。入口在河谷底部，别在上方石桥附近往下跳。',
4:'在山崖低处找石门。先沿墓道找机关，见到头目门后记住回程岔口。',
5:'沿河床找浅洞。河谷发生入侵时先处理敌人。见到帕奇求饶后停手，可以保留商店和后续任务。',
6:'沿崖底找低矮洞口。洞内黑暗，备好照明。遇到落差先沿边缘找可落脚的矮台。',
7:'从啜泣半岛林地进入毒花洞，先准备解毒。沿干地移动，别在毒池里翻滚。',
8:'在艾雷教堂北面的树林贴着岩壁找入口。摸赐福后再绕开狼群，洞口和头目房有高度差。',
9:'从海滩贴崖脚进洞。打完亚人首领若想去龙飨教堂，继续走头目房后侧的隧道。',
10:'先下到桥底河谷，贴崖找洞。进洞后沿井壁逐层下降，瀑布边先看下一块落脚点。',
11:'在啜泣半岛的岩壁下找矿洞。乘升降机到赐福，再沿木栈道逐层找矿石。',
12:'沿亚基尔湖西北岸贴山壁找矿洞。从升降机旁进入，下降时可留意半层栈道。',
13:'从湖东的山谷尽头进墓。除了普通拉杆路线，升降刀刃可以把你送上二层。',
15:'从谷底秘村往北沿木梯向上，经矿洞进古遗迹断崖。不要从高原一侧直接下跳。',
16:'到书斋门口先摸赐福。普通与颠倒书斋的通路不同，前往神授塔还要完成菈妮线的颠倒像步骤。',
17:'从威达姆废墟向山体一侧爬坡，找到地下墓地石门。注意落雷和可能升起的地板。',
18:'沿低处峡谷绕到石门前。入口有小恶魔封印，带足石剑钥匙，进入后留意梯子下面的岔路。',
19:'沿水边到崖脚进洞。内部有多道幻影墙和不同头目房，遇到尽头先用翻滚检查石壁。',
20:'从谷底通向矿洞的低路过去，沿崖找小恶魔封印。解封后乘升降机往下。',
21:'从湖西的小黄金树附近沿临崖小路绕行。进去后多查楼梯侧面的墙，部分房间藏在幻影墙后。',
22:'从利耶尼亚东侧的低处沿崖壁找石门。墙上方的道路并不直接通到入口。',
23:'到湖的南端，沿水面走到高崖底部找洞。进入后注意毒池，先沿上层窄路走。',
24:'从湖面一侧贴南岸岩壁进入，沿结晶平台逐层下落。通过头目房后继续走，才到眠狼的破屋。',
25:'在学院西侧的湖面高度找小恶魔封印。带石剑钥匙，打过结晶人后还有通往学院高塔的升降机。',
26:'到湖东北侧山脚找红色矿洞口。乘升降机到底摸赐福，沿途矿工背后的壁面也有矿石。',
28:'从王城外廓沿低处道路到桥下。墓道内有战车，先确认壁龛的位置再过斜坡。',
29:'在主墓地附近沿崖找另一扇独立石门。副墓地以传送宝箱连通相似房间，记住每次出现的楼层。',
30:'引导之始南侧的门通往地下。回到漂流墓地赐福旁，用石剑钥匙解封后才能进入英雄墓地。',
31:'这个物品要从海岸一侧的小洞进入。先到低处海滩再贴崖走，避免从引导之始直跳。',
33:'从风暴山丘的破屋沿上坡道路前进，过关卡进隧道。打败恶兆后再从城门左侧沿断崖进城。',
34:'绕到小黄金树旁的崖脚找石门。升降机下方还有一层，先让平台上升再检查井底。',
35:'从高原山道接近墓地建筑，先处理门口的敌人。把影子敌人引进发光圆圈后再攻击。',
36:'入口藏在岩壁下的植物附近。先从山脚接近，进入后留意木平台通往下层的缺口。',
37:'从萨米尔废墟沿山路去长桥前先往下方绕。墓中有两组相似房间，注意升降机底部的路。',
39:'沿沸滚河河床贴壁找入口。避开地面喷发处，带石剑钥匙和解毒道具。',
40:'沿格密尔火山高处山道接近，洞口附近有亚人。洞穴内部注意上层与底层的落差。',
41:'从腐败病教堂往北到墓地，在最大墓碑后方翻滚撞开幻影墙。找卢瑟特还需要瑟濂给的封印钥匙。',
42:'沿雪原冻河向东，在岩壁旁找小恶魔封印。先备石剑钥匙，进洞后再按冰壁上的落差找路。',
43:'入口在龙墓山腰。洞里有符文熊，取护符与去头目房的路线不同，先观察岔路。',
44:'从结冰湖西岸到山壁，准备两把石剑钥匙。洞中优先处理召唤灵体的蜗牛。',
45:'从雪原西侧沿低处找矿坑入口。木栈道和结冰底层高低相隔，先摸赐福再往下探。',
46:'从亚坛高原林地贴着山壁进矿洞。木平台上走树枝的路线通向旁支，返回主路再去头目房。',
47:'从盖利德的低处绕到腐败池旁边，备好石剑钥匙。进洞后先找打开牢门的机关。',
48:'从龙墓一侧走上树根，接到神授塔外墙的窄台，沿梯子上爬。塔内往上和往下的路线不同。',
49:'目标在塔身外侧的下层，先沿树根及支架落到对应平台，再检查脚下。不要直接冲下去。',
50:'从王城外廓南边下到水沟，沿岩壁找坑道。赐福后的通路藏在幻影墙里，穿过坑道可到西亚坛神授塔。',
51:'沿格密尔火山的上层山路到英雄墓地。先观察战车的转向位置，在壁龛间分段移动。',
54:'从王城东侧大门沿主路到升降机。前往神授塔时在楼内转向长桥，先处理桥上的恶兆孪生子。',
56:'从盖利德一侧进正门，沿木台向下到赐福。宁姆格福那边的后门需要先从坑道内推开。',
59:'贴着盖利德南部悬崖下方找门。墓道内有腐败积液，走到尽头时留意幻影墙和机关。',
60:'击败碎星拉塔恩后沿恸哭沙丘北缘贴海走到岩壁尽头，入口在战场内部。',
61:'从巨人山顶的西侧台地进入。升降机上方还有隐藏层，把影子巨魔引到光圈中再打。',
62:'集齐左右两半圣树秘密符节，在洛德大升降机的圆台上切换动作，选择高举秘密符节。过场结束后继续。',
63:'从化圣雪原北侧沿小路绕到山脚。先检查机关柱，注意喷出的冻雾。',
64:'在化圣雪原西侧血迹附近找传送门，若被入侵先解决敌人。也可在背包使用梵雷给的纯血骑士勋章。',
65:'先在仪典镇封印监牢中点亮四座烛台。封印消失后回到镇北长阶尽头使用传送门。',
66:'到王城神授桥另一端使用传送门。若门未激活，先从城寨方向启动通往桥上的大升降机。',
67:'灰城中央附近有已开盖的下水道口。下去前先看清横梁，目标就在井内的中间高度。',
68:'这个神授桥点位在高处，利用啜泣半岛归还塔顶的陷阱宝箱到达。与地面城区分开探索。',
69:'从熏火高墙一侧沿悬崖找伸向对面的树干，过树干到洞口。洞里有猩红腐败，备好防护。',
70:'从腐败湖沼旁的山脚进坑道。若被宝箱传到矿工棚中，先沿斜坡往下，出门左转找赐福。',
71:'经过正门前方的十字记号，沿石阶上行。大门后的楼梯和平台通往塔镇赐福。',
72:'从墓地平原沿谷底到锻造遗迹。入内注意梯子与岩浆管道，寻找可以转动管道的机关。',
73:'从河谷沿崖脚找洞口，高处道路与河床不直接相通。沿洞中小路确认头目房方向。',
74:'从塔镇附近湖边的山体下方进监牢。踩到会碎裂的地板前先收集上层物品。',
76:'走石柱通向南方的山道找龙洞入口。洞底深坑是特殊通道，先核对地面提示和地图再下去。',
77:'墓地入口在崖底。降到机关层后先看清射线与掩体，利用立柱分段前进。',
78:'从卡罗隐藏墓地一侧绕到岩壁下。监牢内有多层牢房，先找钥匙与隐藏墙。',
79:'从幽影亚坛的穆斯废墟一侧沿地表到锻造遗迹。检查拉杆和升降门顶上的通路。',
80:'从大回廊赐福沿残墙往下，到腐败瀑布附近的石棺前，互动躺下。打完头目后继续深入还需暗月戒指。',
81:'从大道正面进入幽影城，乘升降机到正门赐福。继续向前会进入黄金河马的战场。',
82:'从青蓝海岸南端沿深坑内侧的岩台逐层下行。若封印仍在，先核对大卢恩破碎事件。',
83:'从波尼村往南过桥，沿悬崖底部进入监牢，留意悬吊壶构成的高低差。',
86:'从穆斯废墟下到波尼村，往东过桥再沿教区大道向北。进教区后先沿屋顶走，排水后才能探索低层。',
88:'先推进尤弥尔交给你的两处指头遗迹，等他离开座椅后检查机关。沿梯子下到教堂下方，吹响吊钟。',
90:'沿隐者河往下游，走到瀑布最下层的崖壁找入口。不要从上方高原直跳。墓内要多次乘升降机。',
92:'先到谷底森林，绕开无法正常击杀的敌人。府邸入口在森林深处的石阶上方。',
96:'从劳弗古遗迹下方的河谷贴水走到崖脚，墓内注意咒死视线。高处遗迹和谷底需要分路前往。',
97:'这组目标从艾尼尔·伊利姆的外窗回到塔镇上层。先在窗口找下方平台，沿外墙逐段下落。',
98:'从墓地平原北部的低地寻找锻造遗迹。进入后沿梯子转向高处，检查漂浮机关与平台。',
99:'从癫火封印旁的隐藏墙进入宝箱通道，再找背后第二面隐藏墙。沿树根逐层落下，途中无法原路返回。'}
for k,txt in notes.items():
    kind={31:'海滩入口',33:'通城隧道',49:'外墙平台',62:'升降机',64:'传送门',65:'传送门',66:'传送门',67:'井口',68:'传送宝箱',80:'石棺',81:'正门',86:'教区入口',88:'吊钟',97:'外窗',99:'隐藏通道'}.get(k,'入口')
    if k==86:continue
    ext(k,txt,kind,scope=k in (31,49,67,68,97,99))
# Explicitly differentiated region gates, some of which are on a different map.
lift(1038461650,'12_01','安瑟尔河入口井','从利耶尼亚东岸走到井房，乘升降机下到井底。这一边能去水门、下游和龙人士兵。前往主流要另走蕾娜塔或深根石棺。')
lift(12071525,'12_07','希芙拉河入口井','从宁姆格福雾林的井房下行。先点井底赐福，穿过遗迹后乘第二座升降机去岸边。诺克隆恩上层从陨石坑进入。')
lift(12021525,'12_02','希芙拉河入口井','从雾林的圆形井房乘长升降机到底，沿遗迹前进并转乘下一部升降机。这条路去岸边与信仰者森林。')
place('nokron','12_02',grace[76105],'海德要塞西方','打败碎星后到赐福西侧看悬浮碎石，从陨石坑北缘逐层下跳，沿倾斜建筑和屋顶进入诺克隆恩。')
place('nokronlow','12_07',grace[76105],'海德要塞西方','先击败碎星，从海德要塞西方的陨石坑北缘逐层下降。下到洞内继续沿屋顶向北，雾林电梯无法到这一层。')
place('belfry-night','12_02',3130,'四钟楼 · 永恒的夜空','在对应钟楼放入魔石剑钥匙，踏上传送门前往孤立的崖台。这里与城内道路分开。','传送门')
place('mainriver','12_01',2176,'蕾娜魔法师塔','交出猎杀指头刀后到三姊妹塔北面。经过雪魔女套装宝箱继续上楼，使用塔顶的传送门到安瑟尔河主流。')
place('deep','12_03',1987,'大瀑布水潭旁','打败导水桥尽头的双石像鬼后，到水潭赐福旁找石棺。选择躺下前往深根底层。','石棺')
place('capital','11_00',grace[76314],'王城城墙前方','击败龙装大树守卫，带着至少两枚大卢恩并见过圆桌双指，再过桥。沿城墙通道前进，乘升降机进入王城。')
place('sewer','35_00',grace[71104],'大道旁露台','沿赐福旁楼梯下行，出门后往左翻过栏杆，在低处屋顶旁找井口。下井沿通道走到地底大道旁。')
place('ash-sewer','35_00',grace[71123],'灰烬王城罗德尔','从灰城赐福往西南，到圆顶建筑附近已开盖的井口。逐层看清横梁和落脚点，再往深处下去。')
place('ash','11_05',4186,'大桥侧边上方','完成天空城的黑剑战后会自动到达灰城。击败黑剑前先处理旧王城物品和支线。','剧情转场')
place('farum','13_00',4072,'巨人火焰大锅','打倒火焰巨人，沿锁链上到锅沿赐福。确认支线后在赐福选择相关对话点火，会自动前往天空城主区。','剧情转场')
place('farum-tip','13_00',1073,'四钟楼 · 濒毁的大地','使用魔石剑钥匙激活对应传送门。抵达独立的悬空平台后沿碎石下跳，无法从此处去天空城主路。','传送门')
place('academy','14_00',grace[76206],'学院正门口','先从学院西侧辉石龙身后的尸体拿钥匙。触碰南门封印，传到学院正门口后朝建筑内部乘升降机上去。')
place('manor','16_00',grace[76352],'格密尔火山第九休息站','利用上升气流到崖顶，沿向西伸出的岩柱过峡谷，再沿路下到官邸。也可通过菈雅的邀请前往。')
place('tower','34_10',grace[71003],'史东薇尔门旁小屋','从城内正门附近绕向东方，穿过有狮子守卫的入口。点亮桥上赐福，在断桥尽头用传送门。')
place('platform','19_00',grace[71120],'艾尔登宝座','灰城阶段打败葛孚雷后，沿阶梯到黄金树入口穿过光幕。最终战后先核对结局，再与相关标记互动。')
place('enirilim','20_01',5472,'花蕾教堂后方','先完成保藏库及同伴任务。击败梅瑟莫和萝蜜娜后，在教堂后使用火种烧封印树，转场到艾尼尔·伊利姆。','剧情转场')
ext(86,notes[86],'教区入口')
place('store','21_01',grace[72111],'保藏库一楼','幽影城正门广场绕过燃烧的小船，乘升降机到一楼。沿内圈楼梯找四楼、七楼和幽暗房间。')
place('store-east','21_01',grace[72106],'教区入口','从教区入口沿屋顶穿过沉水礼拜堂，在教堂高处转乘通往保藏库内区的升降机。这条路通往阁楼。')
place('west','21_02',grace[72111],'保藏库一楼','进一楼后从西侧通道乘升降机下降，通过壶和持盾敌人的区域，继续去西边城墙。')
place('belfry','10_01',grace[76227],'四钟楼','回访时先取最高处宝箱里的魔石剑钥匙。找门前写有「候王断崖」的钟楼，用钥匙开启传送门。过桥打接肢贵族后裔，沿路回候王礼拜堂。')
# Explicit departures share no fallback with the entrances to the lower city
# and the downstream river. Keep post-transition completion on the real target.
departure_text={
  'tower-return':('归还塔塔顶','啜泣半岛西南侧登塔，连续爬三架梯子后开传送宝箱。落地后先触碰神授桥赐福，避开巨像。','传送宝箱'),
  'renna-gate':('蕾娜魔法师塔顶','交出猎杀指头刀后到蕾娜魔法师塔，沿楼梯和梯子到塔顶使用传送门。入口井通向安瑟尔河另一段。','传送门'),
  'night-gate':('四钟楼 · 永恒的夜空','确认钟楼前写着「永恒的夜空」，放入魔石剑钥匙，再踏上传送门。到达的崖台与诺克隆恩主路分隔。','传送门')
}
for i,n in enumerate(N):
    if 'departure' not in n:continue
    begin=n['departure'];code=begin['id']
    if code=='e88':
        existing=next(k for k in all_rows if k['id']==code)
        assert existing['map']==begin['block']and existing['dest']==n['block']
        assert math.dist(existing['xyz'],begin['xyz'])<.02
        existing['name']='密亚遗迹吊钟 · 进入指头产房'
        continue
    name,body,kind=departure_text[code]
    only=[i,grace[71109]] if code=='tower-return' else [i]
    add(code,n['block'],begin['block'],begin['xyz'],name,body,kind,only)
# Same-scene travel must be confirmed on the destination side. A shared
# map ID, or proximity to the warp, is not evidence of arriving upstairs.
transfers={
 'siofra.pillar-top-waygate':('pillar','希芙拉河 · 倒塌石柱顶','传送门','从信仰者森林赐福往南，沿倾倒的巨柱上行，到柱顶的圆形传送门。互动确认，抵达中层后再前往龙人士兵的水池。切勿从下层朝标记爬崖。'),
 'limgrave-divine-waygate':('divine','宁姆格福神授桥 · 断桥','传送门','从神授桥赐福沿桥穿过巨人，在断桥尽头找传送门。确认传送到塔侧，走对岸路段。不要跳过断桥。'),
 'volcano-manor-audience-waygate':('audience','火山官邸 · 上层露台','传送门','从艾格蕾教堂继续往上层探索。到露台传送门前确认传送，在另一侧点亮谒见之路赐福。击败拉卡德会影响官邸委托，先核对支线。'),
 'nights-sacred-forest-return':('forest','黑夜神域 · 宝箱旁','返回上层','如果你在黑夜神域下层，用尽头宝箱旁的传送门返回祖灵森林。也可直接传送到已开启的祖灵森林赐福。'),
 'study-exit-cutscene':('study-door','颠倒书斋 · 出口门','过场换层','先用颠倒像翻转书斋，沿底层螺旋阶梯找到出口门。进门后等待过场结束，来到桥面再去赐福。'),
 'east-altus-abyss-warp':('twins','东亚坛神授塔 · 长桥','剧情换区','沿长桥往神授塔走，画面变暗时等待转场。进入黑暗战场后再接续目标，战胜恶兆孪生子会回到桥面。')
}
for q in db('waygate-routes')['gates']:
    if q['id']not in transfers:continue
    short,name,kind,body=transfers[q['id']]
    m=q['map'];a=q['sourceBounds'];b=q['destinationBounds']
    # The broad upper-forest bounding box overlaps the foot of the warp.
    # Keep the destination slab above the roof of the lower sanctuary.
    if short=='forest':b['min'][1]=max(-629,b['min'][1])
    def contains(r,p):return all(x<=v<=y for x,v,y in zip(r['min'],p,r['max']))
    assert m in book['frames'] and contains(a,q['entry']) and contains(b,q['arrival'])
    targets=sorted(by[k]for k in q['goalIds']if k in by and N[by[k]]['block']==m and contains(b,N[by[k]]['xyz']))
    assert targets and not contains(b,q['entry']),short
    item=dict(id='warp-'+short,map=m,dest=m,name=name,kind=kind,body=body,xyz=q['entry'],
              handoff=True,arrival=q['arrival'],sourceBox=a,landingBox=b,only=targets,extraZone=short=='pillar')
    assert all(r['id']!=item['id']for r in all_rows)
    if short=='pillar':
        # These additional endpoints have complete .34 routes from the shelf.
        # Validate each coordinate against the original landing bounds.
        fields=read(dst/'collection.json')['fields']
        for idx in (1460,19804,19978,19979):
            name,xyz=(N[idx]['block'],N[idx]['xyz']) if idx<len(N) else fields[idx-len(N)][1:3]
            assert name==m and contains(b,xyz) and idx not in targets
            targets.append(idx)
        # The key is beyond the northern edge of the upper shelf. Its
        # verified approach starts on that shelf. Keep arrival bounds tight.
        assert N[1461]['id']=='source.w18-52.1' and not contains(b,N[1461]['xyz'])
        targets.append(1461)
        item['fromShelf']=[1461]
    all_rows.append(item);dest.setdefault(m,[]).append(item)
# Explicit encounter entrances. Keep the defeated event on the original boss.
for gate in db('boss-fog-gates')['gates']:
    front=gate.get('entryFront')
    streamed=gate['defeatFlag']=='12020850'
    if streamed:
        # Walkable point on the approach side (see upper_seam.py), 2.97 m
        # before the fog asset and outside the fight trigger.
        assert gate['entryFog']['entityId']==12021850 and gate['map']=='m12_02_00_00'
        front=[962,-617.42,1165.95]
        assert math.dist(front,gate['triggerRegion']['position'])>3.7
    if not front:continue
    for key in gate['goals']:
        if key not in by:continue
        i=by[key];n=N[i];m=gate['map'];code='fog-'+gate['defeatFlag']
        assert code==n['fog']and m==n['block']and len(front)==3
        assert math.dist(front,gate['entryFog']['position'])<8
        todo=n.get('passage',[])
        story='首次到达时可能直接触发战斗。' if gate['behavior']=='fog_after_first_encounter'else'开战前先确认消耗品、召唤与支线。'
        item=dict(id=code,map=m,dest=m,xyz=[round(v,4)for v in front],only=[i],battle=True,
                  name=n['name'].split('｜')[-1]+' · 战前入口',kind='战前入口',
                  needs=todo,conditions=[str(N[j]['test'][1])for j in todo],
                  body=story+'标记在战斗入口外侧。抵达后仍需自己进入，进度按头目或奖励的游戏记录判断。')
        if streamed:
            assert i==1915 and N[1914]['block']=='m12_07_00_00'
            item.update(streamed=True,fromGrace=1899,body='从诺克隆恩的第一个赐福穿过庭院下楼，到卢恩弯弧附近再沿桥往前。标记在雾门外，进场前可以先卸下武器，等仿身泪滴变形后再装回。')
        assert not any(r['id']==code for r in all_rows)
        all_rows.append(item);dest.setdefault(m,[]).append(item)
# Outbound routes. Keep each point in its original coordinate frame.
# A single exterior position may be represented in multiple world tile sizes.
def exit_to(idx, source, targets, name, kind, note, needs=()):
    r=entries[idx]
    assert r.get('exitEnabled',True) is True
    if r.get('entryEnabled',True):
        # Only these two arena exits have a verified OUTBOUND scope despite
        # also permitting travel inbound. No reverse entries are inferred.
        assert idx in (84,91) and N[targets[0]]['kind']=='首领'
        assert r['exitGoalIds']==[N[i]['id'] for i in targets]
    m=r['interiorMap'];code='exit-'+str(idx)
    assert m==source and m in book['frames'] and all(N[j]['block']==m for j,_ in needs)
    dest_map=r['map'];outside=r.get('exteriorExitPosition')or r['position']
    assert dest_map.startswith(('m60_','m61_')) and targets and len(targets)==len(set(targets))
    for a in (outside,r['interiorPosition']):
        assert len(a)==3 and all(math.isfinite(x) and abs(x)<1e5 for x in a)
    def world(k,pos):
        _,a,b,t=k.split('_');scale=256*(1<<(int(t)&15))
        return [(int(a)+.5)*scale-128+pos[0],(int(b)+.5)*scale-128+pos[2]]
    for i in targets:
        n=N[i]
        assert n['block'][:3]==dest_map[:3] and n['xyz'] and not n.get('departure')
        assert math.dist(world(n['block'],n['xyz']),world(dest_map,outside))<(620 if idx==75 else 275), (i,n['name'])
    for j,f in needs:
        assert N[j]['test']==['f',f] or N[j].get('fog')=='fog-'+str(f)
    item=dict(id=code,dest=dest_map,map=m,xyz=[round(x,4)for x in r['interiorPosition']],
              name=name,kind=kind,body=note,exit=True,outside=[round(x,4)for x in outside],only=targets,
              needs=[j for j,f in needs],conditions=[str(f)for j,f in needs])
    if idx in (84,91):item.update(toBattle=targets[0],fromGrace=5073 if idx==84 else 5205)
    all_rows.append(item)
    dest.setdefault(dest_map,[]).append(item)
exit_to(27,'m31_05_00_00',[1007,1008,1009,1046],'湖旁结晶洞窟后门','洞内出口',
    '在洞窟底部击败猎犬骑士，面向战场深处继续往前。先别碰返回入口的光点。出洞就是眠狼的破屋，先触碰赐福，再找白狼旁的勒缇娜。',[(1006,31050800)])
exit_to(32,'m31_15_00_00',[125,126,127,128,129],'海岸洞窟通往龙飨教堂','洞内出口',
    '从亚人首领的战场继续走后方隧道，途中留意火星蝶和亚人。出了洞就是龙飨教堂所在的小岛。留在洞里走到底，无须从海岸下水。',[(123,31150800)])
exit_to(52,'m10_00_00_00',[654,667,668],'史东薇尔王座厅后门','离城出口',
    '击败葛瑞克后穿过王座厅，走侧面的楼梯下到房间，留意夏玻利利葡萄。再沿出口石阶上行，走出城到傍湖断崖。已绕城抵达湖区可直接前往目标。',[(649,10000800)])
exit_to(55,'m34_14_00_00',[3445],'东亚坛神授塔通往禁域','离塔出口',
    '从神授塔门口沿大桥往回走，进入塔楼。使用通往下层的升降机，穿过下方出口，沿台阶找到禁域赐福。留意支路房间里的官吏上衣和使命短刀。')
exit_to(58,'m31_21_00_00',[1615,1616],'牢狱洞窟后门','洞内出口',
    '拉下总拉杆，打破牢房挡路的木板，沿竖井逐层下去击败发狂斗士。避开返回入口的光点，穿过战场后方通道，一直走到宁姆格福一侧的崖边。在墓碑附近找欧赫宝剑。',[(1604,31210600),(1614,31210800)])
exit_to(89,'m21_00_00_00',[5157],'幽影城下方的石棺','石棺',
    '从正门广场上到有燃烧船只的路面，沿侧面梯子下去。穿过瀑布再下梯子，在绘画房间旁敲开幻影墙。走到尽头躺进石棺。抵达下层后穿过拱门触碰赐福。')
exit_to(94,'m21_02_00_00',[5396],'西边城墙通往高架桥小塔','升降机',
    '从幽影城西边城墙穿过长桥，进塔经过石柱厅，沿石阶乘升降机上楼。标记在升降机上层。出来后朝铁栅窗走，点亮高架桥的小塔赐福。')
# Entrance-specific prerequisites are links to the actual guide nodes.
# A skipped step is never proof of an open door. Preserve alternative paths.
# The first grace in Nokron is below a series of one-way drops.
# Separate the original departure, the last surface shelf and the ruin.
crater=next(v for v in db('traversal-links')['links'] if v['id']=='field.walk.nokron.crater-12077300')
assert crater['status']=='released' and crater['fieldVerified'] and crater['map']=='m60_00_00_00'
cx,cy,cz=crater['from']
assert [cx,cy,cz]==[11445.408,-6.771,9287.728] and crater['to']==[11480.3,-64.164,9287.071]
pt=crater['points'];kind=crater['segmentKinds']
assert pt[0]==crater['from'] and pt[-1]==crater['to'] and len(pt)==59==len(kind)+1
assert set(kind)=={'walk_gap','jump','drop_move'} and max(math.dist(u,v) for u,v in zip(pt,pt[1:]))<3.81
trail=dict(map=crater['map'],points=pt,actions=[[i,i+1,m] for i,m in enumerate(kind) if m!='walk_gap'])
for prefix,inside,key in [('nokronlow','m12_07_00_00','crater'),('nokron','m12_02_00_00','crater-high')]:
    start=next(k for k in all_rows if k['id']==prefix)
    start['nextVia']=key
    add(key,inside,'m60_45_36_00',[cx-45*256,cy,cz-36*256],'陨石坑 · 北缘起步处',
        '击败碎星后，从海德要塞西方赐福往西北走。贴陨石坑北缘找低一层的石台，沿突出的岩石逐层下行。到北侧洞口向内走，进破楼后再沿屋顶往北。别从坑边直接跳到洞口。','陨石坑')
    all_rows[-1].update(crater=True,descent=trail,conditions=['1252380800'],fromGrace=190,requires=1828)
assert N[190]['id']=='native.grace.76105' and N[1828]['test']==['f',1252380800]
assert N[1382]['block']=='m12_07_00_00' and N[1383]['id']=='siofra.oracle-scarab' and N[1384]['id']=='siofra.foot-oracle'
platform=dict(id='siofra-daggers',name='希芙拉河井底 · 飞刀平台',kind='中途落脚点',
    body='从井底沿遗迹石阶登上建筑顶部，先找到飞刀所在的平台。走到平台东南角的内侧边缘，分两次落到中间石台和断裂雕像。到第一层石台时先停下，再往西南找第二处边缘。',
    waypoint=1382,xyz=N[1382]['xyz'],only=[1383,1384],map=N[1382]['block'],dest=N[1382]['block'])
all_rows.append(platform)
dest[platform['dest']].append(platform)
# The impaler floor resets. Point at the fixed lip and gate the next leg on
# location after the descent, never on an activation bit or on proximity in XZ.
floor=next(t for t in db('moving-passages')['passages']if t['id']=='impaler.trap-floor')
assert floor['temporaryOperation'] and floor['status']=='released' and floor['map']==N[341]['block']
assert floor['entry']==floor['descentFrom']==floor['triggerFrom'] and floor['minimumClearRise']==3
assert N[347]['test']==['f',30010540] and N[348]['id']=='geometry.regional.impaler.10901'
extra=read(dst/'collection.json')
assert extra['base']==len(N) and extra['fields'][20159-len(N)][0]=='g.m30_01_00_00:10099654:9003'
item=dict(id='impaler-floor',map=floor['map'],dest=floor['map'],only=[*range(341,349),20159],
    name='穿刺地下墓地 · 升降地板前的石沿',kind='临时机关',temporary=True,handoff=True,
    body='停在门槛石沿。地板处于低位时，只向前踏一步就立即退回石沿。等地板完全升起，看清下方的积水通道再从边沿落下。切勿站在地板上等它上升，头顶有尖刺。',
    xyz=floor['entry'],arrival=floor['descentTo'],fromGrace=338,
    landingBox=dict(min=[-22,14.8,-169],max=[21,20.7,-87]))
assert all(all(a<=b<=c for a,b,c in zip(item['landingBox']['min'],p,item['landingBox']['max']))for p in [item['arrival']]+[N[i]['xyz']for i in range(341,347)])
all_rows.append(item)
dest[item['dest']].append(item)
import balconies
for k in balconies.portals():
    assert k['dest'] in dest
    all_rows.append(k);dest[k['dest']].append(k)
import spire
stop=spire.register(entries,{r['id']:r for r in all_rows},db('travel-handoffs'))
all_rows.append(stop);dest[stop['dest']].append(stop)
exit_to(84,'m21_00_00_00',[5075,5076],'礼树教堂 · 幽影树的化身','战场出口',
    '在礼树教堂赐福休整，教堂内的玛莉卡的卢恩可先拿。顺通道穿过出口才是树脚的战斗场地。每次打倒化身时靠近头部处决，留意下一次出现。全部击败后再点亮树脚赐福。')
exit_to(91,'m40_02_00_00',[5221,5222,5223],'驱暗地下墓地 · 荒废墓地','战场出口',
    '从驱暗地下墓地逐层往下，经过大炮平台后继续找升降台。乘最后一部升降台到最底层，沿拱廊往外走，雾门外先整备。穿过雾门击败约里后，核对倒刺杖矛和墓地赐福。')
import worldgates
all_rows+=worldgates.build(db('waygate-routes')['gates'],lifts,N,set(grace.values()))
import outer_steps
all_rows+=outer_steps.build()
table={r['id']:r for r in all_rows}
for line in (Path(__file__).parent/'door_checks.tsv').read_text(encoding='utf8').splitlines():
    if not line or line.startswith('#'):continue
    ids,index,flag,mode,title,note=line.split('\t')
    i=int(index)
    assert N[i].get('xyz') and int(flag)in N[i]['test'][1:], (i,flag)
    assert mode in {'way','need','option','risk'}
    for k in ids.split(','):
        steps=table[k].setdefault('checks',[])
        assert not any(x[0]==i for x in steps)
        steps.append([i,mode,title,note])
print('preparation',sum(len(k.get('checks',[])) for k in all_rows),'checks across',sum('checks'in k for k in all_rows),'entrances')
# Non-collectible room transitions are addressable by the same native bridge.
compiled=read(dst/'chambers.json')
for r in compiled['rooms']:
    for key,(z,goal) in r['goals'].items():
        assert N[int(key)]['id']==goal and N[int(key)]['block']==r['map']
for k in compiled['steps']:
    assert k['stage'] and k['map']==k['dest'] and k['map'] in book['frames']
    assert all(N[i]['block']==k['map'] for i in k['only'])
all_rows+=compiled['steps']
import night_sky
night_sky.install(all_rows)
import towers
towers.new_entries(all_rows)
import spring_routes
all_rows+=spring_routes.build()
exit_to(75,'m43_01_00_00',[4637,4638,4639,4640],'龙洞终点 · 通往龙飨大祭坛','洞内出口',
    '击败古龙人后推开头目房后的门，先点龙洞终点赐福。出洞向东进入山谷，在飞龙附近向南走，沿低处道路找巨龙尸骸旁的祭坛。',[(4279,43010800),(4280,43018540)])
shaft=next(x for x in all_rows if x['id']=='e67')
assert shaft['only']==[4191] and shaft['map']=='m11_05_00_00' and shaft['dest']=='m35_00_00_00'
shaft.update(shaft=[[-158.308,-59.445,-201.879],[-155.407,-72.42,-202.918],[-156.776,-84.458,-200.49]],
             body='从灰烬王城赐福往西南到开盖的井边。停在井口，先找脚下的木架。只在看清落脚面时分层下去。接下来是积灰的台沿，最下面的目标在横梁上。千万别直接跳到底。')
import loft
all_rows.append(loft.entry())
import first_visit
first_visit.entries(all_rows)
# Index independently of the collection. No fake completed nodes or graces.
assert len(set(r['id']for r in all_rows))==len(all_rows)
import field_stops
stops=field_stops.positions() if (dst/'vicinity.json').is_file() else []
(dst/'entrances.json').write_text(json.dumps(dict(rows=all_rows,rooms=compiled['rooms'],stops=stops),ensure_ascii=False,separators=(',',':')),encoding='utf8')
print('access',len(all_rows),'maps',len(dest),'kinds',collections.Counter(r['kind']for r in all_rows))
