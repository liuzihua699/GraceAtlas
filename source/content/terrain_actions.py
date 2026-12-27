"""Supplement walk estimates with reviewed traversal points, never invented jumps.
No character/game data. This is strictly for marked, offline preview estimates.
"""
from pathlib import Path
import sys,json,math,time,gc,collections
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here))
from near_target import first,entries,access,align_portals
from paths import base,db,N,globe,load,root
from grace_network import tilesclose
from pack_examples import gap,compress,read_rows
folder=base/'movement';folder.mkdir(exist_ok=True)
out=folder/'trace.results'
finished=folder/'trace-v2.done'
guide=root/'engine/WitcherGuide/app/data/guides'
LIMIT=1.91
def lifts():
    # The upstream endpoints are call switches. Use only same-map, ungated
    # mechanisms with both ends near the recorded platform axis.
    for r in json.loads((guide/'lift-links.json').read_bytes())['links']:
        m=r['fromMap'];c=r.get('platformCenter')
        if m!=r['toMap']or not c or r.get('unlockFlag')not in (0,'0'):continue
        p=r['fromPosition'];q=r['toPosition']
        if not 3.8<=abs(q[1]-p[1])<=152:continue
        if not all(.5<=math.dist(c,z[::2])<=10.8 for z in (p,q)):continue
        if m.startswith(('m60_','m61_')):
            def position(x):return globe({'block':m,'xyz':x})[1]
            center=position([c[0],p[1],c[1]])[::2]
            p,q=position(p),position(q);m=m[:3]+'_00_00_00';c=center
        yield r['id'],(m,p,q,c)
platforms=dict(lifts())
def controls():
    for kind in ('ladder','capability','traversal'):
        source=json.loads((guide/(kind+'-links.json')).read_bytes())
        for r in source['links']:
            mounted=kind=='capability' and r.get('kind')=='mount_jump'
            if kind!='ladder' and (r['status']!='released'or r.get('goalIds')or r.get('requiresTorrent')and not mounted):continue
            if mounted:
                if not r.get('requiresTorrent')or not r['map'].startswith(('m60_','m61_')):continue
                zone=r.get('torrentZone')
                if not zone or len(zone)!=2 or not all(z.endswith(':all_parts_rideable')for z in zone):continue
            if kind=='capability' and r.get('collisionCheck')!='clear':continue
            if kind=='traversal':
                if not r.get('fieldVerified') and set(r.get('validation',{}).values())!={'verified'}:continue
                if any(r.get(k)for k in ('preconditions','requiresFlags','conditions','gate','requiredFlags','damageExpected','blocked')):continue
            move='ladder' if kind=='ladder' else r.get('kind')
            if move not in ('ladder','jump','step_jump','drop','drop_move','walk_gap','mount_jump'):continue
            if move=='mount_jump'and not mounted:continue
            world=r['map'];p=r['from'];q=r['to']
            # Action tables use canonical world-space coordinates. Ladder
            # placements refer to their native map tile.
            if kind=='ladder' and world.startswith(('m60_','m61_')):
                m,p=globe({'block':world,'xyz':p})
                m,q=globe({'block':world,'xyz':q})
                world=m
            run=math.hypot(q[0]-p[0],q[2]-p[2]);rise=q[1]-p[1]
            if move=='ladder':
                if not 1.5<abs(rise)<145 or run>4.5:continue
            elif move=='walk_gap':
                if run>2.05 or abs(rise)>.65:continue
            elif mounted:
                if run>4.9 or not -2.3<rise<2.5:continue
            elif move.startswith('drop'):
                if run>3.2 or rise< -5.1 or rise>-.65:continue
            elif run>3.95 or rise>1.62 or rise< -2.5:continue
            poles=[]
            if move=='ladder':
                poles=[int(k)for k in (r.get('disableBottomFlag'),r.get('disableTopFlag'))if k and str(k).isdigit()]
            yield world,p,q,move,tuple(poles),r['id']
            if move=='ladder' or (r.get('bidirectional') and not move.startswith('drop')and abs(rise)<=1.5):
                yield world,q,p,move,tuple(poles),r['id']
        del source
    for tag,(m,p,q,c)in platforms.items():
        yield m,p,q,'lift',(),tag
        yield m,q,p,'lift',(),tag
def for_tiles(fp):
    all_links=collections.defaultdict(list);occupied={}
    def index(m,p):
        k=(m,*p)
        if k not in occupied:
            i=1000000+len(occupied);fp.areas[i]=(m,p);occupied[k]=i
        return occupied[k]
    for m,p,q,kind,flags,tag in controls():
        left=index(m,p);right=index(m,q)
        all_links[m].append((left,right,fp.block(left),fp.block(right),kind,flags,tag))
    return all_links
def valid_ends(fp,links,keys):
    out={}
    for i,j,_,__,kind,flags,tag in links:
        if i not in keys or j not in keys:continue
        u,a=keys[i];v,b=keys[j]
        if u==v or (u,v)in out:continue
        x=fp.areas[i][1];y=fp.areas[j][1]
        radius=.88 if kind in ('ladder','lift')else .28 if kind=='walk_gap'else .43
        if max(math.dist(a,x),math.dist(b,y))>radius:continue
        dh=b[1]-a[1]
        if kind=='lift':
            c=platforms[tag][3]
            if abs(dh)<3.6 or max(math.dist(c,t[::2])for t in (a,b))>11:continue
        elif kind=='mount_jump':
            if not -2.5<dh<2.61 or math.dist(a[::2],b[::2])>5.1:continue
        elif kind=='walk_gap':
            if abs(dh)>.71 or math.dist(a[::2],b[::2])>2.15:continue
        elif kind!='ladder':
            if dh>1.67 or dh< -5.2 or math.hypot(b[0]-a[0],b[2]-a[2])>4.05:continue
            if kind in ('jump','step_jump')and dh< -2.6:continue
        if math.dist(a,b)<.38:continue
        out[u,v]=(a,b,kind,flags,tag)
    return out
def trace(fp,world,b,keys,source,tip,prev,j,i,edges):
    path=[tip]
    while path[-1]!=source:
        k=int(prev[path[-1]])
        if k<0 or len(path)>8250:return
        path.append(k)
    path.reverse()
    output=[];actions=[];flags=set();evidence=[]
    f=0;start=keys[j][1]
    for k in range(len(path)):
        end=k==len(path)-1
        if not end and (path[k],path[k+1])not in edges:continue
        if end:
            landing=keys[i][1]
        else:
            landing,finish,kind,conditions,tag=edges[path[k],path[k+1]]
        walk=fp.segment(b,path[f:k+1],start,landing,joining=True)
        if not walk:return
        if output and math.dist(output[-1],walk[0])>.004:return
        for p in walk:
            if not output or math.dist(output[-1],p)>.002:output.append(p)
        if end:break
        a=len(output)-1
        if kind=='lift':
            x,z=platforms[tag][3]
            output.extend([[round(x,3),round(y,3),round(z,3)]for y in (landing[1],finish[1])])
        output.append([round(v,3)for v in finish])
        actions.append([a,len(output)-1,kind])
        flags.update(conditions);evidence.append(tag)
        if len(actions)>16:return
        start=finish;f=k+1
    if not actions:return
    total=sum(math.dist(x,y)for x,y in zip(output,output[1:]))
    if total>min(1520,4.3*math.dist(output[0],output[-1])+85):return
    r={'points':output,'map':world,'actions':actions,'partial':False}
    if gap('ready',r,i,j)!='ready':return
    return dict(i=i,j=j,source=N[j]['id'],goal=N[i]['id'],route=r,length=total,flags=sorted(flags),evidence=evidence)
def attempt(fp,world,tiles,starts,goals,all_links):
    from scipy.sparse.csgraph import connected_components
    import numpy as np
    links=[e for e in all_links if e[2]in tiles and e[3]in tiles]
    if not links or not starts or not goals:return
    g=fp.build(world,tiles)
    if not g:return
    b,matrix,offsets=g;del g
    keys=fp.nearest(b,offsets,starts|goals|{k for e in links for k in e[:2]})
    zero={keys[j][0]:j for j in sorted(starts)if j in keys}
    if not zero or not (goals&keys.keys()):return
    edges=valid_ends(fp,links,keys)
    if not edges:return
    # A portal between nodes already joined by foot would only introduce
    # unnecessary jumps. Never reverse an asymmetric jump, cliff or drop.
    _,group=connected_components(matrix,directed=False,return_labels=True)
    edges={k:v for k,v in edges.items()if group[k[0]]!=group[k[1]]}
    del group
    if not edges:return
    costs=[];u=[];v=[]
    for (a,d),(p,q,kind,*_)in edges.items():
        u.append(a);v.append(d)
        costs.append(math.dist(p,q)+(6 if kind=='ladder'else 48 if kind.startswith('drop')else 52 if kind=='mount_jump'else 34 if kind=='lift'else 20))
    graph=matrix.maximum(matrix.transpose());del matrix
    graph+=fp.sp.csr_matrix((np.asarray(costs,'f4'),(u,v)),shape=graph.shape)
    ds,prev,origin=fp.dijkstra(graph,directed=True,indices=list(zero),return_predecessors=True,min_only=True,limit=2680)
    for i in sorted(goals&keys.keys()):
        tip=keys[i][0]
        if not math.isfinite(ds[tip]):continue
        k=int(origin[tip]);j=zero[k]
        if i==j:continue
        r=trace(fp,world,b,keys,k,tip,prev,j,i,edges)
        if r:yield r
def rank(q):return q['length']+25*len(q['evidence'])+30*len(q['flags'])
def build():
    import footprints as fp
    fp.areas.update(access)
    origin=collections.defaultdict(set);wanted=collections.defaultdict(set)
    covered=set(map(int,load('paths')['rows']))
    doors=load('approaches')
    covered.update(first+k for k,r in enumerate(entries) if r['id'] in doors)
    for i,(m,_) in fp.areas.items():
        if i in fp.graces:origin[m].add(i)
        if i not in covered and i not in fp.graces and not N[i].get('projectionNote'):wanted[m].add(i)
    links=for_tiles(fp)
    seen=set(finished.read_text().splitlines())if finished.exists()else set()
    best={}
    if out.exists():
        for r in align_portals(read_rows(out)):best[r['i']]=min(best.get(r['i'],1e10),rank(r))
    start=time.monotonic();n=0
    with out.open('a',encoding='utf8')as log,finished.open('a')as done:
        log.write('\n')
        for m in sorted(origin,reverse=True):
            if not wanted[m]or not links[m]:continue
            for tiles,starts,targets in tilesclose(fp,m,origin[m],wanted[m]):
                ident=m+' '+','.join(str(j)for j in sorted(starts))
                if ident in seen or not targets:continue
                if(base/'pause').exists()or(folder/'pause').exists():return
                available={i for i in origin[m]if fp.block(i)in tiles}
                for r in attempt(fp,m,tiles,available,targets,links[m]):
                    score=rank(r)
                    if score>=best.get(r['i'],1e10):continue
                    best[r['i']]=score
                    log.write(json.dumps(r,separators=(',',':'))+'\n')
                log.flush();done.write(ident+'\n');done.flush()
                gc.collect();n+=1
                if n<=2 or n%12==0:print(m,n,len(best),'found',round(time.monotonic()-start),'s',flush=True)
    print('action estimates',len(best),'doors',sum(i>=first for i in best))
def pack():
    from grace_order import unsuitable
    book=load('paths')['rows'];doors=load('approaches')
    authorized={tag:(m,kind)for m,_,__,kind,___,tag in controls()}
    best={}
    for r in align_portals(read_rows(out)):
        i=r['i']
        target=entries[i-first]['only'][0] if i>=first and entries[i-first].get('battle') else i
        if unsuitable(target,r['j']):continue
        if str(i)in book or i>=first and entries[i-first]['id']in doors:continue
        if i not in best or rank(r)<rank(best[i]):best[i]=r
    from local_walks import prolong
    prolong(best)
    estimates={};types=collections.Counter()
    for i,r in sorted(best.items()):
        j=r['j'];route=r['route'];pts=route['points'];actions=route['actions']
        assert r['source']==N[j]['id']and r['goal']==N[i]['id']
        assert gap('ready',route,i,j)=='ready' and len(actions)==len(r['evidence'])
        assert math.dist(pts[0],globe(N[j])[1])<=LIMIT and math.dist(pts[-1],globe(N[i])[1])<=LIMIT
        cross={}
        for (a,b,k),tag in zip(actions,r['evidence']):
            assert authorized[tag]==(route['map'],k) and b==a+(3 if k=='lift'else 1)
            if k=='lift':
                _,x,y,center=platforms[tag]
                assert min(max(math.dist(pts[a],p),math.dist(pts[b],q))for p,q in [(x,y),(y,x)])<=.882
                assert math.dist(pts[a+1][::2],center)<.002 and pts[a+1][::2]==pts[a+2][::2]
                assert pts[a][1]==pts[a+1][1] and pts[b][1]==pts[b-1][1]
            for v in range(a+1,b+1):cross[v]=k
            types[k]+=1
        for z,(a,b)in enumerate(zip(pts,pts[1:]),1):
            if z in cross:
                if cross[z]=='lift':assert max(abs(a[1]-b[1]),math.dist(a,b))<155
                elif cross[z]=='walk_gap':assert abs(a[1]-b[1])<.72 and math.dist(a,b)<2.31
                elif cross[z]=='mount_jump':assert abs(a[1]-b[1])<2.62 and math.dist(a,b)<5.8
                elif cross[z]!='ladder':assert abs(a[1]-b[1])<=5.21 and math.dist(a,b)<7
            else:assert abs(a[1]-b[1])<=.556 and math.dist(a,b)<6.01
        code,acts,n,_=compress(pts,actions,.11)
        name=str(i)if i<first else entries[i-first]['id']
        estimates[name]=[j,route['map'],code,acts,3,None,None,[f for f in r['flags']if f]]
    (db/'maneuvers.json').write_text(json.dumps(estimates,separators=(',',':')),encoding='utf8')
    print('action estimates',len(estimates),'doors',sum(not s.isdigit()for s in estimates),'actions',types)
if __name__=='__main__':
    if sys.argv[1:]==['build']:build()
    elif sys.argv[1:]==['pack']:pack()
    else:raise SystemExit('build or pack')
