"""Plan the approach separately so reaching a gate cannot mark a pickup as done."""
from __future__ import annotations
import sys,time,math,json,collections,gc
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from paths import N,G,globe,load,base,db
from select_trials import records
from pack_examples import gap,compress
import ledge
directory=base/'approach'
directory.mkdir(exist_ok=True)
first=len(N)
entries=[a for a in load('entrances')['rows']if not a.get('stage')]
for a in entries:
    N.append(dict(id='atlas.entry.'+a['id'],block=a['map'],xyz=a['xyz']))
ids=range(first,len(N))
access={i:globe(N[i])for i in ids}
portal_indices={N[i]['id']:i for i in ids}
def align_portals(rows):
    # Portal offsets move after the collection expands. The opaque ID is stable.
    for r in rows:
        key=r.get('goal')or r.get('toId')
        if key in portal_indices:r['i']=portal_indices[key]
        yield r
starts={i:globe(N[i])for _,_,i,_ in G}
def completed():
    from grace_order import unsuitable
    best={}
    for src in sorted(directory.glob('*.results')):
        for r in align_portals(records(src)):
            i,j=r['i'],r['j']
            assert i in access and j in starts
            assert r['start']==N[j]['id'] and r['goal']==N[i]['id']
            k=entries[i-first]
            if k.get('battle') and unsuitable(k['only'][0],j):continue
            if k.get('balcony') or k.get('climb'):continue # Starts only from a confirmed intermediate landing.
            if k.get('fieldGate') and j!=k['fromGrace']:continue
            if (k.get('battle') or k.get('exit') or k.get('crater') or k.get('towerLift')) and not r.get('navmesh') and r['state']=='ready':assert r.get('conditions',[])==k['conditions']
            if gap(r['state'],r.get('route'),i,j)!='ready':continue
            if i not in best or (best[i].get('navmesh')and not r.get('navmesh')):best[i]=r
    return best
def plan():
    import footprints as fp
    fp.areas.update(access)
    done=set(completed())
    groups=collections.defaultdict(set)
    for i,(m,v) in access.items():
        if i not in done and not entries[i-first].get('balcony') and not entries[i-first].get('climb'):groups[m].add(i)
    t=time.monotonic();count=0
    with (directory/'z-walk.results').open('a',encoding='utf8')as log:
        log.write('\n')
        for m,wanted in sorted(groups.items()):
            for tiles,batch in fp.batches(m,wanted):
                missing=batch-done
                if not missing:continue
                if (base/'pause').exists()or (directory/'pause').exists():return
                for r in fp.walks(m,tiles,missing):
                    if gap(r['state'],r['route'],r['i'],r['j'])!='ready':continue
                    log.write(json.dumps(r,separators=(',',':'))+'\n')
                    done.add(r['i'])
                log.flush();count+=1;gc.collect()
                if count%15==0:print(m,'groups',count,'complete',len(done),'after',round(time.monotonic()-t),'s',flush=True)
    print('entrance coverage',len(done),'of',len(ids))
def prepare(label='via-main',alllegs=False):
    assert label in ('via-main','via-gaps','via-more')
    tests=directory/(label+'.trials')
    if tests.with_suffix('.results').exists():return
    existing=completed()
    used={(r['i'],r['j'])for p in directory.glob('via-*.results')for r in align_portals(records(p))}
    tasks=[]
    for i,(m,t) in access.items():
        if entries[i-first].get('battle'):continue
        if i in existing and (not alllegs or not existing[i].get('navmesh')):continue
        options=[j for j,(m2,s)in starts.items()if m2==m and 1.3<math.dist(t,s)<2000 and (i,j)not in used]
        if not options:continue
        def score(j):
            v=starts[j][1]
            return math.dist(v,t)+abs(v[1]-t[1])*.9
        options.sort(key=score);j=options[0]
        tasks.append([i,j,N[j]['id'],N[i]['id'],options[1:5]])
    tasks.sort(key=lambda a:(starts[a[1]][0],round(starts[a[1]][1][0]/768),round(starts[a[1]][1][2]/768),a[1]))
    tests.write_text(''.join(json.dumps(t,separators=(',',':'))+'\n'for t in tasks),encoding='utf8')
    print('planned',len(tasks),'of',len(ids))
def pack():
    table={};walk=0
    for i,r in sorted(completed().items()):
        route=r['route'];p=route['points'];j=r['j']
        approx=r.get('navmesh',False)
        if approx:
            walk+=1
            assert not route.get('actions') and math.dist(p[0],starts[j][1])<=1.911 and math.dist(p[-1],access[i][1])<=1.911
            assert all(abs(v[1]-u[1])<=.554 and math.dist(u,v)<6.01 for u,v in zip(p,p[1:]))
        code,actions,n,_=compress(p,ledge.tag(route['map'],p,route['actions']),.11)
        table[entries[i-first]['id']]=[j,route['map'],code,actions]+([1]if approx else [])
    # Some guides intentionally meet at an existing grace (e.g. Nokron).
    # Reuse its verified arrival only when both raw positions and map agree.
    prepared=load('paths')['rows']
    shared=0
    for a in entries:
        if a['id']in table:continue
        if a.get('climb'):
            # Some map approaches are identical to a seal or a wind column.
            # Never preview a jump by drawing back from a grace at the top.
            if a.get('balcony') or a.get('prior') and a.get('stop',0)>2:continue
            k=a['pointIndex']
            assert N[k]['block']==a['map'] and a['xyz']==N[k]['xyz']
            old=prepared.get(str(k))
            if old and old[0] not in a['only'] and old[0] not in (4420,4883):
                table[a['id']]=old;shared+=1
            continue
        if a.get('sharedStop'):
            original=next(r for r in entries if r['id']==a['sharedStop'])
            assert original['map']==a['map'] and math.dist(original['xyz'],a['xyz'])<.001
            table[a['id']]=table[original['id']];shared+=1
            continue
        if 'waypoint' in a:
            j=a['waypoint']
            assert N[j]['block']==a['map'] and a['xyz']==N[j]['xyz']
            if str(j)in prepared:
                table[a['id']]=prepared[str(j)]
                shared+=1
            continue
        for j in starts:
            record=prepared.get(str(j))
            if not record or record[4:5]==[2] or N[j]['block']!=a['map'] or math.dist(a['xyz'],N[j]['xyz'])>.012:continue
            table[a['id']]=record
            shared+=1;walk+=int(record[4:5]==[1])
            break
    print('shared meeting points',shared)
    (db/'approaches.json').write_text(json.dumps(table,ensure_ascii=False,separators=(',',':')),encoding='utf8')
    print('entrances',len(table),'walk',walk,'missing',len(entries)-len(table))
if __name__=='__main__':
    mode=sys.argv[1]if len(sys.argv)>1 else 'pack'
    if mode=='walk':plan()
    if mode.startswith('via-'):prepare(mode,mode=='via-main')
    if mode in ('walk','pack'):pack()
