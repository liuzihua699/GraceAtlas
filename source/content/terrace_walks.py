"""Forage from recorded landings, with no inferred aerial connections."""
from pathlib import Path
import sys,math,json,gc
sys.path.insert(0,str(Path(__file__).resolve().parent))
from paths import N,base,globe,item,load
from pack_examples import read_rows

shelves=[
    ('sanctum',1818,49,[15831],'上层圆廊','在上层圆廊找神殿石。这一步不必下到柔软棉花或五指剑所在层。'),
    ('sanctum',1818,334,[15832,15833,15839,15840,15842,15848],'柔软棉花所在层','在柔软棉花所在的中层沿墙寻找。不要追着俯视标记跳到下一层。'),
    ('sanctum',1818,744,[15834,15835,15836,15837,15838,15844,15845,15846,15847],'龙徽盾护符所在层','沿龙徽盾护符与五指剑所在的下层绕行。留意扶壁、蝙蝠和破损的石栏，不要继续往深渊下跳。'),
    ('lion',5447,0,[6021,6022,6030,6031,6032],'暗林下侧','在下层树林和拱廊附近寻找。留意神兽舞狮的活动范围。')
]
def extra(code):
    return [i for group,_,_,ids,_,_ in shelves if group==code for i in ids]
def output():
    return base/'foyer'/'terraces.results'

def head(d,t):
    from outer_steps import spans
    cut=spans(d)[-1][1];step=cut+t
    assert cut<len(d['points']) and step<len(d['points'])
    assert not any(a<step<b for a,b,_ in d['actions'])
    return d['points'][cut:step+1],[[a-cut,b-cut,k]for a,b,k in d['actions']if a>=cut and b<=step]

def review(row,d,i,j,t):
    pts,actions=head(d,t);m,g=globe(N[i])
    assert m==d['map'] and row['world']==m and row['source']==N[j]['id'] and row['goal']==N[i]['id']
    assert row['t']==t and row['i']==i and row['origin']==pts[-1]
    v=row['tail'];assert len(v)>=2 and math.dist(pts[-1],v[0])<.34
    assert all(math.dist(a,b)<=6.012 and abs(a[1]-b[1])<.556 for a,b in zip(v,v[1:]))
    assert math.dist(v[-1],g)<1.91 and abs(v[-1][1]-g[1])<1.56
    assert sum(math.dist(a,b) for a,b in zip(v,v[1:]))<=312
    assert N[i]['extra'] and not N[i].get('passage') and item['fields'][i-item['base']][-1]==0
    # Each junction is an existing landing point, not the upper edge.
    assert len(pts)==t+1 and all(0<=a<=b<=t for a,b,k in actions)
    tail=v[1:] if math.dist(pts[-1],v[0])<.003 else v
    return dict(map=m,points=pts+tail,actions=actions,branch=t)

# The navigation surfaces at the foot of the left ladder and on the
# adjoining slope are disjoint. Both legs can be verified independently.
buds=[12267,12268,12269,12270,12277,12308,12309,12310,12311]
def slope():
    from worldgates import tile
    m,p=tile([9510.572,934.833,13877.499])
    assert m=='m60_37_54_00' and all(N[i]['block']==m for i in buds)
    return dict(id='gelmir-slope',map=m,dest='m60_00_00_00',xyz=p,kind='梯脚停步',
        name='格密尔火山 · 流浪商人下方的梯脚',fromGrace=2612,only=buds,stop=1,total=1,
        body='爬上第一架长梯后，走到通往流浪商人的梯子下面。先别往上爬。西南侧岩坡与梯脚之间没有连续的路线记录，先核对现场地形。若被岩壁挡住，别直接跳，换一处采集。',
        arrival=[9503.875,937.09,13868.875],handoff=True,fieldGate=True,rim=True,manualGap=True,
        lowerName='梯脚西南侧岩坡')

def slope_walks(fp):
    k=slope();world=k['dest'];g=len(N)
    N.append(dict(id='shelf.gelmir',block=world,xyz=k['arrival']))
    fp.areas[g]=world,k['arrival']
    found=set()
    try:
        for row in fp.walks(world,{fp.block(g)},set(buds),origins={g}):
            v=row['route']['points'];i=row['i']
            assert row['j']==g and row['navmesh'] and not row['route']['actions']
            assert math.dist(v[0],k['arrival'])<.003
            assert all(math.dist(a,b)<6.012 and abs(a[1]-b[1])<.556 for a,b in zip(v,v[1:]))
            assert all(934.9<y<942.5 and 9454<x<9509 and 13830<z<13874 for x,y,z in v)
            assert math.dist(v[-1],fp.areas[i][1])<.4
            found.add(i)
            yield dict(i=i,world=world,source=k['id'],origin=k['arrival'],goal=N[i]['id'],tail=v)
        assert found==set(buds)
    finally:
        N.pop();del fp.areas[g]

def attach_slope(add):
    from outer_steps import slice_route
    from pack_examples import gap
    k=slope()
    rows={r['i']:r for r in read_rows(output())}
    for i in buds:
        r=rows[i];v=r['tail']
        assert r['goal']==N[i]['id'] and r['source']==k['id'] and r['origin']==k['arrival']
        assert r['world']==k['dest'] and math.dist(v[0],k['arrival'])<.003
        assert math.dist(v[-1],globe(N[i])[1])<.4
        assert all(math.dist(a,b)<6.012 and abs(a[1]-b[1])<.556 for a,b in zip(v,v[1:]))
        add(i,dict(map=r['world'],points=v,actions=[],branch=0),k['lowerName'],
            '这段地形估算从西南侧岩坡开始。梯脚到岩坡的约 11 米没有完整通路记录，图中分开显示。留意崖边，无法确认时请改选同种材料的其他位置。',None,k['id'],'rim')
    r=next(v for v in read_rows(base/'gaps-lands.results') if v['i']==2756 and v['j']==k['fromGrace'] and v['state']=='ready')
    assert r['goal']==N[2756]['id']
    d=r['route']
    assert [466,467,'ladder'] in d['actions']
    first=slice_route(d,0,466)
    assert math.dist(first['points'][-1],globe(dict(block=k['map'],xyz=k['xyz']))[1])<.001
    i=len(N)+next(j for j,v in enumerate(load('entrances')['rows'])if v['id']==k['id'])
    assert gap('ready',first,2756,k['fromGrace'],destination=dict(block=k['map'],xyz=k['xyz']))=='ready'
    row=dict(i=i,j=k['fromGrace'],start=r['start'],goal='atlas.entry.'+k['id'],route=first,state='ready')
    (base/'approach/via-slope.results').write_text(json.dumps(row,separators=(',',':'))+'\n','utf8')

def survey():
    from outer_steps import collect
    import footprints as fp
    data=collect();rows={}
    for group,j,t,goals,name,_ in shelves:
        d=data[j];pts,acts=head(d,t);g=len(N)
        N.append(dict(id='shelf.'+group+'.'+str(t),block=d['map'],xyz=pts[-1]))
        fp.areas[g]=d['map'],pts[-1]
        tiles={fp.block(i)for i in set(goals)|{g}}
        if group=='sanctum':tiles|={fp.block(i)for i in range(15831,15849)}
        assert sum(fp.meta(fp.folder(d['map'])/x/'block.eblk')['n'] for x in tiles)<950000
        try:
            for result in fp.walks(d['map'],tiles,set(goals),origins={g}):
                assert result['j']==g and result['navmesh'] and not result['route']['actions']
                i=result['i'];v=result['route']['points']
                row=dict(i=i,t=t,source=N[j]['id'],goal=N[i]['id'],world=d['map'],origin=pts[-1],tail=v)
                print(i,name,len(v),round(sum(math.dist(a,b)for a,b in zip(v,v[1:])),1),flush=True)
                review(row,d,i,j,t)
                assert i not in rows
                rows[i]=row
        finally:
            del fp.areas[g]
            N.pop()
            gc.collect()
        assert set(goals)<=rows.keys(),set(goals)-rows.keys()
    for row in slope_walks(fp):rows[row['i']]=row
    output().write_text(''.join(json.dumps(r,separators=(',',':'))+'\n'for i,r in sorted(rows.items())),'utf8')
    print('shelf walks',len(rows))

def attach(group,data,add,caption,key):
    rows={r['i']:r for r in read_rows(output())}
    for tag,j,t,ids,name,note in shelves:
        if tag!=group:continue
        for i in ids:
            d=review(rows[i],data[j],i,j,t)
            explanation=note+('末段按同层地形估算。' if t else '落地后的步行路线按地形估算。')
            add(i,d,caption+' · '+name,explanation,None,key,'rim')
if __name__=='__main__':survey()
