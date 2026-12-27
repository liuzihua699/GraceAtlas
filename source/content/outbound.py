"""Prepare only isolated entrance previews. Never invent resulting progress."""
import json
from approach_paths import directory, entries, portal_indices, access, starts, first
from paths import N, base, load
from passage_paths import events, folder

def prepare():
    routes=[]
    # Grace in the source room, never across the world boundary.
    for label,j in [(27,996),(32,120),(52,650),(55,3440),(58,1596),(89,4834),(94,4979)]:
        key='atlas.entry.exit-'+str(label)
        i=portal_indices[key]
        k=entries[i-first]
        assert k.get('exit') and j in starts and starts[j][0]==access[i][0]
        assert all(int(t) in load_flags for t in k['conditions'])
        routes.append([i,j,N[j]['id'],key,[],k['conditions']])
    steps=[]
    j=1596
    covered=load('paths')['rows']
    for i in range(1605,1615):
        if str(i) in covered:continue
        assert N[i]['block']==N[j]['block']=='m31_21_00_00' and N[i]['passage']==[1604]
        steps.append([i,j,N[j]['id'],N[i]['id'],[],events(i)])
    for loc,rows in [(directory/'via-exit-main.trials',routes),(folder/'doors-rooms-gaol.trials',steps)]:
        if loc.with_suffix('.results').exists() or loc.exists():continue
        loc.write_text(''.join(json.dumps(t,separators=(',',':'))+'\n' for t in rows),encoding='utf8')
        print(loc.name,len(rows))

if __name__=='__main__':
    load_flags=set(load('book')['signals'])
    prepare()
