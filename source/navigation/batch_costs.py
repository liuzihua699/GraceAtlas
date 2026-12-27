"""Limit temporary edge arrays during initial ERNav dungeon cost calculation.

Transform the exact 0.2.34 engine shipped in this local installation. The
arithmetic, clearance rules, global ordering and cache format are upstream.
Ledges stay in one block so all submap and door decisions are unchanged.
"""
from pathlib import Path
from textwrap import indent, dedent
from corridors import ROOT, sha

ORIGINAL = '1f0afa4124e1cbc2c3315d5ef07330bbb619e0b1329644e49f72f856669bad69'
STEP = 98_304

def baseline(app):
    original=ROOT/'work/release-code/ernav-stages-0.2.34.py'
    if not original.exists():
        raw=(app/'navigation/ernav_stages.py').read_bytes()
        assert sha(raw)==ORIGINAL
        original.parent.mkdir(parents=True,exist_ok=True)
        original.write_bytes(raw)
    raw=original.read_bytes()
    assert sha(raw)==ORIGINAL
    return raw

def optimize(raw):
    if not __debug__ or sha(raw)!=ORIGINAL:
        raise RuntimeError('Unrecognized navigation stages')
    lines=raw.decode('utf8').splitlines(keepends=True)
    def block(start,end,spaces=4):
        return indent(dedent(''.join(lines[start-1:end]).replace('\r\n','\n')),' '*spaces)
    assert lines[744].startswith('def _get_mesh_base_cache')
    assert 'if mesh.ledges_used:' in lines[921]
    assert 'dedup_idx = ' in lines[1028]
    walk=block(830,921)
    ledge=block(922,1009)
    for k in ('cs','cd'):
        ledge=ledge.replace(k+'[nwalk:, 1]',k+'[:, 1]').replace(k+'[nwalk:]',k)
    ledge=ledge.replace('    if mesh.ledges_used:\n',
         '    if mesh.ledges_used:\n        cs = mesh.centres[src[nwalk:]]\n        cd = mesh.centres[dst[nwalk:]]\n')
    coords=block(1011,1018,8)+block(1021,1022,8)
    arrays='cell_order, cell_key_sorted, arc_x_lo, arc_x_hi, mid_x_f32, mid_y, mid_z_f32'
    for k in ('arc_x_lo','arc_x_hi','mid_x_f32','mid_y','mid_z_f32','cell_key'):
        assert coords.count(k+' = ')==1
        coords=coords.replace(k+' = ',k+'[part] = ')
    helpers=f'''# GraceAtlas local change. Keep intermediates bounded on large shared maps.
_ATLAS_EDGES = {STEP}


def _atlas_walk_batch(mesh, src, dst):
    centres = mesh.centres
    nwalk = len(src)
{walk}    return cost_full, w_dcy, steep_sill_mask


def _atlas_costs(mesh, src, dst, nwalk):
    dtype = mesh.centres.dtype
    cost_full = np.empty(len(src), dtype=dtype if dtype.kind == "f" else np.float64)
    w_dcy = np.empty(nwalk, dtype=np.float32)
    steep_sill_mask = np.empty(nwalk, dtype=bool)
    for i in range(0, nwalk, _ATLAS_EDGES):
        _planner_checkpoint()
        part = slice(i, min(i + _ATLAS_EDGES, nwalk))
        cost_full[part], w_dcy[part], steep_sill_mask[part] = _atlas_walk_batch(mesh, src[part], dst[part])
{ledge}    return cost_full, w_dcy, steep_sill_mask


def _atlas_cells(centres, src, dst):
    n = len(src)
    mid_x_f32, mid_y, mid_z_f32, arc_x_lo, arc_x_hi = (np.empty(n, np.float32) for _ in range(5))
    cell_key = np.empty(n, np.int64)
    for i in range(0, n, _ATLAS_EDGES):
        _planner_checkpoint()
        part = slice(i, min(i + _ATLAS_EDGES, n))
        cs, cd = centres[src[part]], centres[dst[part]]
{coords}{block(1019,1020)}    return {arrays}


def _atlas_unique(src, dst, cost_full):
{block(1024,1029)}    return dedup_idx


'''
    main=f'''            cost_full, w_dcy, steep_sill_mask = _atlas_costs(mesh, src, dst, nwalk)
            _planner_checkpoint()
            dedup_idx = _atlas_unique(src, dst, cost_full)
            _planner_checkpoint()
            {arrays} = _atlas_cells(centres, src, dst)
            _planner_checkpoint()
'''
    def fix(s):return s.replace('\n','\r\n') if b'\r\n'in raw else s
    # Sorted, unique edges are already available. Build a CSR row pointer
    # directly and let the merge temporaries die before entering Dijkstra.
    assert 'if not len(src)' in lines[3114] and 'graph = csr_matrix' in lines[3117]
    merge=block(3052,3114)
    oldkey='b_keys = b_src.astype(np.int64) * stride_m + b_dst.astype(np.int64)'
    assert merge.count(oldkey)==2
    merge=merge.replace(oldkey,'b_keys = _atlas_pair_keys(b_src, b_dst, stride_m)',1)
    merge=merge.replace(oldkey,'# Same base keys as the collision check above.')
    merge=merge.replace('                src = np.insert(b_src, ins, d_src)',
                        '                del b_keys\n                src = np.insert(b_src, ins, d_src)')
    assert 'del b_keys' in merge
    argument_lines='src_base, dst_base, cost_base, used, exclude_codes, a_list, b_list, weight_list, inc_used, inc_src, inc_dst, inc_cost, nbase, extras, total_nodes'
    helpers+=f'''def _atlas_pair_keys(src, dst, stride):
    keys = src.astype(np.int64)
    keys *= stride
    keys += dst
    return keys


def _atlas_graph({argument_lines}):
{merge}    if not len(src):
        return None, None
    del b_src, b_dst, b_cost, b_code
    if len(src) >= 2**31 or total_nodes >= 2**31:
        return csr_matrix((cost, (src, dst)), shape=(total_nodes, total_nodes)), code
    indptr = np.empty(total_nodes + 1, dtype=np.int32)
    for i in range(0, total_nodes + 1, _ATLAS_EDGES):
        _planner_checkpoint()
        stop = min(total_nodes + 1, i + _ATLAS_EDGES)
        indptr[i:stop] = np.searchsorted(src, np.arange(i, stop, dtype=src.dtype))
    graph = csr_matrix((cost, dst, indptr), shape=(total_nodes, total_nodes), copy=False)
    if not graph.has_canonical_format:
        graph = csr_matrix((cost, (src, dst)), shape=(total_nodes, total_nodes))
    return graph, code


'''
    dijkstra=f'''        graph = code = parent = distances = None
        graph, code = _atlas_graph({argument_lines})
        if graph is None:
            return {{"state": "disconnected", "points": [], "actions": []}}
'''
    out=''.join(lines[:744]+[fix(helpers)]+lines[744:829]+[fix(main)]+lines[1029:3051]+[fix(dijkstra)]+lines[3118:]).encode('utf8')
    compile(out,'ernav_stages.py','exec')
    return out

def prepare(app):
    target=app/'navigation/ernav_stages.py'
    assert app.resolve() in target.resolve().parents
    pristine=baseline(app)
    patched=optimize(pristine)
    current=target.read_bytes()
    prior_test=(app/'ATLAS_MOCK_ONLY').exists() and sha(current)=='78ed1bc86bd802ad159c0c5f45bb5b50d28ea1d5906c480dc13552b5d0bbc1de'
    assert current in (pristine,patched) or prior_test
    if current!=patched:
        tmp=target.with_suffix('.atlas.tmp')
        tmp.write_bytes(patched)
        tmp.replace(target)
    return sha(patched)
