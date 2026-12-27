"""Treat exact recorded slab failures separately from ordinary drops."""
from functools import cache
import json,math
from paths import root

@cache
def slabs():
    guide=root/'engine/WitcherGuide/app/data/guides'
    data=json.loads((guide/'collapse-floors.json').read_bytes())
    links=json.loads((guide/'traversal-links.json').read_bytes())['links']
    reviewed={}
    for floor in data['floors']:
        m=floor['map'];stand=floor['stand'];landing=floor['landing']
        for r in links:
            if r['map']!=m or r['status']!='released' or not r.get('scriptedFall'):continue
            nodes=r.get('points',[])
            for i,kind in enumerate(r.get('segmentKinds',[])):
                if kind!='drop_move' or nodes[i][1]-nodes[i+1][1]<18:continue
                if math.dist(landing,nodes[i+1])>.05 or not any(math.dist(stand,n)<.05 for n in nodes[:i+1]):continue
                reviewed[floor['part']]=(m,nodes[i],nodes[i+1])
    return reviewed

def slab(m,p,q):
    if p[1]-q[1]<18:return False
    return any(world==m and math.dist(p,a)<.16 and math.dist(q,b)<.16 for world,a,b in slabs().values())

# The registry is shared between the offline packer and the native look-ahead.
# Only an exact, directional pair in a named released move may explain a gap.
fallen={'drop','drop_move','collapse','ledge_check'}
rides={'lift','lift_a','lift_b'}
mounted={'mount_jump','torrent_jump'}
@cache
def registry():
    guide=root/'engine/WitcherGuide/app/data/guides'
    entries={}
    def add(m,p,q,tag,source):
        assert len(p)==len(q)==3 and all(math.isfinite(n) for n in p+q)
        key=m,tuple(p),tuple(q)
        if key in entries: assert entries[key]==(tag,source),key
        entries[key]=tag,source
    for m,p,q in slabs().values():add(m,p,q,'collapse','fall')
    stories={
        'claude.fw-20261102-gaol-collapse-41007270-f1':'collapse',
        'claude.fw-20261107-190327-fae89f08-73504-f1':'collapse',
        'claude.fw-20261107-190327-fae89f08-1030-73504-f1':'collapse',
        'collapse.tower-caelid.east-beam-v3':'beam',
        'agy.fw.divine_tower_caelid_20261125.beam_east_beam_228':'beam',
        'zy.m43_01.fog-pit-fall':'dragon_pit',
        'claude.fw-20261103-100357-b431709e-43017040-f1':'dragon_pit',
        'zy.m22_00.bull-horn-leap':'horn_pit',
        'zy.m61_45_47.spring-hall-fall':'hall_wind',
    }
    links=json.loads((guide/'traversal-links.json').read_bytes())['links']
    for r in links:
        if r['status']=='released' and r.get('protectedFall') and r.get('kind')in ('mount_jump','drop_move'):
            assert r['map'].startswith(('m60_','m61_'))
            pts=r.get('points')or [r['from'],r['to']]
            if r['id']=='limgrave.seaside-beach.spring-cushion-drop':
                assert '1043352500' in str(r['protectedFall']) and 'field.gravitas' in r['goalIds']
            for a,b,t in zip(pts,pts[1:],r.get('segmentKinds') or [r['kind']]):
                if t in ('drop','drop_move','mount_jump')and (len(pts)<15 or a[1]-b[1]>13):
                    add(r['map'],a,b,'spring_landing','wind')
            if len(pts)>2:add(r['map'],r['from'],r['to'],'spring_landing','wind')
            continue
        if r['id']=='claude.m21_01-zy-p14-hyde-lift-top':
            assert r['status']=='released' and r['map']=='m21_01_00_00'
            assert r['segmentKinds']==['jump','walk_gap','jump','walk_gap']
            a,b=r['points'][1:3]
            assert a[0::2]==b[0::2] and 31.7<b[1]-a[1]<31.9
            add(r['map'],a,b,'lift_roof','roof')
            continue
        if r['id']=='claude.m20_01-zy-p18-h2.drop_move-0-25':
            assert r['status']=='released' and '窗洞'in r['instruction']
            add(r['map'],r['from'],r['to'],'sill','run')
            continue
        if r['id']=='ernav.e11.inquisition.collapse-floor-drop':
            assert r['status']=='released' and r['fieldVerified'] and r['segmentKinds']==['walk_gap','drop_move']
            add(r['map'],r['points'][1],r['points'][2],'collapse','fall')
            continue
        if r['id'] not in stories:continue
        assert r['status']=='released' and r.get('scriptedFall')
        pts=r.get('points') or [r['from'],r['to']]
        a,b=next((a,b)for a,b in zip(pts,pts[1:])if a[1]-b[1]>13)
        add(r['map'],a,b,stories.pop(r['id']),'fall')
    assert not stories
    cycles=json.loads((guide/'cyclic-transports.json').read_bytes())
    for row in next(x for x in cycles.values() if isinstance(x,list)and x and isinstance(x[0],dict)and 'map' in x[0]):
        assert row['status']=='source_reviewed'
        key=row['id'];pts=row.get('points')or [row['from'],row['to']]
        for idx,(a,b) in enumerate(zip(pts,pts[1:])):
            source='ride'
            if key=='blackknife-guillotine-ride':name='guillotine'
            elif key.startswith('altus.wyndham-trap'):name='rising_floor'
            elif key.startswith('academy.waterwheel.'):name='wheel'
            elif key.startswith('m40_01.trap-') or key.startswith('zy.m40.board-'):name='spike_board'
            elif key=='m41_00.pit-cage-drop':
                name='cage_roof' if idx<2 else 'jar_floor'
                if idx in (1,3):source='cage'
            elif key=='m41_00.jar-board':name='jar_board'
            elif key=='zy.m41.great-jar-lift':name='jar_lift'
            elif key=='m41_00.cliff-bowl-columns-drop':name='bowl_pillar' if idx<3 else 'column_floor'
            elif key.startswith('m41_00.'):name='bowls'
            else:continue
            add(row['map'],a,b,name,source)
    return [(m,p,q,k,t)for (m,p,q),(k,t)in entries.items()]

@cache
def groups(m):return [(p,q,k,t)for world,p,q,k,t in registry() if world==m]
@cache
def known():return {k for _,__,___,k,t in registry()}
def movement(m,p,q,kind):
    if kind not in fallen and kind not in rides and kind not in mounted and kind not in ('jump','walk_gap')and kind not in known():return None
    for a,b,k,t in groups(m):
        if math.dist(p,a)>=.16 or math.dist(q,b)>=.16:continue
        if kind==k or t=='wind' and kind in mounted or t=='run' and kind=='jump' or t=='roof' and kind=='walk_gap' or t not in ('ride','roof') and kind in fallen or t in ('ride','cage') and kind in rides:return k
    return None

def reviewed(m,pts,actions,i):
    for a,b,k in actions:
        if a<i<=b and (k in fallen or k in mounted or k in known()or k=='walk_gap'):
            exact=movement(m,pts[i-1],pts[i],k)
            if exact and movement(m,pts[a],pts[b],k)==exact:return True
    return False

def tag(m,pts,actions):
    out=[]
    for a,b,kind in actions:
        new=movement(m,pts[a],pts[b],kind)
        if new:kind=new
        elif kind in known():raise ValueError('unregistered special move')
        out.append((a,b,kind))
    return out

def host_data():
    rows=[[m,p,q,k,t]for m,p,q,k,t in registry()]
    return '[\n'+',\n'.join(json.dumps(row,separators=(',',':'))for row in rows)+'\n]\n'
if __name__=='__main__':
    import sys
    f=root/'source/host/verified-actions.json'
    data=host_data()
    if '--write' in sys.argv:f.write_text(data,encoding='utf8')
    assert data==f.read_text(encoding='utf8')
    print(len(registry()),'pairs',len(known()),'moves',len(slabs()),'slabs')

