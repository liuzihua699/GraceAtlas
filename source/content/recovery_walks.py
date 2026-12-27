"""Walkable links from an existing Academy wheel destination to resources.
Use the local surface graph to admit only targets on the same landing.
No save, game, bridge or launcher is needed.
"""
from pathlib import Path
import math,json,sys,hashlib
sys.path.insert(0,str(Path(__file__).resolve().parent))
import footprints as fp
from paths import root,load,globe,N
from field_stops import read_end

def produce():
    source=1152
    assert N[source]['id']=='liurnia.academy.14007300'
    w,start=globe(N[source])
    assert w=='m14_00_00_00'
    ids=set(range(15951,15962))
    original={i:fp.areas[i] for i in ids}
    stops={s['pin']:s for s in load('entrances')['stops'] if s['pin'] in ids}
    assert set(stops)=={15953,15955,15959}
    paths=load('paths')['rows'];short=load('vicinity')
    rows={}
    try:
        for i,s in stops.items():
            assert s['map']==w and s['objective']==N[i]['id']
            fp.areas[i]=w,s['xyz']
        for r in fp.walks(w,{w},ids,{source}):
            i=r['i'];n=N[i];p=r['route']['points']
            goal=fp.areas[i][1]
            record=(short if i in stops else paths)[str(i)]
            assert record[0]==1149 and record[1]==w and not n.get('passage')
            assert any(t=='wheel' for a,b,t in record[3])
            assert math.dist(read_end(record[2]),goal)<1.92
            assert r['j']==source and r['state']=='ready' and r['navmesh']
            assert not r['route']['actions'] and not r['route']['partial']
            assert 2<=len(p)<=125 and all(math.dist(a,b)<=6.012 and abs(a[1]-b[1])<.556 for a,b in zip(p,p[1:]))
            assert math.dist(p[0],start)<.03 and math.dist(p[-1],goal)<.51
            assert all(-47<q[1]<-43 for q in p)
            rows[i]=dict(goal='atlas.entry.'+stops[i]['id']if i in stops else n['id'],
                         map=w,point=goal,origin=N[source]['id'],walk=p)
    finally:
        fp.areas.update(original)
    assert set(rows)==ids
    raw=(json.dumps(rows,sort_keys=True,ensure_ascii=False,separators=(',',':'),allow_nan=False)+'\n').encode()
    print(len(rows),'waterwheel landings,',sum(len(r['walk'])for r in rows.values()),'points, SHA256',hashlib.sha256(raw).hexdigest())
    (root/'data/recovery-walks.json').write_bytes(raw)
if __name__=='__main__':produce()
