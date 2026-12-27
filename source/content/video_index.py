"""Index the user-specified public videos. Keep only authored notes, IDs and time codes.
The embedded guide can be rebuilt from data/videos.json without any source media."""
from pathlib import Path
import json,re,math,unicodedata
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
def load(p):return json.loads(p.read_bytes())
d=load(ROOT/'data/book.json');nodes=d['nodes'];cue=load(HERE/'video_cues.json')
M=[[bv,None,part,dur,'',section]for bv,part,dur,section in cue['parts']]
by={a['id']:i for i,a in enumerate(nodes)}
for g in d["graces"]:by[str(g[1])]=g[2]
def ref(x):
    return by[str(x)]
def text(s):return re.sub(r'[^0-9a-z一-龥]','',unicodedata.normalize('NFKC',s).lower())
def entry(i,name,pin,tip,group,marks=None,pins=None):
    bv,cid,part,duration,title,section=M[i]
    assert all(0<=q[0]<duration for q in marks or [])
    assert re.fullmatch('BV[a-zA-Z0-9]+',bv)
    return dict(i=i,bv=bv,part=part,duration=duration,name=name,tip=tip,group=group,area=section if group==1 else '',
                pin=ref(pin),marks=marks or [],pins=pins or [ref(pin)])
def circle(n,i,meters):
    p=n['p'];q=nodes[ref(i)]['p']
    return q[0]==p[0] and math.dist(p[1:],q[1:])<=meters
def inside(n,i,pin):
    m=n['module'];b=n['block'][:6]
    if i==3:return b=='m10_00'
    if i==4:return m in ('regional.fort-haight','regional.kenneth-return')or n['id']=='east.fort-medallion'
    if i==5:return m=='birth.tutorial'
    if i==6:return m=='regional.fringefolk' or n['id'].startswith('fringe.')
    if i==20:return m.startswith(('regional.morne','regional.weeping.7615','limgrave.edgar-after'))or m=='regional.weeping.76160'
    if i==21:return b=='m14_00' or n['id']=='native.pickup.1034457100'
    if i==22:return m.startswith(('liurnia.caria-','liurnia.sweep.76214')) or circle(n,76230,118)
    if i==31:return b=='m35_00'and not m.startswith('leyndell.sewers.y3')
    if i==33:return circle(n,76320,198)or circle(n,76321,150)
    if i==38:return m.startswith('leyndell.sewers.y3')
    if i==42:return m=='missing.sealed-tunnel'
    if i==49:return m=='gelmir.fort-laiedd'
    if i==50:return m=='caelid.fort-gael'or circle(n,76420,176)or circle(n,76419,166)
    if i==60:return n['block'].startswith('m60')and (circle(n,76416,179)or circle(n,76414,145))
    if i==61:return m=='after-deeproot.faroth' or (n['block'].startswith('m60')and circle(n,76453,107))
    if i==63:return circle(n,76522,133)or circle(n,76524,121)
    if i==70:return circle(n,'native.pickup.1052557700',80)
    if i==73:return m.startswith(('shared.siofra','story.blaidd-festival')) and b in ('m12_02','m12_07')
    if i==75:return b=='m12_01' and not m.endswith(('.8','.9'))
    if i==76:return m.startswith('nokron.') and b in ('m12_02','m12_07')
    if i==78:return b=='m12_04' or b=='m12_01' and m.endswith(('.8','.9'))
    return b==nodes[ref(pin)]['block'][:6] and b not in ('m60_00','m61_00')
def relate(i,pin):
    pins=[ref(pin)];events={json.dumps(nodes[ref(pin)]['test'])}
    for n in nodes:
        if not n['xyz']:continue
        if not inside(n,i,pin):continue
        key=json.dumps(n['test'])
        if key in events or n['i']==pins[0]:continue
        events.add(key);pins.append(n['i'])
    return pins
for i,n in enumerate(nodes):n['i']=i
rows=[line.split('|')for t in ('','2')for line in (HERE/f'dungeons{t}.tsv').read_text(encoding='utf8').splitlines()if line.strip()]
assert len(rows)==76
videos=[
entry(0,'地面导航 · 大世界、洞窟与壶村',76245,'演示骑乘、洞窟内的窄路和壶村墓碑下落。切换目标后等路线重算，抵达悬崖先转镜头看下一块落脚点。',0,[[14,'神授桥与升降机'],[437,'留水洞窟'],[640,'崖底地下墓地'],[1028,'净化废墟'],[1120,'骑马遇黑夜骑兵'],[1496,'壶村墓碑下落'],[1725,'卡利亚书斋']],[ref(k)for k in [73410,71190,73104,73006,76244,76217,76245,73420]]),
entry(1,'地面导航 · 史东薇尔城与支线',71005,'城墙塔周围有大量上下重叠的平台。可按屋顶、升降机和庭院分段跟随，在侧路处理葛托克和罗德莉卡。',0,[[2,'正门侧路'],[437,'城墙塔'],[525,'屋顶与教堂'],[812,'石剑钥匙'],[1242,'升降机旁房间'],[1744,'地下树灵'],[1807,'罗德莉卡与修古'],[1964,'深处小房间']],[ref(k)for k in [71008,71004,71005,'native.pickup.10007230','native.pickup.65610',71006,71007,'stormveil.godrick']]),
entry(2,'萌新开荒 · 长牙、失色强化与亵渎圣剑','field.darriwil','先解锁灵马和灵药，拿到狗刀后经伊吉强化。失色 7 需要留意火山官邸高低差。想保留全部委托时，把拉卡德留到拿完第三封信的报酬。',0,
[[17,'灵马与资源'],[1187,'拿长牙、上高原'],[1704,'入火山'],[2237,'失色 5 和 6'],[2351,'神皮与失色 7 至 9'],[2787,'亵渎圣剑'],[3119,'增益搭配'],[3830,'最后一级强化与刷卢恩'],[4387,'碎星与仿身泪滴']],
[ref(k)for k in [76111,'story.torrent','native.pickup.60020','field.darriwil',76213,'preparation.somber34.reinforce','east.fort-medallion','after-deeproot.1051397900',76209,71602,'native.pickup.16007290','native.pickup.16007210','native.pickup.16007100','native.pickup.540426','native.pickup.1049417090','gelmir.manor-quest.rykard','native.pickup.1043397500','caelid.fort-gael.1047387120','native.pickup.1035547050','native.pickup.12057900','festival.radahn','nokron.follow.12027880']])]
for i,(title,pin,*marks,note)in enumerate(rows,3):
    parts=[[int(m.split(' ',1)[0]),m.split(' ',1)[1]] for m in marks]
    loc=relate(i,pin)
    if len(loc)<4:print('few',i,title,nodes[ref(pin)]['block'],len(loc))
    video=entry(i,title,pin,note,1,parts,loc)
    sample=cue["screen"][str(i)]
    assert abs(sample["count"]*2-M[i][3])<=3
    moments={ref(k):s for k,s in sample['at'].items() if ref(k) in loc}
    assert len(moments)>=2 and all(0<=t<video['duration']for t in moments.values())
    video['moments']=moments
    videos.append(video)
spots="""76101 71190 76104 field.darriwil 76158 76151 76108 76102 71004 71007 76223 76224 76220 76227 76214 76203 76204 76206 71270 76409 76406 76416 76420 71271 73420 71214 71216 76300 76320 76308 76309 76351 71602 71102 71104 71107 73501 71232 76500 76508 76522 gelmir.manor-quest.rykard 76550 71251 76652 71506 71501 76450 71303 71310 71123 haligtree.bosses.malenia haligtree.bosses.malenia 76455 native.pickup.1049397040 field.sentinel field.sentinel field.crucible field.crucible stormveil.margit stormveil.margit stormveil.margit stormveil.godrick stormveil.godrick festival.radahn festival.radahn 76101""".split()
assert len(spots)==67
spots[12:14]=["71190","73410"]
spots[15:17]=["76228",nodes[980]["id"]]
labels='''宁姆格福初行/海岸、洞窟与圆桌/半岛、雾林与龙墓/猎犬长牙与沿途支线/摩恩城/啜泣半岛/宁姆格福扫尾 · 上/宁姆格福扫尾 · 下/史东薇尔 · 进城/史东薇尔 · 城内/湖区东部 · 上/湖区东部 · 下/湖区西部 · 上/湖区西部 · 下/卡利亚城寨/三姊妹塔与梵雷/湖心与学院外围/魔法学院/希芙拉河/盖利德西部/盖利德南部与沼泽/瑟利亚和北部/祭典与红狮子城/诺克隆恩/卡利亚书斋/安瑟尔河与诺克史黛拉/腐败湖与菈妮/亚坛西部/日荫城与高原南部/高原中部与风车村/王城外廓/格密尔火山/火山官邸/瑟濂与王城入口/王城街区/王城上层/王城下水道/深根底层/禁域与山顶西部/山顶东部与巨人/索尔城与圣树密道/官邸委托与拉卡德/化圣雪原南部/蒙格温王朝/雪原北部与仪典镇/圣树上层/圣树底层与玛莲妮亚/龙墓/天空城前段/天空城后段/灰城与结局/玛莲妮亚 · 招式/玛莲妮亚 · 手部视角/前期获取卢恩/腐败野狗骨灰/大树守卫 · 走位/大树守卫 · 常规/熔炉骑士 · 盾反实录/熔炉骑士 · 盾反分解/恶兆 · 盾反实录/恶兆 · 盾反分解/恶兆 · 常规/葛瑞克 · 实录/葛瑞克 · 招式/碎星 · 招式/碎星 · 实录/开荒记录'''.split('/')
assert len(labels)==67
walk=[line.split('|')for line in (HERE/'platinum.tsv').read_text(encoding='utf8').splitlines()if line.strip()]
assert len(walk)==67
for j,(label,pin)in enumerate(zip(labels,spots)):
    trail,tip=walk[j]
    pins=list(dict.fromkeys(ref(v)for v in trail.split()))
    if ref(pin) not in pins:pins.insert(0,ref(pin))
    videos.append(entry(79+j,label,pin,tip,2 if j<51 else 3,pins=pins))
assert len(videos)==146
extra=load(HERE/'part_cues.json')
for key,info in extra.items():
    i=int(key)
    assert i<3 or 79<=i<146
    v=videos[i]
    assert abs(info["count"]*2-v["duration"])<=3
    moments={ref(k):t for k,t in info["at"].items()}
    for j,t in moments.items():
        assert nodes[j]["xyz"] and 0<=t<v["duration"]
    if i==132:v['marks']=[[79,'雷恩魔法师塔'],[99,'避开滚石']]
    if moments:v["moments"]=moments
    v['pins']=list(dict.fromkeys([*v['pins'],*sorted(moments,key=moments.get)]))
for i,v in enumerate(videos):
    assert v['i']==i and nodes[v['pin']]['xyz']
    assert all(nodes[k]['xyz'] for k in v['pins'])
stats={'episodes':76,'seconds':sum(row[3]for row in M[3:79]),'samples':sum(cue['screen'][str(i)]['count'] for i in range(3,79))}
stats.update(otherParts=len(extra),otherSamples=sum(o['count']for o in extra.values()),otherSeconds=sum(M[int(k)][3]for k in extra))
print('sections',len(videos),'links',sum(len(v['pins'])for v in videos),'jumps',sum(len(v['marks'])for v in videos),'suggested pickup times',sum(len(v.get('moments',{}))for v in videos),stats)
(ROOT/'data/videos.json').write_text(json.dumps({'rows':videos,'stats':stats},ensure_ascii=False,separators=(',',':')),encoding='utf8')
