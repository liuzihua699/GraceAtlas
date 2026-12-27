"""Stationary interaction points from pickup-approaches, separate from rewards.
Only accept unambiguous positions for a single marker in the same world, with
a reviewed action. A ground position is never evidence that the action succeeded.
"""
import math,collections

GROUPS=[
 ('大空洞战场',[2252],'沿安瑟尔河下游走进大空洞。这里是龙人士兵战场内部，向王座靠近会开战。战斗中请先看敌人的动作。'),
 ('雾门内侧',[3805],'这是耶罗·亚尼斯坑道尽头的头目房内侧。先在门外准备好，穿雾后停止跟线，击败黑暗繁星才会得到奖励。'),
 ('平台北侧',[5217],'先拉杆降下炮台。留在北侧地面，打倒平台上的大炮，然后再确认铃兰掉落。'),
 ('树下射击',[1094,5331],'在树下抬头，用弓、投掷物或远程法术打落目标。'),
 ('桥下射击',[905],'停在拱桥下方，下马抬头，瞄准桥底的圣甲虫。'),
 ('崖顶向下看',[1095,2373],'在崖顶收步，转向崖壁下方。先用远程攻击，别沿图标跳崖。'),
 ('崖下向上看',[2374],'留在崖下，面向东北抬头，用弓或远程法术打中幽灵乌龟。'),
 ('灵马泉起跳',[2375],'骑灵马站在气流上起跳，穿过空中的幽灵乌龟。无需从崖边冲刺。'),
 ('崖下射壶',[5183],'站在草地向崖壁抬头，锁定悬挂的壶，用弓弩或投掷物击碎。'),
 ('瞄准空中',[3628,3629,3630],'抬头寻找空中的发光物，保持距离射中它，落地后再靠近拾取。'),
 ('瞄准上方',[4818,3018,5332],'留在下方，沿高处找发光的圣甲虫，用弓或法术攻击。'),
 ('洞顶目标',[5032,687],'在洞内抬头，先从地面引出或击落目标，再检查掉落。'),
 ('引出指头怪',[1267,1273,1322,1323,1324,3282,3647,3650,3651,3652,3656,3661,3668],'靠近触发敌人落地，也可以先从远处打下来。击败后检查掉落。'),
 ('引敌破像',[301,1666,1667,2695,3079,3600,3601,3765,3766,3812,3813,3002],'先保留附近的大型敌人。引它攻击发光石像，躲开后回到碎片处拾取。'),
 ('夜间巡逻',[1649,1801,2447],'先在赐福消磨时间至夜晚，到路面等黑夜骑兵巡逻到附近。'),
 ('寻找圣甲虫',[1512,2400,3468,3633,3729,3834,3835,4759,5298],'到附近先找发光的圣甲虫，绕到前面拦截或远程击杀。'),
 ('敌人出没处',[1785,5424,2271,2274,2787],'到达附近后观察敌人位置，击败目标后再确认奖励。'),
 ('吊钟下互动',[5107,5136],'站在吊钟正下方，用游戏的交互键吹响。若没有提示，先核对尤弥尔的任务道具。'),
 ('原地等候',[5108,5137],'吹过吊钟后留在原地等约十秒，以收到护符为准。'),
 ('雕像前做动作',[5120],'面朝雕像站好，在游戏的肢体动作里使用「母亲啊」。'),
 ('红花前归还',[4065,5566],'走到花瓣旁边，按游戏提示归还纯净金针。'),
]
def apply(data,raw,world,locate):
    n=data['nodes']
    source=collections.defaultdict(list)
    for r in raw['records']:source[r['stepId']].append(r)
    checked=0
    for name,indices,body in GROUPS:
        for i in indices:
            node=n[i];key=node['id']
            (r,)=source[key]
            assert len(world[key])==1 and not any(node.get(k)for k in ('stand','departure','fog')),i
            assert node.get('passage',[])==([5216]if i==5217 else []),i
            assert not r.get('whenFlag') and r['map']==node['block'],i
            # A tile on the other side of an outdoor seam may own the stance.
            # Its position belongs to targetMap, never blindly reuse the actor tile.
            m=r.get('targetMap')or r['map']
            assert m==node['block'] or (m[:3] in ('m60','m61') and m[:3]==node['block'][:3]),i
            xyz=[round(f,4) for f in r['position']]
            p=locate(dict(map=m,position=xyz))
            target=locate(dict(map=node['block'],position=node['xyz']))
            dy=round(node['xyz'][1]-xyz[1],2)
            distance=math.hypot(dy,math.dist(p[1:],target[1:]))
            assert p[0]==target[0] and .3<distance<(44.3 if i==2374 else 43),(i,distance)
            node['stand']=dict(name=name,body=body,block=m,xyz=xyz,p=p,dy=dy,gap=round(distance,2))
            checked+=1
    print('interaction positions',checked)
