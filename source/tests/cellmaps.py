"""No player data. Compare the strip decoder to an unmodified 0.2.34 decoder."""
from pathlib import Path
import gc,sys,struct,hashlib,time
root=Path(__file__).resolve().parents[2];app=root/'engine/WitcherGuide/app'
sys.path[:0]=[str(root/'source/navigation'),str(app/'navigation')]
import numpy as np
import slim_formats as sf
import atlas_cellmaps as compact
start=time.monotonic()
src=app/'ernav/data/navblocks-cave/blocks'
scratch=root/'work/temp'
def compare(bdir):
    block=sf.decode_block_eblk((bdir/'block.eblk').read_bytes())
    enc=(bdir/'cellmap.ecmp').read_bytes()
    raw=[block[k]for k in ('rx','rz','rw','rh','cy')]
    ref=sf.decode_cellmap_ecmp(enc,*raw)
    for poly in (False,True):
        got=compact.decode(sf,enc,*raw,poly,scratch)
        assert got[:2]==ref[:2] and got[2].tobytes()==ref[2].tobytes()
        for k in ['floor','ceil','poly']:
            if poly or k!='poly':assert got[3][k].tobytes()==ref[3][k].tobytes(),(bdir,k)
            else:assert (got[3]['poly']==-1).all()
    return len(got[3])
def large(key):
    print('Opening',key,flush=True)
    bdir=src/key
    block=sf.decode_block_eblk((bdir/'block.eblk').read_bytes())
    raw=[block[k]for k in ('rx','rz','rw','rh','cy')]
    del block;gc.collect()
    enc=(bdir/'cellmap.ecmp').read_bytes()
    w,h,a,c=compact.decode(sf,enc,*raw,True,scratch)
    print('Expanded',key,len(a),len(c),round(time.monotonic()-start,2),flush=True)
    assert len(a)==w*h+1 and a[-1]==len(c) and a[0]==0
    for s in range(0,len(a)-1,compact.BLOCK):
        assert (np.diff(a[s:s+compact.BLOCK+1])>=0).all()
    assert np.isfinite(c['floor']).all() and np.isfinite(c['ceil']).all()
    assert c['poly'].max()<len(raw[0]) and c['poly'].min()>=-1
    # A sparse sample independently checks rectangle containment at all depths.
    for s in range(0,len(c),compact.BLOCK):
        ids=np.arange(s,min(s+compact.BLOCK,len(c)),71)
        p=c['poly'][ids];keep=p>=0
        loc=np.searchsorted(a,ids[keep],side='right')-1
        x,z=loc%w,loc//w
        p=p[keep];rx,rz,rw,rh,_=raw
        assert np.all((rx[p]<=x)&(x<rx[p]+rw[p])&(rz[p]<=z)&(z<rz[p]+rh[p]))
    print('PASS large',key,w,h,len(c),hashlib.sha256(memoryview(c).cast('B')).hexdigest()[:24],flush=True)

if __name__=='__main__':
    mode=sys.argv[1]
    if mode=='small':
        compact.STRIP=64000;compact.BLOCK=53762
        maps=[]
        for d in sorted(src.iterdir()):
            p=d/'cellmap.ecmp'
            if not p.is_file():continue
            with p.open('rb')as f:_,w,h,n,sky,bits,mismatch,flags=struct.unpack('<8sIIIIIII',f.read(36))
            if not flags and 110000<w*h<2600000:maps.append((w*h,d))
        pick=sorted(maps)[::max(1,len(maps)//9)][:10]
        assert len(pick)>=7
        total=sum(compare(path)for size,path in pick)
        print('PASS lossless comparison',len(pick),'dungeons',total,'floors',round(time.monotonic()-start,2),'s',flush=True)
    elif mode=='large':
        for code in ['m12_02_00_00','m12_05_00_00','m22_00_00_00']:
            large(code);gc.collect()
    else:raise ValueError(mode)
