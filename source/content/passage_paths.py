"""Isolated previews from a named grace *after* named prerequisites.
No game/save data. These routes must stay separate from paths.json.
"""
from collections import Counter,defaultdict
import math,sys,json
from paths import base,db,G,globe,N,load
from pack_examples import gap,compress,read_rows
from ledge import tag as actions
folder=base/'passages'
def events(i):
    return [str(N[j]['test'][1]) for j in N[i]['passage']]

def accepted():
    from grace_order import unsuitable
    for file in sorted(folder.glob('doors-*.results')):
        for r in read_rows(file):
            i,j=r['i'],r['j']
            assert r['start']==N[j]['id'] and r['goal']==N[i]['id']
            if N[i].get('battleXYZ'):
                # The early trial used the coordinates of a separate arena.
                assert r['state']!='ready'
                continue
            if r['conditions']!=events(i):
                # A previous partial attempt stopped at a missing prerequisite.
                assert r['state']!='ready' and set(r['conditions'])<set(events(i)),(i,r['conditions'])
                continue
            assert i not in N[i]['passage']
            if unsuitable(i,j):continue
            if gap(r['state'],r.get('route'),i,j)=='ready':yield i,j,r['route']

def prepare(retry=False,nested=False):
    from grace_order import unsuitable
    folder.mkdir(exist_ok=True)
    ok={i for i,j,r in accepted()}
    attempted=defaultdict(set)
    for file in sorted(folder.glob('doors-*.results')):
        for row in read_rows(file):
            if row['conditions']==events(row['i']):attempted[row['i']].add(row['j'])
    known={int(i)for i in load('paths')['rows']}
    byflag={q[1]:q[2]for q in G}
    anchors=defaultdict(list)
    for name,fl,i,p in G:anchors[globe(N[i])[0]].append(i)
    cases=defaultdict(list)
    for i,n in enumerate(N):
        if nested and i not in {985,986,987,988,3086,2562,2570,2574,2575,2576,3681,3688,*range(4672,4688)}:continue
        if 'passage'not in n or n.get('battleXYZ') or i in ok or i in known:continue
        world,xyz=globe(n)
        ref=n.get('grace')or []
        suggested=byflag.get(ref[0])if ref else None
        def rank(j):
            raw=globe(N[j])[1]
            return -1 if suggested==j else math.dist(raw,xyz)+.74*abs(raw[1]-xyz[1])
        forbidden=set(n['passage'])|{i}
        if i==1213:forbidden.add(1215)
        picks=sorted([j for j in anchors[world]if j not in forbidden and j not in attempted[i] and not unsuitable(i,j) and math.dist(globe(N[j])[1],xyz)>1.3 and math.dist(globe(N[j])[1],xyz)<950],key=rank)
        if not picks:continue
        j=picks[0]
        phase='field'if world.startswith(('m60_','m61_'))else'rooms'
        cases[phase].append([i,j,N[j]['id'],n['id'],picks[1:],events(i)])
    for phase,rows in cases.items():
        rows.sort(key=lambda r:(globe(N[r[0]])[0],r[1],r[0]))
        dest=folder/('doors-'+phase+('-nested' if nested else '-alt' if retry else '')+'.trials')
        assert not dest.with_suffix('.results').exists()
        dest.write_text(''.join(json.dumps(q,separators=(',',':'))+'\n'for q in rows),encoding='utf8')
        print(dest.name,len(rows),[r[0]for r in rows[:6]])
def pack():
    book=load('paths')['rows'];out={}
    for i,j,r in accepted():
        if i in out or str(i)in book:continue
        pts=r['points'];acts=actions(r['map'],pts,r['actions'])
        code,labels,n,_=compress(pts,acts)
        out[i]=[j,r['map'],code,labels,4,None,0,events(i)]
    (db/'passage-paths.json').write_text(json.dumps(out,separators=(',',':')),encoding='utf8')
    print('conditional routes',len(out),Counter(q[1][:3]for q in out.values()))
if __name__=='__main__':
    if sys.argv[1]=='pack':pack()
    else:prepare(sys.argv[1]=='retry',sys.argv[1]=='nested')
