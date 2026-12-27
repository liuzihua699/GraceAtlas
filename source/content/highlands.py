"""Local terrain surveys for separate riding and walking legs at spirit springs.
A jump is an interaction. No walking edges are inferred in the air.
"""
from pathlib import Path
import json,math,gc,sys,time
sys.path.insert(0,str(Path(__file__).resolve().parent))
from paths import N,base,globe,root,db,load
from pack_examples import gap,compress

guide=root/'engine/WitcherGuide/app/data/guides'
def take(key):
    return json.loads((guide/(key+'.json')).read_bytes())
points=take('traversal-landmarks')['points']
links={r['id']:r for r in take('traversal-links')['links']if r['status']=='released'}
springs=[i for i,n in enumerate(N)if n['id'].startswith('atlas.spring.')]
assert len(springs)==len(points)==57
camps={}
for i,s in zip(springs,points):
    assert N[i]['block']==s['map'] and math.dist(N[i]['xyz'],s['position'])<.01
    world,xyz=globe(N[i])
    for seq,tag in enumerate(s.get('navigationLinkIds',())):
        if tag not in links:continue
        e=links[tag]
        if e.get('kind')!='spring' or not s['requiresTorrent']:continue
        assert e['map']==world
        if math.dist(xyz,e['from'])>min(3.0,float(s.get('radius',1.75))):continue
        if e['to'][1]-e['from'][1]<5:continue
        camps[str(i)+('b' if seq else '')]=(i,world,e['to'],tag)
    if s.get('locked'):
        stone=next(k for k,n in enumerate(N) if int(s['requiredOpenFlag']) in n.get('test',[]))
        camps[str(i)+'s']=(stone,world,globe(N[stone])[1],None)
dir=base/'highlands'
def survey():
    import footprints as fp
    from grace_network import tilesclose
    dir.mkdir(exist_ok=True)
    started=time.monotonic()
    for key,(ref,world,origin,tag) in sorted(camps.items(),reverse=True):
        if not world.startswith(('m60','m61')):continue
        if (base/'pause').exists()or(dir/'pause').exists():return
        marker=len(N)
        N.append(dict(block=world,id='landing.'+key,xyz=origin))
        fp.areas[marker]=(world,origin)
        hits={}
        selected={i for i,(m,v) in fp.areas.items() if m==world and i<marker and i!=ref and
                  math.dist(v,origin)<322 and abs(v[1]-origin[1])<136 and not N[i].get('projectionNote')}
        for tiles,starts,ids in tilesclose(fp,world,{marker},selected):
            for r in fp.walks(world,tiles,ids,origins=starts):
                i=r['i'];v=r['route']['points']
                assert i in selected and r['j']==marker and not r['route']['actions']
                assert math.dist(v[0],origin)<=1.911 and math.dist(v[-1],globe(N[i])[1])<=1.911
                assert all(abs(a[1]-b[1])<.556 and math.dist(a,b)<6.01 for a,b in zip(v,v[1:]))
                hits[i]=dict(end=N[i]['id'],points=v,length=round(sum(math.dist(a,b)for a,b in zip(v,v[1:])),3))
        special={'23320':[23319],'23319':[5301],'23330':[5027],'23330s':[23330],'23314s':[23314],'23333':[4875]}
        for target in special.get(key,[]):
            if target in hits:continue
            for tiles,starts,ids in tilesclose(fp,world,{marker},{target}):
                if target not in ids:continue
                b,m,off=fp.build(world,tiles)
                keys=fp.nearest(b,off,{target,marker})
                print('  survey',key,target,keys,flush=True)
                if target in keys:
                    tri,v=keys[target]
                    ds,prev=fp.dijkstra(m,directed=False,indices=tri,limit=600,return_predecessors=True)
                    import numpy as np
                    x0,z0,x1,z1,h,clr=b;x,y,z=origin
                    fit=(clr<4)&(np.abs(h-y)<6)&np.isfinite(ds)
                    idx=np.flatnonzero(fit)
                    if len(idx):
                        xx=np.clip(x,x0[idx]+.04,x1[idx]-.04);zz=np.clip(z,z0[idx]+.04,z1[idx]-.04)
                        err=(xx-x)**2+(zz-z)**2+1.5*(h[idx]-y)**2
                        k=int(err.argmin());other=[float(xx[k]),float(h[idx[k]]),float(zz[k])]
                        print('  closest reachable',key,target,round(math.dist(origin,other),2),other,flush=True)
                    del ds,prev
                del b,m,off
                gc.collect()
        record=dict(origin=origin,world=world,link=tag,source=N[ref]['id'],hits=hits)
        (dir/(key+'.json')).write_text(json.dumps(record,separators=(',',':')),encoding='utf8')
        print(key,len(hits),'of',len(selected),'jumps',[i for i in hits if i in springs],
              'story',[i for i in hits if i<5630][:22],round(time.monotonic()-started,1),flush=True)
        N.pop();del fp.areas[marker];gc.collect()
if __name__=='__main__':
    survey()
