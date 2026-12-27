"""Optional, conservative walk-only estimates for the local HTML.
No process interaction: read geometry files from the local ERNav installation.
Use the Python 3.13 environment shipped with the local ERNav runtime.
The geometry column order follows WitcherGuide's MIT-licensed slim_formats.py.
Full notice: credits. Reference estimates never replace the in-game router.
"""
from __future__ import annotations
from pathlib import Path
import sys,os,json,math,gc,struct,itertools,collections,time,argparse
here=Path(__file__).resolve().parent;root=here.parents[1]
app=root/'engine/WitcherGuide/app'
sys.path[:0]=[str(here),str(app/'navigation')]
from paths import N,G,globe,base,book
from select_trials import records
from pack_examples import gap
import numpy as np
import scipy.sparse as sp
from scipy.sparse.csgraph import dijkstra
import slim_formats as sf
nav=app/'ernav/data'
shards=root/'work/isolated/engine/work/ernav-ow-link-shards'
w60='m60_00_00_00';w61='m61_00_00_00'
outdoor={w60:'navblocks',w61:'navblocks-m61'}
areas={i:globe(n)for i,n in enumerate(N) if n.get('xyz')}
graces={int(i)for name,flag,i,q in G}
def at(i):return np.asarray(areas[i][1],np.float64)
def block(i):
    m,(x,_,z)=areas[i]
    return 't%02d_%02d'%(math.floor((x+128)/256),math.floor((z+128)/256)) if m in outdoor else m
def folder(world):
    return nav/outdoor.get(world,'navblocks-cave')/'blocks'
def meta(p):
    with p.open('rb') as f:
        tag,size=struct.unpack('<8sI',f.read(12))
        assert tag==sf.MAGIC_EBLK and 40<size<4000000
        return json.loads(f.read(size))
def geom(path,world):
    # Only the rectangle table, height, clearance and adjacency are needed.
    # Avoid allocating the full set of possible jumps for an entire large dungeon.
    blob=path.read_bytes()
    _,size=struct.unpack_from('<8sI',blob)
    info=meta(path);n=info['n'];m=info['m'];ng=info['ng'];flags=info['flags']
    grid='<u2' if flags&sf.EBLK_FLAG_RECT_U16 else '<i4'
    shift=(128.,0.,128.)if world in outdoor else (info['frame']or{}).get('worldOffset')or (0,0,0)
    ox,oz=info['origin'];cs=info['cs']
    stream=memoryview(sf._zstd_dctx().decompress(blob[size+12:]))
    off=0
    def take(num,dtype):
        nonlocal off
        start=off;off+=np.dtype(dtype).itemsize*num
        return sf._bunshuffle(stream[start:off],num,dtype)
    b=np.empty((6,n),dtype=np.float32)
    b[0]=np.cumsum(take(n,grid),dtype=grid)*cs+ox-shift[0]
    b[1]=np.cumsum(take(n,grid),dtype=grid)*cs+oz-shift[2]
    b[2]=b[0]+take(n,grid)*cs;b[3]=b[1]+take(n,grid)*cs
    off+=4*n
    if flags&sf.EBLK_FLAG_QUANT_01MM:
        b[4]=sf._delta_dec_i32(sf._zz_dec(take(n,'<u4')))/sf.QUANT_SCALE_01MM-shift[1]
    else:b[4]=np.cumsum(take(n,'<u8'),dtype='<u8').view('<f8')-shift[1]
    b[5]=np.frombuffer(stream,dtype='i1',count=n,offset=off);off+=n
    assert n and np.isfinite(b).all() and b[5].max()<=3 and b[5].min()>=0
    gates=np.frombuffer(stream,dtype='<i4',count=ng,offset=off)
    b[5,gates]=12;off+=ng*6
    if m:
        u=sf._delta_dec_i32(sf._zz_dec(take(m,'<u4')))
        v=u+sf._zz_dec(take(m,'<u4'))
        assert u.min()>=0 and v.min()>=0 and u.max()<n and v.max()<n
    else:u=v=np.array([],dtype=np.int32)
    return b,u,v,shift
def checkgeom(world,key):
    p=folder(world)/key/'block.eblk';b,u,v,t=geom(p,world)
    ref=sf.decode_block_eblk(p.read_bytes())
    for i,name in enumerate(['rx0','rz0','rx1','rz1','cy']):
        assert np.max(np.abs((b[i].astype('f8')+t[[0,2,0,2,1][i]])-ref[name]))<.001
    gl=np.asarray([g is not None for g in ref['gate']])
    assert np.array_equal(gl,b[5]==12)
    assert np.array_equal(b[5,~gl],ref['clr'][~gl])
    assert np.array_equal(u,ref['adjacency'][:,0]) and np.array_equal(v,ref['adjacency'][:,1])
    print('columns verified',key,len(u))
def seams(world,index):
    # Cross-tile edges must already be authored as unconditional walking seams.
    if world not in outdoor or len(index)<2:return
    files=sorted(shards.glob(world[:3]+'-*/meta.json'))
    if not files:return
    path=files[-1]
    doc=json.loads(path.read_bytes());names=doc['blocks']
    allowed=np.array([doc['types'].index('seam'),doc['statuses'].index('walk'),doc['conds'].index('')])
    for k,(left,count)in index.items():
        path1=path.parent/'tiles'/(k+'.npz')
        if not path1.exists():continue
        with np.load(path1,allow_pickle=False) as q:
            keep=(q['type']==allowed[0])&(q['status']==allowed[1])&(q['cond']==allowed[2])
            if not np.any(keep):continue
            tb=q['tb'][keep];src=q['fp'][keep];dst=q['tp'][keep]
            for j in np.unique(tb):
                if names[j] not in index or names[j]<=k:continue
                other,size=index[names[j]];ids=tb==j;s=src[ids];d=dst[ids]
                assert s.min()>=0 and s.max()<count and d.min()>=0 and d.max()<size
                yield s.astype('i4')+left,d.astype('i4')+other
def build(world,tiles):
    data=[];edges=[];offsets={};offset=0
    for name in sorted(tiles):
        path=folder(world)/name/'block.eblk'
        if not path.exists()or not meta(path)['n']:continue
        b,u,v,_=geom(path,world)
        data.append(b)
        offsets[name]=(offset,len(b[0]))
        if offset:u+=offset;v+=offset
        edges.append((u,v));offset+=len(b[0])
    if not data:return None
    edges.extend(seams(world,offsets))
    b=np.concatenate(data,axis=1)if len(data)>1 else data[0]
    data.clear();del u,v
    x0,z0,x1,z1,y,clr=b;cx=(x0+x1)*.5;cz=(z0+z1)*.5
    costs=np.array([0.,.50,1.85,4.2],np.float32)
    rows=[];cols=[];val=[]
    for row,col in edges:
        for start in range(0,len(row),180000):
            u=row[start:start+180000];v=col[start:start+180000]
            ox=np.minimum(x1[u],x1[v])-np.maximum(x0[u],x0[v])
            oz=np.minimum(z1[u],z1[v])-np.maximum(z0[u],z0[v])
            # Never connect a diagonal, gap, gate, or a step above native climb clearance.
            valid=((np.minimum(ox,oz)>=0)&(np.maximum(ox,oz)>=.245)&(np.minimum(ox,oz)<.005)&
                   (np.abs(y[u]-y[v])<=.551)&(clr[u]<4)&(clr[v]<4))
            u=u[valid];v=v[valid]
            if not len(u):continue
            d=np.sqrt((cx[u]-cx[v])**2+(cz[u]-cz[v])**2+1.7*(y[u]-y[v])**2)
            d*=1+.5*(costs[clr[u].astype('i4')]+costs[clr[v].astype('i4')])
            rows.append(u);cols.append(v);val.append(d)
    if not rows:return None
    edges.clear()
    a=np.concatenate(rows);c=np.concatenate(cols);w=np.concatenate(val)
    del rows,cols,val,edges,cx,cz
    matrix=sp.csr_matrix((w,(a,c)),shape=(offset,offset))
    del a,c,w
    return b,matrix,offsets

def nearest(b,offsets,tasks):
    x0,z0,x1,z1,y,clr=b
    keys={}
    # Tight searches project each target onto the nearest real walkable polygon.
    for name,items in itertools.groupby(sorted(tasks,key=block),key=block):
        if name not in offsets:continue
        first,length=offsets[name];span=slice(first,first+length)
        order=x0[span].argsort().astype('i4')+first;left=x0[order]
        maxwidth=float(np.max(x1[span]-x0[span]))
        ids=list(items)
        xs=np.array([areas[i][1][0] for i in ids],dtype='f8')
        # One search vector per tile. Scalar float64 queries would promote
        # an entire float32 coordinate column for every single seed point.
        low=left.searchsorted(xs-3-maxwidth)
        high=left.searchsorted(xs+3,'right')
        for i,lo,hi in zip(ids,low,high):
            x,h,z=areas[i][1]
            sel=order[lo:hi]
            sel=sel[(x1[sel]>=x-3)&(z1[sel]>=z-3)&(z0[sel]<=z+3)&(clr[sel]<4)&(np.abs(y[sel]-h)<1.55)]
            if not len(sel):continue
            px=np.clip(x,x0[sel],x1[sel]);pz=np.clip(z,z0[sel],z1[sel])
            gaps=(px-x)**2+(pz-z)**2+(y[sel]-h)**2
            # Match the closest surface. Never pick a more distant floor solely to find a path.
            j=int(np.argmin(gaps+np.minimum(clr[sel],3)*.006))
            if gaps[j]>3.61:continue
            keys[i]=int(sel[j]),[float(px[j]),float(y[sel[j]]),float(pz[j])]
    return keys
def segment(b,nodes,s,t,joining=False):
    p=np.array(nodes,dtype='i4');m=len(p)
    polys=b[:,p].astype(np.float64)
    x0,z0,x1,z1,height,clearance=polys
    if (clearance>3).any():return
    # Construct the shared portal between every two consecutive rectangles.
    lo=np.maximum(polys[:2,:-1],polys[:2,1:])
    hi=np.minimum(polys[2:4,:-1],polys[2:4,1:])
    if (hi<lo).any()or (np.max(hi-lo,axis=0)<.245).any():return
    if (np.abs(np.diff(height))>.5511).any():return
    d=(hi-lo);margin=np.minimum(.11,d*.28)
    lo+=margin;hi-=margin
    path=np.empty((2,m+1))
    path[:,0]=s[0],s[2];path[:,-1]=t[0],t[2];path[:,1:-1]=(lo+hi)*.5
    # Project successive smoothing passes onto their original shared intervals.
    # Thus each segment remains inside its own convex walk polygon.
    for _ in range(11 if m>2 else 0):
        path[:,1:-1]=np.clip(.5*(path[:,:-2]+path[:,2:]),lo,hi)
    if np.any((path[:,1:]<polys[:2]-.002)|(path[:,1:]>polys[2:4]+.002)):return
    if np.any((path[:,:-1]<polys[:2]-.002)|(path[:,:-1]>polys[2:4]+.002)):return
    h=np.concatenate(([height[0]],.5*(height[:-1]+height[1:]),[height[-1]]))
    out=np.column_stack((path[0],h,path[1]))
    lengths=np.linalg.norm(np.diff(out,axis=0),axis=1)
    dist=float(lengths.sum());chord=math.dist(s,t)
    if (chord<.8 and not joining)or dist>min(1390.,chord*3.65+65):return
    if lengths.max()>6:
        out=np.vstack([*(np.linspace(out[k],out[k+1],max(1,math.ceil(v/5)),endpoint=False)for k,v in enumerate(lengths)),out[-1]])
    return out.round(3).tolist()
def walks(world,tiles,requested,origins=None):
    sources={i for i in (graces if origins is None else origins) if areas[i][0]==world and block(i)in tiles}
    if not sources or not requested:return
    g=build(world,tiles)
    if not g:return
    b,matrix,offsets=g;del g
    keys=nearest(b,offsets,requested|sources)
    start={keys[i][0]:i for i in sorted(sources) if i in keys}
    if not start:return
    # When the target is itself a grace, the nearest source is the target.
    # Divide the grace set by bit position so another grace supplies that tree.
    def solve(request,candidates):
        if not request or not candidates:return
        vals,previous,rootindex=dijkstra(matrix,directed=False,indices=list(candidates),return_predecessors=True,min_only=True,limit=2400)
        for i in sorted(request & keys.keys()):
            tip,t=keys[i]
            if not np.isfinite(vals[tip]):continue
            j=start[int(rootindex[tip])];source,s=keys[j]
            if i==j:continue
            nodes=[tip]
            while nodes[-1]!=source:
                a=int(previous[nodes[-1]])
                if a<0 or len(nodes)>8200:raise ValueError('bad walk tree')
                nodes.append(a)
            points=segment(b,nodes[::-1],s,t)
            if not points:continue
            assert len(points)>1
            yield dict(i=i,j=j,start=N[j]['id'],goal=N[i]['id'],state='ready',navmesh=True,dt=0,
                route=dict(map=world,points=points,actions=[],partial=False))
    yield from solve(requested-sources,start)
    other=requested&sources&keys.keys()
    if other and len(start)>1:
        opts={}
        for shift in range((len(start)-1).bit_length()):
            for bit in (0,1):
                origins={k for j,k in enumerate(start)if(j>>shift)&1==bit}
                targets=other-{start[k]for k in origins}
                for row in solve(targets,origins):
                    q=row['route']['points']
                    score=sum(math.dist(a,b)for a,b in zip(q,q[1:]))
                    i=row['i']
                    if i not in opts or score<opts[i][0]:opts[i]=(score,row)
        for _,row in opts.values():yield row
def batches(world,keys):
    if world not in outdoor:
        yield {world},keys;return
    tilemap=collections.defaultdict(set)
    for i in keys:tilemap[block(i)].add(i)
    places={f.parent.name:meta(f)['n']for f in (folder(world)).glob('*/block.eblk')}
    keys=list(tilemap)
    # Overlapping two-by-two windows. Avoid keeping the full world in RAM.
    for x,z in ((0,0),(1,1),(0,1),(1,0)):
        order=collections.defaultdict(set)
        for k in keys:
            u,r=k[1:].split('_')
            order[int(u)-(int(u)+x)%2,int(r)-(int(r)+z)%2].add(k)
        for (u,r),kk in sorted(order.items()):
            tiles={f't{u+a:02}_{r+b:02}'for a,b in ((0,0),(0,1),(1,0),(1,1))}&places.keys()
            if not tiles:continue
            if sum(places[k]for k in tiles)>1220000:
                for k in sorted(kk&tiles):
                    near=sorted(tiles-{k},key=lambda p:places[p])
                    avail={k}
                    for v in near:
                        if sum(places[g]for g in avail)+places[v]<1220000:avail.add(v)
                    yield avail,tilemap[k]
            else:yield tiles,set.union(*(tilemap[k]for k in kk))
def prepare():
    parser=argparse.ArgumentParser()
    parser.add_argument('phase',choices=['check','one','deep','lands','shadow','caves','world','graces'])
    parser.add_argument('--tile',default='t42_37')
    args=parser.parse_args()
    if args.phase=='check':
        for m,t in [(w60,'t42_37'),(w61,'t47_43'),('m31_04_00_00','m31_04_00_00'),('m10_00_00_00','m10_00_00_00')]:
            checkgeom(m,t)
        v=range(1,4);b=np.array([[0,1,3],[0,0,2],[1,3,5],[1,4,3],[0,.2,.35],[0,0,1]],dtype='f4')
        assert segment(b,[0,1,2],[.2,0,.1],[4,.35,2.5]) is not None
        b[4,1]=8
        assert segment(b,[0,1,2],[.2,0,.1],[4,.35,2.5]) is None
        b[4,1]=.2;b[5,1]=12
        assert segment(b,[0,1,2],[.2,0,.1],[4,.35,2.5]) is None
        b[5,1]=0;b[0,1]=1.5
        assert segment(b,[0,1,2],[.2,0,.1],[4,.35,2.5]) is None
        return
    worlds=collections.defaultdict(set)
    seen=set()
    for f in sorted(base.glob('*.results')):
        for row in records(f):
            if gap(row['state'],row['route'],row['i'],row['j'])=='ready':seen.add(row['i'])
    for i,(world,pos)in areas.items():
        if i in seen or N[i].get('projectionNote'):continue
        if args.phase=='graces'and (i not in graces or world in outdoor):continue
        if args.phase=='lands'and world!=w60:continue
        if args.phase=='shadow'and world!=w61:continue
        if args.phase=='deep'and world!='m12_02_00_00':continue
        if args.phase=='caves'and world in outdoor:continue
        if args.phase=='one'and block(i)!=args.tile:continue
        if args.phase=='world'and(world not in outdoor or N[i].get('extra')):continue
        if args.phase not in ('one','world')and world in outdoor and not N[i].get('extra'):continue
        worlds[world].add(i)
    start=time.monotonic();rows=0;trials=sum(map(len,worlds.values()));groups=0
    log=base/('z-walk-'+args.phase+'.results')
    with log.open('at',encoding='utf8')as f:
        f.write('\n')
        for world,keys in sorted(worlds.items()):
            for tiles,wanted in batches(world,keys):
                batch=wanted-seen
                if not batch:continue
                if (base/'pause').exists()or (base/'walk.pause').exists():return
                if args.phase=='one':tiles={args.tile}
                groups+=1
                for row in walks(world,tiles,batch):
                    f.write(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n')
                    seen.add(row['i']);rows+=1
                f.flush()
                if groups<=3 or groups%12==0:print(world,'groups',groups,rows,'of',trials,round(time.monotonic()-start,1),'s',flush=True)
                if args.phase=='one':break
                gc.collect()
    print(args.phase,'done',groups,'regions',rows,'routes',trials,'pending targets',round(time.monotonic()-start,2),'s',flush=True)
if __name__=='__main__':prepare()
