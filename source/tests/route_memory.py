"""Temporary own-worker peak sampler. Isolated offline planner only."""
from pathlib import Path
import os,sys,threading,time
from ctypes import WinDLL,Structure,c_uint32,c_size_t,c_void_p,byref,sizeof
if __name__=='__main__':
    import runpy
    base=Path.cwd().resolve()
    assert len(sys.argv)==2 and Path(sys.argv[1]).resolve()==base/'navigation/route_server.py'
    sys.argv=sys.argv[1:]
else:
    base=Path(__file__).resolve().parents[1]
assert (base/'ATLAS_MOCK_ONLY').exists() and not (base/'ground-guide/elden_ground_guide.dll').exists()
out=base.parents[2]/'work'/'route-memory.log'
class Stats(Structure):
    _fields_=[('cb',c_uint32),('pf',c_uint32)]+[(s,c_size_t) for s in 'ws_peak ws pg_pk pg np_pk np page page_pk private'.split()]
kernel=WinDLL('kernel32');ps=WinDLL('psapi')
kernel.GetCurrentProcess.restype=c_void_p
get=ps.GetProcessMemoryInfo
me=c_void_p(kernel.GetCurrentProcess())

def array_sample(frame,cur):
    # Inventory only names, byte counts and dtype. No coordinate / source
    # values, and no references escape the call. CPython 3.13 read proxy.
    if sys.version_info[:2]!=(3,13) or cur<900 or os.environ.get('GRACE_ARRAY_AUDIT')!='1':return
    names=[]
    for k,v in frame.f_locals.items():
        if type(v).__name__=='ndarray' and v.nbytes>=1048576:
            names.append((int(v.nbytes),k+('!' if v.flags.owndata else ''),v.dtype.str))
    with (out.parent/'route-allocation.log').open('a',encoding='ascii')as log:
        print(os.getpid(),cur,frame.f_lineno,' '.join(k+':'+str(n//1024)+':'+d for n,k,d in sorted(names,reverse=True)),file=log)
def sample():
    own=threading.get_ident()
    begin=time.monotonic()
    peak=-1;prev=-1
    st=Stats()
    with out.open('a',encoding='ascii')as stream:
        while True:
            if get(me,byref(st),sizeof(st)):
                cur=st.private>>20
                if cur>=peak+64 or cur>3000 and cur>peak or prev-cur>=375:
                    phase=[]
                    for tid,frame in sys._current_frames().items():
                        if tid==own:continue
                        while frame:
                            code=frame.f_code
                            if 'navigation' in code.co_filename and code.co_name not in ('<module>','_planner_checkpoint'):
                                phase.append(f'{code.co_name}:{frame.f_lineno}')
                                if code.co_name=='_plan_with_half_width':array_sample(frame,cur)
                            frame=frame.f_back
                    print(os.getpid(),round(time.monotonic()-begin,2),cur,st.ws>>20,' '.join(phase[:6]),file=stream,flush=True)
                    peak=max(cur,peak);prev=cur
            time.sleep(.10)
threading.Thread(target=sample,daemon=True).start()
if __name__=='__main__':
    runpy.run_path(sys.argv[0],run_name='__main__')
