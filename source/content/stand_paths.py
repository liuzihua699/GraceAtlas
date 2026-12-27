"""Bake the last walk to reviewed interaction positions, never to a floating actor."""
import sys,math,collections,json,gc
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from paths import N,G,base,globe,db,load,item
from grace_order import unsuitable
from pack_examples import graces,gap,read_rows,compress
folder=base/'stances'
folder.mkdir(exist_ok=True)
goals={i:globe(n['stand']) for i,n in enumerate(N) if n.get('stand')}

def checked(row):
    i,j=row['i'],row['j'];r=row.get('route')
    assert i in goals and j in graces and row['goal']==N[i]['id'] and row['start']==N[j]['id']
    if unsuitable(i,j) or gap(row['state'],r,i,j,destination=N[i]['stand'])!='ready':return
    world,t=goals[i];assert world==r['map']
    pts=r['points'];q=pts[-1]
    if row.get('navmesh'):
        assert not r.get('actions') and math.dist(pts[0],globe(N[j])[1])<1.912 and math.dist(q,t)<1.912
        assert all(abs(p[1]-x[1])<=.556 and math.dist(p,x)<=6.012 for p,x in zip(pts,pts[1:]))
    if row.get('checkedWalks'):
        assert row['checkedWalks']==[[a,b]for a,b,t in r['actions'] if t=='recorded_walk']
        for a,b in row['checkedWalks']:
            assert b>a+1 and all(math.dist(x,y)<=6.012 and abs(x[1]-y[1])<.56 for x,y in zip(pts[a:b],pts[a+1:b+1]))
    if abs(q[1]-t[1])>1.57 or math.dist(q,t)>2.05:return
    return (int(row.get('navmesh',False)),sum(math.dist(a,b)for a,b in zip(pts,pts[1:])))

def survey():
    import footprints as fp
    from grace_network import tilesclose
    # In this worker, graph attachment uses the interaction point. N still
    # holds the real target position, evidence, stable IDs and phase flags.
    fp.areas.update(goals)
    best={}
    for world in sorted(set(m for m,_ in goals.values())):
        selected={i for i,(m,t) in goals.items()if m==world}
        starts={j for j in graces if fp.areas[j][0]==world and any(math.dist(fp.areas[j][1],goals[i][1])<900 for i in selected)}
        for tiles,ids,want in tilesclose(fp,world,starts,selected):
            want={i for i in want if any(not unsuitable(i,j) and math.dist(goals[i][1],fp.areas[j][1])<min(940,best[i][0][1] if i in best else 940) for j in ids)}
            if not want:continue
            for r in fp.walks(world,tiles,want,origins=ids):
                score=checked(r);i=r['i']
                if score and (i not in best or score<best[i][0]):best[i]=score,r
            gc.collect()
        print(world,len(selected),'found',len(selected&best.keys()))
    with (folder/'terrain.results').open('w',encoding='utf8')as sink:
        for i,(_,r)in sorted(best.items()):sink.write(json.dumps(r,separators=(',',':'))+'\n')
    print('walks',len(best),'of',len(goals)+counts['stop'],'pending',sorted(goals.keys()-best.keys()))

def connect_ice(row):
    # The engine deliberately stops to offer the optional one-way shortcut.
    # The next leg starts from the identical spot on the boss side. No open flag.
    assert row['i']==3805 and row['j']==3785 and row['state']=='partial'
    a=row['segment'];v=a['points']
    b=next(read_rows(base/'foyer/stages-ice-room.results'))
    assert b['state']=='ready' and b['goal']==row['goal'] and b['start']=='inside.ice-side' and not b.get('conditions')
    b=b['route'];k=len(v)-1
    assert a['map']==b['map']==N[3804]['block']==N[3805]['block']
    assert math.dist(v[-1],N[3804]['xyz'])<.01 and math.dist(v[-1],b['points'][0])<.01
    assert math.dist(b['points'][-1],N[3805]['stand']['xyz'])<.01
    joined=dict(map=a['map'],points=v+b['points'][1:],actions=a['actions']+[[x+k,y+k,t]for x,y,t in b['actions']],partial=False)
    return dict(row,route=joined,state='ready')

def pack():
    good={};counts=collections.Counter()
    for src in sorted(folder.glob('*.results')):
        for row in read_rows(src):
            i=row['i']
            if src.stem=='stand-boundaries':
                if i==5091:continue # Handled in two legs on either side of the moving roof.
                if i==3805:row=connect_ice(row)
            score=checked(row)
            if not score:continue
            if i not in good or score<good[i][0]:good[i]=score,row
    data={}
    for i,((terrain,d),row)in sorted(good.items()):
        r=row['route']
        code,acts,size,_=compress(r['points'],r.get('actions')or [],.075)
        data[i]=[row['j'],r['map'],code,acts,5 if row.get('checkedWalks')else terrain]
        counts['hybrid'if row.get('checkedWalks')else 'walk'if terrain else 'native']+=1
    # Reuse the identical, validated walk to the fixed threshold. Never ask
    # the engine to go straight to the upper violet through the moving floor.
    thresholds={k['id']:k for k in load('entrances')['rows']}
    approaches=load('approaches')
    for i,row in enumerate(item['fields'],item['base']):
        note=item['fieldNotes'].get(row[0],{})
        if 'stop' not in note:continue
        dest=thresholds[note['stop']];marker=note['stand'];r=approaches[dest['id']]
        assert i not in data and dest['xyz']==marker['xyz'] and marker['block']==dest['map']==r[1]
        assert dest['fromGrace']==r[0] and len(r)==4
        data[i]=r
        counts['stop']+=1
    (db/'stances.json').write_text(json.dumps(data,separators=(',',':')),encoding='utf8')
    print('interaction traces',dict(counts),'of',len(goals)+counts['stop'],'pending',sorted(goals.keys()-good.keys()))
if __name__=='__main__':
    if sys.argv[1:]==['pack']:pack()
    elif not sys.argv[1:]:survey()
    else:raise ValueError(sys.argv)
