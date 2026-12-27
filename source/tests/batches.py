"""Compare every output buffer of the original edge builder to the bounded one."""
import os,sys,hashlib,gc,copy
from pathlib import Path
from textwrap import indent,dedent
from types import SimpleNamespace
import numpy as np

ROOT=Path(__file__).resolve().parents[2]
APP=ROOT/'work/isolated/engine/WitcherGuide/app'
assert __debug__ and (APP/'ATLAS_MOCK_ONLY').exists()
os.chdir(APP)
sys.path[:0]=[str(ROOT/'source/navigation'),str(APP/'navigation')]
import batch_costs as bc
import ernav_router as router
import ernav_stages as stages

def functions():
    raw=bc.baseline(APP)
    dst=bc.optimize(raw).decode('utf8')
    names='cost_full, w_dcy, steep_sill_mask, cell_order, cell_key_sorted, arc_x_lo, arc_x_hi, mid_x_f32, mid_y, mid_z_f32, dedup_idx'
    old=indent(dedent('\n'.join(raw.decode('utf8').splitlines()[829:1029])),'    ')
    new=dst.split('if not loaded_static:\r\n        if nbase:\r\n',1)[1].split('        else:\r\n',1)[0]
    env=dict(vars(stages))
    head=dst.index('# GraceAtlas local change.')
    exec(dst[head:dst.index('def _get_mesh_base_cache',head)],env)
    for name,body in [('reference',old),('bounded',indent(dedent(new),'    '))]:
        exec(f'''def {name}(mesh):
    centres, src, dst = mesh.centres, mesh.src, mesh.dst
    nbase = len(src)
    nwalk = nbase - mesh.ledges_used
{body}
    return {names}
''',env)
    return env['reference'],env['bounded'],names.split(', ')

def synthetic(walks,jumps,dtype):
    rng=np.random.default_rng(828)
    coords=(rng.integers(-1000,1000,size=(2000,3))*.25).astype(dtype)
    s=rng.integers(0,len(coords),walks+jumps,dtype=np.int32)
    t=rng.integers(0,len(coords),walks+jumps,dtype=np.int32)
    # Stable sort and duplicate edges across two batches.
    if walks>bc.STEP:
        s[bc.STEP:]=s[:len(s)-bc.STEP].copy()
        t[bc.STEP:]=t[:len(t)-bc.STEP].copy()
    marks=np.stack([coords[s[walks:]],coords[t[walks:]]],axis=1).astype('f8')
    kinds=np.resize(np.array(['drop','walk','jump_gap','jump_up','spring','spring_drop']),jumps)
    block=SimpleNamespace(poly_offsets=np.array([0,1000,2000]),n=len(coords),region_cells=rng.integers(1,200,len(coords)),clr=rng.integers(0,4,len(coords)))
    return SimpleNamespace(src=s,dst=t,centres=coords,ledges_used=jumps,ledge_anchors=marks,ledge_kind=kinds,
      ledge_drop=marks[:,0,1]-marks[:,1,1],block=block,sub_mids=('m10_00_00_00','m12_02_00_00'),offset=np.zeros(3))

def compare_graphs():
    raw=bc.baseline(APP)
    patched=bc.optimize(raw).decode('utf8')
    env=dict(vars(stages))
    env['csr_matrix']=stages.csr_matrix
    head=patched.index('# GraceAtlas local change.')
    exec(patched[head:patched.index('def _get_mesh_base_cache',head)],env)
    original=indent(dedent('\n'.join(raw.decode('utf8').splitlines()[3051:3118])),'    ')
    assert 'if not len(src)' in original
    fn=patched.split('def _atlas_graph(',1)[1].split('):',1)[0]
    exec(f'''def _upstream({fn}):
{original}
    return graph, code
''',env)
    rng=np.random.default_rng(90223)
    checks=0
    for nodes,arcs,splits,dynamic in [(2,0,0,0),(11,0,0,5),(19,5,25,0),(23,84,9,17),
             (300,3912,0,0),(300,3912,4000,4000),(bc.STEP+7,305000,206,906)]:
        keys=np.unique(rng.integers(0,nodes*nodes,arcs,dtype='i8'))
        src=(keys//nodes).astype('i4')
        dst=(keys%nodes).astype('i4')
        used=np.arange(len(keys),dtype='i4')
        costs=rng.random(len(keys))
        s=rng.integers(0,nodes,splits+dynamic,dtype='i4')
        t=rng.integers(0,nodes,splits+dynamic,dtype='i4')
        size=min(len(keys),len(s)//2)
        s[:size]=src[:size]
        t[:size]=dst[:size]
        inc=np.arange(len(keys),len(keys)+splits,dtype='i8')
        values=rng.random(splits+dynamic)
        for banned in [set(),{2,5,7,83,113},set(range(min(110,arcs+splits+dynamic)))]:
            args=(src,dst,costs,used,banned,s[splits:].tolist(),t[splits:].tolist(),values[splits:].tolist(),inc,
                  s[:splits],t[:splits],values[:splits],len(keys)+splits,[None]*dynamic,nodes)
            a=env['_upstream'](*args)
            g,mc=env['_atlas_graph'](*args)
            if isinstance(a,dict):
                assert a['state']=='disconnected' and g is None and mc is None
            else:
                ref,rc=a
                assert g.has_canonical_format and g.shape==ref.shape
                for x,y in [(g.indptr,ref.indptr),(g.indices,ref.indices),(g.data,ref.data),(mc,rc)]:
                    assert x.dtype==y.dtype and x.tobytes()==y.tobytes()
                for graph,dest in [(ref,'expected'),(g,'real')]:
                    env[dest]=stages.dijkstra(graph,directed=True,indices=1,return_predecessors=True)
                assert all(np.array_equal(x,y) for x,y in zip(env['expected'],env['real']))
            checks+=1
    print('PASS',checks,'graph, codes, Dijkstra predecessors and distances including dynamic/duplicate edges',flush=True)

def main():
    compare_graphs()
    before,after,keys=functions()
    total=0
    def check(label,m):
        nonlocal total
        a=before(m)
        b=after(m)
        assert len(a)==len(b)==len(keys)==11
        dig=hashlib.sha256()
        for k,x,y in zip(keys,a,b):
            assert x.shape==y.shape and x.dtype==y.dtype and x.tobytes()==y.tobytes(),(k,x.shape,y.shape,x.dtype,y.dtype,np.flatnonzero(x!=y)[:5])
            dig.update(y.tobytes())
        total+=len(m.src)
        print(label,'edges',len(m.src),'ledges',m.ledges_used,'steep',int(a[2].sum()),dig.hexdigest(),flush=True)
    for n,l,d in [(0,907,'f8'),(1,0,'f4'),(bc.STEP,7135,'f8'),(bc.STEP*2+43,18377,'f4')]:
        check('synthetic',synthetic(n,l,d))
    for mid in ['m30_13_00_00','m31_21_00_00','m10_00_00_00']:
        original=router._get_dungeon_mesh(mid)
        assert original is not None,mid
        m=copy.copy(original)
        cut=len(m.src)-m.ledges_used
        assert cut>0
        # Repeat real arcs around cutovers and compare computation on a
        # complete dungeon. Bound this test even if the upstream mesh changes.
        stride=max(1,cut//280000)
        for key in ('src','dst'):
            a=getattr(m,key)
            part=a[:cut:stride]
            walk=np.resize(part,max(2*bc.STEP+29,len(part)))
            setattr(m,key,np.concatenate((walk,a[cut:])))
        check(mid,m)
        del m,original
        router._CACHE.clear()
        gc.collect()
    print('PASS',total,'arc evaluations, 11 byte-identical arrays per fixture',flush=True)
if __name__=='__main__':main()
