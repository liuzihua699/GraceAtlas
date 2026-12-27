"""Choose a fresh start for offline regional previews which did not connect.

Only the private, bounded test harness reads these trials. A candidate is
never a preview until it passes the same geometry checks as earlier paths.
Do not turn an arrival-side grace, portal or a boss reward into a way in.
"""
import argparse, collections, json, math, re
from paths import G,N,base,globe,load
from pack_examples import read_rows, gap
from grace_order import unsuitable
from passage_paths import accepted

graces={j for _,_,j,_ in G}
poses={i:globe(n)for i,n in enumerate(N)if n.get('xyz')}
off_floor=set(load('surfaces')['edges'])
entries=load('entrances')
def prior():
    done={int(i)for i in load('paths')['rows']}
    done.update(int(i)for i in load('landmarks'))
    done.update(int(i)for i in load('maneuvers') if i.isdigit())
    done.update(int(i)for row in entries['rooms']for i in row['goals'])
    done.update(int(i)for row in load('landings').values()for i in row)
    done.update(v[0]for v in load('thresholds').values())
    done.update(i for i,j,route in accepted())
    via=load('approaches')
    for k in entries['rows']:
        if k.get('exit') or k.get('temporary')or k.get('ledge')or k.get('rim')or k.get('battle')and k['id']in via:
            done.update(k['only'])
    tries=collections.defaultdict(dict)
    for file in sorted(base.glob('*.results'),key=lambda p:p.stat().st_mtime):
        for r in read_rows(file):
            i,j=r['i'],r['j']
            if i in done or unsuitable(i,j):continue
            assert (r['start'],r['goal'])==(N[j]['id'],N[i]['id'])
            state=gap(r['state'],r.get('route'),i,j)
            if state=='ready':
                done.add(i)
            elif not file.stem.startswith('z-'):
                tries[i][j]=state
    return done,tries

# The right approach to these objectives includes a distinct transfer.
special={1112,1472,1820,1827,1828,1829,5075,5076,5221,5222,5223}
def available(i,used,limit):
    m,v=poses[i]
    n=N[i]
    if i in special or i in off_floor or any(n.get(k)for k in ('projectionNote','departure','passage')):return []
    if 'travel_handoff'in used.values():return []
    eligible=[]
    for j in graces:
        if j==i or unsuitable(i,j)or j in used and used[j]!='error':continue
        w,p=poses[j]
        if w!=m:continue
        if n.get('extra')and n.get('near',-1)>=0 and unsuitable(n['near'],j):continue
        d=math.dist(v,p)
        if not 1.32<d<=limit:continue
        diff=abs(v[1]-p[1])
        score=d+1.32*diff
        eligible.append((score,j))
    return [j for score,j in sorted(eligible)]

def create(label,part,limit,save=False):
    assert re.fullmatch(r'gaps-[a-z0-9-]{2,30}',label)
    loc=base/(label+'.trials')
    if save and loc.with_suffix('.results').exists():raise FileExistsError(label)
    done,attempted=prior()
    counts=collections.Counter();cases=[]
    for i in sorted(set(poses)-done):
        m,v=poses[i]
        if not m.startswith(('m60','m61')):continue
        if part!='both'and (part=='lands')!=m.startswith('m60'):continue
        options=available(i,attempted[i],limit)
        if not options:continue
        j=options[0]
        cases.append([i,j,N[j]['id'],N[i]['id'],options[1:4]])
        counts[next(reversed(attempted[i].values()),'first')]+=1
    # Keep per-start runs together to reuse the checked regional geometry.
    cases.sort(key=lambda row:(poses[row[1]][0],row[1],row[0]))
    text=''.join(json.dumps(row,separators=(',',':'))+'\n' for row in cases)
    if save and text:
        if loc.exists():assert loc.read_text('utf8')==text
        else:loc.write_text(text,encoding='utf8')
    print(label,part,len(cases),'objectives',sum(i<5630 for i,*_ in cases),'in chapters',len(set(r[1]for r in cases)),'starts',dict(counts))
    return cases
if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('label')
    p.add_argument('--part',choices=['lands','shadow','both'],default='both')
    p.add_argument('--limit',type=int,default=895)
    p.add_argument('--write',action='store_true')
    args=p.parse_args()
    create(args.label,args.part,args.limit,args.write)
