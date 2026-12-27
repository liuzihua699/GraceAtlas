"""Re-run offline checks against a specific packaged guide, with explicit suites.
No game launch or process reading. The saves test uses read-only local copies.
"""
from pathlib import Path
from datetime import datetime,timezone
import sys,os,json,hashlib,subprocess as sp,time
ROOT=Path(__file__).resolve().parents[2]
WORK=ROOT/'work'
APP=ROOT/'engine/WitcherGuide/app'
DLL=APP/'atlas-bin/GraceAtlas.dll'
PAGE=ROOT.parent/'艾尔登法环·赐福行旅.html'
NODES='model access chambers rides risks collection goals labels clusters paths walkthrough views check_saves fragments stands'.split()
UI='stands-ui stages-ui room-ui rides-ui arrivals locks-ui resumed-ui preparation reloads video-ui'.split()
PANEL='theme terrain browser front supplies game-ui gamepad pad-web'.split()
DISPLAYS={'desktop-1':'1440 × 900 · 100%','desktop-2':'1440 × 900 · 200%','small-1':'1280 × 720 · 100%',
          'hd-2':'1920 × 1080 · 200%','uhd-1':'3840 × 2160 · 100%'}
def sha(f):
    with f.open('rb')as h:return hashlib.file_digest(h,'sha256').hexdigest().upper()
def read(f):
    b=f.read_bytes()
    return b.decode('utf16' if b.startswith(b'\xff\xfe')else 'utf-8-sig')
def identity():
    manifest=json.loads((ROOT/'data/page-manifest.json').read_bytes())
    assert manifest['html']==sha(PAGE)
    for key,h in manifest.items():
        if key.endswith('SHA'):assert h==sha(ROOT/'data'/(key[:-3]+'.json')),key
    return dict(page=manifest['html'],host=sha(DLL),entry=sha(ROOT.parent/'GraceAtlas.me3'),
                manifest=sha(ROOT/'data/page-manifest.json'))
def archive_bridge():
    """Record a complete isolated replay and verify both routers without starting a route."""
    import re
    isolated=WORK/'isolated'
    test_app=isolated/APP.relative_to(ROOT)
    for p in [APP/'game-bin/GraceAtlas.dll',*(ROOT/'data'/f'{key}.json' for key in ('book','collection','entrances')),
              APP/'navigation/ernav_router.py', APP/'data/guides/cyclic-transports.json']:
        if sha(p)!=sha(isolated/p.relative_to(ROOT)): raise RuntimeError('Mixed builds: '+p.name)
    path=test_app/'bridge-test.log'
    content=read(path)
    pins={s['pin']for s in json.loads((ROOT/'data/entrances.json').read_bytes())['stops']if not s.get('previewOnly')}
    water=set(map(int,json.loads((ROOT/'data/recovery-walks.json').read_bytes())))
    count=86+len(pins|water)
    if not content.rstrip().endswith(f'Pass {count}/{count}') or re.search('^(FAIL |MISS |Budget limit)',content,re.M):
        raise ValueError('Require full successful replay')
    if len(re.findall('^PASS (?!planner )',content,re.M))!=count:raise ValueError('Incomplete replay')
    health=[]
    env=os.environ.copy()
    env.update(ROUTE_SERVER_STRICT_MANIFEST='1',PYTHONIOENCODING='utf-8',PYTHONDONTWRITEBYTECODE='1',
               OPENBLAS_NUM_THREADS='1',OMP_NUM_THREADS='1',TEMP=str(WORK/'temp'),TMP=str(WORK/'temp'))
    for name,folder in [('local',APP),('offline test',test_app)]:
        args=[folder/'python313/python.exe','-B','-X','utf8',folder/'navigation/route_server.py','--health']
        result=sp.run(args,cwd=folder,env=env,stdin=sp.DEVNULL,stdout=sp.PIPE,check=True,
                      timeout=110,creationflags=getattr(sp,'CREATE_NO_WINDOW',0))
        info=json.loads(result.stdout)
        row={key:info[key]for key in ['releaseName','manifestOk','manifestChecked','manifestMismatches']}
        if row['releaseName']!='GraceAtlas '+name+' 7 (ERNav v0.2.34-alpha)' or not row['manifestOk']or row['manifestChecked']!=64 or row['manifestMismatches']:
            raise RuntimeError('Strict router check failed for '+name)
        health.append(row)
    (WORK/'strict-health.jsonl').write_text(''.join(json.dumps(x,ensure_ascii=False)+'\n' for x in health),encoding='utf8')
    # Preserve the original line endings and UTF-8 BOM for audit comparisons.
    (WORK/'bridge-last.log').write_bytes(path.read_bytes())
    if sha(path)!=sha(WORK/'bridge-last.log'):raise RuntimeError('Replay log changed while archiving')
    print('PASS',count,'simulations and two strict 64-file manifests',flush=True)

def run(suite):
    os.chdir(ROOT)
    if suite=='archive':
        return archive_bridge()
    env=os.environ.copy()
    tmp=WORK/'temp';tmp.mkdir(parents=True,exist_ok=True)
    env.update(TEMP=str(tmp),TMP=str(tmp),TMPDIR=str(tmp),GRACE_TEST_RESOURCE_TIMEOUT='900',
               PYTHONDONTWRITEBYTECODE='1',PYTHONIOENCODING='utf-8',DOTNET_CLI_TELEMETRY_OPTOUT='1',
               DOTNET_NOLOGO='1',DOTNET_CLI_HOME=str(WORK/'dotnet-temp'),NUGET_PACKAGES=str(WORK/'packages'),
               MKL_NUM_THREADS='1',OMP_NUM_THREADS='1',OPENBLAS_NUM_THREADS='1')
    for k in ['GRACE_ATLAS_BRIDGE_PART','GRACE_ATLAS_STOP_IDS','GRACE_ATLAS_STOP_FIXTURE']:
        env.pop(k,None)
    start=identity()
    results=[]
    def step(tag,cmd,output=None,**overrides):
        print('BEGIN',tag,flush=True)
        t=time.monotonic()
        result=sp.run([str(x)for x in cmd],stdin=sp.DEVNULL,stdout=sp.PIPE,stderr=sp.STDOUT,
                      env={**env,**overrides},creationflags=getattr(sp,'CREATE_NO_WINDOW',0))
        if output:output.write_bytes(result.stdout)
        if result.returncode!=0:
            print('FAIL',tag,result.returncode,'See local test log.',flush=True)
            raise SystemExit(result.returncode or 1)
        record={'test':tag,'seconds':round(time.monotonic()-t,2)}
        if output:record['log']=output.name;record['sha']=sha(output)
        results.append(record)
        print('PASS',tag,record['seconds'],flush=True)
    def guarded(task,*extras,tag='',**variables):
        name=tag or '-'.join([task,*extras])
        # Resource logs are append-only. Keep the section from THIS invocation
        # so checking a successful test cannot pick up a prior PASS.
        journal=WORK/('budget-'+task+'.txt')
        startAt=journal.stat().st_size if journal.exists() else 0
        output=WORK/('review-'+name+'.log')
        try:
            step(name,[sys.executable,'-B','-X','utf8','source/tests/budget.py',task,*extras],output,**variables)
        finally:
            if journal.exists() and output.exists():
                with journal.open('rb')as logs,output.open('ab')as target:
                    logs.seek(startAt)
                    target.write(b'\n'+logs.read())
        results[-1]['sha']=sha(output)
    if suite=='model':
        for name in NODES:
            output=WORK/('review-'+name+'.log')
            step(name,['node','--max-old-space-size=202','source/tests/'+name+'.cjs'],output)
            if name!='check_saves':assert 'PASS 'in read(output),name
        step('videos',[sys.executable,'-B','-X','utf8','source/tests/video_sources.py'],WORK/'review-video_sources.log')
        step('compatibility',[sys.executable,'-B','-X','utf8','source/tests/compatibility.py'],WORK/'review-compatibility.log')
    elif suite=='ui':
        for name in UI:guarded('ui',name)
    elif suite=='desktop':
        for name in PANEL:guarded('panel',name)
        for name in ['web','study']:guarded('host',name)
        guarded('input','published')
    elif suite=='measure':
        for key in DISPLAYS:
            view,density=key.split('-')
            guarded('ui','zoom',tag='zoom-'+key,ATLAS_DPR=density,ATLAS_VIEW=view,ATLAS_BENCH='ship-'+key)
        for view in ['desktop','uhd']:
            guarded('ui','gestures',tag='gestures-'+view,ATLAS_VIEW=view,ATLAS_BENCH='ship-'+view)
        for name in ['import-drag','live-zoom','map-revisit']:guarded('ui',name,ATLAS_BENCH='ship')
    elif suite=='bridge':
        guarded('bridge')
        archive_bridge()
    elif suite=='local':
        for name in ['check-guide','check','test-pad']:
            step(name,['dotnet',DLL,'--'+name],WORK/('review-'+name+'.log'))
        guarded('cliff-check')
        guarded('cliff-real')
        guarded('batch-check')
    else:raise ValueError(suite)
    if start!=identity():raise RuntimeError('Rebuild during tests')
    record=dict(suite=suite,identity=start,results=results,finished=datetime.now(timezone.utc).isoformat(timespec='seconds'))
    (WORK/f'tested-{suite}.json').write_text(json.dumps(record,indent=2),encoding='utf8')
    print('PASS suite',suite,len(results),flush=True)
if __name__=='__main__':
    assert len(sys.argv)>1,'Name the suites explicitly'
    for name in sys.argv[1:]:run(name)
