"""Non-contiguous levels sharing a map ID.
Keep the Academy roof, the Four Belfries island and the dragon arena
separate from the ordinary exploration areas. None grants completion.
"""
from paths import N,load,root
from pack_examples import gap
import math,json
folder=root/'engine/WitcherGuide/app/data/guides'
def read(db):return json.loads((folder/(db+'.json')).read_bytes())
def trace(key,goal):
    row,=[r for r in read('traversal-links')['links']if r['id']==key]
    assert row['fieldVerified'] and row['status']=='released' and row['evidenceTier']=='field_walk'
    assert row['map']==N[goal]['block'] and row['goalIds']==[N[goal]['id']]
    pts=row['points']
    assert pts[0]==row['from'] and pts[-1]==row['to'] and len(pts)==len(row['segmentKinds'])+1
    assert math.dist(pts[-1],N[goal]['xyz'])<1.35
    return row,pts

def pearl():
    r,p=trace('agy.fw.farum_belfry_pearldrake.20261125',1074)
    assert len(p)==19 and p[7]==[-429.294,146.857,458.217]
    x=p[9]
    assert math.dist(p[7],p[8])>1.5 and 17.3<p[8][1]-x[1]<17.4
    assert r['segmentKinds'][7:9]==['walk_gap','drop_move']
    def part(a,b):
        pts=p[a:b+1]
        assert max(math.dist(s,t) for s,t in zip(pts,pts[1:]))<8.6
        return dict(map=r['map'],points=pts,actions=[[k-a,k-a+1,t]for k,t in enumerate(r['segmentKinds'])if a<=k<b and t!='walk_gap'])
    upper=part(0,7);lower=part(9,18)
    return dict(id='ledge-pearl',map=r['map'],dest=r['map'],only=[1074],xyz=p[7],
        kind='落差前停步',ledge=True,handoff=True,originXYZ=p[0],
        balcony=upper,origin='濒毁的大地传送后的浮石',arrival=x,
        landingBox=dict(min=[x[0]-4,x[1]-1.7,x[2]-4],max=[x[0]+4,x[1]+1.7,x[2]+4]),
        name='天空城孤岛 · 最后一处大落差前',lowerName='天空城孤岛 · 下层宽石台',
        body='从四钟楼传送到孤岛后先往下看。沿突出的残岩逐层下行，第二次落地就停。下一层高差约 17 米，可能受到严重坠落伤害。先补满血、看清下方宽面，找不到落点就原路返回。别朝尸体直跳。',
        lowerNote='落到宽石台后再按这段走。绕开兽人，沿断裂平台逐段下行，在尽头的尸体上取珍珠龙徽护符。'),lower

def new_entries(rows):
    edge,_=pearl()
    gate=next(r for r in rows if r['id']=='farum-tip')
    waypoint,=[r for r in read('waygate-routes')['gates'] if r['id']=='four-belfries-farum-waygate']
    box=waypoint['destinationBounds']
    assert gate['dest']==box['map']==edge['map'] and waypoint['goalIds']==[N[1074]['id']]
    assert all(a<x<b for a,b,x in zip(box['min'],box['max'],edge['originXYZ']))
    gate.update(onward=edge['id'],island=box,only=[1074],legLabel='已传送 · 前往浮石',legToast='确认已到天空城孤岛，再沿浮石逐层往下。第二次落地请停步。')
    rows.append(edge)
    # Both ends refer to the interaction platforms, not the floating car.
    lift,=[r for r in read('lift-links')['links'] if r['id']=='lift:14001520']
    marker,=[r for r in read('travel-handoffs')['handoffs'] if r.get('id')=='academy-cave.terrace-recovery']
    roof=marker['arrivalRegion']
    assert lift['toMap']==N[981]['block']==N[988]['block']
    assert lift['fromMap']==roof['map']==N[989]['block']
    assert math.dist(lift['toPosition'],N[988]['xyz'])<11
    assert [N[q]['test'][1]for q in (980,984,988)]==[1034450570,31060540,31060800]
    rows.append(dict(id='crystal-roof',map=lift['toMap'],xyz=lift['toPosition'],dest=lift['fromMap'],
        arrival=lift['fromPosition'],island=roof,only=[989],fromGrace=981,kind='洞内升降机',towerLift=True,
        name='学院结晶洞窟 · 双结晶人身后的升降机',
        body='从学院结晶洞窟进门，击败双结晶人后留在战场。穿过后方石门，乘升降机上去，沿楼梯和木梯到塔顶开宝箱。这里不通魔法学院主楼。',
        conditions=['31060540','31060800'],needs=[984,988],
        checks=[[980,'need','带两把石剑钥匙解封','从学院西侧湖面找洞口，石像封印前确认库存。'],
            [984,'need','打开洞窟木门','穿过水晶和法师所在的洞厅。'],
            [988,'need','战胜双结晶人','胜利后不要使用返程光点，继续走后面的升降机。']]))
    # The post-cutscene arena is about 1,200 m above the departure. The
    # interaction marker must never be treated as a second walkable height.
    rest=N[4170]
    assert rest['test']==['f',13000830] and rest['xyz']==[53.68,-186.71,405.86]
    centre=N[4171]['xyz']
    assert centre==N[4172]['xyz'] and math.dist(N[5584]['xyz'],centre)<.01
    assert all(n['xyz'][1]<500 or math.dist(n['xyz'],centre)<8 for n in N if n.get('block')==rest['block'] and n.get('xyz'))
    rows.append(dict(id='storm-rest',map=rest['block'],dest=rest['block'],xyz=rest['xyz'],waypoint=4170,
        kind='躺下转场',ritual=True,only=[4171,4172,5584],name='大桥侧边 · 浮岩尽头的凹槽',
        body='从大桥侧边乘升降机下楼，出小教堂，沿崖下浮岩逐层走到残缺的圆形石台。找到没有尸骨的凹槽，按提示躺下。过场会把你送入龙王竞技场。',
        island=load('book')['stormArena']))
def extract(add):
    k,d=pearl()
    add(1074,d,k['lowerName'],k['lowerNote'],None,k['id'],'ledge')
    r,p=trace('agy.v0233.m12_01.nokstella_somber7_12017940',2264)
    assert set(r['segmentKinds'])=={'walk_gap'} and max(math.dist(s,t)for s,t in zip(p,p[1:]))<2.5
    assert math.dist(p[0],[-55.766,-136.96,96.336])<.01
    add(2264,dict(map=r['map'],points=p,actions=[]),'诺克史黛拉 · 铃珠房间北侧的长阶',
        '从永恒之城赐福走西北侧的楼梯，到灵依摘采工的铃珠所在房间附近。走到北面的台阶前，向北上阶梯，再向西找窗洞。这里在黑夜女巫与剑士的傀儡下方，不要从楼上直跳。',None,None,'nokstella')
