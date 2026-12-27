"""GraceAtlas support for very wide sparse ECMP02 maps.

Keep the upstream decoder for normal maps and the complete ECMP02 format.
For the installed, lossless large grids, decode counts by row strips and
reconstruct polygon references with the original function in local strips.
All scratch storage lives on the atlas volume and vanishes on final close.
"""
import mmap
import os
import shutil
import struct
import tempfile
from pathlib import Path
import numpy as np

BLOCK=1<<19
STRIP=1<<20

def _array(n,dtype,scratch):
    dt=np.dtype(dtype)
    size=n*dt.itemsize
    if size<48*1024**2:
        return np.empty(n,dtype=dt)
    root=Path(scratch)
    root.mkdir(parents=True,exist_ok=True)
    if shutil.disk_usage(root).free<size+2*1024**3:
        raise OSError('安装盘空间不足，暂不展开大型地形')
    # A normal file mapping does not consume the process commit charge of a
    # pagefile-backed array. Close the file as soon as the mapping owns it.
    with tempfile.TemporaryFile(dir=root,prefix='atlas-geo-')as f:
        f.truncate(size)
        mem=mmap.mmap(f.fileno(),size,access=mmap.ACCESS_WRITE)
    return np.ndarray((n,),dtype=dt,buffer=mem)

def _first(counts,total,scratch):
    a=_array(len(counts)+1,'<i4',scratch);a[0]=0
    for lo in range(0,len(counts),BLOCK):
        hi=min(lo+BLOCK,len(counts))
        s=a[lo+1:hi+1]
        np.cumsum(counts[lo:hi],dtype='<i4',out=s)
        s+=a[lo]
    if int(a[-1])!=total:raise ValueError('ECMP count sum')
    return a

def _floors(sf,raw,counts,first,cells,ceiling,bits,mismatch):
    # The byte shuffles for the first floor and remaining floors are separate.
    # The uint32 cumulatives are identical to the original lossless decoder.
    n=len(cells);l0=np.count_nonzero(counts);extra=n-l0
    if extra<0:raise ValueError('ECMP count')
    extra_mask=np.ones(n,dtype=bool)if extra else None
    floor=cells['floor']
    plane=sf._bunshuffle(raw[:4*l0],l0,'<u4')
    np.cumsum(plane,dtype='<u4',out=plane)
    cur=0
    for lo in range(0,len(counts),BLOCK):
        part=counts[lo:lo+BLOCK]
        offsets=first[lo:lo+len(part)][part!=0]
        end=cur+len(offsets)
        floor[offsets]=plane[cur:end].view('<f4')
        if extra:extra_mask[offsets]=False
        cur=end
    del plane
    if extra:
        x=sf._bunshuffle(raw[4*l0:4*n],extra,'<u4')
        np.cumsum(x,dtype='<u4',out=x)
        floor[extra_mask]=x.view('<f4')
        del x,extra_mask
    k=4*n
    cells['ceil']=sf.SKY_SENTINEL
    if ceiling:
        sky=np.unpackbits(np.frombuffer(raw[k:k+bits],dtype=np.uint8),count=n).view(bool)
        c=sf._bunshuffle(raw[k+bits:k+bits+4*ceiling],ceiling,'<u4')
        np.cumsum(c,dtype='<u4',out=c)
        cells['ceil'][~sky]=c.view('<f4')
    k+=bits+4*ceiling
    if mismatch:
        order=sf._bunshuffle(raw[k:k+4*mismatch],mismatch,'<i4')
        np.cumsum(order,dtype='<i4',out=order)
        return order,sf._bunshuffle(raw[k+4*mismatch:k+8*mismatch],mismatch,'<i4')

def _polygon_strips(sf,w,h,first,cells,rx,rz,rw,rh,cy):
    # Each spatial column is independent. Cutting in Z never changes a
    # column's floors, candidates or tie-breaking order. Remap local numbers
    # back to global polygon IDs before applying the correction stream.
    rows=max(1,STRIP//w)
    z0=rz.astype('<i4',copy=False)
    z1=z0+rh.astype('<i4',copy=False)
    for a in range(0,h,rows):
        b=min(a+rows,h)
        start,end=int(first[a*w]),int(first[b*w])
        if start==end:continue
        idx=np.flatnonzero((z0<b)&(z1>a))
        sub=first[a*w:b*w+1]-start
        p=z0[idx];q=z1[idx]
        lo=np.maximum(a,p);hi=np.minimum(b,q)
        out=sf.reconstruct_cellmap_poly(w,b-a,sub,cells['floor'][start:end],
                                      rx[idx],lo-a,rw[idx],hi-lo,cy[idx])
        valid=out>=0
        out[valid]=idx[out[valid]]
        cells['poly'][start:end]=out

def decode(sf,blob,rx,rz,rw,rh,cy,need_poly,scratch=None):
    magic,w,h,n,ceiling,skybits,mismatch,flags=struct.unpack_from('<8sIIIIIII',blob,0)
    if magic!=sf.MAGIC_ECMP or flags or w*h>240000000 or n>65000000:
        raise ValueError('unexpected wide ECMP header')
    if scratch is None:
        # Both released import paths resolve to the same project root.
        app=next(p for p in Path(sf.__file__).resolve().parents if p.name=='app')
        scratch=app.parents[2]/'work'/'temp'
    if need_poly and any(x is None for x in (rx,rz,rw,rh,cy)):raise ValueError('missing block geometry')
    expected=w*h+4*n+skybits+4*ceiling+8*mismatch
    payload=memoryview(sf._zstd_dctx().decompress(memoryview(blob)[36:],max_output_size=expected))
    if len(payload)!=expected:raise ValueError('unexpected ECMP payload size')
    counts=np.frombuffer(payload,dtype=np.uint8,count=w*h)
    first=_first(counts,n,scratch)
    cells=_array(n,sf.CELL_DTYPE,scratch)
    changes=_floors(sf,payload[w*h:],counts,first,cells,ceiling,skybits,mismatch)
    del counts,payload
    if need_poly:
        _polygon_strips(sf,w,h,first,cells,rx,rz,rw,rh,cy)
        if changes is not None:cells['poly'][changes[0]]=changes[1]
    else:cells['poly']=-1
    return w,h,first,cells
