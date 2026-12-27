"""The Four Belfries isolate the mottled necklace from both Siofra floors."""
import math
from paths import N,base
from pack_examples import read_rows,gap
from ledge import tag

key='ledge-night'
def original():
    p=base/'foyer/stages-altars.results'
    rec,=[r for r in read_rows(p) if r['i']==3133]
    assert rec['state']=='ready' and rec['goal']==N[3133]['id']=='native.pickup.12027000'
    d=rec['route']
    assert not d.get('partial') and d['map']==N[3131]['block']==N[3132]['block']==N[3133]['block']
    assert N[3131]['id']=='travel.belfries.night-sky' and math.dist(d['points'][0],N[3131]['xyz'])<.01
    assert d['points'][114:116]==[[1622.516,-737.145,1113.446],[1620.139,-750.564,1114.47]]
    assert [(a,b) for a,b,t in d['actions'] if t=='ledge_check']==[(114,115)]
    return d

def portal():
    d=original()
    pts=d['points'][:110]
    assert math.dist(pts[-1],d['points'][114])>2.6
    assert all(t=='walk_gap' for a,b,t in d['actions'] if a<109<b)
    acts=tag(d['map'],pts,[[a,min(b,109),t]for a,b,t in d['actions'] if a<109])
    balcony=dict(map=d['map'],points=pts,actions=acts)
    N.append(dict(block=d['map'],xyz=pts[-1]))
    try:assert gap('ready',balcony,len(N)-1,3131,True)=='ready'
    finally:N.pop()
    end=d['points'][115]
    return dict(id=key,map=d['map'],dest=d['map'],only=[3132,3133],xyz=pts[-1],
      name='孤立崖台 · 遗迹断桥前',kind='落差前停步',ledge=True,handoff=True,fromStep=3131,
      origin='永恒的夜空传送落点',balcony=balcony,arrival=end,
      body='传送到孤立崖台后，面向北侧残桥，沿石台逐层下降。这段只到断桥上方的石沿。前方还有约 13 米落差，先补满血，看清贴近岩壁的下层落脚处，别往河岸跳。',
      landingBox=dict(min=[end[0]-4,end[1]-1.8,end[2]-4],max=[end[0]+4,end[1]+1.6,end[2]+4]),
      lowerName='孤立崖台 · 残桥上方的下层岩石',
      lowerNote='在断桥上方的下层岩石站稳后，再沿窄石台往西北下到遗迹。')

def install(rows):
    # A label shared by Siofra and Nokron does not prove arrival here.
    box=dict(min=[1539,-763,1071],max=[1631,-687,1165])
    for r in rows:
        if r['id'] in ('night-gate','belfry-night'):
            r.update(island=box)
            if r['id']=='belfry-night':r.update(onward=key,only=[3132,3133])
    rows.append(portal())

def extract(add,stages):
    k=portal()
    d=original()
    # Only use the post-drop half. The .34 trip to the flower also has
    # a coarse walk action spanning the gap, so plan it anew from below.
    lower=dict(map=d['map'],points=d['points'][115:],
        actions=[[a-115,b-115,t] for a,b,t in d['actions'] if a>=115])
    parts={3133:lower}
    if (base/'foyer/stages-archipelago.results').exists():
        parts.update({i:r for i,r in stages('archipelago').items() if i==3132})
    for i,r in parts.items():
        assert math.dist(r['points'][0],k['arrival'])<.01
        note='在桥边的石缝找灵依墓地铃兰，附近有熔炉骑士。' if i==3132 else '斑斓项链在遗迹西侧尽头的尸体上。留心北侧的熔炉骑士。'
        add(i,r,k['lowerName'],k['lowerNote']+note,None,key,'ledge')
