"""Controlled outdoor stops, not an implicit long drop.

For each named place retain the real upper and lower samples separately.
A multi-level descent has one stop per shelf. An arrow may run along the
shelf, never across a missing vertical connection.
"""
from collections import defaultdict
import json,math
from paths import N,base,load,globe
from pack_examples import gap,read_rows
from worldgates import tile
from ledge import tag
import terrace_walks
# source, id, origin, targets, (last upper sample, label, check, landing), continuation
groups=[
 ('gaps-repaired-coast','yellow',850,[859],[
    (295,'癫火村外 · 村西高地','从癫火村外往西走到岩边。停下检查下方岩面和附近能分段走下去的坡道。不要沿着标记向下冲。','癫火村外 · 西侧下层')],
    '在下方岩面站稳后转向北边，检查岩壁下尸体附近的耶罗眼珠。'),
 ('base-shadow','coffin',4650,[4652],[
    (224,'卡罗隐藏墓地 · 南侧石棺上方','从赐福往南略偏东，找嵌在崖壁里的巨型石棺。接近岩边先停下，观察下方突出的棺盖与岩石，不要直接向海岸跳。','南崖巨型石棺旁')],
    '确认已落到下方石棺所在的高度，再沿棺盖和旁边岩石找大朵墓地铃兰。'),
 ('gaps-lands','pilgrim',439,[445,446],[
    (78,'巡礼教堂 · 北侧断柱','先确认巡礼教堂赐福已经开启。骑灵马分段上断柱，停下找北面较宽的石台。先到石台，不要跨两层直奔尸体。','断柱下的宽石台'),
    (85,'巡礼教堂 · 石台西侧','下一段高度差接近 20 米。补足生命，确认西侧草台的宽面和边缘。在高处用虹彩石试落点，碎裂就停下。别额外起跳，失足可能致命。','巡礼教堂西侧草台')],
    '在草台落稳后再靠近下方的小平台。先处理蝙蝠，再看两具尸体。取完可以传回巡礼教堂。'),
 ('gaps-lands','sanctum',250,[1817,1818,1819],[
    (275,'野兽神殿 · 第一层树根前','从神殿出来向右转，到西北草坡。站在崖边前方找贴着岩壁的粗树根，先确认根的位置，别朝下方建筑直跳。','神殿西侧第一层树根'),
    (308,'野兽神殿 · 第二层树根前','沿粗树根靠近石墙，先找下方交错的另一层树根，再找靠墙的位置。这里不能从第一层直接落到圆顶。','神殿外的下层树根'),
    (333,'野兽神殿 · 外墙石台前','先在树根上站稳，找旁边可站立的石台或圆顶。下面还有几层斜扶壁，别朝远处目标直接下落。','野兽神殿外墙石台')],
    '沿外墙逐级查看小平台和斜扶壁。优先拿柔软棉花，留意蝙蝠。下方还有龙徽盾护符和带栏杆的五指剑阳台。'),
 ('gaps-lands','eclipse',466,[473],[
    (494,'小黄金树 · 石拱下的草台','从西北侧石拱进入，下马先到草地台沿。补足生命，核对下方石柱上的尸体。不要越过石柱跳到地面。','石拱下的尸体石柱')],
    '在石柱上站稳，再到尸体旁取日蚀纹熨斗形盾。'),
 ('gaps-lands','lance',236,[302],[
    (163,'习战者的破屋 · 营地西崖','先从营地外围绕上西侧岩崖。确认废墟屋顶的宽面和边缘，落点在屋顶，不在地面。','营地废墟的屋顶')],
    '在屋顶沿边绕到发光的尸体处取骑兵长矛。要离开时，先从屋顶找西北侧较低的地方。'),
 ('base-lands','pidia',1294,[1320,1321],[
    (691,'卡利亚城寨 · 梯子南侧屋顶','站在南侧屋顶上找下一层外城墙。高度差很大，注意脚下，不要额外起跳，也别跨过墙面直奔木台。','卡利亚城寨外城墙')],
    '沿墙向石塔走，先到木台收眠卵，再分层下到巨蟹守着的石剑钥匙。'),
 ('gaps-lands','painting',1784,[1788,1787],[
    (1394,'法洛斯要塞 · 崖边岩台','从要塞一侧到崖边，停下找下方伸出的岩台、树根和倒塌石柱。箭雨还需要先调查瑟利亚镇的绘画《红狮子》。','法洛斯要塞下方的岩台')],
    '沿岩台和倒塌石柱逐段往下，别直接落到巨像旁。画家残影在能远望红狮子城的崖边，靠近并等它消失。'),
 ('gaps-shadow','fogfort',4783,[4786,4787,4792],[
    (53,'幽影亚坛西方 · 营地上层','在崖边先找到营地上方的岩台。贴墙分层下降，避开火焰喷射车，留心下方的士兵。','营地上方的岩台')],
    '在下层沿岩壁进营地。帐篷宝箱有蛇连枷，火焰车旁的尸体有油脂。去远硬箭护符要继续进主楼登塔。'),
 ('gaps-shadow','fingers',5127,[5134,5135],[
    (445,'指岩山丘 · 手指环绕的洞口','沿地表到有许多指虫的洞口边，先下马。确认下方有可站立的洞底再下行，留意大手埋伏。','指岩山丘洞底')],
    '先取洞底尸体上的指虫骨灰。要找洞外的卢恩，沿着隧道走出另一侧。'),
 ('base-shadow','lion',5440,[5447,5448],[
    (622,'劳弗古遗迹 · 暗林上方','从石阶下到瀑布旁的石板路，处理远程弓箭手。先看清靠近树林的下层平台，再分段往下，留意崖边。','遗迹暗林旁的石台')],
    '在下层沿林缘走向有拱廊的遗迹。战前先补满生命，再挑战神兽舞狮。'),
 ('gaps-lands','flower',850,[12396],[
    (295,'癫火村外 · 落叶花上方','石台和下面的花不在同一高度。停在岩边前先看落脚点，无法确认就换一处。不要朝标记跳下去。','落叶花旁的下层岩台')],
    '到下层且站稳后，沿岩台找落叶花。'),
 ('gaps-lands','leaf',237,[19251],[
    (219,'圣人桥一带 · 亚缇莉亚叶上方','前方有落差和横向间隔。停下观察对面是否有足够宽的落脚面。不要跟着标记跨过断口，没把握请换别处。','断口下层平台')],
    '确认站稳在下层平台后再找亚缇莉亚叶。连续采集会略过这个位置。'),
 ('base-shadow','discus',5440,[5449,5450,5451],[
    (636,'劳弗古遗迹 · 湖岸上方','这是从遗迹一侧前往湖岸的路线。先看清石板路下方的岩台，无法确认落点就停下。也可用大道旁十字记号西侧的传送门进入。','遗迹湖岸上方的矮墙')],
    '先沿矮墙向浅湖走。穿过桥下水道检查有蜡烛的壁龛。附近有神鸟战士，取铜绿圆碟时注意周围。')
]

def spans(d):
    p=d['points']
    return [(a,b) for a,b,t in d['actions']if t in ('drop','drop_move','ledge_check') and p[a][1]-p[b][1]>13]

def slice_route(d,start,end):
    assert start<end and not any(a<start<b or a<end<b for a,b,t in d['actions'])
    return dict(map=d['map'],points=d['points'][start:end+1],
                actions=[[a-start,b-start,t]for a,b,t in d['actions']if a>=start and b<=end])

def collect():
    requests=defaultdict(dict)
    for source,code,j,targets,steps,note in groups:
        requests[source].update({i:j for i in targets})
    data={}
    for f,ids in requests.items():
        for row in read_rows(base/(f+'.results')):
            i,j=row['i'],row['j']
            if ids.get(i)!=j or row['state']!='ready':continue
            assert row['start']==N[j]['id'] and row['goal']==N[i]['id']
            assert gap('ready',row['route'],i,j)=='gap'
            data[i]=row['route']
    return data

def build(add=None):
    data=collect();entries=[];baked={}
    for source,code,j,targets,steps,note in groups:
        d=data[targets[0]];m=d['map'];p=d['points'];cuts=spans(d)
        assert m==globe(N[j])[0]and len(cuts)==len(steps)
        start=0
        for a,((s,title,hint,caption),(x,y))in enumerate(zip(steps,cuts)):
            assert y==x+1 and 13<p[x][1]-p[y][1]<20
            assert start<s<x and 2.38<=math.dist(p[x],p[s])<=7 and abs(p[x][1]-p[s][1])<3
            k='rim-'+code+'-'+str(a+1)
            head=slice_route(d,start,s)
            tilemap,xyz=tile(p[s])
            tilemap=m[:3]+tilemap[3:]
            item=dict(id=k,map=tilemap,dest=m,xyz=xyz,kind='落差前停步',name=title,body=hint,
                arrival=p[y],handoff=True,fieldGate=True,rim=True,fromGrace=j,only=targets+terrace_walks.extra(code),
                stop=a+1,total=len(steps),stepHeight=round(p[x][1]-p[y][1],1),lowerName=caption)
            if a+1<len(steps):item['onward']='rim-'+code+'-'+str(a+2)
            dummy=len(N)
            N.extend([dict(block=tilemap,xyz=xyz),dict(block=m,xyz=p[start])])
            try:
                assert gap('ready',head,dummy,dummy+1 if a else j,named=bool(a))=='ready',k
            finally:
                N.pop();N.pop()
            if a:
                item['balcony']=dict(points=head['points'],actions=tag(m,head['points'],head['actions']))
                item['prior']=entries[-1]['id'];item['origin']=entries[-1]['lowerName']
            else:baked[k]=(j,head)
            entries.append(item);start=y
        for i in targets:
            path=data[i];pts=path['points'];cross=spans(path)
            assert path['map']==m and len(cross)==len(cuts) and math.dist(pts[-1],globe(N[i])[1])<1.92
            for (_,end),(_,prev) in zip(cross,cuts):
                assert math.dist(pts[end],p[prev])<.02
            if add:add(i,slice_route(path,cross[-1][1],len(pts)-1),caption,note,None,k,'rim')
        if add and terrace_walks.extra(code):terrace_walks.attach(code,data,add,caption,k)
    entries.append(terrace_walks.slope())
    if add:
        terrace_walks.attach_slope(add)
        existing=load('entrances')['rows']
        access={k['id']:len(N)+j for j,k in enumerate(existing)}
        expected={k['id']:{a:b for a,b in k.items()if a!='checks'} for k in existing if k.get('rim')}
        assert expected==json.loads(json.dumps({k['id']:k for k in entries}))
        rows=[dict(i=access[k],j=j,start=N[j]['id'],goal='atlas.entry.'+k,state='ready',route=head)for k,(j,head)in baked.items()]
        out=base/'approach/via-rim.results'
        out.write_text(''.join(json.dumps(r,separators=(',',':'))+'\n'for r in rows),'utf8')
    return entries
