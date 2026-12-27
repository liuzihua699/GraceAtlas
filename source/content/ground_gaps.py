"""Check long intervals between sampled feet against native walk polygons.

Use only connected passable cells. Keep the interactions on each side at
their original positions and indices. Never invent a jump, open a door, or
draw a line across a cliff to complete a trace. These are estimates for
the external map, not input to the live planner.
"""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
import collections,gc,json,math
import footprints as fp
from paths import N,base,globe,load
from grace_order import unsuitable
from pack_examples import read_rows,gap
import ledge

def breaks(r):
    pts=r['points'];acts=r['actions'];m=r['map']
    for k in range(1,len(pts)):
        a,b=pts[k-1],pts[k]
        d=math.dist(a,b);dy=abs(b[1]-a[1])
        if d<8 and dy<3:continue
        crossing=[(u,v,t)for u,v,t in acts if u<k<=v]
        if any(t in ('ladder','lift_a','lift_b','lift','spring','spiritspring','torrent_spring_drop')for u,v,t in crossing):continue
        if dy>13 and ledge.reviewed(m,pts,acts,k):continue
        if d<=25 and dy<=13 and (dy<=4 or crossing):continue
        if dy>12 or d>90 or any(t!='walk_gap' or u!=k-1 or v!=k for u,v,t in crossing):
            yield None;return
        yield k

def candidates():
    seen=set()
    requests=[]
    for source in sorted(base.glob('*.results')):
        for row in read_rows(source):
            i,j=row['i'],row['j']
            if unsuitable(i,j)or i in seen:continue
            r=row.get('route')
            state=gap(row['state'],r,i,j)
            if state=='ready':
                seen.add(i)
                continue
            if source.stem.startswith('z-')or state!='gap' or r['map']not in fp.outdoor or row.get('conditions'):continue
            needed=list(breaks(r))
            if not needed or None in needed or N[i].get('passage') or N[i].get('projectionNote'):continue
            requests.append((row,needed))
    for row,indices in requests:
        if row['i']not in seen:yield row,indices

def key(m,pts,k):return m,tuple(pts[k-1]),tuple(pts[k])
def connect(m,a,b):
    # The two virtual indices are never written to the atlas.
    fp.areas[-1]=(m,a);fp.areas[-2]=(m,b)
    tiles={fp.block(-1),fp.block(-2)}
    if len(tiles)==2:
        aa,bb=sorted(tiles)
        tiles.update([aa[:4]+bb[4:],bb[:4]+aa[4:]])
    unit=fp.folder(m)
    tiles={t for t in tiles if (unit/t/'block.eblk').exists()}
    if not tiles or sum(fp.meta(unit/t/'block.eblk')['n']for t in tiles)>1050000:return
    for r in fp.walks(m,tiles,{-2},origins={-1}):
        v=r['route']['points']
        if math.dist(a,v[0])>.51 or math.dist(b,v[-1])>.51:return
        length=sum(math.dist(p,q) for p,q in zip(v,v[1:]))
        if length>1.74*math.dist(a,b)+7:
            # This one undirected walk detours south along the inner wall.
            # Retain only the surveyed route in its narrow elevation band.
            if m!='m60_00_00_00' or tuple(a)!=(9936.85,724.23,13847.05) or tuple(b)!=(9965.95,724.33,13848.25):return
            if length>66 or any(not(9936<=x<=9967 and 723.9<=y<=724.6 and 13824<=z<=13849)for x,y,z in v):return
        if any(math.dist(p,q)>6.01 or abs(p[1]-q[1])>.556 for p,q in zip([a,*v],[*v,b])):return
        assert r['j']==-1 and r['i']==-2 and not r['route']['actions']
        return v

def stitch(row,indices,cache,destination=None):
    r=row['route'];m=r['map'];p=r['points'];v=[];where={};proof=[]
    for t,point in enumerate(p):
        if t in indices:
            span=key(m,p,t)
            if span not in cache:
                cache[span]=connect(*span)
                gc.collect()
            if not cache[span]:return
            start=len(v)-1
            for w in cache[span]:
                if math.dist(v[-1],w)>.002 and math.dist(w,point)>.002:v.append(w)
            proof.append([start,len(v)])
        where[t]=len(v);v.append(point)
    acts=[]
    for a,b,t in r['actions']:
        if b in indices and b==a+1:
            assert t=='walk_gap';continue
        acts.append([where[a],where[b],t])
    for a,b in proof:
        assert b>a+1 and not any(x<b and y>a for x,y,k in acts)
        assert all(math.dist(u,w)<=6.012 and abs(u[1]-w[1])<.56 for u,w in zip(v[a:b],v[a+1:b+1]))
        acts.append([a,b,'recorded_walk'])
    result=dict(map=m,points=v,actions=sorted(acts),partial=False)
    if gap('ready',result,row['i'],row['j'],destination=destination)!='ready':return
    return dict(i=row['i'],j=row['j'],start=row['start'],goal=row['goal'],route=result,state='ready',dt=0,checkedWalks=proof)

def stands():
    walked=base/'stances'/'ground.results'
    with walked.open('w',encoding='utf8')as sink:
        cache={};done=set()
        for src in sorted(walked.parent.glob('stand-*.results')):
            for row in read_rows(src):
                i=row['i'];j=row['j'];stand=N[i].get('stand');r=row.get('route')
                if not stand or i in done or gap(row['state'],r,i,j,destination=stand)!='gap':continue
                pending=list(breaks(r))
                if pending and None not in pending:
                    result=stitch(row,pending,cache,stand)
                    if not result:continue
                    print('grounded approach',i,len(pending))
                    sink.write(json.dumps(result,separators=(',',':'))+'\n')
                    done.add(i)
        print('interaction point walk gaps connected',len(done),'of',len(cache))
if __name__=='__main__':
    if sys.argv[1:]==['stands']:
        stands();sys.exit(0)
    trials=list(candidates());cache={};done=set()
    print(len(trials),'eligible routes')
    with (base/'z-ground.results').open('a',encoding='utf8')as f:
        f.write('\n')
        for row,indices in trials:
            if row['i']in done:continue
            r=stitch(row,indices,cache)
            if not r:continue
            print(r['i'],len(indices),'connected walks')
            f.write(json.dumps(r,separators=(',',':'))+'\n')
            done.add(row['i'])
    print(len(done),'extra routes',sum(bool(v)for v in cache.values()),'of',len(cache),'connected')
