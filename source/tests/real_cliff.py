"""Equivalent cliff costs on a full real map, never instantiates a routing engine."""
import sys, time, math, hashlib, gc
from types import SimpleNamespace
import numpy as np
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from cliff_checks import extract, sources, root

def compare(scene):
    import atlas_cellmaps
    app=root/'engine/WitcherGuide/app'
    sys.path.append(str(app/'navigation'))
    import slim_formats as sf
    start=time.monotonic()
    old,new=sources()
    original=extract(old);tiled=extract(new)
    folder=app/'ernav/data/navblocks-cave/blocks'/scene
    raw=sf.decode_block_eblk((folder/'block.eblk').read_bytes())
    cols=[raw[k]for k in ('rx','rz','rw','rh','cy')]
    del raw
    gc.collect()
    cs=.25
    w,h,first,c=atlas_cellmaps.decode(sf,(folder/'cellmap.ecmp').read_bytes(),*cols,False,root/'work/temp')
    x,z,sx,sz,cy=cols
    cx=(x+sx*.5)*cs
    cz=(z+sz*.5)*cs
    box=dict(ox=0.,oz=0.,cs=cs,cx=cx,cy=cy,cz=cz,bw=w,bh=h,first=first,floor=c['floor'],ceil=c['ceil'])
    actual=tiled(SimpleNamespace(**box))
    print('Streaming',scene,w*h,'cells',len(actual),'polygons,',round(time.monotonic()-start,2),'seconds',flush=True)
    # All in-bounds nearest samples must match the unmodified computation.
    # Compare each 128-row strip to the full map. The 12-row overlap exceeds
    # the complete 1.1 m disk on both sides at 0.25 m resolution.
    counted=0
    y=np.floor(cz/cs).astype('i4')
    for r in range(0,h,128):
        take=np.flatnonzero((y>=r)&(y<r+128))
        if not len(take):continue
        lo=max(r-12,0);hi=min(r+128+12,h)
        slab=SimpleNamespace(ox=0.,oz=lo*cs,cs=cs,bw=w,bh=hi-lo,first=first[w*lo:w*hi+1],
            cx=cx[take],cy=cy[take],cz=cz[take],floor=c['floor'],ceil=c['ceil'])
        expected=original(slab)
        assert np.array_equal(expected,actual[take]),(scene,r)
        counted+=len(take)
    assert counted==len(cy) and np.bincount(actual,minlength=3).min()>0
    print('PASS real cliff lookup',scene,counted,'tier counts',*np.bincount(actual),'sha256',hashlib.sha256(actual).hexdigest(),round(time.monotonic()-start,2),'s',flush=True)
if __name__=='__main__':compare('m12_05_00_00')
