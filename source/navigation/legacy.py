"""Keep only movement links supported by the classic fallback planner.

The movement registry and the upstream validators are unchanged. A handful of released links
have metadata that only the newer planner understands. Do not mark them
verified, loosen the old validator, or silently trust a future registry.
"""
from pathlib import Path
from hashlib import sha256
import json,math
from corridors import ROOT,change
ROUTER='aa101c2fde7687ea6b43622fc77ec05f43a006ff6c2d75acb04e4e6ebbec8a6d'
REGISTRY='35a5b6c24ad53a00122e0f79fd01189bffca50bdbc41e6dff7fb0ec1cfc90505'
def shape(link):
    kinds={'walk_gap','jump','step_jump','mount_jump','drop','drop_move','spring'}
    def pt(v):return isinstance(v,list)and len(v)==3 and all(isinstance(x,(float,int))and math.isfinite(x)for x in v)
    if link['kind']not in kinds:return 'kind'
    if not link.get('id')or not link.get('evidence')or type(link.get('bidirectional')) is not bool:return 'meta'
    if not pt(link['from'])or not pt(link['to']):return 'coordinate'
    penalty=link.get('difficultyPenalty',0)
    if not isinstance(penalty,(int,float))or not math.isfinite(penalty)or not 0<=penalty<=1000:return 'weight'
    if p:=link.get('points'):
        events=link.get('segmentKinds',[link['kind']]*(len(p)-1))
        if not 2<=len(p)<=64 or not all(pt(v)for v in p)or math.dist(p[0],link['from'])>.01 or math.dist(p[-1],link['to'])>.01:return 'position'
        if len(events)!=len(p)-1 or not set(events)<=kinds:return 'move'
        if link['bidirectional']:return 'direction'
    return None
def accepts(link):
    if shape(link):return False
    validation=link.get('validation',{})
    review=link.get('capabilityReview',{})
    field=validation.get('capability')=='source_reviewed' and bool(review.get('sources')) and bool(review.get('reason'))
    authored=field and validation.get('geometry')=='source_reviewed' and link.get('authoredPassageId')==link.get('id') and review.get('scope')=='this_authored_passage_only'
    native=field and bool(link.get('nativeEdgeId')) and review.get('scope')=='this_native_link_only'
    return authored or (validation.get('geometry')=='verified' and (validation.get('capability')=='verified' or native))
def exclusions(registry):
    assert sha256(registry).hexdigest()==REGISTRY
    entries=json.loads(registry)['links']
    assert len(entries)==6726
    skip=sorted(r['id']for r in entries if r.get('status')=='released' and not accepts(r))
    assert len(skip)==len(set(skip))==23
    assert sum(r['id']in skip for r in entries)==len(skip)
    return tuple(skip)
def prepare(app,preview=False):
    server=app/'navigation/route_server.py'
    registry=(app/'data/guides/traversal-links.json').read_bytes()
    ignore=exclusions(registry)
    original=ROOT/'work/release-code/route-server-0.2.34.py'
    current=server.read_bytes()
    if not original.exists():
        assert sha256(current).hexdigest()==ROUTER
        original.parent.mkdir(parents=True,exist_ok=True)
        original.write_bytes(current)
    pristine=original.read_bytes()
    assert sha256(pristine).hexdigest()==ROUTER
    old="  for link in data['links']:\n   if (link['map']!=world and not same_siofra_frame(link['map'],world)) or link.get('status')!='released':continue"
    new=old+"\n   # GraceAtlas: omit incompatible v0.2.34 records in this classic planner only.\n   if link.get('id') in "+repr(ignore)+":continue"
    patched=change(pristine,old,new)
    prior=patched
    import pins
    assert pins.validate(app)
    patched=pins.patch(prior)
    assert patched.count(b'Released traversal lacks geometry/capability evidence')==1
    compile(patched,'route_server.py','exec')
    if preview:return sha256(patched).hexdigest()
    assert current in (pristine,prior,patched) or sha256(current).hexdigest()=='858316805f4e87f6441a98eb36754ed4acd3dfb2f0108a61dde41605b95a392b'
    if current!=patched:
        tmp=server.with_suffix('.atlas.tmp')
        tmp.write_bytes(patched)
        tmp.replace(server)
    (ROOT/'credits/classic-omissions.json').write_text(json.dumps({
        'source':REGISTRY,'classicOnly':True,'omitted':ignore},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    return sha256(patched).hexdigest()
