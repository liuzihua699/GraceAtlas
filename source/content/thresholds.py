"""Walkable arrival segments between the inside of a door and the first grace.

Door positions use the local ERNav paired coordinate table. An exterior map
marker must not be used for an interior snap. Only undirected walk links can be
reversed. No implicit lifts or shortcuts, and never cross a blocked seam.
"""
from __future__ import annotations
import sys,math,re,json,gc,collections
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from paths import G,N,load,db
import ledge
from pack_examples import compress

def doors():
    raw=json.loads((db.parent/'engine/WitcherGuide/app/data/guides/dungeon-entrances.json').read_bytes())
    for k in load('entrances')['rows']:
        if not re.fullmatch('e[0-9]+',k['id'])or k['kind'] not in ('入口','正门','通城隧道','外墙平台','教区入口'):continue
        r=raw[int(k['id'][1:])]
        assert k['dest']==r['interiorMap'] and k['map']==r['map'] and r.get('entryEnabled')is not False
        p=r.get('interiorPosition')
        if not p:continue
        choices=sorted((math.dist(p,N[i]['xyz']),i)for _,_,i,_ in G if N[i]['block']==k['dest'])
        # Belurat's small altar sits directly above the gate, past the
        # approach streets. Use the first accessible grace within the walls.
        if k['id']=='e71':choices=[pair for pair in choices if pair[1]==4455]
        if not choices or choices[0][0]>260:continue
        yield k,p,choices[0][1]
def build():
    import footprints as fp
    table={};reason=collections.Counter()
    for k,p,j in doors():
        i=len(N);world=k['dest'];pid=k['id']
        point=N[j]['xyz']
        if math.dist(p,point)<1.91:
            reason['at grace']+=1;continue
        N.append({'id':'threshold.'+pid,'block':world,'xyz':p})
        fp.areas[i]=(world,p)
        if not (fp.folder(world)/world/'block.eblk').is_file():
            reason['no tile']+=1;continue
        record=next(fp.walks(world,{world},{i}),None)
        if not record or record['j']!=j:
            reason['unconnected or other grace']+=1;continue
        assert not record['route']['actions']
        pts=record['route']['points'][::-1]
        assert math.dist(pts[0],p)<=1.911 and math.dist(pts[-1],point)<=1.911
        assert all(abs(a[1]-b[1])<=.554 and math.dist(a,b)<6.01 for a,b in zip(pts,pts[1:]))
        length=sum(math.dist(a,b)for a,b in zip(pts,pts[1:]))
        if length>360 or length>math.dist(p,point)*4+20:
            reason['detour']+=1;continue
        if length<1.4:
            reason['at grace']+=1;continue
        code,_,_,_=compress(pts,[],.11)
        table[pid]=[j,world,code,p]
        gc.collect()
    print('from interior door',len(table),'of paired',len(list(doors())),reason)
    if table:(db/'thresholds.json').write_text(json.dumps(table,separators=(',',':')),encoding='utf-8')
root=db.parent/'work/isolated/work/paths/foyer'
def prepare():
    root.mkdir(exist_ok=True)
    ready=load('thresholds')
    groups={'small-foyer':[],'large-foyer':[]}
    for k,p,j in doors():
        if k['id']in ready or math.dist(p,N[j]['xyz'])<1.91:continue
        label='small-foyer' if re.fullmatch(r'm(?:25|30|31|32|34|39|40|41|42|43)_\d{2}_00_00',k['dest'])else'large-foyer'
        details={'map':k['dest'],'position':p,'door':k['id']}
        groups[label].append([j,j,'inside.'+k['id'],N[j]['id'],details])
    for label,rows in groups.items():
        if (root/(label+'.results')).exists():
            if label!='large-foyer' or not rows:continue
            label+='-retry'
            if (root/(label+'.results')).exists():continue
        assert len({k[0]for k in rows})==len(rows)
        (root/(label+'.trials')).write_text(''.join(json.dumps(t,separators=(',',':'))+'\n'for t in rows),encoding='utf8')
        print(label,len(rows))
def pack():
    from pack_examples import gap
    from select_trials import records
    table=load('thresholds')
    landings={'inside.'+k['id']:(k,p,j)for k,p,j in doors()}
    stats=collections.Counter()
    for file in root.glob('*.results'):
        # Staged and material-only walks use separate provenance and checks.
        if file.stem.startswith('stages-') or file.stem in ('terraces','forage'):continue
        for r in records(file):
            k,p,j=landings[r['start']]
            if r['i']!=j:
                assert k['id']=='e71'and r['i']==4461
                continue
            assert r['i']==r['j']==j and N[j]['id']==r['goal']
            a=len(N);N.append({'block':k['dest'],'xyz':p})
            route=r['route']
            state=gap(r['state'],route,j,a,named=True)
            if state!='ready':stats[state]+=1;continue
            pts=route['points'];actions=route['actions']
            if math.dist(pts[0],p)>3.5 or math.dist(pts[-1],N[j]['xyz'])>3.5:stats['gap']+=1;continue
            length=sum(math.dist(a,b)for a,b in zip(pts,pts[1:]))
            if length>1250:stats['detour']+=1;continue
            code,acts,_,_=compress(pts,ledge.tag(route['map'],pts,actions),.11)
            table[k['id']]=[j,k['dest'],code,p,acts]
            stats['engine']+=1
    print('inside leads',len(table),stats)
    (db/'thresholds.json').write_text(json.dumps(table,separators=(',',':')),encoding='utf-8')
if __name__=='__main__':
    if sys.argv[1:]==['build']:build()
    elif sys.argv[1:]==['prepare']:prepare()
    elif sys.argv[1:]==['pack']:pack()
    else:raise SystemExit('build, prepare or pack')
