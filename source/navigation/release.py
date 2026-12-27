"""Build the private GraceAtlas manifest. Never relabel arbitrary local files as upstream."""
from pathlib import Path
import hashlib,json,sys
from corridors import ROOT,ORIGINAL,baseline,optimize
from install import SHA as FORMAT
ORIGINAL_MANIFEST='191dbcd18234305d77c83b13300401cf991e1e267c5c7df79d8f0bb763a55602'
DECODER='c598d2671c6821b4fbbcec7fbded988368bdcc97eb55dffb1ddb9e568612708f'
HELPER='357e101f65745cee49ca43d6a36b50ce5f7f20041d1cf544a6dc82f895cd616b'
def sha(raw):return hashlib.sha256(raw).hexdigest()
def digest(f):
    with f.open('rb')as stream:return hashlib.file_digest(stream,'sha256').hexdigest()
def build(mode):
    if not __debug__:raise RuntimeError("Run without -O")
    assert mode in ('application','isolated')
    test=mode=='isolated'
    base=ROOT/'work/isolated'if test else ROOT
    app=(base/'engine/WitcherGuide/app').resolve()
    assert ROOT in app.parents and test==(app/'ATLAS_MOCK_ONLY').exists()
    target=app/'data/guides/content-release.json'
    assert app in target.resolve().parents
    original=ROOT/'credits/witcherguide-content-v0.2.34.json'
    if not original.exists():
        upstream=target.read_bytes()
        assert sha(upstream)==ORIGINAL_MANIFEST
        original.write_bytes(upstream)
    upstream=original.read_bytes()
    assert sha(upstream)==ORIGINAL_MANIFEST
    m=json.loads(upstream)
    listed=m['files'].copy()
    assert listed['navigation/ernav_router.py']==ORIGINAL and listed['navigation/slim_formats.py']==FORMAT
    assert digest(ROOT/'source/navigation/atlas_cellmaps.py')==HELPER
    changes={'navigation/ernav_router.py':sha(optimize(baseline(app)))}
    import legacy, batch_costs
    assert listed['navigation/ernav_stages.py']==batch_costs.ORIGINAL
    changes['navigation/ernav_stages.py']=batch_costs.prepare(app)
    assert listed['navigation/route_server.py']==legacy.ROUTER
    assert listed['data/guides/traversal-links.json']==legacy.REGISTRY
    changes['navigation/route_server.py']=legacy.prepare(app)
    import transport
    assert listed[transport.FILE]==transport.UPSTREAM
    changes[transport.FILE]=transport.prepare(app)
    for folder in ['navigation','ernav/tools/ernav']:
        changes[folder+'/atlas_cellmaps.py']=HELPER
        changes[folder+'/slim_formats.py']=DECODER
    # The original HUD process and its runtime config are not packaged.
    # The isolated test fixture intentionally has no process reader.
    omit=['hud-bin/GuideTestHud.'+suffix for suffix in ('exe','deps.json','runtimeconfig.json')]
    if test:omit+=['memory-bin/MemoryProbe.'+suffix for suffix in ('exe','dll','deps.json','runtimeconfig.json')]
    for key in omit:
        assert not (app/key).exists()
        del listed[key]
    listed.update(changes)
    for rel,expected in listed.items():
        filename=app/rel
        assert app in filename.resolve().parents and digest(filename)==expected,rel
    name='GraceAtlas '+('offline test' if test else 'local')+' 7 (ERNav v0.2.34-alpha)'
    out=dict(name=name,releaseVersion='grace-atlas-7'+('-test' if test else ''),
             upstreamName=m['name'],upstreamManifestSha=ORIGINAL_MANIFEST,upstreamReady=m['ready'],
             upstreamAt=m['at'],ready=m['ready'],changes=changes,omitted=omit,files=listed)
    raw=(json.dumps(out,ensure_ascii=False,sort_keys=True,indent=2)+'\n').encode('utf8')
    accepted={ORIGINAL_MANIFEST,sha(raw),'995cc5ec76e7b185cf6896da618f7fa8e1fac3bb84af848667e68acbf2c4daa3'}
    if test:accepted.update({'d391d1310b7a781e1c1cab3173d786484434705a8a1d909bf2c46866153aef49','79fbb596ad21a948ca6e72e396717839051a2763da0ce00511f49f4b2178f8e1'})
    accepted.add('0927bdda6e7a2d1d3dbe2021512ef50c8ce85bd09a79ddcd71932dcbd85e1754')
    if test:accepted.update({'d124409ee343984ae4c2ca3829379a8f9af319ecfc5008bf5103c0c77d87b60c','3426d7df4b5d82b07aaffaf45d20c9b36f3ceb53dfba6e62e8d6fba2c5865bdf'})
    accepted.add('3426d7df4b5d82b07aaffaf45d20c9b36f3ceb53dfba6e62e8d6fba2c5865bdf')
    if test:accepted.add('10d93080c29c5e6f856b81b16b4ca93aa038697990818ff86d18dce69fa1772d')
    if test:accepted.add('6e0b016b1b94a3a3db6481fb8c827273ab874073ecc3fb8da9b3e2c225e8c8f0')
    accepted.add('9e9c5403efde5e3baa339f57b1e019a7d28e2cf8af01eef34544dc6b29fc1df5' if test else '5998064ebdaa3457e5a68f8e86faa9aaeb9820cb250d576ebcf76977a507f87e')
    accepted.add('9f5437b3f77029608bd1b2a1d9a9c9a8cf934d83bdc8898b1525f13b060f9b4f' if test else 'a4717e4e8e496df6643b40f83d2ae5ff7922b5909b9135ffebce256098f5f67e')
    if test:accepted.add('a2f6fcfb83e7364f1605e13cab0716447413c9c3b7b37b791e5bf1a44526c81e')
    accepted.add('ababdfd955714505212e06246bb328b52c6b3b7c7514ec69abd7cd7a2d457e1c' if test else '256072adfca796410b79c92c6ddd9d28595c1ccec9f216b821c44feb1cda00a7')
    assert digest(target) in accepted
    if target.read_bytes()!=raw:
        tmp=target.with_suffix('.atlas.tmp')
        tmp.write_bytes(raw)
        tmp.replace(target)
    print(name,len(listed),'files',sha(raw))
if __name__=='__main__':build(sys.argv[1])
