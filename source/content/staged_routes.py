"""Directional routes which start above an irreversible height change.
These entrances are never advertised as sites of grace. Preserve the two
sides of the Nokron window instead of making a 15 m walk segment."""
from pathlib import Path
import json,math
from paths import N,G,root,base,db,globe,load
from pack_examples import read_rows,compress,gap
import ledge

def stages(name):
    p=base/'foyer'/('stages-'+name)
    cases={t[0]:t for t in (json.loads(s) for s in p.with_suffix('.trials').read_text().splitlines())}
    found={}
    for r in read_rows(p.with_suffix('.results')):
        if r['state']!='ready':continue
        i=r['i']
        _,j,src,end,xy=cases[i]
        assert j==i==r['j'] and r['start']==src and r['goal']==N[i]['id']==end
        flags=xy.get('conditions',[])
        assert flags==r.get('conditions',[])
        if flags:
            assert name.startswith('doors-') and flags==[str(N[t]['test'][1]) for t in N[i]['passage']]
        a=r['route'];v=a['points']
        assert not a.get('partial') and a['map']==xy['map']==N[i]['block']
        assert math.dist(xy['position'],v[0])<.01 and math.dist(v[-1],N[i]['xyz'])<1.92
        assert abs(v[-1][1]-N[i]['xyz'][1])<1.56
        found[i]=a
    return found

def combine(a,b):
    # Exact end/start only. Never create a bridge between disconnected lines.
    assert a['map']==b['map'] and not a.get('partial') and not b.get('partial')
    assert math.dist(a['points'][-1],b['points'][0])<.005
    offset=len(a['points'])-1
    return dict(map=a['map'],points=a['points']+b['points'][1:],partial=False,
                actions=a['actions']+[[x+offset,y+offset,t]for x,y,t in b['actions']])

def routed():
    links={r['id']:r for r in json.loads((root/'engine/WitcherGuide/app/data/guides/traversal-links.json').read_bytes())['links'] if r['status']=='released'}
    expected={};common=[]
    def add(i,d,caption,note,step,door,kind):
        m=d['map'];points=d['points']
        origin=points[0]
        fake=len(N)
        N.append(dict(block=m,xyz=origin))
        try:assert gap('ready',d,i,fake,True)=='ready',(i,gap('ready',d,i,fake,True))
        finally:N.pop()
        actions=ledge.tag(m,points,d['actions'])
        assert all(kind!='ledge_check' for x,y,kind in actions)
        text,events,_,join=compress(points,actions,.11,d.get('branch'))
        expected[i]=[N[i]['id'],m,origin,text,caption,step,note,door,N[step]['id'] if step!=None else None,events,kind]
        if join is not None:
            assert kind=='rim' and all(b<=join for a,b,t in events)
            expected[i].extend([0,join])
        if kind=='table':
            assert i==810 and not events
            expected[i].append(round(math.dist(points[-1],globe(N[i])[1]),2))
    roof=stages('nokron')
    relay=stages('upper')
    roof[20126]=combine(roof[1889],relay[20126])
    first=links['m12_07_00_00:n12_07_00_00_001000.hkx:3436']
    cut=links['nokron-window-interior-drop']
    assert len(roof)==20 and first['map']==cut['map']=='m12_07_00_00'
    for i,d in sorted(roof.items()):
        assert math.dist(d['points'][0],first['from'])<.01
        if i in (1896,1897,1898,1899):
            # Split at the real discontinuity. Describe the required descent
            # and show the player precisely where the lower route resumes.
            p=d['points']
            (a,b,t),=[e for e in d['actions'] if e[2]=='ledge_check']
            assert t=='ledge_check' and b==a+1
            assert math.dist(p[a],cut['from'])<.01 and math.dist(p[b],cut['to'])<.01
            assert math.dist(p[a],N[1895]['xyz'])<.6
            tail=dict(points=p[b:],actions=[[x-b,y-b,t]for x,y,t in d['actions'] if x>=b],map=d['map'])
            add(i,tail,'破窗房间 · 下层落脚处',
                '先按上层路线走到唤勾指药旁。断口上下相差约 15 米，请停下观察房间内的落脚处，避开中间瓦砾。这条线从下层开始，已经落稳再跟随。',1895,'crater','window')
        else:
            add(i,d,'诺克隆恩 · 破楼入口',
                '先打倒碎星，从海德要塞西方进入陨石坑，沿北侧洞口到达破楼。起点在第一处断口上方。沿屋顶下行，逐次确认落脚处。',None,'crater','roofs')
    foot=stages('siofra')
    prior=next(x['route'] for x in read_rows(base/'base-rooms.results') if x['i']==1382 and x['j']==1369 and x['state']=='ready')
    for i in [1383,1384]:
        r=foot[i]
        assert math.dist(r['points'][0],N[1382]['xyz'])<.005
        steps=[]
        for name in ['platform-to-ledge','ledge-to-statue']:
            link=links['fieldwalk.siofra.121807.'+name]
            assert link['fieldVerified'] and link['map']==r['map'] and not link['bidirectional']
            p=link['points'];idx=next(j for j,a in enumerate(r['points']) if math.dist(a,p[0])<.012)
            assert all(math.dist(a,r['points'][idx+j])<.012 for j,a in enumerate(p))
            steps.append([idx,idx+len(p)-1,'drop_move'])
        assert r['actions']==[[j,j+1,kind] for a,b,kind in steps for j in range(a,b)]
        # One physical drop per group, including its recorded airborne samples.
        r={**r,'actions':steps}
        add(i,r,'希芙拉河井底 · 飞刀平台',
            '向东南走到平台内侧边缘，看准中间石台再下去。落稳后转向西南，再下到断裂雕像顶部。请分两次下落。',1382,'siofra-daggers','statue')
        full=combine(prior,r)
        assert gap('ready',full,i,1369)=='ready'
        common.append(dict(i=i,j=1369,state='ready',start=N[1369]['id'],goal=N[i]['id'],via=N[1382]['id'],route=full))
    import balconies
    balconies.extract(add)
    import outer_steps
    outer_steps.build(add)
    if (base/'foyer/stages-impaler.results').exists():
        k=next(r for r in load('entrances')['rows']if r['id']=='impaler-floor')
        for i,d in stages('impaler').items():
            assert i in k['only'] and math.dist(d['points'][0],k['arrival'])<.01
            add(i,d,'升降地板下方的积水通道',
              '只在地板抬起、已落到积水层后开始这段。沿积水通道查找物品，走到最深处爬梯到拉杆室。回到上层后再开头目门。',
              None,k['id'],'impaler')
    portals={k['id']:k for k in load('entrances')['rows']}
    plaza={**stages('plaza'),**stages('doors-plaza')}
    assert set(plaza)=={5504,5505,5506}
    for i,d in plaza.items():
        assert math.dist(d['points'][0],portals['e97']['arrival'])<.01
        add(i,d,'塔之镇 · 窗台下方的雕像房间',
            '先从双柱之间的窗台进屋，再经过雕像下到广场。'+
            ('在广场边检查幽影树碎片。' if i==5504 else '在广场边的房间搭升降梯下去，过窄台进入圆厅。走过阳台，沿暗楼梯找第二座升降梯，最后核对雕花双开门。'),
            None,'e97','plaza')
    for i,d in stages('doors-well').items():
        assert math.dist(d['points'][0],N[4492]['xyz'])<.01 and i in (4493,4494,4495,4496,4498)
        add(i,d,'井下毒池 · 中毒苔药旁',
            '拿到井底钥匙并打开井底的门后，再从毒池里的苔药拾取处出发。先备解毒道具，尽量在露出水面的地方停留。',4492,None,'well')
    for i,d in stages('bridge').items():
        assert math.dist(d['points'][0],N[4075]['xyz'])<.01 and 4076<=i<=4079
        add(i,d,'法姆·亚兹拉 · 长石桥的锻造石旁',
            '从巨人火焰大锅转场后，沿石桥找到锻造石。先找右侧缺口下方的碎石，分层下到八角台，再沿栏杆进火把大厅。这里与四钟楼抵达的孤岛不通。',4075,'farum','bridge')
    for i,d in stages('altars').items():
        if i in (3132,3133):continue # The broken bridge has a separate stop.
        k=portals['warp-pillar']
        assert i in k['only'] and math.dist(d['points'][0],k['arrival'])<.01
        add(i,d,'希芙拉河 · 倒塌石柱传送后的高地',
            '先从低处沿倒塌石柱走到顶端，使用传送门。确认已到高地再出发，注意瀑布和岩壁的高度。',None,k['id'],'pillar')
    import night_sky
    night_sky.extract(add,stages)
    import walked_routes
    walked_routes.extract(add,links)
    walked_routes.lower_chamber(stages('doors-deep-room'),combine)
    import towers
    towers.extract(add)
    import footholds
    footholds.attach(stages,add,portals)
    footholds.basements(add,portals)
    footholds.dragon(add,portals)
    import loft
    loft.attach(add,portals)
    import local_walks
    local_walks.attach(add)
    import first_visit
    first_visit.attach(add,portals)
    return expected,common

def generate():
    rows,full=routed()
    (base/'joined-statue.results').write_text(''.join(json.dumps(r,separators=(',',':'))+'\n'for r in full),'utf8')
    current=load('landmarks')
    current.update({str(k):v for k,v in rows.items()})
    (db/'landmarks.json').write_text(json.dumps(current,ensure_ascii=False,separators=(',',':')),'utf8')
    print('stages',len(rows),'from named locations,',len(full),'continuous from the bottom of Siofra well')
if __name__=='__main__':generate()
