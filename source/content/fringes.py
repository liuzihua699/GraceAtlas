"""Survey unresolved resource markers against actual walkable surfaces.
Read-only as to game and release data. Outputs are diagnostic observations.
"""
from pathlib import Path
import json,sys,gc,collections,math
sys.path.insert(0,str(Path(__file__).resolve().parent))
import numpy as np
import footprints as fp
from paths import N,base,load,globe
from coverage_counts import coverage
from scipy.sparse.csgraph import connected_components

def windows(ids):
    by=collections.defaultdict(set)
    for i in ids:by[(fp.areas[i][0],fp.block(i))].add(i)
    for (world,tile),wanted in sorted(by.items()):
        folder=fp.folder(world)
        if world in fp.outdoor:
            a,b=map(int,tile[1:].split('_'))
            nearby=sorted((x*x+z*z,f't{a+x:02d}_{b+z:02d}') for x in range(-1,2) for z in range(-1,2))
        else:nearby=[(0,tile)]
        tiles=set()
        total=0
        for d,name in nearby:
            p=folder/name/'block.eblk'
            if not p.is_file():continue
            size=fp.meta(p)['n']
            if size+total>(2461000 if world.startswith('m12_02') else 1280000):continue
            total+=size
            tiles.add(name)
        if tile in tiles:yield world,tiles,wanted

def candidates(b,i,span=25.0):
    x,h,z=fp.areas[i][1]
    a,c,d,e,y,f=b
    subset=np.flatnonzero((d>=x-span)&(a<=x+span)&(e>=z-span)&(c<=z+span)&(f<4))
    px=np.clip(x,a[subset],d[subset])
    pz=np.clip(z,c[subset],e[subset])
    distance=(px-x)**2+(pz-z)**2+(y[subset]-h)**2
    order=np.argsort(distance)
    return subset[order],np.stack([px,y[subset],pz],axis=1)[order],distance[order]**.5

def inspect(world,tiles,ids,pins):
    grid=fp.build(world,tiles)
    if not grid:return {}
    b,graph,offsets=grid
    del grid
    roots={j for j in fp.graces|pins if fp.areas[j][0]==world and fp.block(j) in tiles}
    keys=fp.nearest(b,offsets,roots|ids)
    nt,component=connected_components(graph,directed=False)
    del graph
    sizes=np.bincount(component)
    origins=collections.defaultdict(list)
    for j in sorted(roots):
        if j in keys:origins[int(component[keys[j][0]])].append(j)
    onsurface=set(origins)
    hasgrace={k for k,v in origins.items() if any(j in fp.graces for j in v)}
    stats={}
    for i in sorted(ids):
        order,positions,distance=candidates(b,i,40)
        if not len(order):continue
        p=fp.areas[i][1]
        def point(rank):
            s=order[rank];c=int(component[s])
            roots=sorted(origins.get(c,()),key=lambda j:math.dist(fp.areas[j][1],p))
            return dict(xyz=positions[rank].round(3).tolist(),dy=round(p[1]-float(b[4,s]),2),gap=round(float(distance[rank]),2),
                        n=int(sizes[c]),grace=[j for j in roots if j in fp.graces][:3],nearest=roots[:4])
        first=point(0)
        out={'near':first,'block':fp.block(i),'same':i in keys}
        for label,where in [('reached',onsurface),('walk',hasgrace)]:
            r=next((k for k,u in enumerate(component[order]) if int(u) in where),None)
            if r is not None:out[label]=point(r)
        stats[i]=out
    return stats

def survey():
    groups=coverage()
    missing=groups['untraced']
    old=base/'vicinity'/'fringes.json'
    if old.exists():missing=missing|{int(k) for k in json.loads(old.read_bytes())}
    pins=groups['direct']
    found={}
    for world,tiles,ids in windows(missing):
        found.update(inspect(world,tiles,ids,pins))
        gc.collect()
        print(world,len(found),'/',len(missing),flush=True)
    old.parent.mkdir(exist_ok=True,parents=True)
    old.write_text(json.dumps(found,ensure_ascii=False,separators=(',',':')),encoding='utf8')
    print('unmapped',sorted(missing-found.keys()))
def stable_spots(b,dist,i):
    """Require a supported patch, not just a single corner of a polygon."""
    x,h,z=fp.areas[i][1]
    x0,z0,x1,z1,y,f=b
    sel=np.flatnonzero((x0<x+13)&(x1>x-13)&(z0<z+13)&(z1>z-13)&(np.abs(y-h)<6.45)&(f<=3)&np.isfinite(dist))
    if not len(sel):return
    # Shift points inward before measuring. Extra room at the end of a
    # guiding line is preferable to navigating straight to a cliff edge.
    margin=np.minimum((x1[sel]-x0[sel])*.49,.72)
    px=np.clip(x,x0[sel]+margin,x1[sel]-margin)
    margin=np.minimum((z1[sel]-z0[sel])*.49,.72)
    pz=np.clip(z,z0[sel]+margin,z1[sel]-margin)
    residual=(px-x)**2+(pz-z)**2+(y[sel]-h)**2
    cost=residual+np.square(y[sel]-h)*.62+f[sel]*1.5
    for k in np.argsort(cost)[:320]:
        j=sel[k]
        if residual[k]>10.40**2 or abs(y[j]-h)>5.62 or f[j]>=3:continue
        # Test the entire margin against a patch at the measured height.
        # Reject isolated floors, wall corners and narrow stepping stones.
        a,c=float(px[k]),float(pz[k])
        local=sel[(np.abs(y[sel]-y[j])<.39)&(np.abs(dist[sel]-dist[j])<6.7)]
        if not len(local):continue
        supported=all(bool(np.any((x0[local]<=a+u)&(x1[local]>=a+u)&(z0[local]<=c+v)&(z1[local]>=c+v)))
                      for u in (-.54,-.27,0,.27,.54)for v in (-.54,-.27,0,.27,.54))
        if supported:yield int(j),[a,float(y[j]),c]
def inset_spots(b,dist,matrix,i,radius=10.395):
    """Check a 1.08 m square across adjoining polygons at the same height.

    On long corridor polygons the graph cost is measured at the centre,
    which can be many metres away from the patch. Use actual adjacency
    within the square instead of an estimate based on cost differences.
    """
    x,h,z=fp.areas[i][1]
    x0,z0,x1,z1,y,f=b
    extent=max(13.,radius+1.5)
    sel=np.flatnonzero((x0<x+extent)&(x1>x-extent)&(z0<z+extent)&(z1>z-extent)&
                       (np.abs(y-h)<6.45)&(f<4)&np.isfinite(dist))
    if not len(sel):return
    def insets(v,a,b):
        a,b=float(a),float(b)
        margin=(b-a)*.49
        return sorted(set(min(max(a+min(q,margin),v),b-min(q,margin))
                          for q in (.72,.57,.46,.33,.21,.10,.86,1.24)))
    position={}
    neighbours=collections.defaultdict(set)
    for j in sel:
        for k in matrix.indices[matrix.indptr[j]:matrix.indptr[j+1]]:
            neighbours[j].add(int(k));neighbours[k].add(int(j))
        if abs(y[j]-h)>5.615 or f[j]>=3:continue
        for a in insets(x,x0[j],x1[j]):
            for c in insets(z,z0[j],z1[j]):
                residual=(a-x)**2+(c-z)**2+(float(y[j])-h)**2
                if 1.25**2<=residual<=radius**2:
                    position[int(j),a,c]=residual+.61*(float(y[j])-h)**2+1.5*float(f[j])
    yielded=set()
    for j,a,c in sorted(position,key=position.get):
        if j in yielded:continue
        xa,xb=a-.54,a+.54
        za,zb=c-.54,c+.54
        local=set(map(int,sel[(x0[sel]<xb)&(x1[sel]>xa)&(z0[sel]<zb)&(z1[sel]>za)&
                              (np.abs(y[sel]-y[j])<.39)]))
        pending=[j];connected={j}
        while pending:
            for k in (neighbours[pending.pop()] & local) - connected:
                connected.add(k);pending.append(k)
        rects=[(max(float(x0[k]),xa),min(float(x1[k]),xb),
                max(float(z0[k]),za),min(float(z1[k]),zb))for k in connected]
        cuts=sorted({xa,xb}.union(q for box in rects for q in box[:2]))
        def supported(left,right):
            top=za
            for low,high in sorted((low,high)for u,v,low,high in rects if u<=left and v>=right):
                if low>top:return False
                top=max(top,high)
                if top>=zb:return True
            return False
        if all(supported(left,right)for left,right in zip(cuts,cuts[1:])):
            yielded.add(j)
            yield j,[a,float(y[j]),c]

def approaches(world,tiles,objectives,inset=False,forced=None,radius=10.395):
    from pack_examples import gap
    from grace_order import unsuitable
    starts={j for j in fp.graces if fp.areas[j][0]==world and fp.block(j)in tiles}
    if forced is not None:starts&={forced}
    if not starts:return
    g=fp.build(world,tiles)
    if not g:return
    b,matrix,offsets=g
    del g
    origin=fp.nearest(b,offsets,starts)
    source={k:j for j,(k,_) in origin.items()}
    if not source:return
    dist,prev,entry=fp.dijkstra(matrix,directed=False,min_only=True,indices=sorted(source),return_predecessors=True,limit=2350)
    if not inset:del matrix
    for i in sorted(objectives):
        m,xyz=fp.areas[i]
        candidates=inset_spots(b,dist,matrix,i,radius) if inset else stable_spots(b,dist,i)
        for tip,end in candidates:
            j=source[int(entry[tip])]
            start,p=origin[j]
            if unsuitable(i,j):continue
            # Siofra has two different traversable levels in one map.
            if m.startswith('m12_02')and(p[1]<-720)!=(xyz[1]<-720):continue
            ns=[tip]
            while ns[-1]!=start:
                previous=int(prev[ns[-1]])
                if previous<0 or len(ns)>8200:raise ValueError('broken surface tree')
                ns.append(previous)
            pts=fp.segment(b,ns[::-1],p,end)
            if not pts or any(math.dist(a,b)>6.012 or abs(a[1]-b[1])>.556 for a,b in zip(pts,pts[1:])):continue
            line=dict(map=m,points=pts,actions=[],partial=False)
            if gap('ready',line,i,j,destination=dict(block=m,xyz=end))!='ready':continue
            d=math.dist(pts[-1],xyz)
            length=sum(math.dist(a,b) for a,b in zip(pts,pts[1:]))
            if d<1.25 or length<1 or d>radius+.006:continue
            yield dict(i=i,j=j,fromId=N[j]['id'],toId=N[i]['id'],route=line,length=length,gap=d,
                       dy=xyz[1]-pts[-1][1],patch=.54,inset=inset)
            break
def stops():
    path=base/'vicinity'
    missing={int(k):r for k,r in json.loads((path/'fringes.json').read_bytes()).items()}
    ids={i for i,v in missing.items() if v.get('walk',{}).get('gap',200)<10.4 and abs(v['walk']['dy'])<5.62}
    rows=[]
    for world,tiles,wanted in windows(ids):
        rows.extend(approaches(world,tiles,wanted))
        gc.collect()
    # The nearest polygon in XYZ can have the wrong height. A second
    # connected patch, slightly farther away, may support a useful stop.
    from paths import item
    eligible={i for i,v in missing.items() if i>=item['base'] and v.get('walk',{}).get('gap',200)<10.41
              and item['fields'][i-item['base']][0] not in item['fieldNotes'] and not N[i].get('passage')}
    for world,tiles,wanted in windows(eligible-{q['i']for q in rows}):
        rows.extend(approaches(world,tiles,wanted,True))
        gc.collect()
    # The trail from Siofra River Bank would loop around the hill. Check
    # the separate approach from Worshippers' Woods on the same river level.
    for world,tiles,wanted in windows({19528,19529}&eligible-{q['i']for q in rows}):
        assert world.startswith('m12_02') and N[1427]['name']=='信仰者森林赐福'
        rows.extend(approaches(world,tiles,wanted,True,1427))
        gc.collect()
    # Four isolated objects have a visible approach to a distinct level.
    # Check the whole support square and keep the final gap explicit.
    for world,tiles,wanted in windows({9527,20671,21553,21554}-{q['i']for q in rows}):
        rows.extend(approaches(world,tiles,wanted,True,radius=13.2))
        gc.collect()
    assert len(set(q['i']for q in rows))==len(rows)
    (path/'fringe-approaches.results').write_text(''.join(json.dumps(r,separators=(',',':'))+'\n' for r in rows),encoding='utf8')
    print('supported approaches',len(rows),'additional insets',sorted(q['i'] for q in rows if q['inset']),'rejected',sorted(eligible-{r['i']for r in rows}))
if __name__=='__main__':
    survey()
    stops()
    import linked_stops
    linked_stops.generate()
