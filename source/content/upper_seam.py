"""Measure walkable ground on each side of the upper Nokron scene boundary."""
import gc,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
import numpy as np
import footprints as fp

def slice_scene(m):
    path=fp.folder(m)/m/'block.eblk'
    b,u,v,offset=fp.geom(path,m)
    ox,oy,oz=np.array(offset)-[11009.69,418.43,8444.89]
    # Within SHARED_FRAMES the planner uses the original local XYZ.
    # The atlas offsets above are only for its two-dimensional projection.
    import shared_frames
    assert shared_frames.common('m12_02_00_00',m)
    mask=(b[2]>=864)&(b[0]<=1000)&(b[3]>=1100)&(b[1]<=1232)&(b[4]<-565)&(b[4]>-652)
    idx=np.where(mask)[0]
    packed=b[:,idx].copy()
    cross=mask[u]&mask[v]
    src=np.searchsorted(idx,u[cross]);dst=np.searchsorted(idx,v[cross])
    return packed,src,dst,[ox,oy,oz]

def main():
    for world in ['m12_07_00_00','m12_02_00_00']:
        b,u,v,shift=slice_scene(world);gc.collect()
        out=fp.root/'work'/('seam-'+world[:6]+'.npz')
        np.savez(out,b=b,u=u,v=v,shift=shift)
        def heights(x,z):
            return b[4,(b[0]<=x)&(b[2]>=x)&(b[1]<=z)&(b[3]>=z)&(b[5]<4)]
        x,y,z=fp.N[1914]['xyz']
        delta=np.min(np.abs(heights(x,z)-y))
        assert delta<.65
        if world.startswith('m12_02'):
            entrance=heights(962,1165.95)
            assert np.min(np.abs(entrance+617.42))<.04
        print(world,len(b[0]),'rectangles, shared landing offset',round(float(delta),3))
if __name__=='__main__':main()
