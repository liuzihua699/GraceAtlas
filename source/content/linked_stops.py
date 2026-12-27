"""Stop on known terrain beside a mechanism or a separated cliff marker.
These are approach-only routes. Never draw a final line to the resource.
"""
import json,math
from paths import base,load,N,G,globe,item
from pack_examples import read_rows,gap,compress
import ledge
out=base/'vicinity/side-approaches.results'

def raw(i,name):
    row,=[r for r in read_rows(base/(name+'.results'))if r['i']==i and r['state']=='ready']
    assert row['goal']==N[i]['id'] and row['start']==N[row['j']]['id']
    assert gap(row['state'],row['route'],i,row['j'])=='ready'
    return row

def check_square(b,p):
    import numpy as np
    x,h,z=p
    x0,z0,x1,z1,y,f=b
    ss=np.flatnonzero((x0<=x+.6)&(x1>=x-.6)&(z0<=z+.6)&(z1>=z-.6)&(np.abs(y-h)<.4)&(f<4))
    return all(np.any((x0[ss]<=x+a)&(x1[ss]>=x+a)&(z0[ss]<=z+d)&(z1[ss]>=z+d))
               for a in (-.54,-.27,0,.27,.54) for d in (-.54,-.27,0,.27,.54))

def hall(fp):
    src=raw(2662,'small-dungeons')
    k=src['route'];pts=k['points'];i=10597
    assert src['j']==2654 and k['map']=='m30_07_00_00'
    # Stop 7.8 m before the start of the rising-floor sequence, on the
    # stationary ledge after the ladder. No automatic ride for a flower.
    moves=ledge.tag(k['map'],pts,k['actions'])
    first=min(u for u,v,t in moves if t=='rising_floor')
    assert first==540 and math.dist(pts[first],[-103,775.93,77])<.05
    tip=524
    assert math.dist(pts[tip],[-102.2,775.8,84.8])<.15
    assert math.dist(pts[tip],pts[first])>7.65
    b,_,_=fp.build(k['map'],{k['map']})
    assert check_square(b,pts[tip])
    keep=[(u,v,t)for u,v,t in moves if v<tip]
    assert {t for u,v,t in keep}=={'ladder','lift_a'}
    return dict(i=i,j=2654,start=N[2654]['id'],goal=N[i]['id'],route=dict(map=k['map'],points=pts[:tip+1],actions=keep))

def volcano(fp):
    from fringes import windows,inset_spots
    origin=11713
    src=raw(origin,'z-branch-lands')
    k=src['route'];pts=k['points'];branch=src['branch']
    assert src['j']==2772 and k['map']=='m60_00_00_00' and {a[2]for a in k['actions']}=={'spring'}
    assert 0<branch<len(pts)-1 and all(a[1]<branch for a in k['actions'])
    w,tiles,wanted=next(iter(windows({11711,11712})))
    assert len(wanted)==2 and w==k['map']
    b,matrix,offsets=fp.build(w,tiles)
    orig=fp.areas[origin]
    try:
        fp.areas[origin]=(w,pts[-1])
        idx,p=fp.nearest(b,offsets,{origin})[origin]
    finally:fp.areas[origin]=orig
    assert math.dist(p,pts[-1])<.001
    dist,prev=fp.dijkstra(matrix,directed=False,indices=idx,return_predecessors=True,limit=180)
    for i in sorted(wanted):
        for end,q in inset_spots(b,dist,matrix,i):
            nodes=[end]
            while nodes[-1]!=idx:
                nodes.append(int(prev[nodes[-1]]))
                assert nodes[-1]>=0 and len(nodes)<1200
            tail=fp.segment(b,nodes[::-1],p,q)
            if not tail:continue
            assert math.dist(tail[0],pts[-1])<.001
            full=pts+tail[1:]
            assert check_square(b,full[-1])
            assert all(abs(u[1]-v[1])<.556 and math.dist(u,v)<6.014 for u,v in zip(full[branch:],full[branch+1:]))
            yield dict(i=i,j=2772,start=N[2772]['id'],goal=N[i]['id'],branch=branch,
                       route=dict(map=w,points=full,actions=k['actions']))
            break

def generate():
    import footprints as fp
    rows=[hall(fp),*volcano(fp)]
    assert [r['i']for r in rows]==[10597,11711,11712]
    out.write_text(''.join(json.dumps(r,separators=(',',':'))+'\n'for r in rows),encoding='utf8')
    print('separate last approach',len(rows),flush=True)

def pack(table,full):
    from grace_order import unsuitable
    from field_stops import read_end
    for r in read_rows(out):
        i,j=r['i'],r['j']
        if str(i) in table or str(i)in full:continue
        assert (i,j) in {(10597,2654),(11711,2772),(11712,2772)}
        assert r['start']==N[j]['id'] and r['goal']==N[i]['id'] and not unsuitable(i,j)
        k=r['route'];pts=k['points'];turn=r.get('branch')
        w,goal=globe(N[i])
        assert gap('ready',k,i,j,destination=dict(block=w,xyz=pts[-1]))=='ready'
        dy=goal[1]-pts[-1][1];d=math.dist(goal,pts[-1])
        if i==10597:
            assert turn is None and {a[2]for a in k['actions']}=={'lift_a','ladder'}
            assert 6.5<d<7.1 and 4.75<dy<5.15
        else:
            assert turn and all(a[1]<turn and a[2]=='spring'for a in k['actions'])
            assert 3.3<d<3.9 and -3.8<dy<-3.1
        code,actions,_,join=compress(pts,k['actions'],.1,turn)
        assert math.dist(pts[-1],read_end(code))<.01
        table[str(i)]=[j,w,code,actions,2 if turn is not None else 0,join,
                        round(d,2),[],round(dy,2),'slope' if turn else 'before-floor']
if __name__=='__main__':generate()
