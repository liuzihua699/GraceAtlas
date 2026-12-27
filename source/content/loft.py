"""Separate the loft beam and the moving roof. Never draw a 32 m walking line."""
import math
from paths import base,N
from pack_examples import read_rows
import ledge

def recorded():
    trial=next(r for r in read_rows(base/'stances/stand-boundaries.results') if r['i']==5091)
    assert trial['goal']==N[5091]['id'] and trial['j']==5086 and trial['state']=='ready'
    line=trial['route'];v=line['points']
    assert line['map']==N[5091]['block']=='m21_01_00_00'
    assert len(v)==500 and v[492]==[230.7,377.9,322.1]
    assert [496,497,'walk_gap']in line['actions'] and ledge.movement(line['map'],v[496],v[497],'walk_gap')=='lift_roof'
    assert math.dist(v[498],N[5091]['xyz'])<.02 and [497,498,'jump'] in line['actions']
    return line
def entry():
    line=recorded()
    v=line['points'];m=line['map']
    return dict(id='loft-beam',map=m,dest=m,only=[5091],topLift=True,handoff=True,fromGrace=5086,
        xyz=v[492],arrival=v[497],landingBox=dict(min=[233.05,380.55,318.9],max=[239.25,384,327.5]),
        name='保藏库阁楼 · 双梯旁的横梁',kind='乘升降梯顶面',
        body='先清掉火焰骑士。在横梁上看着两部梯子，先让左梯下去。踩右梯的按钮就退回横梁，等左梯升上来时跳到它的顶面。等梯子停稳再跳到靠墙的平台。千万别往井底跳。')
def attach(add,portals):
    line=recorded();v=line['points'];k=portals['loft-beam']
    assert k==entry()
    tail=dict(map=k['map'],points=v[497:499],actions=[[0,1,'jump']])
    add(5091,tail,'保藏库阁楼 · 已升到顶的左梯顶面',
        '从升降梯的顶面跳到墙边的平台。站稳后往内侧凹室走，在尸体上拿“火焰骑士”希德的骨灰。',None,k['id'],'loft')
