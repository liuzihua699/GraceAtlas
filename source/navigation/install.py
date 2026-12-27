"""Apply only to this project's bundled offline planner, after checking the original source bytes."""
from pathlib import Path
import hashlib,json,sys

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
SHA='6949d1e568f7b1e0551949780e1029b2338a7274b813ce29bb8197438ab7a461'
def digest(payload):return hashlib.sha256(payload).hexdigest()
def install(app):
    stub=b'''    # GraceAtlas: decode large lossless maps in strips on the atlas volume.
    if flags == 0 and bw * bh >= 3800000:
        import sys
        if __package__:
            from .atlas_cellmaps import decode
        else:
            from atlas_cellmaps import decode
        return decode(sys.modules[__name__], blob, rx, rz, rw, rh, cy, need_poly)
'''
    check=b'    payload = memoryview(_zstd_dctx().decompress(blob[36:]))'
    helper=(HERE/'atlas_cellmaps.py').read_bytes()
    todo=[]
    for folder in [app/'navigation',app/'ernav/tools/ernav']:
        target=folder/'slim_formats.py'
        original=target.read_bytes().replace(stub,b'')
        assert digest(original)==SHA and original.count(check)==1, (target,digest(original))
        out=original.replace(check,stub+check)
        todo.append((folder/'atlas_cellmaps.py',helper))
        todo.append((target,out))
    manifest={}
    for dest,content in todo:
        assert app.resolve()in dest.resolve().parents
        if not dest.exists()or dest.read_bytes()!=content:dest.write_bytes(content)
        manifest[str(dest.relative_to(app)).replace('\\','/')]=digest(content)
    print('Wide cellmaps installed',app.parent.parent.parent.name,len(manifest))
    return manifest

if __name__=='__main__':
    which=sys.argv[1:]
    assert which in (['isolated'],['application'])
    isolated=which==['isolated']
    app=(ROOT/'work/isolated'if isolated else ROOT)/'engine/WitcherGuide/app'
    info=install(app)
    if not isolated:
        (ROOT/'credits/terrain-build.json').write_text(json.dumps({'upstreamFormatSHA':SHA,'local':info},indent=2),encoding='utf8')
