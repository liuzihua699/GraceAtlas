"""Keep upper and lower parts of steep recorded routes independent.
No interpolated action, door-open flag or invented path between them.
"""
import collections,json,math
from paths import N,root,base,load
from pack_examples import read_rows,gap

# key, grace, targets, upper stop reached on the trace, lower landing, labels,
# what to check in the gap, and how to continue from the bottom.
table=[
 ('root',2070,[2072],[-444.6689,149.8475,-447.1636],[-442.9895,135.5859,-449.0419],
  '深根底层 · 树根旁的孔洞','孔洞内侧的岩沿',
  '先在孔洞前停下。看清洞壁内侧的环形岩沿，再找树根分段下降。不要朝洞底直跳。',
  '在岩沿上站稳，沿树根一段一段往下走。取到失色锻造石后可沿树根返回。'),
 ('dragon',4112,[4121,4122,4123],[-89.65,-31.6952,399.92],[-86.37,-47.61,400.95],
  '龙教堂 · 断裂的石台','龙教堂下方的宽石阶',
  '先停在石台上核对高度。往下找紧贴墙面的宽石阶，石阶外侧是深渊。沿阶梯往下还有第二处落差。',
  '站在宽石阶上再找下一层落点，注意中间的缺口。下层大厅和石棺区连通。'),
 ('spire',5495,list(range(5498,5504)),[-217.755,42.5111,-116.505],[-214.97,28.19,-118.14],
  '螺旋塔 · 长阶前的碎石台','螺旋塔下方的长石阶',
  '在碎石台上先看清下方长石阶。别朝远处屋顶直跳。下到长阶站稳后，再往八角平台走。',
  '从长石阶往上走，在八角平台找南侧栏杆。若要前往塔之镇，沿斜檐、窄道和柱座逐段下行。'),
 ('keep',4962,[4963],[157,328,270.4241],[156.46,314.97,267.02],
  '保藏库 · 火盆厅外的斜屋顶','保藏库外侧的城墙平台',
  '在屋顶斜坡前先停下，找紧贴城墙的下层平台。确认能站稳的宽面，别越过平台外沿。',
  '在城墙平台上站稳后，沿平台找发光的尸体，拾取拒绝的刺。'),
 ('pipes',3317,[3333],[-110.3944,-109.4346,-185.492],[-112.6034,-128.2723,-188.2384],
  '地底大道旁 · 管顶木栏前','木栏下方的大管道',
  '管顶木栏下有很高的落差，直接下落可能重伤或死亡。先补满血，再找可落脚的管道或绕路。别直接往龙虾所在的水池跳。',
  '在大管道上站稳后查看下层水池的边缘。先找通向地下墓地的侧洞，留心龙虾的远程攻击。'),
 ('crystal',1742,[2752],[19.115,172.487,121.688],[29.948,153.565,119.696],
  '瑟利亚隐藏洞窟 · 深坑前','洞窟深处的下层通道',
  '这里有多层结晶与断崖，直落可能重伤或死亡。先补满血，沿结晶寻找中间踏脚处。回访套装需要先完成相应的瑟濂支线。',
  '落稳后在下层沿洞壁前进。检查卢瑟特封印与瑟濂支线阶段，没满足条件时先不要在此反复寻找套装。'),
 ('fog',4394,[4403,4404,7422,7423,*range(7429,7435)],[-295.8,148.9999,-11.9065],[-291.55,133.96,-11.68],
  '雾谷地下墓地 · 下层墓室前','雾谷地下墓地下层',
  '下方墓室和上方通道重叠。先等机关停稳，找靠墙的下层落点。看不清就退回，别照着标记跨层跳。',
  '在下层站稳后再沿墓室通道寻找目标。遇到钉板先等它落下，注意没有尖刺的一侧。'),
 ('river',4442,list(range(7469,7479)),[25.4375,145.9985,178.375],[29.875,131.2584,179.375],
  '河尾洞窟 · 岩台前','河尾洞窟的下层岩台',
  '站在上层找靠近洞壁的岩台。确认脚下有落点后分段下行，落地前不要追着远处的目标标记走。',
  '从下层岩台沿洞内通道前行。采集点位于不同高度，先核对上下层。')
]
def portals():
    for key,j,ids,p,q,top,low,tip,note in table:
        m=N[j]['block']
        assert all(m==N[i]['block']for i in ids) and 13<p[1]-q[1]<21
        box=dict(min=[q[0]-4,q[1]-1.6,q[2]-4],max=[q[0]+4,q[1]+1.6,q[2]+4])
        yield dict(id='ledge-'+key,map=m,dest=m,only=ids,xyz=p,name=top,kind='落差前停步',
            ledge=True,handoff=True,body=tip,arrival=q,landingBox=box,lowerName=low,lowerNote=note,fromGrace=j)

def extract(add):
    rows=list(portals())
    keys={i:r for r in rows for i in r['only']}
    found=set();prefixes={}
    access={r['id']:len(N)+j for j,r in enumerate(load('entrances')['rows'])}
    for file in ['base-halls','base-rooms','rooms-rest','small-dungeons']:
        for item in read_rows(base/(file+'.results')):
            i,j=item['i'],item['j']
            if i not in keys or item['state']!='ready' or i in found:continue
            k=keys[i];d=item['route'];pts=d['points'];acts=d.get('actions')or []
            if j!=k['fromGrace']:continue
            assert item['goal']==N[i]['id']and item['start']==N[j]['id']and d['map']==k['map']
            cut=[(a,b)for a,b,s in acts if s in ('jump','drop_move','drop','ledge_check')and pts[a][1]-pts[b][1]>13]
            assert len(cut)==1 and gap('ready',d,i,j)=='gap'
            a,b=cut[0]
            assert b==a+1 and math.dist(pts[b],k['arrival'])<1 and abs(pts[b][1]-k['arrival'][1])<.16
            assert math.dist(pts[-1],N[i]['xyz'])<1.93 and abs(pts[-1][1]-N[i]['xyz'][1])<1.56
            s=min(range(a),key=lambda x:math.dist(pts[x],k['xyz']))
            if k['id'] not in prefixes:
                assert math.dist(pts[s],k['xyz'])<.005
                assert math.dist(pts[s],pts[a])>=2.39 and not any(x<s<y for x,y,t in acts)
                prior=dict(map=d['map'],points=pts[:s+1],actions=[e for e in acts if e[1]<=s])
                N.append(dict(block=d['map'],xyz=k['xyz']))
                try:assert gap('ready',prior,len(N)-1,j)=='ready'
                finally:N.pop()
                prefixes[k['id']]=dict(i=access[k['id']],j=j,goal='atlas.entry.'+k['id'],start=N[j]['id'],state='ready',route=prior)
            assert not any(x<b<y for x,y,t in acts)
            tail=dict(map=d['map'],points=pts[b:],actions=[[x-b,y-b,t]for x,y,t in acts if x>=b])
            add(i,tail,k['lowerName'],k['lowerNote'],None,k['id'],'ledge')
            found.add(i)
    assert found==set(keys) and len(prefixes)==len(rows)
    out=base/'approach/via-stops.results'
    out.write_text(''.join(json.dumps(r,separators=(',',':'))+'\n'for r in prefixes.values()),encoding='utf8')
    print('steep descents',len(prefixes),'stops,',len(found),'lower parts')
