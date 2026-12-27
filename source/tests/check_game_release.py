"""Acceptance of the in-game build only. No game, desktop guide, input or saves.
Run 'python -B source/tests/check_game_release.py inventory' for data verification.
Use 'check' after the separate full mock replay; it runs hidden game-panel tests.
"""
from __future__ import annotations
from pathlib import Path
from datetime import datetime, timezone
import hashlib, json, sys, os, subprocess as sp, re, time
ROOT=Path(__file__).resolve().parents[2]
WORK=ROOT/'work'
DATA=ROOT/'data'
APP=ROOT/'engine/WitcherGuide/app'
BIN=APP/'game-bin'
PANEL=DATA/'game-panel.html'
HOST=BIN/'GraceAtlas.dll'
ENTRY=ROOT.parent/'启动游戏-赐福行旅3D.bat'
PROFILE=ROOT.parent/'GraceAtlas.me3'
MOCK=WORK/'isolated/engine/WitcherGuide/app'
sys.path.insert(1,str(ROOT/'source/content'))
def sha(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f,'sha256').hexdigest().upper()
def read(path):
    return path.read_text(encoding='utf-8-sig')
def load(path):
    return json.loads(path.read_bytes())
def identity():
    return dict(host=sha(HOST),stub=sha(BIN/'GraceAtlas.exe'),panel=sha(PANEL),launcher=sha(ENTRY),
                profile=sha(PROFILE),manifest=sha(DATA/'game-manifest.json'),content=sha(APP/'data/guides/content-release.json'))
def inventory():
    from coverage_counts import coverage
    from video_sources import verify_sources
    manifest=load(DATA/'game-manifest.json')
    assert sha(PANEL)==manifest['html']
    for key,digest in manifest.items():
        if key.endswith('SHA'):assert sha(DATA/(key[:-3]+'.json'))==digest,key
    panel=read(PANEL)
    for fn in ('compass.js','panel.js','panel.css'):
        assert read(ROOT/'source/game'/fn).strip() in panel,fn
    assert 'window.qa=' not in panel and 'gamePanel=createGamePanel();' in panel
    assert 'body.in-game #journeyTabs' in panel and 'id="gpCinema"' in panel
    del panel
    launcher=read(ENTRY)
    assert launcher.count(r'\game-bin\GraceAtlas.exe')==1
    assert launcher.count('--play')==1 and 'atlas-bin' not in launcher
    assert re.search(r'if /i "%~1"=="--check" \(\s*"%atlas%" --check\s*exit /b\s*\)',launcher)
    profile=read(PROFILE)
    assert 'start_online = false' in profile and profile.count('[[natives]]')==1
    assert 'ground-guide\\elden_ground_guide.dll' in profile
    book=load(DATA/'book.json')
    collection=load(DATA/'collection.json')
    steps=manifest['steps']
    assert steps==len(book['nodes'])==collection['base']==5630
    assert len(collection['fields'])==manifest['extra']==17707
    assert len(collection['rows'])==manifest['items']==2707
    assert len(book['alerts'])==45 and len(book['routes'])==65 and len(book['graces'])==419
    routes=coverage()
    groups={k:len(ids) for k,ids in routes.items()}
    assert groups==dict(direct=22481,alternate=619,transition=80,approach=121,untraced=35)
    assert len(set().union(*routes.values()))==sum(groups.values())==23336
    for i in routes['untraced']:
        assert i>=steps
        row=collection['fields'][i-steps]
        assert row[-1] in (0,1) and collection['fieldNotes'][row[0]]['text']
    narrative=[n['name'] for n in book['nodes'] if not n.get('xyz')]
    assert narrative==['确认罗德莉卡已在圆桌厅堂']
    videos=verify_sources(require_raw=(WORK/'reference/video/list.json').is_file())
    assert videos['districts']==76 and videos['segments']==146
    return dict(steps=steps,additional=manifest['extra'],items=manifest['items'],graces=len(book['graces']),
                routes=len(book['routes']),tasks=sum(len(q['steps'])for q in book['routes']),warnings=len(book['alerts']),
                narrative=narrative,referencePaths=groups,sources=videos)
def check():
    os.chdir(ROOT)
    hashes=identity()
    stats=inventory()
    env=os.environ.copy()
    tmp=WORK/'temp'
    env.update(PYTHONIOENCODING='utf-8',PYTHONDONTWRITEBYTECODE='1',GRACE_TEST_SERIAL='1',
               TEMP=str(tmp),TMP=str(tmp),TMPDIR=str(tmp),DOTNET_CLI_HOME=str(WORK/'dotnet-temp'),
               NUGET_PACKAGES=str(WORK/'packages'),NUGET_HTTP_CACHE_PATH=str(WORK/'nuget-http'),
               DOTNET_CLI_TELEMETRY_OPTOUT='1',DOTNET_NOLOGO='1',OPENBLAS_NUM_THREADS='1',
               OMP_NUM_THREADS='1',GRACE_TEST_RESOURCE_TIMEOUT='300')
    run_start=datetime.now(timezone.utc).isoformat()
    reports={}
    def run(name,args,from_log=None,need='PASS',timeout=560):
        print('testing',name,flush=True)
        t=time.monotonic()
        before=from_log.stat().st_size if from_log and from_log.exists()else 0
        proc=sp.run([str(v)for v in args],env=env,cwd=ROOT,stdin=sp.DEVNULL,stdout=sp.PIPE,
                    stderr=sp.STDOUT,timeout=timeout,creationflags=getattr(sp,'CREATE_NO_WINDOW',0))
        text=proc.stdout.decode('utf-8','replace')
        if from_log and from_log.exists():
            with from_log.open('rb')as inp:
                inp.seek(before);text+='\n'+inp.read().decode('utf-8','replace')
        out=WORK/('game-check-'+name+'.log')
        out.write_text(text,encoding='utf-8')
        if proc.returncode!=0 or need and need not in text:
            print(text[-850:],flush=True)
            raise ValueError(name+' failed '+str(proc.returncode))
        reports[name]=dict(seconds=round(time.monotonic()-t,2),log=out.name,digest=sha(out))
        print('passed',name,reports[name]['seconds'],flush=True)
    # Only test binaries are invoked. --check performs version and path validation.
    dotnet=['dotnet',HOST]
    py=[sys.executable,'-B','-X','utf8']
    run('preflight',dotnet+['--check'],need='')
    assert 'No game started.' in read(WORK/'preflight.txt')
    run('controller',dotnet+['--test-pad'],need='')
    reports['controller']['summary']=read(WORK/'pad-check.log')
    assert reports['controller']['summary'].startswith('PASS ')
    assert (MOCK/'ATLAS_MOCK_ONLY').exists() and not (MOCK/'memory-bin').exists()
    assert not (MOCK/'ground-guide/elden_ground_guide.dll').exists()
    assert sha(MOCK/'game-bin/GraceAtlas.dll')==hashes['host']
    run('replay',py+['source/tests/verify_release.py','archive'],need='PASS 179 simulations')
    reports['replay']['replayLog']=sha(WORK/'bridge-last.log')
    assert reports['replay']['replayLog']==sha(MOCK/'bridge-test.log')
    reports['replay']['manifests']=[json.loads(x)for x in read(WORK/'strict-health.jsonl').splitlines()]
    run('webview',py+['source/tests/budget.py','panel','game-ui'],need='done panel game-ui')
    native=read(WORK/'web-game.log')
    assert 'PASS WebView2' in native and 'PASS local web host' in native
    reports['webview']['digestNative']=sha(WORK/'web-game.log')
    for key in ('journey','trail','pad','menus','view','map','layout'):
        run(key,py+['source/tests/budget.py','ui','ingame-'+key],WORK/'budget-ui.txt')
    layouts=load(WORK/'ingame-layout.json')
    assert len(layouts)>=104 and all(not v[-1]['errors']for v in layouts)
    reports['layout']['states']=len(layouts)
    reports['layout']['screens']=len({tuple(v[:3])for v in layouts})
    reports['map']['samples']=load(WORK/'ingame-map.json')
    zoom=reports['map']['samples']
    assert [v['normal'] for v in zoom]==[[1,1440,810],[2,3840,2160],[1,3840,2160]]
    assert all(v['frames']['n']==189 and v['route']['n']==7 and v['live']['n']==21 for v in zoom)
    assert 'PASS cached vignette' in read(WORK/'game-check-map.log')
    assert hashes==identity(),'a build changed during validation'
    result=dict(start=run_start,end=datetime.now(timezone.utc).isoformat(),offline=True,gameLaunched=False,
                actualController=False,inputs='synthetic WebView2, gamepad, progress and route data',hashes=hashes,content=stats,tests=reports)
    (WORK/'ingame-report.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print('PASS in-game binary, profile, content, mock router and '+str(len(reports))+' checks',flush=True)
if __name__=='__main__':
    if sys.argv[1:]==['inventory']:print(json.dumps(inventory(),ensure_ascii=False))
    elif sys.argv[1:]==['check']:check()
    else:raise SystemExit('Specify inventory or check')
