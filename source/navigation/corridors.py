"""Local refinements to the bundled MIT-licensed ERNav v0.2.34 package.

Keep the complete door, collision, fog and action validation. Try a small,
padded set of tiles before the normal, broad search when both endpoints
are close. No approximations are used for the points of a route.
"""
from pathlib import Path
import hashlib
import json
import sys

ORIGINAL='fdfc75bd8ad0a1874c29ce7ba01108e6d517378174a3193789e3564918f7eb48'
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
def sha(raw):return hashlib.sha256(raw).hexdigest()

def change(source,original,revised):
    def literal(s):return s.replace('\n','\r\n').encode('utf8')
    a,b=literal(original),literal(revised)
    assert source.count(a)==1,(original[:60],source.count(a))
    return source.replace(a,b)

def optimize(raw):
    assert sha(raw)==ORIGINAL
    from buffers import release
    raw=release(raw)
    raw=change(raw,'_MAX_CACHED_OW_BLOCKS = 96',
               '# GraceAtlas: retain recent tiles only. Active graphs own any other tiles they still use.\n_MAX_CACHED_OW_BLOCKS = 20')
    raw=change(raw,'if half_w == 0 and tile_span <= 1:', 'if half_w == 0 and tile_span <= 4:')
    raw=change(raw,'if tile_span <= 1 and straight_d <= 160.0 and not req.get("_collarProbe"):',
               '''# GraceAtlas: the local check still uses the native 48 m perimeter.
        # A bounded first pass can reach the next site of grace without
        # warming every neighbouring tile. Keep the full search for detours.
        try_local = tile_span <= 2 and straight_d <= 512.0
        if not try_local and tile_span <= 4 and straight_d <= 1024.0:
            nx = math.floor((max(a_er[0], b_er[0]) + 48.0) / 256.0) - math.floor((min(a_er[0], b_er[0]) - 48.0) / 256.0) + 1
            nz = math.floor((max(a_er[2], b_er[2]) + 48.0) / 256.0) - math.floor((min(a_er[2], b_er[2]) - 48.0) / 256.0) + 1
            try_local = nx * nz <= 12
        if try_local and not req.get("_collarProbe"):''')
    raw=change(raw,'if flen <= max(180.0, 3.0 * straight_d + 45.0):',
               'if flen <= (max(180.0, 3.0 * straight_d + 45.0) if straight_d <= 160.0 else 1.8 * straight_d + 55.0):')
    from cliffs import reduce_cliff_index
    raw=reduce_cliff_index(raw)
    compile(raw,'ernav_router.py','exec')
    return raw

def baseline(app):
    src=app/'navigation/ernav_router.py'
    db=ROOT/'work'/'release-code'/'ernav-router-0.2.34.py'
    if not db.exists():
        data=src.read_bytes()
        assert sha(data)==ORIGINAL
        db.parent.mkdir(exist_ok=True)
        db.write_bytes(data)
    raw=db.read_bytes()
    assert sha(raw)==ORIGINAL
    return raw

def prepare(app,diagnostics=False):
    isolated=(ROOT/'work/isolated'/'engine/WitcherGuide/app').resolve()
    app=app.resolve()
    assert app in ((ROOT/'engine/WitcherGuide/app').resolve(),isolated)
    assert not diagnostics or (app==isolated and (app/'ATLAS_MOCK_ONLY').is_file())
    src=app/'navigation/ernav_router.py'
    raw=baseline(app)
    current=sha(src.read_bytes())
    report_path=ROOT/('work/router-test-build.json'if app==isolated else'credits/router-build.json')
    known=json.loads(report_path.read_bytes())['applied'] if report_path.exists() else None
    tuned=optimize(raw)
    assert current in {ORIGINAL,sha(tuned),known},current
    if diagnostics:
        # Profile only a synthetic, isolated route worker. Do not emit
        # instrumentation or test switches in the user's navigation engine.
        helper=HERE.parent/'tests'/'route_memory.py'
        (app/'navigation/atlas_peak.py').write_bytes(helper.read_bytes())
        tuned=change(tuned,'_MAX_CACHED_OW_BLOCKS = 20',
                   '_MAX_CACHED_OW_BLOCKS = 20\nimport atlas_peak')
    out=sha(tuned)
    if current!=out:src.write_bytes(tuned)
    report={'upstream':ORIGINAL,'applied':out,'diagnostics':diagnostics,'source':'source/navigation/corridors.py'}
    report_path.write_text(json.dumps(report,indent=2),encoding='utf8')
    return report

if __name__=='__main__':
    mode=sys.argv[1]
    assert mode in ('instrument','isolated','application')
    root=ROOT if mode=='application' else ROOT/'work/isolated'
    print(prepare(root/'engine/WitcherGuide/app',mode=='instrument'))
