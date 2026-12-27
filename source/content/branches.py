"""Extend a checked ERNav prefix over touching walk surfaces only.

Only for reference previews in the local book. A route generated here may
branch at a grounded sample of a native planner trace, never at an action,
in mid-air or from the end of a partial calculation. Preserve the actual
planner interactions and at most one turn onto the terrain estimate.
"""
from __future__ import annotations
import collections, gc, json, math, sys, time
from pathlib import Path
import os
sys.path.insert(0,str(Path(__file__).resolve().parent))
from footprints import N,base,areas,graces,outdoor,build,nearest,batches,block,segment,np,sp,dijkstra
from pack_examples import gap,read_rows
from paths import load
from grace_order import unsuitable
edges=set(load('surfaces')['edges'])
def candidates():
    for source in sorted(base.glob('*.results')):
        estimated=source.name.startswith('z-')
        for row in read_rows(source):
            i,j=row['i'],row['j']
            if row.get('conditions') or unsuitable(i,j):continue
            if gap(row['state'],row.get('route'),i,j)!='ready':continue
            assert row['start']==N[j]['id'] and row['goal']==N[i]['id']
            yield row,i,estimated
    # An approach is also a verified start-to-point trace. Its endpoint
    # is a doorway, not the item on the other side. Never assume a gate
    # is open, or reuse a shortcut after an encounter or door.
    entries={'atlas.entry.'+r['id']:r for r in load('entrances')['rows']}
    for source in sorted((base/'approach').glob('via-*.results')):
        for row in read_rows(source):
            if row['state']!='ready' or row.get('conditions'):continue
            door=entries.get(row['goal'])
            if not door or door.get('battle') or door.get('conditions'):continue
            j=row['j'];assert row['start']==N[j]['id']
            limit=len(N)
            N.append(dict(id=row['goal'],block=door['map'],xyz=door['xyz']))
            try:
                state=gap(row['state'],row.get('route'),limit,j)
            finally:N.pop()
            if state=='ready':yield row,None,False

def targets_for_survey():
    # Seed only where the reference book still lacks a path or an ordinary
    # walk would fail on its last few metres. Never route onto the broken
    # butterfly ledge. Protected stops and alternative exits keep their own UI.
    from scipy.spatial import cKDTree
    done=set(map(int,load('paths')['rows']))|edges|{15935}
    done.update(map(int,load('landmarks')))
    done.update(map(int,load('passage-paths')))
    done.update(int(i) for r in load('entrances')['rooms'] for i in r['goals'])
    done.update(int(i) for p in load('landings').values() for i in p)
    done.update(r[0] for r in load('thresholds').values())
    bymap=collections.defaultdict(list)
    for i,(m,q) in areas.items():
        if i<0 or i in done or N[i].get('projectionNote'):continue
        bymap[m].append(q)
    return {m:cKDTree(q)for m,q in bymap.items()},done

def prefixes(phase,dense=False):
    table=collections.defaultdict(list)
    search,seen=targets_for_survey() if dense else ({},set())
    for row,i,estimate in candidates():
        if i is not None:seen.add(i)
        j,r=row['j'],row['route']
        if estimate or row.get('navmesh')or row.get('branch'):continue
        world=r['map']
        # A streamed route shares coordinates but crosses distinct sets of
        # collision cells. Keep it intact, never splice onto the starting mesh.
        if areas[j][0]!=world or (i is not None and areas[i][0]!=world):continue
        if phase=='test' and not world.startswith(('m10_00','m14_00')):continue
        if phase=='rooms' and (world in outdoor or world.startswith('m12_02')):continue
        if phase=='deep' and not world.startswith('m12_02'):continue
        if phase=='lands' and not world.startswith('m60'):continue
        if phase=='shadow' and not world.startswith('m61'):continue
        if dense and world not in search:continue
        pts=np.asarray(r['points'],np.float64)
        if len(pts)<3:continue
        arcs=np.linalg.norm(np.diff(pts,axis=0),axis=1)
        walk=np.ones(len(pts),dtype='?')
        for a,b,_ in r['actions']:
            walk[a:b+1]=False
        # End points of long unsignalled jumps can never seed a new path.
        gapmask=(arcs>5)|(np.abs(np.diff(pts[:,1]))>1.1)
        walk[:-1]&=~gapmask;walk[1:]&=~gapmask
        c=np.insert(arcs.cumsum(),0,0)
        if dense:
            # Retain individual footfall samples beside unserved goals. Never
            # cut across an interaction, even one described as a walk_gap.
            walk&=np.isfinite(search[world].query(pts,distance_upper_bound=160.)[0])
        take=[];last=-1e6
        for k in np.flatnonzero(walk):
            if c[k]<1.0 or c[k]>1500:continue
            if c[k]-last<(.76 if dense else 5.0) and k+1!=len(walk) and walk[k+1]:continue
            take.append(int(k));last=float(c[k])
        if take:table[world].append((j,pts,r['actions'],c,take))
    return table,seen

def allocate(world,paths):
    # Sampling two routes on the same small patch needs only the shorter
    # prefix. Limit the retained surface patches to ~0.3 m cells.
    quant={}
    for j,pts,acts,c,ks in paths:
        for k in ks:
            cost=float(c[k])+2*sum(1 for a,b,t in acts if b<k)
            key=tuple(round(float(x)*3)for x in pts[k])
            if key not in quant or quant[key][0]>cost:quant[key]=(cost,j,pts,k,acts)
    seeds={};blocks=collections.defaultdict(set)
    for n,a in enumerate(quant.values(),1):
        key=-n
        areas[key]=(world,a[2][a[3]].tolist())
        seeds[key]=a;blocks[block(key)].add(key)
    return seeds,blocks

def tree(matrix,start):
    # Sparse weighted multi-source search. The virtual vertex at the end
    # represents no traversable edge, it only initializes the tentative costs.
    n=matrix.shape[0]
    starts=sorted(start)
    dist=np.array([start[q][0]for q in starts],matrix.data.dtype)
    x=sp.csr_matrix((np.concatenate((matrix.data,dist)),
          np.concatenate((matrix.indices,np.asarray(starts,dtype=matrix.indices.dtype))),
          np.append(matrix.indptr,np.int32(matrix.indptr[-1]+len(starts)))),shape=(n+1,n+1))
    lengths,previous=dijkstra(x,directed=False,indices=n,return_predecessors=True,limit=2400)
    return lengths,previous,n

def joins(world,tiles,needed,options,seeds,dense=False):
    if not options or not needed:return
    g=build(world,tiles)
    if not g:return
    b,matrix,offsets=g;del g
    tips=nearest(b,offsets,needed)
    if not tips and not dense:return
    roots=nearest(b,offsets,options)
    start={}
    for key,(tri,loc)in roots.items():
        weight,j,pts,k,acts=seeds[key]
        err=math.dist(pts[k],loc)
        if err>.52 or abs(pts[k][1]-loc[1])>.4:continue
        weight+=err
        if tri not in start or start[tri][0]>weight:start[tri]=(weight,j,pts,k,acts,loc)
    if not start:return
    lengths,previous,origin=tree(matrix,start)
    del matrix
    partial=set()
    if dense:
        import footprints as fp
        from near_target import nearest_reachable
        # An alternative ledge can be close to the marker but separated by
        # a wall. Always keep such results in the explicit vicinity table.
        left={i for i in needed if i not in tips or not np.isfinite(lengths[tips[i][0]])}
        for i,t,p in nearest_reachable(fp,b,offsets,lengths,left):
            tips[i]=t,p
            partial.add(i)
    for i in sorted(tips):
        tip,end=tips[i]
        if not np.isfinite(lengths[tip]):continue
        trail=[tip]
        while True:
            u=int(previous[trail[-1]])
            if u==origin:break
            if u<0 or len(trail)>8200:raise ValueError('bad branch')
            trail.append(u)
        weight,j,pts,k,acts,loc=start[trail[-1]]
        if i==j or unsuitable(i,j):continue
        if math.dist(loc,end)<.8:
            if len(trail)>1:continue
            # Both points are within this same convex rectangle.
            tail=[loc,end]
        else:
            tail=segment(b,trail[::-1],loc,end)
            if not tail:continue
        tailDist=sum(math.dist(t,v)for t,v in zip(tail,tail[1:]))
        chord=math.dist(areas[i][1],areas[j][1])
        if weight+tailDist>min(1650,4.0*chord+125):continue
        if any(abs(u[1]-v[1])>.555 or math.dist(u,v)>6.01 for u,v in zip(tail,tail[1:])):continue
        points=pts[:k+1].tolist()
        if math.dist(points[-1],tail[0])<.005:tail=tail[1:]
        points.extend(tail)
        other=[a for a in acts if a[1]<k]
        assert not any(a<=k<=b for a,b,t in acts)
        route=dict(map=world,points=points,actions=other,partial=False)
        if gap('ready',route,i,j)!='ready':continue
        if len(points)<=k+1:continue
        if i in partial:
            distance=math.dist(points[-1],areas[i][1])
            if distance>4.25 or abs(points[-1][1]-areas[i][1][1])>1.56:continue
            yield dict(i=i,j=j,fromId=N[j]['id'],toId=N[i]['id'],gap=distance,branch=k,route=route,
                       length=sum(math.dist(a,b)for a,b in zip(points,points[1:])))
        else:
            yield dict(i=i,j=j,start=N[j]['id'],goal=N[i]['id'],state='ready',dt=0,
                       branch=k,route=route)

def main(name):
    phase=name.removeprefix('fine-')
    dense=name!=phase
    assert phase in ('test','rooms','deep','lands','shadow')
    zero=time.monotonic()
    source,seen=prefixes(phase,dense)
    candidates=collections.defaultdict(set)
    for i,(world,_) in areas.items():
        if i in seen or i in edges or i<0 or N[i].get('projectionNote'):continue
        if world in source:candidates[world].add(i)
    count=0;groups=0;near=0
    scores={}
    print(phase,'maps',len(candidates),'missing',sum(map(len,candidates.values())),flush=True)
    from contextlib import ExitStack
    filename=base/('z-branch-'+name+'.results')
    with ExitStack() as files:
        f=files.enter_context(filename.open('at',encoding='utf8'))
        f.write('\n')
        if dense:
            folder=base/'vicinity';folder.mkdir(exist_ok=True)
            other=files.enter_context((folder/('branches-'+phase+'.results')).open('at',encoding='utf8'))
            other.write('\n')
        for world,ids in sorted(candidates.items()):
            seeds,blocks=allocate(world,source.pop(world))
            for tiles,requested in batches(world,ids):
                if (base/'pause').exists()or (base/'walk.pause').exists():return
                keys=set().union(*(blocks.get(tile,()) for tile in tiles))
                missing=requested-seen
                if not keys or not missing:continue
                groups+=1
                for row in joins(world,tiles,missing,keys,seeds,dense):
                    if 'gap' in row:
                        cost=row['length']+90*row['gap']
                        if cost>=scores.get(row['i'],math.inf):continue
                        scores[row['i']]=cost
                        other.write(json.dumps(row,separators=(',',':'))+'\n')
                        near+=1
                        continue
                    f.write(json.dumps(row,separators=(',',':'))+'\n')
                    count+=1;seen.add(row['i'])
                if groups<=3 or groups%20==0:print(world,groups,'zones',count,'joined',round(time.monotonic()-zero,1),'s',flush=True)
                f.flush()
                gc.collect()
            for key in seeds:del areas[key]
            del seeds,blocks
            gc.collect()
    print(name,'done',groups,'zones',count,'new paths',near,'nearby candidates',round(time.monotonic()-zero,1),'s',flush=True)
if __name__=='__main__':main(sys.argv[1])
