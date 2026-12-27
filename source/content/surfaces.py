"""Measure target-to-floor distances using the original rectangle and height data.
The results are for audit/advisory display only; never move an actual game target.
"""
from terrain import book,root,src,frames,np,sf,sys,json,time,collections
from paths import globe,N
import math
mapped=collections.defaultdict(list);by_id={};key={}
prior=0;hits={}
if '--supplemental' in sys.argv:
    old=json.loads((root/'work/floor-test.json').read_bytes())
    prior=json.loads((root/'data/surfaces.json').read_bytes())['size']
    assert prior<=len(N) and old['points']==sum(bool(n.get('xyz'))for n in N[:prior])
    hits={int(i):v for i,v in old['hits'].items()}
for i,n in enumerate(N):
    if not n.get('xyz'):continue
    m,(x,y,z)=globe(n);by_id[i]=(m,x,y,z)
    if i<prior:continue
    if m[:3]in ('m60','m61'):
        x+=128;z+=128
        for tx in range(math.floor((x-17)/256),math.floor((x+17)/256)+1):
            for tz in range(math.floor((z-17)/256),math.floor((z+17)/256)+1):
                name='navblocks' if m[:3]=='m60'else'navblocks-m61'
                mapped[src/name/'blocks'/f't{tx:02}_{tz:02}'].append((i,x,y,z))
    else:mapped[src/'navblocks-cave/blocks'/m].append((i,x,y,z))
def check(folder,points):
    path=folder/'block.eblk'
    if not path.exists():return
    q=sf.decode_block_eblk(path.read_bytes())
    x0,x1=q['rx0'],q['rx1'];z0,z1=q['rz0'],q['rz1'];height=q['cy']
    ix=np.argsort(x0);left=x0[ix]
    width=(x1-x0).max(initial=.25)
    off=(q['meta'].get('frame')or{}).get('worldOffset')or(0,0,0)
    for i,x,y,z in points:
        x+=off[0];y+=off[1];z+=off[2]
        rows=ix[left.searchsorted(x-17-width):left.searchsorted(x+17,'right')]
        if not len(rows):continue
        rows=rows[(x1[rows]>=x-17)&(z1[rows]>=z-17)&(z0[rows]<=z+17)]
        if not len(rows):continue
        dz=np.maximum(np.maximum(z0[rows]-z,z-z1[rows]),0)
        dx=np.maximum(np.maximum(x0[rows]-x,x-x1[rows]),0)
        dh=height[rows]-y
        d2=dx*dx+dz*dz+dh*dh
        j=int(d2.argmin())
        gap=math.sqrt(float(d2[j]))
        if i in hits and hits[i][0]<=gap:continue
        hits[i]=[round(gap,3),round(float(dh[j]),3),round(math.hypot(float(dx[j]),float(dz[j])),3)]
start=time.monotonic()
for k,(folder,points)in enumerate(sorted(mapped.items()),1):
    check(folder,points)
    if k%50==0:print(k,len(mapped),len(hits),round(time.monotonic()-start,1),flush=True)
unseen=sorted(set(by_id)-set(hits))
remote=[i for i in hits if hits[i][0]>4 or abs(hits[i][1])>3.75]
meta={'points':len(by_id),'hits':hits,'unseen':unseen}
(root/'work/floor-test.json').write_text(json.dumps(meta,separators=(',',':')),encoding='utf8')
base=book['nodes']
result={'size':len(N),'edges':sorted(remote+unseen)}
(root/'data/surfaces.json').write_text(json.dumps(result,separators=(',',':')),encoding='utf8')
print('targets',len(by_id),'gaps <1m',sum(v[0]<1 for v in hits.values()),'no floor within local search',len(unseen),'over threshold',len(remote))
