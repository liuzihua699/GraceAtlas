"""Verify local ERNav traces, then encode for offline HTML. No save or game access."""
from __future__ import annotations
import base64,collections,json,math
import ledge,shared_frames
from paths import base,db,N,G,globe,load
graces={g[2]for g in G}
keys={n['id']:i for i,n in enumerate(N)}
assert len(keys)==len(N)
def read_rows(path):
    with path.open('rt',encoding='utf-8')as fh:
        for line in fh:
            if not line.strip():continue
            try:yield json.loads(line)
            except json.JSONDecodeError:
                # A writer may still be completing its last row.
                if line.endswith('\n'):raise
def gap(state,link,i,j,named=False,destination=None):
    if state!='ready':return state
    if not link or link.get('partial'):return 'partial'
    if i not in range(len(N)) or (not named and j not in graces) or i==j:return 'wrong_ids'
    sm,s=globe(N[j]);gm,g=globe(N[i] if destination is None else destination)
    if sm!=link['map'] or not shared_frames.common(gm,sm):return 'map'
    points=link['points']
    if not 1<len(points)<=55000:return 'count'
    a,b=points[0],points[-1]
    if any(len(q)!=3 or not all(math.isfinite(c)and abs(c)<100000 for c in q)for q in points):return 'format'
    if math.dist(a,s)>8 or abs(a[1]-s[1])>3.5:return 'start'
    if math.dist(b,g)>5 or abs(b[1]-g[1])>2.8:return 'target'
    if math.dist(a,b)<0.5:return 'degenerate'
    acts=link.get('actions')or []
    if any(not (0<=x<=y<len(points)and isinstance(k,str)and 0<len(k)<49) for x,y,k in acts):return 'action'
    for k in range(1,len(points)):
        p,q=points[k-1],points[k]
        d=math.dist(p,q);high=abs(p[1]-q[1])
        if d<8 and high<3:continue
        crossing={t for x,y,t in acts if x<k<=y}
        if crossing.intersection(('ladder','lift_a','lift_b','lift','spring','spiritspring','torrent_spring_drop')):continue
        if high>13 and ledge.reviewed(sm,points,acts,k):continue
        # Exclude long shortcuts, jumps through several floors or teleports.
        if d>25 or high>13 or (high>4 and not crossing):return 'gap'
    return 'ready'
def compress(pts,actions,tolerance=.16,branch=None):
    # Douglas-Peucker in XYZ, forcing both ends of every interaction.
    keep={0,len(pts)-1}
    for a,b,k in actions:keep.update((a,b))
    if branch is not None:keep.add(branch)
    kept=sorted(keep)
    stack=list(zip(kept,kept[1:]))
    while stack:
        a,b=stack.pop()
        if b<=a+1:continue
        ax,ay,az=pts[a];bx,by,bz=pts[b];x=bx-ax;y=by-ay;z=bz-az
        norm=x*x+y*y+z*z
        threshold=tolerance*tolerance;hit=None
        for c in range(a+1,b):
            px,py,pz=pts[c];u=px-ax;v=py-ay;w=pz-az
            s=(u*x+v*y+w*z)/norm if norm else 0
            s=0 if s<=0 else 1 if s>=1 else s
            h=u-s*x;l=v-s*y;m=w-s*z
            err=h*h+l*l+m*m
            if err>threshold:threshold=err;hit=c
        if hit is not None:
            keep.add(hit);stack.extend(((a,hit),(hit,b)))
    order=sorted(keep)
    new={k:j for j,k in enumerate(order)}
    events=[[new[a],new[b],k]for a,b,k in actions]
    events.sort()
    buf=bytearray();prev=[0,0,0]
    for k in order:
        for axis,v in enumerate(pts[k]):
            cur=round(v*100);dv=cur-prev[axis];prev[axis]=cur
            n=-dv*2-1 if dv<0 else dv*2
            while n>=128:
                buf.append((n&127)|128);n>>=7
            buf.append(n)
    return base64.b64encode(buf).decode(),events,len(order),new.get(branch)
def defaults():
    legacy=load('samples')
    for r in legacy['rows']:
        r.pop('partial',None);r.pop('hint',None)
        i,j=keys[r['to']],keys[r['start']]
        state=gap('ready',r,i,j,named=True)
        if state!='ready':
            m,g=globe(N[i]);last=r['points'][-1]
            print('segment only',N[i]['id'],state)
            r['partial']=True
            r['hint']=('这条线停在目标前约 '+str(round(math.dist(g,last)))+' 米处。' if m==r['map']else'只显示当前地图的一段。')+'请结合地图标记和攻略判断下一步。'
    (db/'samples.json').write_text(json.dumps(legacy,ensure_ascii=False,separators=(',',':')),encoding='utf8')
def pack():
    from grace_order import unsuitable
    defaults()
    counts=collections.Counter()
    records={};lengths={};regions=collections.Counter();stats=collections.Counter();attempted=set()
    for source in sorted(base.glob('*.results'),key=lambda q:(2 if q.name.startswith('z-branch-')else 1 if q.name.startswith('z-')else 0,q.name)):
        for row in read_rows(source):
            i,j=row['i'],row['j']
            assert N[j]['id']==row['start']and N[i]['id']==row['goal']
            attempted.add(i)
            if unsuitable(i,j):continue # Prefer routes usable on a first visit.
            r=row['route'];verdict=gap(row['state'],r,i,j)
            counts[verdict]+=1
            if verdict!='ready' or i in records:continue
            mesh=row.get('navmesh',False)
            if mesh:
                points=r['points']
                assert not r.get('actions') and math.dist(points[0],globe(N[j])[1])<=1.911 and math.dist(points[-1],globe(N[i])[1])<=1.911
                assert all(abs(v[1]-u[1])<=.554 and math.dist(u,v)<6.01 for u,v in zip(points,points[1:]))
            turn=row.get('branch')
            if turn is not None:
                assert not mesh and 0<turn<len(r['points'])-1
                assert all(b<turn for a,b,t in r['actions'])
                tail=r['points'][turn:]
                assert all(abs(u[1]-v[1])<=.556 and math.dist(u,v)<6.01 for u,v in zip(tail,tail[1:]))
                assert math.dist(tail[-1],globe(N[i])[1])<=1.911
            events=ledge.tag(r['map'],r['points'],r['actions'])
            xyz,actions,n,join=compress(r['points'],events,.11 if mesh or turn is not None else .16,turn)
            patches=row.get('checkedWalks')
            if patches:
                assert not mesh and not turn
                assert patches==[[a,b]for a,b,t in r['actions']if t=='recorded_walk']
                for a,b in patches:
                    v=r['points'][a:b+1]
                    assert len(v)>2 and all(abs(t[1]-u[1])<.56 and math.dist(t,u)<=6.012 for t,u in zip(v,v[1:]))
                stats['ground']+=1
            records[i]=[j,r['map'],xyz,actions]+([1]if mesh else [2,join]if join else [5]if patches else [])
            stats['branch']+=int(turn is not None)
            stats['walk']+=int(mesh)
            regions['field'if N[i].get('extra')else 'book']+=1
            regions[r['map'][:3]]+=1
            stats['vertices']+=n;stats['sourcePoints']+=len(r['points']);stats['actions']+=len(actions)
            # Separate boss and reward flags for the same Windmill Village fight.
            # This reuses only a first-visit path. The events stay independent.
            if i==2940 and 2951 not in records and not unsuitable(2951,j):
                assert N[i]['test']==['f',530325]and N[2951]['test']==['f',1042550800]
                if gap('ready',r,2951,j)=='ready' and math.dist(globe(N[i])[1],globe(N[2951])[1])<.1:
                    records[2951]=list(records[i])
                    stats['branch']+=int(turn is not None);stats['walk']+=int(mesh)
                    stats['vertices']+=n;stats['actions']+=len(actions);stats['sourcePoints']+=len(r['points'])
                    regions['book']+=1;regions[r['map'][:3]]+=1
    assert records
    payload={'version':1,'size':len(N),'count':len(records),'tested':len(attempted),'walk':stats['walk'],'branches':stats['branch'],'book':regions['book'],'fields':regions['field'],
        'rows':{k:records[k]for k in sorted(records)}}
    out=db/'paths.json';out.write_text(json.dumps(payload,ensure_ascii=False,separators=(',',':')),encoding='utf8')
    print('routes',len(records),'attempted',len(attempted),'base',regions['book'],'extra',regions['field'],'length',out.stat().st_size)
    print('states',counts);print('geometry',stats)
if __name__=='__main__':pack()
