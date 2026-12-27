"""Check the exact scope of the v0.2.34 fallback compatibility fix, off line."""
from pathlib import Path
from hashlib import sha256
from collections import Counter
import json, sys
if not __debug__:raise RuntimeError('assertions required')
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'source/navigation'))
import legacy, release
def digest(p):return sha256(p.read_bytes()).hexdigest()
def refuses(fn):
    try:fn()
    except (AssertionError,ValueError):return
    raise AssertionError('unrecognised input accepted')
def check(app):
    guides=app/'data/guides'
    table=guides/'traversal-links.json'
    raw=table.read_bytes()
    skip=legacy.exclusions(raw)
    assert digest(table)==legacy.REGISTRY
    refuses(lambda:legacy.exclusions(raw+b'\n'))
    entries=json.loads(raw)['links']
    ready=[r for r in entries if r.get('status')=='released']
    omitted=[r for r in ready if r['id'] in skip]
    kept=[r for r in ready if r['id'] not in skip]
    assert all(legacy.accepts(r) for r in kept)
    assert len(kept)+len(omitted)==len(ready)
    assert Counter(legacy.shape(r)for r in omitted)==Counter({None:14,'kind':4,'direction':3,'move':2})
    assert {r['id']for r in omitted if not r.get('goalIds')}=={
        'field.claude.m61_46_46-zy-p33-sealed-spring.20261203',
        'field.claude.m61_46_45-zy-p33-upper-spring.20261203'}
    assert all(not legacy.accepts({**kept[0],**invalid})for invalid in (
        {'validation':{}},{'from':[0,0,float('nan')]},{'to':[1,2]},{'kind':'invalid'},
        {'difficultyPenalty':-1},{'bidirectional':0},{'evidence':''},
        {'points':[[0,0,0],[1,1,1]],'bidirectional':True}))
    report=json.loads((root/'credits/classic-omissions.json').read_bytes())
    assert report==dict(source=legacy.REGISTRY,classicOnly=True,omitted=list(skip))
    before=(root/'work/release-code/route-server-0.2.34.py').read_bytes()
    p=app/'navigation/route_server.py'
    m=json.loads((guides/'content-release.json').read_bytes())
    assert digest(p)==legacy.prepare(app,preview=True)==m['files']['navigation/route_server.py']
    assert digest(table)==m['files']['data/guides/traversal-links.json']
    assert 'data/guides/traversal-links.json'not in m['changes']
    inserted=('   # GraceAtlas: omit incompatible v0.2.34 records in this classic planner only.\r\n'
              '   if link.get(\'id\') in '+repr(skip)+':continue\r\n').encode()
    patched=p.read_bytes()
    import pins, math
    assert patched.count(inserted)==1 and pins.original(patched).replace(inserted,b'')==before
    ns={'math':math}
    exec(pins.PREFIX,ns)
    fix=ns['_atlas_goal_at_platform']
    for name in [pins.PIN,'visit.return:'+pins.PIN,'visit.return:'+pins.STEP]:
        req=dict(goalId=name,targetMap=pins.FRAME,target=pins.POINT,openEntranceFlags=['12077120'])
        assert fix(req)==dict(req,goalId=pins.STEP) and req['goalId']==name
        for delta in ({'goalId':'visit.return:siofra.other'},{'targetMap':'m12_02_00_00'},{'target':[*pins.POINT[:2],1229]},{'target':[None]*3},{'target':None},{'target':[float('nan'),1,2]}):
            other=dict(req,**delta)
            assert fix(other) is other
    import transport
    assert sha256(before).hexdigest()==legacy.ROUTER
    rides=app/transport.FILE
    assert digest(rides)==transport.prepare(app,preview=True)==m['files'][transport.FILE]
    targets=transport.registry(app)
    original=(root/'work/release-code/cyclic-transports-0.2.34.json').read_bytes()
    refuses(lambda:transport.extend(original+b' ',targets))
    refuses(lambda:transport.extend(original,targets+targets[:1]))
    assert transport.extend(original,targets)==rides.read_bytes()
    print('PASS Academy wheel registry 11 targets, both directions of request, 5 unmodified rides')
    is_mock=(app/'ATLAS_MOCK_ONLY').exists()
    print('PASS', 'isolated' if is_mock else 'installed',len(entries),'intact links,',len(kept),'classic released,',len(skip),'omitted, retained validation')
if __name__=='__main__':
    for base in (root,root/'work/isolated'):check(base/'engine/WitcherGuide/app')
