"""Specific starts after an interaction, floor transition, or irreversible drop."""
import math
from paths import N,base,globe
from pack_examples import read_rows,gap
def dragon(add,portals):
    k=portals['exit-75']
    world,origin=globe(dict(block=k['dest'],xyz=k['outside']))
    ready=set()
    assert k['needs']==[4279,4280] and k['conditions']==['43010800','43018540']
    for r in read_rows(base/'foyer/stages-field-dragon.results'):
        i=r['i'];d=r['route']
        assert i in k['only'] and r['state']=='ready' and r['goal']==N[i]['id'] and r['start']=='inside.dragon-pit'
        assert d['map']==world and math.dist(d['points'][0],origin)<.035 and math.dist(d['points'][-1],globe(N[i])[1])<.025
        note='先过龙洞，开门到终点赐福。出了洞口往东下坡，前方浅水里是飞龙。'
        if i>=4639:note+='沿谷底往南走，朝远处巨龙尸骸靠近。'+('在祭坛前检查制作笔记。'if i==4639 else '到祭坛前先点亮赐福。')
        else:note+='到浅水边先看清飞龙位置，战斗中不要跟线。'
        add(i,d,'龙洞终点 · 洞外山道',note,None,k['id'],'valley')
        ready.add(i)
    assert ready==set(k['only'])

def basements(add,portals):
    ready=set()
    for r in read_rows(base/'foyer/stages-doors-inside.results'):
        i=r['i'];j=N[i]['passage'][-1];d=r['route']
        assert i in (247,2652,1538) and r['goal']==N[i]['id'] and r['start']=='inside.side-'+str(j)
        assert r['conditions']==[str(N[s]['test'][1])for s in N[i]['passage']]
        assert gap(r['state'],d,i,j,named=True)=='ready'
        assert math.dist(d['points'][0],globe(N[j])[1])<.025 and math.dist(d['points'][-1],globe(N[i])[1])<.015
        note={247:'解除小恶魔封印后下楼，推开宝箱房门。这一段只从开门位置到绿龟护符。',
              1538:'先击败两名发狂南瓜头士兵，再推开地下室内侧的石门。进去开宝箱拿颜面盾。',
              2652:'先由遗迹地面走下楼梯，在宝箱房门前互动。开门后进屋拿珍珠龙徽护符＋１。'}[i]
        add(i,d,N[j]['name'].split('｜')[-1]+'门前',note,None,None,'cellar')
        ready.add(i)
    assert ready=={247,1538,2652}
    r=next(t for t in read_rows(base/'shared-stream.results')if t['i']==4191 and t['j']==4187)
    d=r['route'];v=d['points'];k=portals['e67'];m=k['dest']
    assert r['goal']==N[4191]['id'] and d['map']==k['map']
    assert [v[n] for n in (232,236,239)]==k['shaft']
    assert all((b-1,b,t) in map(tuple,d['actions'])for b,t in ((232,'ledge_check'),(236,'drop_move'),(239,'drop_move')))
    # The surface and the sewer share this exact local frame. Never draw a
    # line into the shaft. Start only from the first recorded platform below.
    import shared_frames
    assert shared_frames.common(m,k['map']) and math.dist(v[-1],N[4191]['xyz'])<.02
    tail=dict(map=m,points=v[232:],actions=[[x-232,y-232,t]for x,y,t in d['actions']if x>=232])
    add(4191,tail,'灰烬王城 · 井口下第一层木架','先在井口下方的木架上站稳。贴井壁找下一圈积灰的台沿，停下确认横梁位置，再从台沿内侧落到横梁。拿到护符后可以传送离开。',None,'e67','shaft')

def attach(stages,add,portals):
    def local(i,d,name,note,step=None,entry=None,kind='spot'):
        if step is not None:
            assert step<i and N[step]['block']==d['map'] and math.dist(d['points'][0],N[step]['xyz'])<.011
        if entry:
            k=portals[entry]
            assert not k.get('only') or i in k['only']
            assert k['dest']==d['map']
            if k.get('arrival'):assert math.dist(d['points'][0],k['arrival'])<.01
        add(i,d,name,note,step,entry,kind)
    gates={
        989:('学院结晶洞窟 · 升降机上层','打倒双结晶人后从战场后方乘升降机上来。从平台找到木梯，登塔开宝箱。不要从讨论室前往。',None,'crystal-roof'),
        3139:('候王断崖 · 接肢贵族后裔战场','击败接肢贵族后裔再向礼拜堂走。进正门前右转，由小门上楼到屋顶。',3138,None),
        2339:('大回廊深处 · 艾丝缇战场','击败艾丝缇后在战场里找赐福，先触碰再往深处走。',2338,None),
        1168:('讨论室前的隐室 · 石剑钥匙旁','先打破幻影墙。从石剑钥匙附近找梯子上去，对准破口分层下落。',1167,None),
        5265:('米德拉府邸 · 书库机关旁','先移动书架。沿上层踏面跨到对面阳台，检查椅子上的尸体。',5264,None),
        4313:('熔岩管锻造遗迹 · 拉杆旁','等大管道停稳后上去。靠近顶部时找侧边暗廊，从那里上祭坛。',4309,None),
    }
    for i,d in stages('doors-loft').items():
        assert N[i]['passage']
        local(i,d,*gates[i],kind='mechanism')
    points={
        662:('宁姆格福神授塔 · 传送后的残桥','先在神授桥尽头传送，保留葛瑞克的大卢恩。等升降台停稳后再上去。',None,'warp-divine'),
        1369:('希芙拉河入口井 · 升降台底部','从雾林的井房乘平台下去，走出升降机后先点亮井底赐福。',None,'l12071525'),
        4:('漂流墓地 · 坐着灵魂的洞口','只在准备进入求学洞窟时下去。朝近处较高的岩台走，分段下落，不要跳过头。',None,None),
        3138:('候王断崖 · 吊桥附近','从四钟楼传送回来，向吊桥靠近。起点在桥边，远离另一侧会塌陷的崖缘。',None,None),
        15936:('候王断崖 · 接肢贵族后裔战场','只找通往吊桥这一侧的蜕生蝶，不要向出生点另一侧的崖边走。',3138,None),
        1546:('盖尔坑道 · 盖利德侧入口内','走盖利德一侧的正门。这段从入口内开始，贴岩壁找木台和下一处落脚点。',None,'e56')
    }
    for i,d in stages('footholds').items():
        if i in (20160,20161):
            local(i,d,'穿刺地下墓地 · 头目房','先通过陷阱层，开门并清空头目房。房内附近的根脂可顺手采集。',349)
        else:local(i,d,*points[i])
    for i,d in stages('lower-jars').items():
        assert 7447<=i<=7461
        local(i,d,'贝露拉特监牢 · 大维壶师的制作笔记【11】旁',
              '以制作笔记所在的位置为起点，在这一层找结冻蛆虫。附近有多个采集点，已拾取的材料可以手动略过。',4345)
