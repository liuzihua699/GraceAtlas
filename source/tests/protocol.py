"""Exercise the released v45 protocol with a simulated pipe reader in a private copy.
The copied tree contains no renderer, game launcher, or memory probe."""
from pathlib import Path
import os, shutil, subprocess as sp, sys, tempfile, time
root=Path(__file__).resolve().parents[2]
from planner_lease import acquire
exclusive=acquire()
src=root/'engine/WitcherGuide/app'
isolated=root/'work/isolated'
dest=isolated/'engine/WitcherGuide/app'
dest.mkdir(exist_ok=True,parents=True)
(isolated/'work').mkdir(exist_ok=True)
(isolated/'data').mkdir(exist_ok=True)
for fname in ['book.json','collection.json','entrances.json']:
 shutil.copy2(root/'data'/fname,isolated/'data'/fname)
if os.environ.get('GRACE_ATLAS_STOP_FIXTURE')=='1':
 assert os.environ.get('GRACE_ATLAS_BRIDGE_PART') in ('stops','retry')
 sp.run([sys.executable,'-B','-X','utf8',str(root/'source/content/field_stops.py'),'--fixture'],check=True)
assert (root/'work').resolve() in dest.resolve().parents
for sub in ['game-bin','hud-bin','data','python313','navigation','ernav']:
 if not (dest/sub).is_dir() or sub in ['game-bin','hud-bin']:
  shutil.copytree(src/sub,dest/sub,dirs_exist_ok=True)
# Keep developer fixtures on the same version of our wide-grid decoder.
for folder in ['navigation','ernav/tools/ernav']:
 for name in ['slim_formats.py','atlas_cellmaps.py']:
  if (src/folder/name).is_file():shutil.copy2(src/folder/name,dest/folder/name)
assert not (dest/'ground-guide/elden_ground_guide.dll').exists()
assert not (dest/'memory-bin').exists()
(dest/'ATLAS_MOCK_ONLY').touch()
shutil.copy2(src/'navigation/ernav_router.py',dest/'navigation/ernav_router.py')
sp.run([sys.executable,'-B',str(root/'source/navigation/release.py'),'isolated'],check=True)
print('testing isolated payload',flush=True)
args=['dotnet',str(dest/'game-bin/GraceAtlas.dll'),'--test-bridge']
r=sp.run(args,cwd=dest,timeout=2400)
for log in [dest/'bridge-test.log',isolated/'work/host-error.log']:
 if log.exists():print(log.read_text(encoding='utf-8-sig')[-2500:])
sys.exit(r.returncode)
