"""Offline routes ending at the front of the entrance. No defeat assumed."""
from approach_paths import directory,entries,access,completed,starts,first,N,G
from collections import defaultdict
import json,math
def prepare(retry=False):
    attempted=defaultdict(set)
    for path in directory.glob('via-fog-*.results'):
        for line in path.read_text('utf8').splitlines():
            if line.strip():
                row=json.loads(line)
                attempted[row['goal']].add((row['j'],tuple(row.get('conditions',[]))))
    byflag={int(f):j for _,f,j,_ in G}
    existing=completed()
    groups=defaultdict(list)
    for idx,k in enumerate(entries,first):
        if not k.get('battle') or idx in existing:continue
        i,=k['only']
        m,xyz=access[idx]
        proposed=byflag[N[i]['grace'][0]]
        assert proposed<i and i!=1214 or proposed==1171,(i,proposed)
        def rank(j):
            pos=starts[j][1]
            return (-1 if j==proposed else math.dist(xyz,pos)+.6*abs(pos[1]-xyz[1]))
        possible=[j for j,(mm,v)in starts.items()if mm==m and j<i and math.dist(v,xyz)<1050 and (j,tuple(k['conditions'])) not in attempted[N[idx]['id']]]
        options=sorted(possible,key=rank)
        if not options:
            print('no previous grace',i,proposed)
            continue
        j=options[0]
        print(i,j,'reference' if j==proposed else 'alternate',N[j]['name'].split('｜')[-1])
        tag='field'if m.startswith(('m60_','m61_'))else'core'
        groups[tag].append([idx,j,N[j]['id'],N[idx]['id'],options[1:4],k['conditions']])
    for tag,rows in groups.items():
        rows.sort(key=lambda v:(starts[v[1]][0],v[1]))
        dest=directory/('via-fog-'+tag+('-retry' if retry else '')+'.trials')
        assert not dest.with_suffix('.results').exists()
        dest.write_text(''.join(json.dumps(r,separators=(',',':'))+'\n'for r in rows),encoding='utf8')
        print(dest.name,len(rows))
if __name__=='__main__':
    import sys
    prepare('retry' in sys.argv)
