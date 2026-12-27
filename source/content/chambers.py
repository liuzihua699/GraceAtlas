"""Compile single-room walks and explicit, directed transitions.
No line is ever drawn through a teleport, vertical drop or ladder.
Each walk begins at the actual grace or one specific arrival point.
"""
from pathlib import Path
from collections import Counter
import json, math, sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
import footprints as fp
from paths import root, N, G, db
from pack_examples import compress
from scipy.sparse.csgraph import connected_components

def source(name):
    return json.loads((root/'engine/WitcherGuide/app/data/guides'/(name+'.json')).read_bytes())

class Rooms:
    def __init__(self,scene,title,start,groups,targets):
        self.scene=scene
        self.title=title
        self.start=start
        assert any(j==start for _,_,j,_ in G)
        self.groups=groups
        self.targets=sorted(set(targets))
        self.stages=[]
        self.bounds={}
        self.by={}
        self.names={}
        self.starts={'home':start}
        self.authored={}

    def point(self,p):
        assert len(p)==3 and all(math.isfinite(n) and abs(n)<1e5 for n in p)
        i=90000+len(self.bounds)
        self.bounds[i]=[round(v,4) for v in p]
        fp.areas[i]=self.scene,self.bounds[i]
        return i

    def connect(self,code,title,kind,body,begin,end,a,b,source_key):
        assert begin!=end and begin in self.groups and end in self.groups
        assert code not in self.starts and math.dist(a,b)>2
        s=self.point(a);t=self.point(b)
        self.starts[code]=t
        self.by[code]=s
        self.names[s]=begin;self.names[t]=end
        self.stages.append(dict(id=code,name=title,kind=kind,body=body,map=self.scene,
          dest=self.scene,xyz=self.bounds[s],arrival=self.bounds[t],stage=True,
          begin=begin,end=end,sourceKey=source_key,only=self.targets))

    def walk(self,i,j,b,keys,tree):
        origin,s=keys[i];goal,t=keys[j]
        if origin==goal:
            pts=[s,t]
        else:
            distances,prev=tree
            assert math.isfinite(distances[goal])
            seq=[goal]
            while seq[-1]!=origin:
                k=int(prev[seq[-1]])
                assert k>=0 and len(seq)<8200
                seq.append(k)
            pts=fp.segment(b,seq[::-1],s,t)
        if not pts or len(pts)<2:
            assert math.dist(s,t)<.4
            pts=[s,t]
        for p,k in ((pts[0],i),(pts[-1],j)):
            assert math.dist(p,fp.areas[k][1])<=1.911 and abs(p[1]-fp.areas[k][1][1])<=1.56
        assert all(abs(u[1]-v[1])<.56 and math.dist(u,v)<6.01 for u,v in zip(pts,pts[1:])),(i,j)
        length=sum(math.dist(u,v) for u,v in zip(pts,pts[1:]))
        code,_,_,_=compress(pts,[],.105)
        return [code,round(length,1)]

    def compile(self):
        b,matrix,offsets=fp.build(self.scene,[self.scene])
        asked={self.start,*self.targets,*self.bounds}
        assert all(fp.areas[i][0]==self.scene for i in asked)
        keys=fp.nearest(b,offsets,asked)
        assert asked==set(keys),asked-set(keys)
        _,labels=connected_components(matrix,directed=False)
        zones={}
        for point,name in self.names.items():
            c=int(labels[keys[point][0]])
            assert zones.setdefault(c,name)==name,(point,name,zones[c])
        assert len(set(zones.values()))==len(zones)==len(self.groups)
        group={i:zones[int(labels[k[0]])] for i,k in keys.items()}
        # Store only walkable surfaces in these rooms. Integer quarter metres
        # keep the paired copies distinct even when they overlap on the map.
        areas={n:[]for n in self.groups}
        for poly,c in enumerate(labels):
            if int(c) not in zones or b[5,poly]>=4:continue
            area=areas[zones[int(c)]]
            area.extend(int(round(float(b[j,poly])*4))for j in range(5))
        origins={}
        paths={}
        for key,i in self.starts.items():
            origins[key]=[group[i],fp.areas[i][1]]
            tree=fp.dijkstra(matrix,directed=False,indices=keys[i][0],return_predecessors=True)
            row={}
            for s,j in [*self.by.items(),*((str(j),j) for j in self.targets)]:
                if group[j]!=group[i]:continue
                row[s]=self.walk(i,j,b,keys,tree)
            paths[key]=row
        info=dict(map=self.scene,title=self.title,grace=self.start,anchors=origins,names=self.groups,
             regions=areas,stages=[a['id'] for a in self.stages],paths=paths,
             goals={str(i):[group[i],N[i]['id']] for i in self.targets})
        print(self.title,len(info['goals']),'goals',len(areas),'zones',sum(len(a)//5 for a in areas.values()),'cells',
            len(self.stages),'changes',sum(len(r)for r in paths.values()),'walks')
        return info,self.stages

def auriza():
    title='亚雷萨副墓地'
    scene='m30_13_00_00'
    groups={'home':'入口墓室','second':'楼梯下的墓室','recipe':'制作笔记壶房','rune':'黄金卢恩高台',
            'jar':'下层水道','low':'低层壶房','lever':'头目拉杆高台','ladder':'上层梯子底部',
            'high':'上层梯子顶端','ritual':'第二个仪式壶房间'}
    assert N[3081]['test']==['f',73013] and N[3085]['test']==['f',30130570] and N[3101]['test']==['f',30130540]
    atlas=Rooms(scene,title,3081,groups,range(3081,3105))
    boxes={int(x['entity'])-30131200:x for x in source('indoor-transports')['transports'] if x['map']==scene}
    assert len(boxes)==12
    def box(pk,name,fromRoom,toRoom,body):
        t=boxes[pk]
        assert t['id']=='auriza.chest.'+str(30131200+pk)
        assert math.dist(t['entry'],boxes[pk^1]['arrival'])<2.1
        atlas.connect('chest-'+str(pk),name,'传送箱',body+' 打开箱子后留在烟雾中，等传送结束再出发。',
              fromRoom,toRoom,t['entry'],t['arrival'],t['id'])
    box(0,'入口墓室的传送箱','home','second','从入口赐福沿楼梯下去，穿过第一间墓室。别从窗台跳到下面。')
    box(1,'回入口墓室的箱子','second','home','从楼梯上方回到最初落脚的传送箱。')
    box(2,'通往制作笔记壶房的箱子','second','recipe','沿水道走到尽头，保留幻影墙这一侧的路线。小心离箱子很近的小恶魔。')
    box(3,'离开制作笔记壶房','recipe','second','拿好两只龟裂壶和调香师的制作笔记【３】，从原来的箱子返回。')
    box(4,'幻影墙后方的箱子','second','rune','经过水道的拱门时先敲开幻影墙。下楼梯经过墓地铃兰，找到墙后的箱子。')
    box(5,'回到幻影墙后方','rune','second','沿高台原路回到箱子，别从平台边缘跳下。')
    box(6,'去低层壶房的箱子','jar','low','从水道走到这一层的侧室，认准前往低层的箱子。出来会看见壶和一架长梯。')
    box(7,'低层壶房的返回箱','low','jar','回到低层壶房尽头的箱子。想拉头目门机关，应先爬旁边的梯子。')
    box(8,'通往上层梯子的箱子','jar','ladder','从下层水道去另一侧支房。这只箱子会把你送到梯子底部的平台。')
    box(9,'从梯子下方返回水道','ladder','jar','站在高台上转身，从箱子返回。别沿平台边缘跳下。')
    box(20,'上层梯子顶端的箱子','high','ritual','爬到上层，走到高台里面的箱子。传送后在壶房找第二个仪式壶。')
    box(21,'从第二个仪式壶房间返回','ritual','high','确认已拿到仪式壶和锻造石，再从房间里的箱子传回高台。')
    drops={x['id']:x for x in source('traversal-links')['links'] if x['map']==scene and x.get('kind')=='drop_move'}
    for code,a,b,name,note in [
        ('lower','rune','jar','从黄金卢恩高台下到水道','先拿高台上的黄金卢恩。沿着高台走到标记边缘，看清正下方的浅水后再落下，别从箱子旁直跳。'),
        ('lever','lever','second','从拉杆高台返回墓室','确认拉杆已拉下。走到标记一侧，转动视角确认落脚的楼层，再从边缘落下。'),
        ('upper','ladder','second','从上层梯子旁返回水道','沿平台走到标记处，确认脚下有地面后再落下。想拿第二个仪式壶应先爬梯子。')]:
        t=drops['auriza.side.'+code+'-balcony-drop']
        assert t['status']=='released' and t['collisionAudit']['state']=='clear' and not t.get('bidirectional')
        assert 4<t['from'][1]-t['to'][1]<6
        atlas.connect('edge-'+code,name,'单向下落',note,a,b,t['from'],t['to'],t['id'])
    ladders={t['id']:t for t in source('ladder-links')['links']if t['map']==scene}
    for suffix,bot,top,toward in [(80,'ladder','high','第二个仪式壶'),(82,'low','lever','头目门拉杆')]:
        t=ladders['ladder:301315'+str(suffix)]
        assert 14<t['to'][1]-t['from'][1]<26
        atlas.connect('stair-up-'+str(suffix),'爬向'+toward,'上梯','面向梯子交互，爬到最上方再离开。上方和脚下的房间外观相似，按所在高度确认。',bot,top,t['from'],t['to'],t['id'])
        atlas.connect('stair-down-'+str(suffix),'沿长梯回到下层','下梯','面对梯子顶端按交互键，沿梯子下到地面。这里有高度差，别直接跳下。',top,bot,t['to'],t['from'],t['id'])
    info,stages=atlas.compile()
    expected={3081:'home',3082:'home',3083:'second',3084:'second',3085:'second',3086:'second',3087:'rune',
              3088:'jar',3090:'jar',3092:'recipe',3096:'recipe',3097:'low',3099:'low',3100:'lever',3101:'lever',3102:'ritual',3104:'ritual'}
    assert all(info['goals'][str(i)][0]==z for i,z in expected.items())
    return info,stages

if __name__=='__main__':
    rooms=[];steps=[]
    for compile in [auriza]:
        area,gates=compile();rooms.append(area);steps+=gates
    out=db/'chambers.json'
    out.write_text(json.dumps(dict(rooms=rooms,steps=steps),ensure_ascii=False,separators=(',',':')),encoding='utf8')
    print('chamber data',out.stat().st_size)
