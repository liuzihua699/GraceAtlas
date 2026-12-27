"""Shorten lifetime of NumPy scratch arrays in a large, upstream search routine.

The caller pins the exact version by SHA-256. Use the *original* source
locations. No change to graph edges, costs, routes or numerical operations.
Only clear fast locals at unconditional statement boundaries on the current branch, after their
last use. Cell and free variables are never modified. Inner loops, the
pathfinding retries and the contents of references are left untouched.
"""
import ast
import types
import dis

# Release the concatenation inputs, temporary geometry filters, flood
# fill arrays, and edge sort keys before allocating the next batch.
SITES={
    6660: 'seld ord_kd kds kd k_dt k_ds dw_dt dw_ds dw_d dv_dt dv_ds dv_d du_dt du_ds du_d c_n az1 az0 ay1 ay0 ax1 ax0',
    6901: 'raz1 raz0 ray1 ray0 rax1 rax0 rw_int rv_int ru_int rev_int_w_raw',
    7075: 'base_s base_d base_w bs_order bs_x_sub bs_x_sorted sub_chunks sub_sort w_ri_cp w_orig_c near_step_poly',
    8039: 'p_orig p_fn p_tn p_ty p_st p_ax p_ay p_az p_bx p_by p_bz '
          '_clz _clx _hit_gn l_tb_s m_s fp_raw_s tp_raw_s tb_loc_s bx_ms bz_ms tp_mapped_s fn_s tn_s ty_s st_s cond_s keep_s',
    8443: 'tsd_state tsd_new keep_dl pre_du fn_pre cx_pre cz_pre in_du_box fn_d tn_d ax_d ay_d az_d bx_d by_d bz_d '
          'lk_x0 lk_x1 lk_z0 lk_z1 lk_y0 lk_y1 cand_li_sub li_sub c1_w a_w b_w c2_w w_mask walking rises '
          'nw_cand0 vias_mask oi_nw in_vm has_via_nw dh_nw0 nw_cand _ax_mod _az_mod _bx_mod _bz_mod '
          '_near_tile_seam dy_nw0 _is_sloped_stair nw_short nws_orig nws_state nws_new nws_vals '
          'nws_valid unk_s_pos us_cand ax_s ay_s az_s bx_s_a by_s_a bz_s_a tx_sa tz_sa tx_sb tz_sb tx_sm tz_sm '
          'cov_a cov_b cov_m bad_a bad_b bad_m bad_w all_cov_s nw_orig nw_state nw_new st_vals '
          'nw_valid unk_pos unk_cand unk_valid a_nw b_nw',
    8469: '_bz_gw _by_gw _bx_gw _az_gw _ay_gw _ax_gw _m_ow',
    8549: 'pen_drop dz_raw_drop dz_drop_sub is_non_spring_jump_drop cand_tj_mask cand_jump_mask _m_858 keep_fn_all',
    8600: 'geo_lw_cache clr st_k _ow_up_mask _ow_onfoot_edge no_ride miss_glw fn_m tn_m ax_m ay_m az_m bx_m by_m bz_m wm_m lw_base pen d_m',
    8690: 'occ_g mx_ci mz_ci ix0 ix1 iz0 iz1 ix_l iz_l gx_c mz_c_arr ord_2d cand_s gx_s nw_s '
          'wm_s dx_s dy_s dz_s gx_u gx_st gx_cnt gv gs gc gx_ranges walk_mask mlk_z_all mlk_x_all non_walk_lk',
    8913: 'dw_s block3_mask need_fl nd_s in_fl_box fl_loc_by_tile fl_cells seeds_ci full_mask_ci full_ci '
          'fl_nodes fl_remap fl_s_chunks fl_d_chunks fl_w_chunks u_ptr blk_fl_map ru_t rv_t '
          'm_f starts counts g_st offs_f sa_pm da_pm wa_pm ru_p rv_p m_f2 m_fs m_fs2 WG_fl '
          'ws_fl wd_fl ww_fl cs_f cd_f cw_f p_idx_fl d_fl1 d_fl2 u_ok_a v_ok_a trig_v_nodes trig_u_nodes sec_arr sec_fl',
    8966: 'ri_w ex_s_list ex_d_list ex_w_list xs_parts xd_parts xw_parts sa_x da_x wa_x m_x',
    9131: 'tile_adj_d tile_adj_w tile_adj_kloc ts_entries ts_by_bi k_loc_full ent node_ok node_ok_b '
          'ri_keep_s ri_keep_d ri_keep_w m_ri kx ox kxs dx_f kpx selx kx_u dupx grpx '
          'tile_bounds dx_sl same_t sub_c da_ent dir_kloc_ref u_loc_c v_loc_c kx_loc kx_c k_loc dv_s_e '
          'u_ptr_e st_u deg_u hit_pos rem p_r eq_r rem_hi idx_hi pos_hi pos_hi_s eq_hi hit_m w_f64 '
          'k_sub k_probe pos_m pos_safe sa_sel da_sel wa_sel xs_e xd_e xw_e sx_u dx_u wx_u keep_x',
}
def codes(c):
    yield c
    for sub in c.co_consts:
        if isinstance(sub,types.CodeType): yield from codes(sub)

def release(raw):
    code=compile(raw,'ernav_router.py','exec')
    func='_plan_with_half_width'
    f,=[node for node in ast.walk(ast.parse(raw)) if isinstance(node,ast.FunctionDef)and node.name==func]
    c,=[q for q in codes(code) if q.co_name==func]
    assert not set(c.co_names)&{'locals','exec','eval','vars','_getframe'}
    lines=raw.splitlines(keepends=True)
    boundary={x.lineno for x in f.body}
    fast=set(c.co_varnames)-set(c.co_cellvars)-set(c.co_freevars)-set(c.co_varnames[:c.co_argcount])
    # Check liveness in the AST *and* actual compiled instructions. Even if a
    # nested function outlives its declaration we cannot affect its captures.
    uses={name:0 for name in fast}
    for node in ast.walk(f):
        if isinstance(node,ast.Name) and node.id in fast:
            uses[node.id]=max(uses[node.id],node.end_lineno)
    for op in dis.get_instructions(c):
        if 'FAST' in op.opname and op.argval in fast:
            uses[op.argval]=max(uses[op.argval],op.positions.end_lineno or 0)
    done=set()
    for line,selected in sorted(SITES.items(),reverse=True):
        assert line in boundary and lines[line-1].startswith(b'            ')
        group=[name for name in selected.split()if name in fast and 0<uses[name]<line]
        assert len(group)>4 and not set(group)&done,(line,group)
        done.update(group)
        new=['# GraceAtlas: release scratch arrays after their last use.']
        for k in range(0,len(group),8):
            new.append(' = '.join(group[k:k+8])+' = None')
        lines.insert(line-1,''.join('            '+s+'\r\n'for s in new).encode('ascii'))
    # Sorted cross-tile edges and the alternate sort live on opposite arms
    # of the same if. At keep_x the true arm is done with its sort inputs.
    # Check that arm AND all code after the entire if before releasing them.
    branch,=[node for node in f.body if node.lineno==8966]
    assert isinstance(branch,ast.If) and branch.orelse
    spot,=[n for n in branch.body if n.lineno==8987]
    assert isinstance(spot,ast.Assign) and spot.targets[0].id=='keep_x'
    scratch='xs_e xd_e xw_e ox kxs kx dx_f kpx selx dupx grpx'.split()
    assert set(scratch)<=fast
    for node in [*branch.body,*(n for n in f.body if n.lineno>branch.lineno)]:
        if node.lineno>=spot.lineno:
            assert not any(isinstance(n,ast.Name) and n.id in scratch for n in ast.walk(node))
    answer=b''.join(lines)
    place=b'                keep_x = None\r\n'
    assert answer.count(place)==1
    result=answer.replace(place,b'                '+b' = '.join(s.encode('ascii') for s in scratch)+b' = None\r\n'+place)
    revised,=[q for q in codes(compile(result,'ernav_router.py','exec')) if q.co_name==func]
    assert set(revised.co_varnames)==set(c.co_varnames) and revised.co_freevars==c.co_freevars and revised.co_cellvars==c.co_cellvars
    return result
