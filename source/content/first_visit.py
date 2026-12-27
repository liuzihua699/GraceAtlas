"""Arrival landmarks. A field entrance's Y is never copied onto an interior surface.
The two layers stay separate even when the map's XY aligns on screen.
"""
import math,json
from paths import base,N,root,globe
from pack_examples import read_rows

# point, selected valid walkable spot inside the door, transition and leg.
# These are local starts near the entrance, not player spawns.
caves={
 1596:('e47',[-60.5,88.94,30.25],'牢狱洞窟 · 封印后的下坡',
       '用石剑钥匙解开封印。进洞后顺石坡往下走，留意赐福旁边的宝箱，先别往牢房深处跳。'),
 3606:('e44',[-36.25,1625.847,111.25],'唤灵洞窟 · 门内斜坡',
       '解除洞前的小恶魔封印。进洞后沿斜坡往里走，先点亮赐福，再去检查洞中的木地板。'),
 2517:('e46',[-51.889,814.081,50.49],'亚坛坑道 · 入口内侧',
       '从入口沿坡道找到升降梯。确认平台已到脚下，随梯下到底层，离开梯子后先点亮赐福。'),
 3785:('e45',[45.944,1258.828,-50.003],'耶罗·亚尼斯坑道 · 入口内侧',
       '进洞后乘升降梯到井底，离开平台就能点亮赐福。后面的近路门最初只能从另一侧开。'),
 3714:('e62',[-20,1308.78,-249],'通往圣树的密道 · 两座雕像之间',
       '高举秘密符节并等过场结束，从两座雕像中间出发。沿石阶往里走，穿过大厅后走有栏杆的楼梯。这里先去赐福，探索下方的隐形通道可以稍后再来。')
}
def records(tag):
    return {r['i']:r for r in read_rows(base/('foyer/stages-'+tag+'.results'))}
def entries(rows):
    portals={r['id']:r for r in rows}
    for i,key in [(i,v[0]) for i,v in caves.items()]+[(1129,'academy'),(15943,'academy'),(4069,'e66'),(4207,'e68'),(3414,'e99'),(4075,'farum'),(2338,'e80')]:
        k=portals[key]
        assert k['map']!=k['dest']==N[i]['block'] and (not k.get('only') or i in k['only'])
        k.setdefault('continues',[]).append(i)
    # Two exterior traces end within reach of their precise target after
    # changing map or approaching the tower's outer wall. No dummy second leg.
    library=root/'engine/WitcherGuide/app/data/guides'
    doors=json.loads((library/'dungeon-entrances.json').read_bytes())
    assert math.dist(doors[33]['interiorPosition'],N[501]['xyz'])<.001
    assert portals['e49']['map']=='m60_49_41_00' and 'frame equals' in doors[49]['evidence']
    assert math.dist(portals['e49']['xyz'],N[1857]['xyz'])<1.6
    portals['e33'].update(atGoal=501,atGoalNote='走进通城隧道就能看到城前通道赐福。触碰后再去挑战恶兆。')
    portals['e49'].update(atGoal=1857,atGoalNote='停在树根通往的第一层外墙平台。石剑钥匙就在这层，约两米内。不要先爬梯到塔中段。')
def attach(add,portals):
    library=root/'engine/WitcherGuide/app/data/guides'
    get=lambda k:json.loads((library/(k+'.json')).read_bytes())
    doors=get('dungeon-entrances')
    lift=next(t for t in get('lift-links')['links']if t['id']=='lift:14001510')
    def leg(r,p,caption,body,door=None,step=None,kind='arrival'):
        i=r['i'];d=r['route'];v=d['points']
        assert r['state']=='ready' and d['map']==N[i]['block'] and r['goal']==N[i]['id']
        assert r['start'].startswith('inside.')and math.dist(v[0],p)<.03 and math.dist(N[i]['xyz'],v[-1])<.04
        if door:assert i in portals[door]['continues']
        if step is not None:assert step<i and math.dist(N[step]['xyz'],p)<.01
        add(i,d,caption,body,step,door,kind)
    for i,r in records('inner-caves').items():
        door,p,cap,body=caves[i];k=portals[door]
        if i==3714:assert 'z -252..-246' in doors[62]['evidence'] and -252<=p[2]<=-246
        else:
            # The base map conversion only establishes horizontal alignment.
            # Compare with that mouth and use the independent interior height.
            from paths import book
            f=book['frames'][k['dest']]
            _,v=globe(dict(block=k['map'],xyz=k['xyz']))
            assert math.hypot(v[0]-f[1]-p[0],v[2]-f[2]-p[2])<(8.4 if i==1596 else .75)
        actions=r['route']['actions']
        if i in (2517,3785):assert sum(t=='lift_a'for a,b,t in actions)==3
        leg(r,p,cap,body,door)
    # Locating the entrance from *outside* never marks an interior grace.
    # These starts identify visible surfaces. They are not asserted spawn points.
    arrival=records('walk-in')
    leg(arrival[4075],[257,83.565,100],'法姆·亚兹拉 · 长石桥南端',
        '从火焰大锅转场后，先找长石桥平坦的桥面。沿桥中间朝西北走到尽头，找雕像墙前的圆形地纹。不要追着下层的光点提前跳下去。','farum')
    leg(arrival[2338],[-100,-104.286,-300],'腐败瀑布石棺之后 · 战场南侧洞厅',
        '从大回廊乘石棺抵达后，先找南侧洞厅和前方的雾门。路线从洞厅中间开始，后半段进入战场。先在雾门外调整装备，开战后停止跟线。','e80')
    familiar=records('familiar')
    leg(familiar[0],N[1]['xyz'],'候王礼拜堂 · 正门内侧',
        '这是从门边回看尸体的位置。如果还在出生点，直接找房内发光的尸体。先拿老指，再回来推门。',kind='spot')
    leg(familiar[2797],N[2802]['xyz'],'火山官邸 · 塔妮丝的座椅前',
        '从大厅里塔妮丝的座椅旁走向楼梯边的赐福，不需要先加入官邸。已经在大厅入口就直接找赐福的金光。',kind='spot')
    leg(familiar[4220],N[4222]['xyz'],'最终战后 · 濒毁玛莉卡石像前',
        '打倒艾尔登之兽后才会出现。若在石像旁，先退回到空地上的赐福，准备好再选结局。不要触碰石像或蓝色召唤印记。',kind='spot')
    # The grace marker is at the centre of a solid table. Stop at the rim.
    hearth=records('fireplace')[810];raw=hearth['route']
    assert hearth['state']=='ready' and hearth['goal']==N[810]['id'] and N[810]['test']==['f',71190]
    assert raw['actions']==[[12,13,'step_jump']] and math.dist(raw['points'][0],N[641]['xyz'])<.005
    assert 4.29<math.dist(raw['points'][12],N[810]['xyz'])<4.31
    add(810,dict(map=raw['map'],points=raw['points'][:13],actions=[]),'圆桌厅堂 · 壁炉前',
        '先接受梅琳娜的邀请，解锁后可从大地图左下方传送。本段只从壁炉前走到圆桌边。靠近桌沿按提示互动，图标在桌心，不需要跳到桌上。',None,None,'table')
    school=records('inner-lifts')
    for i in (1129,15943):
        desc='从学院正门乘升降梯上来，走过入口桥。'
        desc+='先从喷泉旁找石阶和魔力油脂，再回正阶去杜鹃教堂。' if i==1129 else '这处采集点在进教堂前的低处，要和上层的教堂分开找。'
        leg(school[i],lift['fromPosition'],'魔法学院 · 正门主升降梯上方',desc,'academy')
    leg(records('lone')[4069],doors[66]['interiorPosition'],'孤立神授塔 · 传送门落点',
        '从神授桥使用传送门抵达。走进塔内乘长升降梯，等到顶再沿石阶走到赐福。先确认已取得玛莲妮亚的大卢恩。','e66')
    assert '11052680 (-377.08,21.34,-266.23)' in doors[68]['evidence']
    leg(records('ash-bridge')[4207],[-377.08,21.34,-266.23],'灰烬王城 · 归还塔宝箱落点',
        '王城变成灰城后，使用归还塔上的陷阱宝箱传送到神授桥。从落点沿高处平台找赐福，小心桥上的巨人。','e68')
    local=records('finishes')
    leg(local[3414],doors[99]['interiorPosition'],'树根旁断崖 · 下水道隐藏通道的落点',
        '从癫火封印外的隐藏通道抵达深根上层，落稳后就在旁边的断崖触碰赐福。不能从底部的棺材落点照着这段走。','e99')
    for i,j,cap,note in (
        (2061,2060,'深根底层 · 屋顶的亚缇莉亚叶旁','先在屋顶下马，看清东北侧下面的平台。贴近边缘停住，确认落脚处后再分层下去。别朝尸体直接冲跳。'),
        (2104,2103,'古遗迹断崖 · 矿道尽头的锻造石旁','回到升降梯下层。升起途中留意南侧开口，等平台接近夹层高度再跳出找锻造石。错过就再坐一次，别从高处跳回井里。'),
        (5146,5144,'指头产房 · 梅蒂尔所在的浅水区','仅限打倒指头之母后。从战场浅水区往中央走，触碰刚出现的赐福。')):
        leg(local[i],N[j]['xyz'],cap,note,step=j,kind='spot')
    king=records('doors-scion')[3140]
    assert king['conditions']==[str(N[3138]['test'][1])] and N[3140]['passage']==[3138]
    leg(king,N[3139]['xyz'],'候王礼拜堂 · 风暴鹰古王旁',
        '从四钟楼传送回来，确认庭院里的接肢贵族后裔已被击败。上楼拿到风暴鹰古王后，从二楼入口进礼拜堂，打开高处的宝箱。',step=3139,kind='mechanism')
