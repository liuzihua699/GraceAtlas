"""Local Windows dev runs only. Keep the OS commit reserve intact and bound the whole job.
Terminate only our own worker tree if the machine comes under pressure. No scheduled tasks.
"""
import os,sys,shutil,ctypes as C,subprocess as sp,datetime as dt,time,pathlib,re
from ctypes import wintypes as W
home=pathlib.Path(__file__).resolve().parents[2]
os.chdir(home)
tmp=home/'work/temp'
tmp.mkdir(exist_ok=True,parents=True)
for k in ('TMP','TEMP','TMPDIR'):os.environ[k]=str(tmp)
os.environ['PYTHONDONTWRITEBYTECODE']='1'
for k in ('OMP_NUM_THREADS','MKL_NUM_THREADS','OPENBLAS_NUM_THREADS','NUMEXPR_NUM_THREADS'):os.environ[k]='1'
SZ=C.c_size_t;INT64=C.c_int64
class Perf(C.Structure):
    _fields_=[('cb',W.DWORD)]+[(k,SZ) for k in 'total limit peak physical free cache kernel paged npaged size'.split()]+[(k,W.DWORD) for k in 'handles processes threads'.split()]
class Basic(C.Structure):
    _fields_=[('processTime',INT64),('jobTime',INT64),('flags',W.DWORD),('min',SZ),('max',SZ),('count',W.DWORD),('affinity',SZ),('priority',W.DWORD),('scheduling',W.DWORD)]
class Limits(C.Structure):
    _fields_=[('base',Basic),('io',C.c_uint64*6),('processLimit',SZ),('jobLimit',SZ),('processPeak',SZ),('jobPeak',SZ)]
K=C.WinDLL('kernel32',use_last_error=True);P=C.WinDLL('psapi',use_last_error=True)
def call(lib,name,r,args):
    c=getattr(lib,name);c.argtypes=args;c.restype=r;return c
def ok(a):
    if not a:raise C.WinError(C.get_last_error())
    return a
def guard(mb):
    h=ok(call(K,'CreateJobObjectW',W.HANDLE,[C.c_void_p,W.LPCWSTR])(None,None))
    v=Limits();v.base.flags=0x00000200;v.jobLimit=mb<<20
    assert C.sizeof(v)==144
    ok(call(K,'SetInformationJobObject',W.BOOL,[W.HANDLE,C.c_int,C.c_void_p,W.DWORD])(h,9,C.byref(v),C.sizeof(v)))
    me=call(K,'GetCurrentProcess',W.HANDLE,[])()
    ok(call(K,'AssignProcessToJobObject',W.BOOL,[W.HANDLE,W.HANDLE])(h,me))
    ok(K.SetPriorityClass(W.HANDLE(me),0x4000))
    return h
def usage(h):
    q=Limits()
    ok(call(K,'QueryInformationJobObject',W.BOOL,[W.HANDLE,C.c_int,C.c_void_p,W.DWORD,C.c_void_p])(h,9,C.byref(q),C.sizeof(q),None))
    return round(q.jobPeak/2**20)
meter=call(P,'GetPerformanceInfo',W.BOOL,[C.POINTER(Perf),W.DWORD])
def read():
    i=Perf();ok(meter(C.byref(i),C.sizeof(i)))
    return i.total/i.limit,i.free*i.size/2**30,shutil.disk_usage(os.environ.get("SystemDrive","C:")+"/").free/2**30,shutil.disk_usage(home).free/2**30
def safe(status,first=False,mb=4096):
    used,free,system,target=status
    # A small graph pass may start with less spare commit than a full engine.
    # Require room for the whole capped job plus a safety margin.
    begin=.69 if mb>=4096 else .72 if mb>2000 else .75
    return used<(begin if first else .798) and free>(14 if first else 10) and system>7.25 and target>18
def tiny_graph_safe(status,first=False):
    # A separate streaming calculation with no ERNav worker and a whole-job
    # limit of 512 MiB. Keep at least 9.5 GiB of uncommitted memory free.
    i=Perf();ok(meter(C.byref(i),C.sizeof(i)))
    reserve=(i.limit-i.total)*i.size/2**30
    return reserve>(10.4 if first else 9.5) and status[1]>(18 if first else 16) and status[2]>12 and status[3]>40
def panel_safe(status,first,mb):
    # Offscreen panel only. There is no ERNav, test launcher or real process
    # reader here. Require room for the entire Job and a further 192 MiB
    # before starting. Retain at least 9.5 GiB and stay below 87.5% commit.
    i=Perf();ok(meter(C.byref(i),C.sizeof(i)))
    cap=i.limit*i.size/2**20
    after=i.total*i.size/2**20+((mb+192) if first else 0)
    return after<min(.875*cap,cap-9728) and status[1]>(18 if first else 16) and status[2]>14 and status[3]>40
def proof_safe(status,first,mb):
    # Short isolated protocol test, never a game launcher. Budget both the
    # complete capped job and 512 MiB for other applications in advance.
    info=Perf();ok(meter(C.byref(info),C.sizeof(info)))
    limit=info.limit*info.size/2**20
    projected=info.total*info.size/2**20+((mb+512) if first else 0)
    return projected<min(limit*.795,limit-14848) and status[1]>(22 if first else 18) and status[2]>15 and status[3]>90
def stamp(status):
    return '%s commit=%.2f%% RAM=%.2f system=%.2f project=%.2f'%(dt.datetime.now().strftime('%H:%M:%S'),100*status[0],*status[1:])
def report(status,tag,h):
    line=stamp(status)+' jobPeak='+str(usage(h))+'MiB '+tag
    if tag!='sample':print(line,flush=True)
    with open(home/'work/limits.log','a',encoding='utf8') as f:f.write(line+'\n')
def main():
    what,*args=sys.argv[1:]
    if what=='check':
        h=guard(144);report(read(),'checked',h);return 0
    if what=='media':
        if not args or any(int(k)not in [0,1,2,*range(79,146)] for k in args):raise ValueError()
        run=[sys.executable,'-B','-X','utf8','-u','work/reference/video/plattime.py',*args]
        budget=1728
    elif what in ('bridge','proof'):
        if args:raise ValueError()
        args=['sim']
        run=[sys.executable,'-B','-X','utf8','-u','source/tests/protocol.py']
        budget=3720 if what=='proof' else 4096
    elif what=='input':
        if args not in (['bench'],['published']):raise ValueError()
        binary='work/input-bench/local/bin' if args[0]=='bench' else 'engine/WitcherGuide/app/atlas-bin'
        run=['dotnet',binary+'/GraceAtlas.dll','--test-stream']
        budget=1840
    elif what=='host':
        if len(args)!=1 or args[0] not in ('web','game-ui','study','pad','engine'):raise ValueError()
        run=['dotnet','engine/WitcherGuide/app/atlas-bin/GraceAtlas.dll','--test-'+args[0]]
        budget=4096 if args[0] in ('study','engine','web') else 1800
    elif what=='batch-check':
        if args:raise ValueError()
        args=['compare']
        run=[str(home/'engine/WitcherGuide/app/python313/python.exe'),'-B','-X','utf8','-u',str(home/'source/tests/batches.py')]
        budget=2048
    elif what=='cliff-real':
        if args:raise ValueError()
        args=['compare']
        run=[str(home/'engine/WitcherGuide/app/python313/python.exe'),'-B','-X','utf8','-u',str(home/'source/tests/real_cliff.py')]
        budget=1640
    elif what=='cliff-check':
        if args:raise ValueError()
        args=['compare']
        run=[str(home/'engine/WitcherGuide/app/python313/python.exe'),'-B','-X','utf8','-u',str(home/'source/tests/cliff_checks.py')]
        budget=950
    elif what=='seam':
        if args:raise ValueError()
        args=['nokron']
        run=[str(home/'engine/WitcherGuide/app/python313/python.exe'),'-B','-X','utf8','-u',str(home/'source/content/upper_seam.py')]
        budget=1420
    elif what=='landmarks':
        if args:raise ValueError()
        args=['named']
        run=[str(home/'engine/WitcherGuide/app/python313/python.exe'),'-B','-X','utf8','-u',str(home/'source/content/landmarks.py')]
        budget=1270
    elif what=='cellmap':
        if args not in (['small'],['large']):raise ValueError()
        budget=1040 if args==['small']else 3200
        run=[str(home/'engine/WitcherGuide/app/python313/python.exe'),'-B','-X','utf8','-u',str(home/'source/tests/cellmaps.py'),*args]
    elif what=='classic':
        if len(args)!=1 or not re.fullmatch(r'classic-[a-z0-9-]{1,25}',args[0]):raise ValueError()
        run=['dotnet','work/isolated/engine/WitcherGuide/app/atlas-bin/GraceAtlas.dll','--test-precompute',args[0]]
        budget=892
    elif what=='panel':
        if len(args)!=1 or args[0] not in ('gamepad','front','pad-web','game-ui','supplies','browser','terrain','theme','zoom','gestures','map-revisit'):raise ValueError()
        if args[0]=='game-ui':
            run=['dotnet','engine/WitcherGuide/app/game-bin/GraceAtlas.dll','--test-game-ui']
        elif args[0] in ('front','supplies'):
            run=['node','source/tests/front.cjs','--map'if args[0]=='front'else'--supplies']
        else:run=['node','source/tests/'+args[0]+'.cjs']
        budget={'browser':2670,'terrain':1900,'theme':1930,'zoom':2330,'gestures':2400,'map-revisit':2320,'front':1830,'supplies':1830}.get(args[0],1610)
    elif what=='ui':
        if len(args)!=1 or args[0] not in ('browser','gamepad','terrain','pad-web','front','theme','zoom','preparation','import-drag','reloads','arrivals','room-ui','locks-ui','stages-ui','resumed-ui','rides-ui','stands-ui','live-zoom','gestures','map-revisit','video-ui','ingame-view','ingame-pad','ingame-layout','ingame-trail','ingame-map','ingame-menus','ingame-journey','guide-simple','guide-actions','guide-pad','guide-layout','guide-map','guide-resolution'):raise ValueError()
        run=['node','source/tests/'+args[0]+'.cjs']
        # Rapid page reloads temporarily keep both the outgoing and incoming
        # renderer alive. Give those two tests the same cap as the browser suite.
        budget={'browser':2670,'reloads':2670,'preparation':2670,'theme':1930,'zoom':2330,'import-drag':2380,'stands-ui':2290,'gestures':2400,'map-revisit':2320,'video-ui':2050,'ingame-view':2160,'ingame-pad':2340,'ingame-layout':2420,'ingame-trail':2240,'ingame-map':2480,'ingame-menus':2140,'ingame-journey':2210,'guide-simple':2300,'guide-actions':2490,'guide-pad':2270,'guide-layout':2530,'guide-map':2250,'guide-resolution':2420}.get(args[0],1900)
    elif what in ('network','vicinity','mobility','thresholds','springs'):
        if args:raise ValueError()
        args=[what]
        script={'network':'grace_network','vicinity':'near_target','mobility':'terrain_actions','thresholds':'thresholds','springs':'grace_network'}[what]
        run=[str(home/'engine/WitcherGuide/app/python313/python.exe'),'-B','-X','utf8','-u',str(home/'source/content'/(script+'.py')),'springs' if what=='springs' else 'build']
        budget=512
    elif what in ('highlands','stands','forage','fringes'):
        if args:raise ValueError()
        args=['survey']
        run=[str(home/'engine/WitcherGuide/app/python313/python.exe'),'-B','-X','utf8','-u',str(home/'source/content'/dict(highlands='highlands.py',stands='stand_paths.py',forage='local_walks.py',fringes='fringes.py')[what])]
        budget=1330
    elif what=='ground':
        if args not in ([],['stands']):raise ValueError()
        args=args or ['walk']
        run=[str(home/'engine/WitcherGuide/app/python313/python.exe'),'-B','-X','utf8','-u',str(home/'source/content/ground_gaps.py')]+([]if args==['walk']else args)
        budget=1200
    elif what=='landings':
        if args:raise ValueError()
        args=['walk']
        run=[str(home/'engine/WitcherGuide/app/python313/python.exe'),'-B','-X','utf8','-u',str(home/'source/content/landings.py')]
        budget=1450
    elif what=='entrances':
        if args:raise ValueError()
        args=['walk']
        run=[str(home/'engine/WitcherGuide/app/python313/python.exe'),'-B','-X','utf8','-u',str(home/'source/content/approach_paths.py'),'walk']
        budget=1450
    elif what=='branches':
        if len(args)!=1 or args[0] not in ('test','rooms','deep','lands','shadow','fine-rooms','fine-deep','fine-lands','fine-shadow'):raise ValueError()
        run=[str(home/'engine/WitcherGuide/app/python313/python.exe'),'-B','-X','utf8','-u',str(home/'source/content/branches.py'),*args]
        budget=1450
    elif what=='walk':
        if len(args)!=1 or args[0] not in ('check','one','lands','shadow','caves','deep','world','graces'):raise ValueError()
        run=[str(home/'engine/WitcherGuide/app/python313/python.exe'),'-B','-X','utf8','-u',str(home/'source/content/footprints.py'),*args]
        budget=1450
    elif what=='foyer':
        if args not in ([],['retry']):raise ValueError()
        args=['large-foyer-retry' if args else 'large-foyer']
        import json
        f=home/'work/isolated/work/paths/foyer'/(args[0]+'.trials')
        for line in f.read_text().splitlines():
            i,j,src,dest,d=json.loads(line)
            assert i==j and d['map'] in ('m18_00_00_00','m20_00_00_00','m21_00_00_00','m22_00_00_00')
        run=['dotnet','work/isolated/engine/WitcherGuide/app/atlas-bin/GraceAtlas.dll','--test-precompute',args[0]]
        budget=1900
    elif what in ('routes','small'): 
        if len(args)!=1 or not re.fullmatch('[a-z0-9-]{3,40}',args[0]):raise ValueError()
        run=['dotnet','work/isolated/engine/WitcherGuide/app/atlas-bin/GraceAtlas.dll','--test-precompute',args[0]]
        budget=4096
        if what=='small':
            # Reserve at most 1.8 GiB for small, single-interior map probes.
            # No surface map, subterranean world or capital shards.
            if not args[0].startswith('small-'):raise ValueError(args[0])
            import json
            path=home/'work/isolated/work/paths'/('foyer' if args[0]=='small-foyer' else '')/(args[0]+'.trials')
            book=json.loads((home/'data/book.json').read_bytes())['nodes']
            extras=json.loads((home/'data/collection.json').read_bytes())['fields']
            def interior(i):
                return book[i]['block'] if i<len(book)else extras[i-len(book)][1]
            for line in path.read_text().splitlines():
                i,j,*_=json.loads(line)
                assert interior(i)==interior(j) and re.fullmatch(r'm(?:25|30|31|32|34|39|40|41|42|43)_\d{2}_00_00',interior(i))
            del book,extras
            budget=1840
    else:raise ValueError(what)
    status=read();h=guard(budget)
    allowed=tiny_graph_safe if what in ('network','vicinity','mobility','thresholds','springs') else lambda s,first=False:safe(s,first,budget)
    if what in ('classic','panel'):allowed=lambda s,first=False:panel_safe(s,first,budget)
    if what in ('input','ui','highlands','stands','forage','fringes','landmarks','seam','ground','cliff-check','cliff-real'):
        # The UI or small geometry-only pass can coexist with a route bake. Reserve a full
        # planner, its own job and 20 GiB of other commit before starting.
        def allowed(status,first=False):
            info=Perf();ok(meter(C.byref(info),C.sizeof(info)))
            limit=info.limit*info.size/2**20
            projected=info.total*info.size/2**20+4096+(budget if first else 0)
            return projected<min(limit*.69,limit-20480) and status[1]>(28 if first else 22) and status[2]>18 and status[3]>72
    # Serial UI and terrain jobs hold the same exclusive lease as the
    # planner, so no second 4 GiB worker can be running at the same time.
    serial=(os.environ.get('GRACE_TEST_SERIAL')=='1' and
            what in ('input','ui','fringes','cliff-check','cliff-real'))
    if what=='proof' or serial:allowed=lambda s,first=False:proof_safe(s,first,budget)
    if serial and what=='ui' and args[0].startswith(('ingame-','guide-')):
        # Offscreen WebView fixtures use the panel reserve, in the exclusive lease.
        allowed=lambda s,first=False:panel_safe(s,first,budget)
    if not allowed(status,True):
        report(status,'held '+what+' '+args[0],h)
        deadline=time.monotonic()+min(2400,int(os.environ.get('GRACE_TEST_RESOURCE_TIMEOUT','0')))
        while not allowed(status,True):
            if time.monotonic()>=deadline or status[2]<7.25 or status[3]<18:return 11
            time.sleep(8)
            status=read()
    if serial or what in ('small','foyer','routes','batch-check','entrances','landings','branches','walk','network','vicinity','mobility','thresholds','springs','panel','classic','cellmap') or what=='host' and args[0] in ('web','study'):
        from planner_lease import acquire
        exclusive=acquire()
    report(status,'start '+what+' '+args[0],h)
    stream=open(home/'work'/('budget-'+what+'.txt'),'a',encoding='utf8')
    child=sp.Popen(run,stdout=stream,stderr=sp.STDOUT,stdin=sp.DEVNULL,creationflags=sp.CREATE_NO_WINDOW|sp.BELOW_NORMAL_PRIORITY_CLASS)
    stop_at=time.monotonic()+210 if what in ('panel','ui')else float('inf')
    limit=time.monotonic()+90
    try:
        while child.poll() is None:
            status=read()
            if time.monotonic()>stop_at:
                report(status,'test timeout '+what,h)
                call(K,'TerminateJobObject',W.BOOL,[W.HANDLE,W.UINT])(h,17)
                return 17
            if not allowed(status):
                report(status,'suspended '+what,h)
                ok(call(K,'TerminateJobObject',W.BOOL,[W.HANDLE,W.UINT])(h,12))
                return 12
            if (what=='ui' and args[0]=='zoom' and time.monotonic()>limit-88) or time.monotonic()>limit:
                report(status,('sample ui '+args[0])if what=='ui' else 'sample',h);limit=time.monotonic()+90
            try:child.wait(.25 if what in ('panel','classic','proof') else .8)
            except sp.TimeoutExpired:pass
    finally:
        if child.poll() is None:
            call(K,'TerminateJobObject',W.BOOL,[W.HANDLE,W.UINT])(h,13)
    stream.close()
    report(read(),'done '+what+' '+args[0],h)
    return child.returncode
if __name__=='__main__':sys.exit(main())
