"""Build conservative, reversible walks between nearby graces.

Uses one compact walk-only terrain window at a time, no navigation worker,
live game, player data or internet. Only original directed native routes and
explicitly symmetric terrain walks may become legs of a multi-stop preview.
"""
from pathlib import Path
import collections,sys,math,json,gc,time
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here))
from paths import base,N,G,db,globe,load
from pack_examples import gap,read_rows,compress
R=base/'network'
R.mkdir(exist_ok=True)
pairs=R/'graces.results'
extras=base/'z-walk-net.results'
anchors={int(g[2])for g in G}
attempts=R/'network-v1.done'
def dist(a,b):return math.dist(globe(N[a])[1],globe(N[b])[1])
def tilesclose(f,world,locations,targets):
    if world not in f.outdoor:
        doc=f.folder(world)/world/'block.eblk'
        if doc.exists() and f.meta(doc)['n']<=1260000:yield {world},locations,targets
        return
    sizes={g.parent.name:f.meta(g)['n']for g in f.folder(world).glob('*/block.eblk')}
    # Center each window on a grace. Clip peripheral tiles before loading
    # any geometry so even the busiest part of the capital fits in RAM.
    sets=collections.defaultdict(set)
    for j in sorted(locations):
        if f.block(j)not in sizes:continue
        _,(x,_,z)=globe(N[j])
        u,w=map(int,f.block(j)[1:].split('_'))
        near=[]
        for a in range(max(0,u-2),u+3):
            for b in range(max(0,w-2),w+3):
                k=f't{a:02}_{b:02}'
                if k in sizes:near.append(((x-256*a)**2+(z-256*b)**2,k))
        names=[];n=0
        for _,name in sorted(near):
            if n+sizes[name]<=1160000 and len(names)<13:
                names.append(name);n+=sizes[name]
        if f.block(j)in names:sets[tuple(sorted(names))].add(j)
    for tiles,starts in sorted(sets.items()):
        selected={i for i in targets if f.block(i) in tiles}
        yield set(tiles),starts,selected
def reconstruct(f,b,keys,tip,j,prior):
    dest,t=keys[tip];start,s=keys[j]
    ns=[dest]
    while ns[-1]!=start:
        k=int(prior[ns[-1]])
        if k<0 or len(ns)>9200:return
        ns.append(k)
    pts=f.segment(b,ns[::-1],s,t)
    if not pts:return
    if math.dist(pts[0],globe(N[j])[1])>1.911 or math.dist(pts[-1],globe(N[tip])[1])>1.911:return
    route=dict(map=globe(N[j])[0],points=pts,actions=[],partial=False)
    if gap('ready',route,tip,j)!='ready':return
    return dict(i=tip,j=j,start=N[j]['id'],goal=N[tip]['id'],state='ready',navmesh=True,dt=0,route=route)
def process(f,tiles,starts,wanted,seen,joins,links,other):
    w=globe(N[min(starts)])[0]
    cand={}
    for j in sorted(starts):
        cand[j]={i for i in wanted if i!=j and
            (i in anchors and tuple(sorted((i,j)))not in joins or i not in anchors and i not in seen) and dist(i,j)<785}
    if not any(cand.values()):return
    g=f.build(w,tiles)
    if not g:return
    b,graph,offsets=g;del g
    keys=f.nearest(b,offsets,starts|set().union(*cand.values()))
    if len(keys)<2:return
    for j in sorted(starts):
        on={i for i in cand[j] & keys.keys() if i in anchors or i not in seen}
        if j not in keys or not on:continue
        ds,prev=f.dijkstra(graph,directed=False,indices=keys[j][0],return_predecessors=True,limit=2380)
        for i in sorted(on):
            key=tuple(sorted((i,j)))
            if key in joins or not math.isfinite(ds[keys[i][0]]):continue
            r=reconstruct(f,b,keys,i,j,prev)
            if not r:continue
            line=json.dumps(r,separators=(',',':'))+'\n'
            if i in anchors:
                links.write(line);joins.add(key)
            if i not in seen:
                other.write(line);seen.add(i)
        del prev,ds
def build(springs=False):
    import footprints as f
    known={int(i)for i in load('paths')['rows']}
    if extras.exists():known.update(r['i'] for r in read_rows(extras))
    joins=set()
    if pairs.exists():joins.update(tuple(sorted((r['i'],r['j'])))for r in read_rows(pairs))
    journal=R/'spring-v1.done' if springs else attempts
    tested=set(journal.read_text().splitlines())if journal.exists()else set()
    origin=collections.defaultdict(set);goals=collections.defaultdict(set)
    for i,(m,p) in f.areas.items():
        if i in anchors:origin[m].add(i)
        if springs:
            if N[i]['id'].startswith(('atlas.spring.','atlas.seal.'))and i not in known:goals[m].add(i)
        elif i in anchors or i not in known and not N[i].get('projectionNote'):goals[m].add(i)
    start=time.monotonic();initial=len(known);count=0
    with journal.open('a')as log,pairs.open('a',encoding='utf8')as links,extras.open('a',encoding='utf8')as other:
        links.write('\n');other.write('\n')
        for world in sorted(origin,reverse=True):
            for tiles,starts,wanted in tilesclose(f,world,origin[world],goals[world]):
                if (R/'pause').exists()or(base/'pause').exists():return
                ident=world+' '+','.join(str(j)for j in sorted(starts))
                if ident in tested or not wanted:continue
                process(f,tiles,starts,wanted,known,joins,links,other)
                links.flush();other.flush();log.write(ident+'\n');log.flush()
                count+=1;gc.collect()
                if count<3 or count%10==0:
                    print(world,count,'groups',len(joins),'pairs',len(known)-initial,'extra',round(time.monotonic()-start),'s',flush=True)
    print('network walks',len(joins),'new targets',len(known)-initial,flush=True)
def pack():
    out=[];used=set()
    for q in read_rows(pairs):
        i,j=q['i'],q['j'];r=q['route']
        assert i in anchors and j in anchors and q['navmesh'] and not r['actions']
        assert gap(q['state'],r,i,j)=='ready' and q['start']==N[j]['id'] and q['goal']==N[i]['id']
        pts=r['points']
        assert all(abs(u[1]-v[1])<=.556 and math.dist(u,v)<6.01 for u,v in zip(pts,pts[1:]))
        assert math.dist(pts[0],globe(N[j])[1])<=1.911 and math.dist(pts[-1],globe(N[i])[1])<=1.911
        k=tuple(sorted((i,j)))
        if k in used:continue
        used.add(k)
        code,_,n,_=compress(pts,[],.11)
        out.append([j,i,r['map'],code])
    dest=db/'grace-links.json'
    dest.write_text(json.dumps(sorted(out),separators=(',',':')),encoding='utf8')
    print('two-way verified walking estimates',len(out),'graces',len({i for p in used for i in p}),'bytes',dest.stat().st_size)
if __name__=='__main__':
    if sys.argv[1:]==['build']:build()
    elif sys.argv[1:]==['springs']:build(True)
    elif sys.argv[1:]==['pack']:pack()
    else:raise SystemExit('build or pack')
