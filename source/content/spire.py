"""One-way ingress to the hidden Belurat plaza, recorded in both coordinate systems."""
from paths import N,base
from pack_examples import gap,read_rows
import math,ledge

def register(entries,by,data):
    source=by['ledge-spire']
    window=by['e97']
    behind=entries[95]
    assert entries[97]['id']=='zy.p18b2.window-prefer' and behind['id']=='zy.p18b2.window-into-belurat'
    assert window['only']==[5504,5505,5506]and behind['exitEnabled']and not behind['entryEnabled']
    assert window['map']==behind['interiorMap']==source['map']and window['dest']==behind['map']
    assert all(N[i]['id']in behind['exitGoalIds'] for i in window['only'])
    p=behind['interiorPosition'];q=behind['exteriorExitPosition']
    assert [round(b-a,2) for a,b in zip(p,q)]==[20,212,525]
    # The transition is NOT a long vertical move. Cut the travel trace at the
    # sill. The statue chamber is a different map and has its own arrival.
    boxes=[d['arrivalRegion'] for val in data.values() if isinstance(val,list)for d in val
           if isinstance(d,dict)and d.get('id','').startswith('grace.zy-p18b2.72014-plaza-')]
    assert len(boxes)==3 and all(r['map']==behind['map']for r in boxes)
    def inside(x):
        return any(all(a<=t<=b for a,t,b in zip(r['min'],x,r['max']))for r in boxes)
    assert inside(q) and all(inside(N[i]['xyz'])for i in window['only'])
    matches=[]
    for f in ['via-main','via-local']:
        r=next(r for r in read_rows(base/'approach'/(f+'.results'))if r['goal']=='atlas.entry.e97')
        d=r['route'];v=d['points']
        assert r['state']=='ready' and not d.get('partial')and d['map']==window['map']
        s=v.index(source['arrival'])
        pts=v[s:];acts=[[a-s,b-s,k]for a,b,k in d['actions'] if a>=s]
        assert math.dist(pts[-1],window['xyz'])<.02
        assert min(math.dist(t,N[5503]['xyz']) for t in pts)<.12
        j=len(N);N.extend([dict(block=d['map'],xyz=source['arrival']),dict(block=d['map'],xyz=window['xyz'])])
        try:assert gap('ready',dict(map=d['map'],points=pts,actions=acts),j+1,j,True)=='ready'
        finally:del N[j:]
        acts=ledge.tag(d['map'],pts,acts)
        assert acts[-1][-1]=='sill' and not any(k=='ledge_check'for _,__,k in acts)
        matches.append(dict(points=pts,actions=acts))
    assert matches[0]==matches[1]
    window.update(name='碎瓦屋顶 · 双柱间的窗台',body='从长阶到八角平台，沿南面栏杆下到斜檐，经拱顶窄道、柱座和圆厅到碎瓦屋顶。对准两根石柱间的窗台，留出助跑距离再跳。站稳后从窗台里侧分段落进雕像房间，等地名切换到塔之镇。',
                  annex=True,arrival=q,rooms=boxes,balcony=matches[0],fromGrace=5495)
    return dict(id='spire-stop',map=window['map'],dest=window['dest'],only=window['only'],
                xyz=source['xyz'],name=source['name'],body=source['body'],kind=source['kind'],
                landingBox=source['landingBox'],fromGrace=5495,sharedStop=source['id'],chainTo=window['id'])
