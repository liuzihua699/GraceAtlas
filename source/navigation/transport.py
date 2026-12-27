"""Register only resources with a verified walk to the existing Academy wheel.
The five authored rides retain the same positions, directions, requirements,
instructions and status. The actual movement is still planned by ERNav.
"""
from pathlib import Path
import json,math,hashlib
from corridors import ROOT

FILE='data/guides/cyclic-transports.json'
UPSTREAM='c416374c95ec4244adef7fc97c205af2913f3794301cc131979f7e56b043def6'
WALKS='2d12c0bc126bee6adb78c1584d96e5bf261ede85f204e40d0c41a9887c5d5625'
SOURCE='liurnia.academy.14007300'
FRAME='m14_00_00_00'
RIDES={'academy.waterwheel.'+k for k in ('graveyard-up','classroom-to-mid','mid-to-bottom','bottom-up','bottom-to-graveyard')}
def digest(data):return hashlib.sha256(data).hexdigest()
def registry(app):
    input=(ROOT/'data/recovery-walks.json').read_bytes()
    assert digest(input)==WALKS
    rows=json.loads(input)
    book=json.loads((ROOT/'data/collection.json').read_bytes())
    stops={s['pin']:s for s in json.loads((ROOT/'data/entrances.json').read_bytes())['stops']}
    source,=[n for n in json.loads((app/'data/guides/world-marker-targets.json').read_bytes())['targets']if n['stepId']==SOURCE]
    assert source['map']==FRAME and source['kind']=='treasure'
    approved=[]
    assert set(map(int,rows))==set(range(15951,15962))
    for key,proof in rows.items():
        i=int(key)
        raw,frame,point,_,_,item,_,kind=book['fields'][i-book['base']]
        assert raw=='g.m14_00_00_00:10099812:'+str(9000+i-15951) and kind in (0,1)
        target='atlas.'+raw.replace(':','.')
        if i in stops:
            halt=stops[i]
            assert halt['objective']==target and halt['map']==FRAME and halt['pin']==i
            assert halt['id']=='near-'+key and math.dist(point,halt['xyz'])<.61
            target='atlas.entry.'+halt['id']
            point=halt['xyz']
        assert frame==proof['map']==FRAME and proof['goal']==target and proof['origin']==SOURCE
        assert math.dist(proof['point'],point)<.005
        path=proof['walk']
        assert math.dist(path[0],source['position'])<.04 and math.dist(path[-1],point)<.51
        assert all(math.dist(a,b)<6.013 and abs(a[1]-b[1])<.556 for a,b in zip(path,path[1:]))
        approved.extend([target,'visit.return:'+target])
    assert len(approved)==len(set(approved))==22
    return approved

def extend(data,ids):
    assert digest(data)==UPSTREAM
    pattern=('        "'+SOURCE+'",\r\n').encode()
    assert data.count(pattern)==len(RIDES)
    replacement=pattern+b''.join(('        "'+k+'",\r\n').encode() for k in ids)
    modified=data.replace(pattern,replacement)
    check=json.loads(modified)
    hits=set()
    for r in check['rides']:
        if r['id'] not in RIDES:continue
        hits.add(r['id'])
        assert r['map']==FRAME and r['status']=='source_reviewed' and SOURCE in r['goalIds']
        assert all(r['goalIds'].count(k)==1 for k in ids)
        r['goalIds']=[k for k in r['goalIds'] if k not in ids]
    assert hits==RIDES and check==json.loads(data)
    return modified

def prepare(app,preview=False):
    dst=app/FILE
    assert app in dst.resolve().parents
    original=ROOT/'work/release-code/cyclic-transports-0.2.34.json'
    current=dst.read_bytes()
    if not original.exists():
        assert not preview and digest(current)==UPSTREAM
        original.write_bytes(current)
    pristine=original.read_bytes()
    modified=extend(pristine,registry(app))
    assert current in (pristine,modified)
    if not preview and current!=modified:
        temporary=dst.with_suffix('.atlas.tmp')
        temporary.write_bytes(modified)
        temporary.replace(dst)
    return digest(modified)
