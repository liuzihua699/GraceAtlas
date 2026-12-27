"""Optional local walks for field ingredients outside the grace network.
Use a named pickup location as a separate starting point, never as a grace.
Avoid untrusted ledges, explicit gates, inaccessible arrival areas and traps.
"""
import json,math,collections,gc,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from paths import N,item,base,globe,load
from pack_examples import gap,read_rows,graces
from coverage_counts import coverage
outfile=base/'foyer'/'forage.results'
def safe(i):
    if i<item['base']or not N[i].get('extra')or N[i].get('passage'):return False
    raw,block,xyz,p,near,k,name,kind=item['fields'][i-item['base']]
    return kind in (0,1) and block[:6] not in ('m10_01','m30_13','m30_01') and raw not in item['fieldNotes']
def origin(j):
    n=N[j]
    return j<item['base'] and j not in graces and n.get('kind')not in ('机关通路','主线支线','首领','敌人掉落','赐福')and not any(n.get(k)for k in ('departure','places','approx','stand','pre','passage','fog','battleXYZ'))
def score(row):
    i,j,d=row['i'],row['j'],row['route']
    if not safe(i) or not origin(j) or row['start']!=N[j]['id'] or row['goal']!=N[i]['id']:return
    if not row.get('navmesh') or d['actions'] or gap(row['state'],d,i,j,True)!='ready':return
    v=d['points']
    m,x=globe(N[i]);w,y=globe(N[j]);chord=math.dist(x,y)
    if w!=m or chord>246 or abs(x[1]-y[1])>26:return
    if math.dist(x,v[-1])>1.91 or math.dist(y,v[0])>1.91:return
    if abs(x[1]-v[-1][1])>1.21 or abs(y[1]-v[0][1])>1.21:return
    if any(math.dist(a,b)>6.012 or abs(a[1]-b[1])>.556 for a,b in zip(v,v[1:])):return
    length=sum(math.dist(a,b) for a,b in zip(v,v[1:]))
    if length>min(340,chord*2.2+20):return
    if w=='m12_02_00_00'and (x[1]<-720)!=(y[1]<-720):return
    return length,j
def survey():
    import footprints as fp
    groups=coverage()
    missing={i for i in groups['untraced']if safe(i)}
    if outfile.exists():
        missing.update(r['i']for r in read_rows(outfile)if safe(r['i'])and r['i'] not in groups['direct'])
    additional={int(k)for k in load('maneuvers') if k.isdigit()}
    best={};checked=set();matched=set()
    for world in sorted(set(fp.areas[i][0]for i in missing)):
        targets={i for i in missing if fp.areas[i][0]==world}
        sources={j for j in groups['direct']|additional if fp.areas[j][0]==world and origin(j)}
        batches=collections.defaultdict(set)
        for i in targets:
            x=fp.areas[i][1]
            for j in sources:
                y=fp.areas[j][1]
                if math.dist(x,y)>246 or abs(x[1]-y[1])>26:continue
                tiles={fp.block(i),fp.block(j)}
                if len(tiles)==2:
                    a,b=sorted(tiles)
                    tiles.update([a[:4]+b[4:],b[:4]+a[4:]])
                batches[tuple(sorted(tiles))].add((i,j))
        for tiles,pairs in sorted(batches.items()):
            folder=fp.folder(world)
            existing={t for t in tiles if (folder/t/'block.eblk').is_file()}
            cost=sum(fp.meta(folder/t/'block.eblk')['n']for t in existing)
            if not existing or cost>(2461000 if world=='m12_02_00_00' else 1200000):continue
            wanted={i for i,j in pairs}
            starts={j for i,j in pairs}
            checked.update(wanted)
            for r in fp.walks(world,existing,wanted,origins=starts):
                matched.add(r['i'])
                value=score(r);i=r['i']
                if value and (i not in best or value<best[i][0]):best[i]=value,r
            gc.collect()
        print(world,len(targets&best.keys()),'of',len(targets))
    with outfile.open('w',encoding='utf8')as sink:
        for i,(_,r) in sorted(best.items()):sink.write(json.dumps(r,separators=(',',':'))+'\n')
    print('visited',len(checked),'walkable',len(matched),'ids',sorted(matched)[:24])
    print('connected from named pickup',len(best),'of',len(missing))
def prolong(best):
    # At the Shaded Castle the exact foot of a recorded pickup is also
    # the start of a short, continuous walk. Inherit the earlier flags.
    if not outfile.is_file():return
    for r in read_rows(outfile):
        i,j=r['i'],r['j']
        if not score(r) or i in best or j not in best:continue
        start=best[j];a=start['route'];b=r['route'];v=b['points']
        if a['map']!=b['map'] or math.dist(a['points'][-1],v[0])>.002:continue
        if i!=13219 or j!=2928:continue
        assert start['j']==2907 and set(start['flags'])=={1039540582,1039540853}
        assert len(v)<=12 and sum(math.dist(x,y)for x,y in zip(v,v[1:]))<4
        path={**a,'points':a['points']+v[1:]}
        best[i]={**start,'i':i,'goal':N[i]['id'],'route':path}
def attach(add):
    if not outfile.exists():return
    baseline=load('paths')['rows'];moves=load('maneuvers')
    for r in read_rows(outfile):
        i,j=r['i'],r['j']
        if str(i)in baseline or str(j)in moves:continue
        assert score(r) and str(j)in baseline
        name=N[j]['name'].split('｜')[-1]
        add(i,r['route'],N[j]['area']+' · '+name+'附近',
            '先定位「'+name+'」原本所在的位置。从这处地标沿同层地面找采集点。如果看不到材料，请核对地形和已采集状态。',j,None,None)
if __name__=='__main__':survey()
