"""Only replay synthetic pre-fix errors and new, reviewed gate cases."""
from pathlib import Path
import math,json,collections
from paths import N,G,globe,base,load
from pack_examples import gap,read_rows
from grace_order import unsuitable
def write(target,cases):
    assert not target.with_suffix('.results').exists()
    assert len({i[0]for i in cases})==len(cases)
    cases.sort(key=lambda r:(globe(N[r[1]])[0],r[1],r[0]))
    if cases:
        target.write_text(''.join(json.dumps(r,separators=(',',':'))+'\n'for r in cases),'utf8')
    print(target.name,len(cases))
def failed():
    ok=set()
    retry={}
    for f in sorted(base.glob('*.results')):
        if f.stem.startswith('z-')or f.stem=='gaps-review':continue
        for r in read_rows(f):
            i,j=r['i'],r['j']
            if unsuitable(i,j):continue
            if gap(r['state'],r.get('route'),i,j)=='ready':ok.add(i)
            if r['state']!='error' or r['start']!=N[j]['id'] or r['goal']!=N[i]['id']:continue
            retry.setdefault(i,[i,j,r['start'],r['goal'],[]])
    task=collections.defaultdict(list)
    for i,q in retry.items():
        if i in ok:continue
        world=globe(N[i])[0]
        label='gaps-repaired'if world[:3]in ('m60','m61')else'rooms-repaired'
        task[label].append(q)
    for tag,cases in task.items():
        write(base/(tag+'.trials'),cases)
def gates():
    from passage_paths import events,accepted,folder
    needed={831,1700,2422,2667,2737,3105,3127,3350,4519,4671,4683,4684,4685,4686,4687}
    byflag={int(f):j for _,f,j,_ in G}
    direct=load('paths')['rows'];covered={i for i,j,r in accepted()}
    todo=[]
    for i in sorted(needed-covered):
        if str(i)in direct:continue
        n=N[i];j=byflag[n['grace'][0]]
        assert not unsuitable(i,j) and globe(n)[0]==globe(N[j])[0],(i,j)
        todo.append([i,j,N[j]['id'],n['id'],[],events(i)])
    write(folder/'doors-first.trials',todo)
if __name__=='__main__':
    gates();failed()
