"""First-visit notes and optional local enemy reference. No event synthesis."""
from pathlib import Path
import re,math
from grace_order import after
def apply(nodes,G,db,pinyin):
    ids={n['id']:i for i,n in enumerate(nodes)}
    def rename(i,title):
        nodes[i]['name']=title
        nodes[i]['py']=pinyin(title.split('｜')[-1])
    def point(i,origin):
        a,f,j,p=next(k for k in G if k[2]==origin)
        assert nodes[i]['p'][0]==p[0]
        # References with no independently validated route length are not
        # eligible for automatic replacement of a nearer discovered grace.
        nodes[i]['grace']=[f,a,None]
    incoming=set()
    for line in (Path(__file__).parent/'first_visit.tsv').read_text('utf8').splitlines():
        if not line or line.startswith('#'): continue
        cell,flag,title,note=line.split('\t');i=int(cell)
        n=nodes[i]
        assert n['test']==(['any',int(flag),1041520800] if i==2587 else ['f',int(flag)]), (i,n['test'])
        assert ('赐福附近的头目位置'in n['body'] or i==5124) and i not in incoming
        if title!='-':rename(i,title)
        n['body']=note;incoming.add(i)
    assert len(incoming)==36
    for i,j in [(1651,1582),(1832,1820),(2951,2537),(3350,3333),(4788,4783),(4789,4783)]:
        point(i,j)
    nodes[1722]['body']='解除瑟利亚镇内封印后，到椅子庙外的战斗场地。诺克斯剑士与诺克斯僧侣会一起出现，优先处理其中一人。战后检查诺克斯流体剑，再触碰场内的赐福。'
    nodes[1170]['body']='从校舍内的教室沿楼梯穿过法师看守的大厅。避开远程法术，到上层进入讨论室迎战红狼。战后确认记忆石并点亮讨论室赐福。'
    nodes[1213]['body']='从讨论室走进庭院，在右侧搭上断桥。看清滚石的间隔，沿桥上行，穿过骑士所在的庭院。乘升降机上楼，推开大书库门。站到门口还需要交互。'
    nodes[1214]['body']='从讨论室出发，经过右侧滚石桥和升降机，打开大书库门。第一阶段找带金光、正在吟唱的学生，破盾后攻击落地的女王。第二阶段由过场切换，留出躲开魔法的空间。战后不用继续攻击她。'
    rename(4517,'塔之镇贝瑞特｜推开神兽舞台前的双扇门')
    rename(4518,'神兽舞台前｜召唤“红狮子”弗蕾亚参战')
    nodes[4518]['body']='想让弗蕾亚参战，在舞台前方赐福和头目门之间查看地上的召唤记号。此项可选。单人通关不代表已召唤过她。'
    nodes[2940]['body']='把女武神义手交给米莉森后，从风车村赐福沿主坡上行。想与她并肩作战，可查看半山石阶的金色召唤记号。击败神皮使徒，核对神皮剥制剑和横扫黑焰。'
    assert all('赐福附近的头目位置'not in n['body']and'击败区域头目'not in n['name'] for n in nodes)
    totals=0
    for entry in db('boss-details')['entries']:
        i=ids[entry['stepId']]
        # Some entries in the source describe NPC return visits instead.
        if i in (3584,3939,4181):continue
        n=nodes[i]
        tactics=[]
        for sentence in entry['strategy']:
            if '暂未核定' in sentence or '先观察完整连招' in sentence or sentence in n['body']:continue
            if '高光柱' in sentence or '金星' in sentence or '实线' in sentence:continue
            tactics.extend(s.strip() for s in re.split('[；;]',sentence) if len(s.strip())>2)
        note={'tips':tactics[:3]}
        if entry['variants']:
            v,=entry['variants']
            assert v['map']==n['block']or i in (1473,1959)
            assert [a['name']for a in v['damage']]==['普通','斩击','打击','突刺','魔力','火','雷','圣']
            assert [a['name']for a in v['statuses']]==['中毒','猩红腐败','出血','冻伤','睡眠','发狂']
            note['defence']=[int(a['negation'])for a in v['damage']]
            assert all(math.isfinite(x)and -100<=x<=100 for x in note['defence'])
            note['status']=[int(a['baseThreshold'])if a['state']=='可积累'else None for a in v['statuses']]
            assert all(a['state']in ('可积累','免疫')for a in v['statuses'])
            totals+=1
        if note['tips']or'defence'in note:n['battle']=note
    assert totals==58
    for i,tips in {
       1170:['红狼召出的辉剑会延迟飞来。盯住剑起飞的时机，同时观察红狼的位置。','等它扑落后再出手，留体力应对下一次突进。'],
       1214:['先打断三名带金光学生的吟唱。女王落下后再集中攻击，看到她重新聚起金光就撤开。','过场结束先横向避开长距离魔法。召唤物出现时保持移动，等有空隙再接近女王。'],
       4519:['视角贴墙时先拉回场地中央。注意舞狮转身、雷击和地面余波，等地面平静再追击。'],
       4572:['双剑连招常有延迟，等收招再反击。双月升空后留意两次月亮落地和本人的最后一次冲击。'],
       3569:['先留意两名失乡骑士的位置，逐个处理。尼奥抬腿时注意雷击落点，别在冰风里连续进攻。'],
       3350:['先处理跟在旁边的狗，给自己留退路。出血量表接近上限时，先拉开距离。'],
       4411:['头目张臂蓄力时做好躲避抓取的准备。被抓住还会让对方恢复生命。'],
    }.items():
        nodes[i].setdefault('battle',{})['tips']=tips
    for j,i in after.items():
        nodes[i].setdefault('battle',{})['later']=j
    nodes[2951]['battle']={'later':2941}
    for i,ids in {4519:[4518],3455:[3454],2951:[2940]}.items():
        nodes[i].setdefault('battle',{})['optional']=ids
    changed=set()
    for line in (Path(__file__).parent/'caelid_boss.tsv').read_text('utf8').splitlines():
        if not line or line.startswith('#'):continue
        cell,flag,who,body,hint=line.split('\t')
        i=int(cell);n=nodes[i]
        assert n['id']=='boss.'+flag and n['test']==['f',int(flag)] and '击败头目（' in n['name']
        n['alias']=(n.get('alias','')+' '+n['name']).strip()
        rename(i,n['name'].split('｜')[0]+'｜击败'+who)
        n['body']=body
        n.setdefault('battle',{})['tips']=[hint]
        changed.add(i)
    assert len(changed)==10 and not any('击败头目（' in n['name'] for n in nodes)
    assert nodes[1915]['id']=='nokron.follow.12020850'
    nodes[1915]['body']='仿身泪滴会复制你进场时的装备。想降低难度，可在雾门前先卸下武器，等它变成人形，再把自己的武器装回来。击败后沿桥继续前进。'
    nodes[1915]['battle']['tips']=['先看清它有没有完成变身。重新装备时留出安全距离，暂停攻击也要留意对手的位置。']
    nodes[4517]['body']='从舞台前方赐福走到双扇门前，按交互键推开。想召唤弗蕾亚就先查看门口的金色记号。准备好再进入舞台。'
    return sum('battle'in n for n in nodes)
