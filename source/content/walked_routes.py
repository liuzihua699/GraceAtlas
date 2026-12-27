"""Climbs that are outside the automatic navmesh.
Only accept a recorded path published for this exact destination. Cut at
the closest observed point, without extending it to the pickup marker.
"""
from paths import N,root,base
from pack_examples import gap
import math,json

def extract(add,links):
    for i in (1461,2123):
        step=i-1
        key=N[i]['id']
        r=links['field.auto.'+key]
        pts,kind=r['points'],r['segmentKinds']
        assert r['status']=='released' and r['fieldVerified'] and r['evidenceTier']=='field_walked'
        assert r['goalIds']==[key] and N[step]['block']==r['map']==N[i]['block']
        assert pts[0]==r['from'] and pts[-1]==r['to'] and len(pts)==len(kind)+1
        assert set(kind)<={'walk_gap','jump','drop_move','mount_jump'}
        start=min(range(len(pts)),key=lambda j:math.dist(pts[j],N[step]['xyz']))
        end=min(range(start,len(pts)),key=lambda j:math.dist(pts[j],N[i]['xyz']))
        assert math.dist(pts[start],N[step]['xyz'])<.5 and math.dist(pts[end],N[i]['xyz'])<1.7
        assert max(math.dist(x,y)for x,y in zip(pts[start:end],pts[start+1:end+1]))<4.2
        actions=[]
        if i==2123:
            # The generic trace labelled ascent samples as jumps. Match
            # both ends against the actual ladder interaction coordinates.
            data=json.loads((root/'engine/WitcherGuide/app/data/guides/ladder-links.json').read_bytes())['links']
            ladder,=[l for l in data if l['id']=='ladder:3901534']
            assert ladder['map']==r['map'] and math.dist(ladder['from'],pts[21])<1.01
            assert math.dist(ladder['to'],pts[30])<.5 and start==20 and end==46
            assert all(abs(pts[j][0]+3.32)<.3 and abs(pts[j][2]+1237.523)<.3 and pts[j][1]>pts[j-1][1] for j in range(22,30))
            actions.append([21-start,30-start,'ladder'])
            caption='古遗迹断崖 · 吟唱翼人身后的木梯'
            note='引开蝙蝠，在击败吟唱翼人的平台找木梯。爬到顶端，往右跳到旁边石柱的环形窄沿。绕柱找到黄金卢恩，拿完从原路跳回。'
            typ='column';door=None
        else:
            assert r.get('requiresTorrent') and start==0 and end==52
            caption='希芙拉河 · 高地小瀑布东北的树旁'
            note='先从信仰者森林那侧登上倒塌石柱，传送到高地。沿小瀑布东北的树走到灵依墓地铃兰旁，再沿岩台下行，借飞扶壁靠近第二根石柱。记录中有骑马跳跃，请先确认能召唤托雷特，别直接往河岸跳。'
            typ='buttress';door='warp-pillar'
        for t in range(start,end):
            if i==2123 and 21<=t<30:continue
            if kind[t]!='walk_gap':actions.append([t-start,t-start+1,kind[t]])
        d=dict(map=r['map'],points=pts[start:end+1],actions=actions)
        assert gap('ready',d,i,step,True)=='ready'
        add(i,d,caption,note,step,door,typ)

def lower_chamber(parts,combine):
    from passage_paths import accepted,events,folder
    i,j=5728,4668
    assert events(5727)==events(i)==['41027000','41028560']
    first=next(r for n,g,r in accepted()if n==5727 and g==j)
    line=combine(first,parts[i])
    assert gap('ready',line,i,j)=='ready'
    out=dict(i=i,j=j,start=N[j]['id'],goal=N[i]['id'],state='ready',conditions=events(i),route=line)
    (folder/'doors-joined-lament.results').write_text(json.dumps(out,separators=(',',':'))+'\n','utf8')
