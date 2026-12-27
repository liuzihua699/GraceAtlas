"""Keep ERNav's complete cliff disks without indexing every empty grid cell.

The old lookup expands two float32 arrays, two booleans and an integer for
every cell. Deep maps have many empty areas. For large grids do the very same
lookups in bounded batches only where a polygon actually asks for a sample.
No offsets, tiers, collision checks, geometry or prices change.
"""
def reduce_cliff_index(source):
    # corridors.optimize has already pinned the complete original by SHA-256.
    prefix=b'def _compute_poly_cliff_tiers('
    next_func=b'def voxel_walkable_floor_at('
    assert source.count(prefix)==source.count(next_func)==1
    lo=source.index(prefix)
    hi=source.index(next_func,lo)
    orig=source[lo:hi].decode('utf8')
    assert '\r\n' in orig
    text=orig.replace('\r\n','\n')
    def sub(old,new):
        nonlocal text
        assert text.count(old)==1,old[:80]
        text=text.replace(old,new)
    a=text.index('    cnt_all = first[1:] - first[:-1]')
    b=text.index('\n\n    d_thr =',a)
    setup=text[a:b]
    sub(setup,'''    # GraceAtlas: defer a wide grid's single-cell index until a sample is needed.
    sparse_cells = n_cells >= 4194304
    if not sparse_cells:
'''+'\n'.join('    '+s for s in setup.splitlines()))
    sub('        gx = gx0[active_idx] + dgx','''        if sparse_cells and len(active_idx) > 65536:
            chunks_hit = np.empty(len(active_idx), dtype=bool)
            for a0 in range(0, len(active_idx), 65536):
                part = slice(a0, a0 + 65536)
                chunks_hit[part] = _check_offset(dgx, dgz, active_idx[part])
            return chunks_hit
        gx = gx0[active_idx] + dgx''')
    sub('        is_s = single_mask[cid]','''        if sparse_cells:
            counts_here = first[cid + 1] - first[cid]
            is_s = counts_here == 1
        else:
            is_s = single_mask[cid]''')
    a='            is_cliff = (s_flr[cid_s] < ys - d_thr) & (s_ceil[cid_s] >= ys + c_off)'
    sub(a,'''            if sparse_cells:
                ik = first[cid_s]
                raw_floor = flr_c[ik]
                raw_ceil = ceil_c[ik] if ceil_c is not None else (raw_floor + np.float32(100.0))
                # Match conversion on assignment into the original float32 buffers.
                is_cliff = (np.asarray(raw_floor, dtype=np.float32) < ys - d_thr) & (np.asarray(raw_ceil, dtype=np.float32) >= ys + c_off)
            else:
    '''+a)
    sub('        is_m = multi_mask[cid]','        is_m = (counts_here > 1) if sparse_cells else multi_mask[cid]')
    sub('            cnt_mp = cnt_all[cid_m]','            cnt_mp = counts_here[mp] if sparse_cells else cnt_all[cid_m]')
    return source[:lo]+text.replace('\n','\r\n').encode('utf8')+source[hi:]
