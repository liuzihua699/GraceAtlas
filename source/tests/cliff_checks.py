"""No loaded router, no probe. Extract and compare only the cliff costs."""
from types import SimpleNamespace
from pathlib import Path
import sys, math, ast
import numpy as np
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'source/navigation'))
import corridors,cliffs
def extract(script):
    names={'_compute_poly_cliff_tiers','_cliff_disk_tier_offsets','_cliff_ring_offsets'}
    tree=ast.parse(script)
    tree.body=[d for d in tree.body if isinstance(d,ast.FunctionDef) and d.name in names]
    assert len(tree.body)==len(names)
    env=dict(np=np,math=math,_CLIFF_RING_CACHE={},_CLIFF_DISK_TIER_CACHE={},
             _get_block_cliff_arrays=lambda b:(b.first,b.floor,b.ceil))
    exec(compile(tree,'cliff-kernels','exec'),env)
    return env['_compute_poly_cliff_tiers']
def sources():
    raw=(root/'work/release-code/ernav-router-0.2.34.py').read_bytes()
    assert corridors.sha(raw)==corridors.ORIGINAL
    return raw,cliffs.reduce_cliff_index(raw)
def test():
    old,new=sources()
    before=extract(old)
    after=extract(new)
    with_sparse=extract(new.replace(b'n_cells >= 4194304',b'n_cells >= 1'))
    rng=np.random.default_rng(25994)
    total=0;seen=np.zeros(3,dtype=np.int64)
    for case in range(20):
        n=140003 if case==0 else 2130
        bw,bh=(2048,2048) if case==1 else (76,53)
        cs=[.25,.5,.125,.36][case%4]
        # Empty cells, single floors, multi-storey shafts, borders and voids.
        cnt=rng.integers(0,7,bw*bh)
        cnt[rng.random(bw*bh)<.45]=0
        cnt[::4]=1
        if case==13:cnt.fill(0)
        if case==14:cnt.fill(1)
        if case==15:cnt.fill(3)
        itype=['i4','i8','u4'][case%3]
        first=np.insert(cnt.cumsum(dtype=itype),0,0)
        ftype=['f4','f8'][(case//2)%2]
        floor=rng.choice([-100,-5.0000001,-5,-4.9999999,-1.50,0,1.4999999,1.50,1.5000001,9,130],int(first[-1])).astype(ftype)
        ceil=rng.choice([1.45,1.4499999,1.4500001,50,-60],len(floor)).astype(ftype) if case%2 else None
        oy=rng.integers(-1,2,2)
        cx=(rng.uniform(-2,bw+1,n)*cs+oy[0]).astype(ftype)
        cz=(rng.uniform(-2,bh+1,n)*cs+oy[1]).astype(ftype)
        cy=rng.choice([-5,-.01,0,.01,5],n).astype(ftype)
        if case==0:cx[:90000]=-300 # retain enough active to exercise all chunks
        data=dict(cx=cx,cy=cy,cz=cz,ox=oy[0],oz=oy[1],cs=cs,bw=bw,bh=bh,first=first,floor=floor,ceil=ceil)
        threshold=5 if case<16 else 6.75
        stock=before(SimpleNamespace(**data),threshold)
        seen+=np.bincount(stock,minlength=3)
        for fn in (after,with_sparse):
            b=SimpleNamespace(**data)
            r=fn(b,threshold)
            assert r.dtype==stock.dtype and np.array_equal(stock,r),case
            assert fn(b,threshold) is r
        total+=n
    assert seen.min()>0
    # Sparse mock of a very large map. Refuse any whole-column operation.
    class Sparse:
        def __getitem__(self,k):
            assert isinstance(k,np.ndarray) and k.size<=65536
            return (k//2500000).astype('i4')
    big=SimpleNamespace(cx=np.arange(91000)%16500,cy=np.zeros(91000),cz=np.full(91000,700),
        ox=0.,oz=0.,cs=.25,bw=22000,bh=20000,first=Sparse(),floor=np.zeros(200,'f4'),ceil=None)
    assert not after(big).any()
    print('PASS original vs compact',total,'polygons, tiers',*seen,'and 440M-cell sparse index, 65536 sample cap')
if __name__=='__main__':test()
