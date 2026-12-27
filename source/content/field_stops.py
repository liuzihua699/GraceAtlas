"""Independent stopping positions for references ending short of a resource.

Keep the original XYZ, item association and pickup flag. Never append a
straight segment to the marker after the last supported walk polygon.
"""
import json,math,base64
from paths import base,root,N,G,globe,load,item
from pack_examples import compress,gap,read_rows
from grace_order import unsuitable
from pathlib import Path
graces={g[2]:g[0]for g in G}
def read_end(code):
    point=[0,0,0];n=0;v=offset=0
    for b in base64.b64decode(code,validate=True):
        v|=(b&127)<<offset
        if b>=128:
            offset+=7
            assert offset<=28
        else:
            point[n%3]+=(v>>1)^-(v&1)
            n+=1
            v=offset=0
    assert offset==0 and n>=6 and n%3==0
    return [v*.01 for v in point]

def pond(table,full):
    """End on the existing Royal Moongazing Grounds trail, never at the
    firefly marker which the planner places behind a closed barrier.
    """
    i,j=11170,1294
    assert N[j]['id']=='caria.moongazing' and N[1302]['id']=='caria.behind'
    assert item['fields'][i-item['base']][0]=='g.m60_35_51_00:10099812:9002'
    if str(i)in full or str(i)in table:return 0
    r=full['1302']
    assert r[0]==j and not unsuitable(i,j) and len(r)==4
    # Reuse the exact encoded prefix with every action. This trail passes
    # through the gate used by the castle exit, after the boss at the grace.
    end=36
    raw=base64.b64decode(r[2],validate=True)
    n=0;cut=None
    for k,b in enumerate(raw):
        if b<128:n+=1
        if n==(end+1)*3:
            cut=k+1
            break
    assert cut and r[3] and all(y<end and t=='walk_gap' for x,y,t in r[3])
    code=base64.b64encode(raw[:cut]).decode()
    q=read_end(code)
    world,p=globe(N[i])
    assert world==r[1] and math.dist(q,[8909.82,432.18,12953.30])<.02
    d,dy=math.dist(q,p),p[1]-q[1]
    assert 1.45<d<1.5 and abs(dy)<=.43
    assert N[i].get('passage')==[1293] and N[1293]['test']==['f',1035500800]
    table[str(i)]=[j,r[1],code,r[3],4,None,round(d,2),['1035500800'],round(dy,2),'pond']
    return 1

def pack_nearby(table,full):
    import linked_stops
    old=len(table)
    linked_stops.pack(table,full)
    seen=len(table)-old+pond(table,full)
    for r in read_rows(base/'vicinity/fringe-approaches.results'):
        i,j,route=r['i'],r['j'],r['route']
        key=str(i)
        if key in full or key in table:continue
        assert item['base']<=i<item['base']+len(item['fields']) and j in graces
        assert r['fromId']==N[j]['id'] and r['toId']==N[i]['id'] and not unsuitable(i,j)
        raw=item['fields'][i-item['base']]
        assert raw[0].startswith('g.') and raw[7] in (0,1) and raw[0] not in item['fieldNotes'] and not N[i].get('passage')
        pts=route['points'];world,goal=globe(N[i]);last=pts[-1]
        delta=math.dist(last,goal);dy=goal[1]-last[1]
        assert route['map']==world and not route['actions'] and r['patch']>=.54
        assert 1.24<=delta<=(13.21 if i in (9527,20671,21553,21554) else 10.41) and abs(dy)<5.63
        assert abs(r['gap']-delta)<.001 and abs(r['dy']-dy)<.001
        assert math.dist(pts[0],globe(N[j])[1])<=1.911
        assert all(abs(u[1]-v[1])<.556 and math.dist(u,v)<6.014 for u,v in zip(pts,pts[1:]))
        assert gap('ready',route,i,j,destination={'block':world,'xyz':last})=='ready'
        code,actions,_,_=compress(pts,[],.10)
        assert math.dist(last,read_end(code))<.01
        table[key]=[j,world,code,actions,1,None,round(delta,2),[],round(dy,2),'patch']
        seen+=1
    return seen

# Limit steering to the stops separately exercised by the isolated bridge.
skip=set()
def positions(table=None,fixture=False):
    if table is None:table=load('vicinity')
    names={r['id']:r['name']for r in item['rows']}
    rows=[]
    for key,r in table.items():
        if not key.isdigit() or not item['base']<=int(key)<item['base']+len(item['fields']):continue
        i=int(key)
        if not r[6]:continue
        raw,block,xyz,p,near,code,text,kind=item['fields'][i-item['base']]
        if not raw.startswith('g.') or kind not in (0,1):continue
        if i in (15953,15955,15959):
            assert item['fieldNotes'][raw].get('spot')=='水车底层' and not N[i].get('passage')
            assert r[0]==1149 and any(t=='wheel'for a,b,t in r[3])
        elif i==15946:
            assert item['fieldNotes'][raw].get('spot')=='讨论室外的庭院'
            assert N[i].get('passage')==[1170] and N[1170]['test']==['f',14000850] and r[0]==1171
            assert r[4]==1 and not r[3]
            r[7:]=[['14000850']]
        elif raw in item['fieldNotes'] or N[i].get('passage'):
            if not(i==11170 and r[9:]==['pond'] and N[i].get('passage')==[1293] and r[7]==['1035500800']):continue
        assert r[0]in graces and not unsuitable(i,r[0])
        world,goal=globe(N[i])
        assert world==r[1]
        pt=[round(x,2)for x in read_end(r[2])]
        dy=goal[1]-pt[1];d=math.dist(pt,goal)
        assert abs(d-r[6])<.12 and 0.28<=d<=(13.22 if i in (9527,20671,21553,21554) else 10.42) and abs(dy)<6.15,(i,d,dy)
        # On the overworld emit the true 256 m tile that owns this position.
        if world.startswith(('m60','m61')):
            u,v=[math.floor((x+128)/256)for x in (pt[0],pt[2])]
            block=f'{world[:3]}_{u:02}_{v:02}_00'
            point=[round(pt[0]-256*u,2),pt[1],round(pt[2]-256*v,2)]
        else:point=pt
        m,q=globe({'block':block,'xyz':point})
        assert m==world and math.dist(q,pt)<.0001
        rows.append(dict(id='near-'+key,name=names[code]+'附近',map=block,xyz=point,start=N[r[0]]['id'],pin=i,
            objective=N[i]['id'],gap=round(d,2),dy=round(dy,2),previewOnly=i in skip and not fixture))
    return sorted(rows,key=lambda r:(r['map'][:3],r['start'],r['pin']))

def update(table):
    file=root/'data/entrances.json'
    record=load('entrances')
    record['stops']=positions(table)
    file.write_text(json.dumps(record,ensure_ascii=False,separators=(',',':')),encoding='utf8')
    print('nearby stops',len(record['stops']),'preview only',sum(s['previewOnly'] for s in record['stops']))

if __name__=='__main__':
    import sys
    if sys.argv[1:]!=['--fixture']:raise SystemExit('Only the isolated fixture can be prepared here.')
    app=root/'work/isolated/engine/WitcherGuide/app'
    assert (app/'ATLAS_MOCK_ONLY').is_file()
    table=load('vicinity')
    count=pack_nearby(table,load('paths')['rows'])
    e=load('entrances')
    e['stops']=positions(table,fixture=True)
    (root/'work/isolated/data/entrances.json').write_text(json.dumps(e,separators=(',',':'),ensure_ascii=False),encoding='utf8')
    print('new reference stops',count,'isolated bridge stops',len(e['stops']))
