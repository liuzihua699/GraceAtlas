"""Prepare only the navigation library, released offline read-only adapter and 3D renderer.
No installer, in-game launcher, save-management tools, autorun or network services."""
import hashlib, json, pathlib, zipfile
root=pathlib.Path(__file__).resolve().parents[1]
src=root/'work/reference/research'
dep=root/'engine/WitcherGuide'
versions=[('22','8a601ddc60ef28125de3b6f31d360f5a183f14a8b48e607b0c949b12791333a8'),
          ('34','486723e5441f8e4c8f487e1dc0594c044b351b1e2fa74b035a92d725bb9e7682')]
assert (dep/'LICENSE').read_text(encoding="utf-8-sig").startswith("MIT License")
def use(key):
    return key.startswith(('app/data/','app/navigation/','app/ernav/','app/ground-guide/','app/memory-bin/')) or key=='app/hud-bin/GuideTestHud.dll'
digests={}
for v,h in versions:
    path=src/f'WitcherGuide-Update-v0.2.{v}-alpha.zip'
    with path.open('rb') as f:assert hashlib.file_digest(f,'sha256').hexdigest()==h
    with zipfile.ZipFile(path) as z:
        manifest=json.loads(z.read('update-manifest.json'))
        assert not [name for name in manifest['removedFiles'] if use(name)]
        print(manifest['targetVersion'],flush=True)
        for key,digest in manifest['files'].items():
            if not use(key):continue
            out=(dep/key).resolve();assert dep in out.parents
            b=z.read(key)
            assert hashlib.sha256(b).hexdigest()==digest.lower()
            out.parent.mkdir(exist_ok=True,parents=True)
            out.write_bytes(b)
            digests[key]=digest.lower()
for key,h in digests.items():assert hashlib.sha256((dep/key).read_bytes()).hexdigest()==h
(root/'credits/WitcherGuide-LICENSE.txt').write_bytes((dep/'LICENSE').read_bytes())
(root/'credits/engine-revisions.json').write_text(json.dumps(dict(baseline="0.2.2",updates=versions,files=digests),indent=2),encoding="utf8")
print('Verified patched files',len(digests))
assert not (dep/'app/hud-bin/GuideTestHud.exe').exists()
assert not (dep/'app/save-hotkeys').exists()
# Apply the atlas' local build steps only to its private MIT-licensed copy.
import subprocess,sys
for action in ['install.py','corridors.py','release.py']:
    subprocess.run([sys.executable,'-B',str(root/'source/navigation'/action),'application'],check=True)
