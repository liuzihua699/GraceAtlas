"""Estimate a walking approach to the vicinity of an unreachable endpoint.

Near-target traces are separate from full routes and keep the final gap.
They must never unlock an item or mark the destination as reached.
"""
from pathlib import Path
import sys,json,math,time,gc,collections,itertools
sys.path.insert(0,str(Path(__file__).resolve().parent))
from approach_paths import entries,first,access,align_portals
from paths import base,N,db,load,globe
from pack_examples import gap,compress,read_rows
from grace_network import tilesclose
root=base/'vicinity'
root.mkdir(exist_ok=True)
out=root/'near.results'
finished=root/'near.done'
def nearest_reachable(fp,b,offsets,dist,goals):
    import numpy as np
    xx,zz,XX,ZZ,y,clr=b
    groups=collections.defaultdict(list)
    for i in goals:groups[fp.block(i)].append(i)
    for tile,items in sorted(groups.items()):
        if tile not in offsets:continue
        baseidx,n=offsets[tile]
        order=np.argsort(xx[baseidx:baseidx+n]).astype('i4')+baseidx
        left=xx[order]
        extent=float((XX[order]-left).max())
        xs=np.array([fp.areas[i][1][0] for i in items],dtype='f8')
        for i,lo,hi in zip(items,left.searchsorted(xs-4.25-extent),left.searchsorted(xs+4.25,'right')):
            x,h,z=fp.areas[i][1];sel=order[lo:hi]
            sel=sel[(XX[sel]>=x-4.25)&(ZZ[sel]>=z-4.25)&(zz[sel]<=z+4.25)&
                    (clr[sel]<4)&(np.abs(y[sel]-h)<=1.55)&np.isfinite(dist[sel])]
            if not len(sel):continue
            # Keep the final point slightly inside its polygon. No guessed step
            # onto a prop, through a gate, over a wall or across empty space.
            mx=np.minimum((XX[sel]-xx[sel])*.22,.11);mz=np.minimum((ZZ[sel]-zz[sel])*.22,.11)
            px=np.clip(x,xx[sel]+mx,XX[sel]-mx)
            pz=np.clip(z,zz[sel]+mz,ZZ[sel]-mz)
            d=(px-x)**2+(pz-z)**2+(y[sel]-h)**2
            score=d+np.square(y[sel]-h)*1.5+clr[sel]*.06
            j=int(np.argmin(score))
            if d[j]>4.24**2:continue
            yield i,int(sel[j]),[float(px[j]),float(y[sel[j]]),float(pz[j])]
def candidate(fp,world,tiles,starts,goals):
    if not goals or not starts:return
    g=fp.build(world,tiles)
    if not g:return
    b,matrix,offsets=g;del g
    keys=fp.nearest(b,offsets,starts)
    zero={k:i for i,(k,_) in keys.items()}
    if not zero:return
    ds,prior,orig=fp.dijkstra(matrix,directed=False,indices=list(zero),return_predecessors=True,min_only=True,limit=2350)
    for i,tip,t in nearest_reachable(fp,b,offsets,ds,goals):
        j=zero[int(orig[tip])];source,s=keys[j]
        if i==j:continue
        nodes=[tip]
        while nodes[-1]!=source:
            k=int(prior[nodes[-1]])
            if k<0 or len(nodes)>8200:raise ValueError('invalid predecessor')
            nodes.append(k)
        pts=fp.segment(b,nodes[::-1],s,t)
        if not pts:continue
        r=dict(map=world,points=pts,actions=[],partial=False)
        if gap('ready',r,i,j)!='ready':continue
        length=sum(math.dist(a,c)for a,c in zip(pts,pts[1:]))
        if length<1:continue
        yield dict(i=i,j=j,fromId=N[j]['id'],toId=N[i]['id'],route=r,length=length,gap=math.dist(pts[-1],globe(N[i])[1]))
def previous():
    scores={}
    if out.exists():
        for r in align_portals(read_rows(out)):scores[r['i']]=min(scores.get(r['i'],1e10),score(r))
    return scores
def score(r):
    return r['gap']*90+r['length']
def build():
    import footprints as fp
    fp.areas.update(access)
    covered=set(map(int,load('paths')['rows']))
    doors=load('approaches')
    covered.update(first+k for k,r in enumerate(entries)if r['id']in doors)
    origin=collections.defaultdict(set);wanted=collections.defaultdict(set)
    seen=set(finished.read_text().splitlines())if finished.exists()else set()
    for i,(m,_)in fp.areas.items():
        if i in fp.graces:origin[m].add(i)
        if i not in covered and i not in fp.graces and not N[i].get('projectionNote'):wanted[m].add(i)
    best=previous();start=time.monotonic();counter=0
    with finished.open('a')as done,out.open('a',encoding='utf8')as log:
        log.write('\n')
        for m in sorted(origin,reverse=True):
            if not wanted[m]:continue
            for tiles,starts,targets in tilesclose(fp,m,origin[m],wanted[m]):
                key=m+' '+','.join(str(j)for j in sorted(starts))
                if key in seen or not targets:continue
                if(base/'pause').exists()or(root/'pause').exists():return
                available={i for i in origin[m] if fp.block(i)in tiles}
                for r in candidate(fp,m,tiles,available,targets):
                    i=r['i'];cost=score(r)
                    if cost>=best.get(i,1e10):continue
                    best[i]=cost;log.write(json.dumps(r,separators=(',',':'))+'\n')
                log.flush();done.write(key+'\n');done.flush()
                gc.collect();counter+=1
                if counter<3 or counter%15==0:print(m,counter,'groups',len(best),'near',round(time.monotonic()-start),'s',flush=True)
    print('separate vicinity estimates',len(best),'including',sum(i>=first for i in best),'access points',flush=True)
def partial_harvest(output,full):
    """Use only the recorded prefix. Store the measured *signed* offset.
    These are partial routes to resources. Never turn their final gap into
    a jump or project a marker down to some unrelated surface.
    """
    from paths import item
    from grace_order import unsuitable
    import ledge
    block=set(full)|set(output)|set(load('landmarks'))|set(load('stances'))|set(load('passage-paths'))|set(load('maneuvers'))
    best={}
    for name in ['gaps-repaired-coast','gaps-repaired-markers-rock','gaps-repaired-markers-basin','gaps-repaired-markers-drift']:
        p=base/(name+'.results')
        if not p.exists():continue
        for r in read_rows(p):
            i,j=r['i'],r['j']
            if r['state']!='partial' or str(i) in block or not item['base']<=i<first:continue
            row=item['fields'][i-item['base']]
            if not row[0].startswith('g.') or row[-1] not in [0,1] or N[i].get('passage') or row[0] in item['fieldNotes']:continue
            line=r.get('segment')
            if not line or not line.get('partial') or r.get('conditions') or unsuitable(i,j):continue
            assert r['start']==N[j]['id'] and r['goal']==N[i]['id']
            m,target=globe(N[i]);pts=line['points'];end=pts[-1]
            if m!=line['map'] or not m.startswith(('m60','m61')):continue
            dy=target[1]-end[1];d=math.dist(target,end)
            if d>6.16 or abs(dy)<2.8 or abs(dy)>6.1 or math.hypot(end[0]-target[0],end[2]-target[2])>2.4:continue
            # Check a copy as a route to the end of the recorded floor only.
            if gap('ready',dict(line,partial=False),i,j,destination=dict(block=m,xyz=end))!='ready':continue
            events=ledge.tag(m,pts,line['actions'])
            if any(k=='ledge_check' for a,b,k in events):continue
            score=(d,len(events),len(pts))
            if i in best and best[i]<=score:continue
            code,actions,_,_=compress(pts,events,.11)
            output[str(i)]=[j,m,code,actions,0,None,round(d,2),[],round(dy,2)]
            best[i]=score
    return len(best)

def pack():
    from grace_order import unsuitable
    best={}
    full=load('paths')['rows'];door=load('approaches')
    scans=[out,*sorted(root.glob('branches-*.results'))]
    for r in align_portals(itertools.chain.from_iterable(read_rows(src)for src in scans)):
        i=r['i']
        target=entries[i-first]['only'][0] if i>=first and entries[i-first].get('battle') else i
        if unsuitable(target,r['j']):continue
        if str(i)in full or i>=first and entries[i-first]['id']in door:continue
        if i not in best or score(r)<score(best[i]):best[i]=r
    output={}
    for i,r in sorted(best.items()):
        j=r['j'];line=r['route'];pts=line['points']
        assert r['fromId']==N[j]['id']and r['toId']==N[i]['id']
        assert gap('ready',line,i,j)=='ready'
        turn=r.get('branch')
        if turn is not None:
            assert 0<turn<len(pts)-1 and all(b<turn for a,b,t in line['actions'])
        else:
            assert not line['actions'] and math.dist(pts[0],globe(N[j])[1])<=1.911
        following=pts[turn or 0:]
        assert all(abs(a[1]-b[1])<=.556 and math.dist(a,b)<6.01 for a,b in zip(following,following[1:]))
        end=globe(N[i])[1]
        assert abs(pts[-1][1]-end[1])<=1.56 and math.dist(pts[-1],end)<=4.25
        import ledge
        assert abs(math.dist(pts[-1],end)-r['gap'])<.001
        events=ledge.tag(line['map'],pts,line['actions'])
        code,actions,_,branch=compress(pts,events,.11,turn)
        key=str(i)if i<first else entries[i-first]['id']
        output[key]=[j,line['map'],code,actions,2 if turn is not None else 1,branch,max(.1,round(r['gap'],1))]
    print('native prefixes with vertical offsets',partial_harvest(output,full))
    import field_stops
    print('additional supported walks',field_stops.pack_nearby(output,full))
    field_stops.update(output)
    (db/'vicinity.json').write_text(json.dumps(output,separators=(',',':')),encoding='utf8')
    print('partial approaches',len(output),'hybrid',sum(a[4]==2 for a in output.values()),'doors',sum(not k.isdigit()for k in output),'within 2m',sum(r[6]<=2 for r in output.values()))
if __name__=='__main__':
    if sys.argv[1:]==['build']:build()
    elif sys.argv[1:]==['pack']:pack()
    else:raise SystemExit('build or pack')
