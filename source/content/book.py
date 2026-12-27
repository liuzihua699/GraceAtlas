"""Compile a local guide from the pinned portable engine and our original routes.
Creates a compact read-only catalogue, never opens game saves. All map IDs stay native.
No executable, video or copied map texture goes into this dataset.
"""
from pathlib import Path
import reader_notes as human
import json, math, re, collections, statistics,sys,unicodedata,functools,itertools
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
APP=ROOT/'engine/WitcherGuide/app'
DB=APP/'data/guides'
sys.path.insert(0,str(ROOT/'work/python'))
from pypinyin import lazy_pinyin
def load(f):return json.loads(f.read_bytes())
def read(name):return load(DB/(name+'.json'))
def write(name,obj):
    p=ROOT/'data'/name
    p.write_text(json.dumps(obj,separators=(',',':'),ensure_ascii=False,allow_nan=False),encoding="utf8")
def norm(s):
    return unicodedata.normalize("NFKC",s or "").strip()
def fold(s):
    return re.sub(r'[^0-9a-z\u4e00-\u9fff]','',norm(s).lower())
def compact(s):
    s=(s or '').replace('按青色标注','按引导线').replace('跟随青色标注','跟随引导线').replace('青色标注','目标标记').replace('固定攻略','旅程').replace('点击悬浮窗','打开行旅').replace('WitcherGuide','行旅').strip()
    s=re.sub(r'（(?:c\d{4}_\d{4}|HUD[^）]*)）','',s)
    s=re.sub(r'(?:拾取|拿到|取得|击败|激活|完成|买到|领取|点亮|交谈|获得|购买|开启|买完|入手|触碰)后自动完成[。.]?$','',s)
    s=s.replace('自动完成。','完成。').replace('大赐福赐福','大赐福')
    s=s.replace('本周目结束并进入下一周目','本周目的结局锁定，通关后可暂不进入下一周目')
    s=re.sub('（攻略流程[^（）]*）','',s)
    s=re.sub(r'(?:王城外围收集已全部完成，|已全部买完会自动接续。|已拾取会完成。|本周期已接受时自动跳过。|向导已自动恢复本段，不需要重新选章节。|完成后向导会接续圆桌厅堂与D的后续对话。|收齐后向导自动接回主线。|领取后向导会接续罗杰尔的调查结果；|完成后向导再带回菈妮处正式接受委托。)','',s)
    s=s.replace('若本座灵庙尚未坐下，向导会先自动下发敲结晶坐下前置目标。','若灵庙尚未坐下，先清理灵庙外侧的白色结晶。').replace('向导按当前对话进度分 6 步引导','依次完成以下对话').replace('之后向导会接到交给D','之后交给D').replace('向导会实时检测电梯位置——平台','平台').replace('按真实拾取旗标完成。','').replace('；。','。')
    s=s.replace('向导','引导').replace('；','。')
    s=re.sub(r'最近赐福：[^。]+。?', '',s)
    return human.phrases(re.sub('。{2,}','。',s).strip(' ，；'))
def prose(k,s):
    replacements={
      'native.grace.76245':'从画家破屋出发往南，到卡利亚书斋西南的崖边。找东面岩壁伸出的石台，逐层跳下到村里。先点亮村口赐福，再找小壶。别攻击村民。',
      'field.darriwil':'到亚基尔湖南方的无主猎犬封印监牢，站到圆盘中心进入。若已与布莱泽约定，在场内用金色召唤记号请他参战。击败达瑞威尔可得猎犬长牙。',
      'story.melina.burn-erdtree':'从巨人火焰大锅赐福休息，准备好后选「和梅琳娜交谈」。若已受赐癫火，选择听火焰燃烧的声音。点火前先核对支线。打完黑剑才会进入灰城。',
      'story.roderika.after-burn':'在龙王竞技场中央触摸赐福并休息一次。传送到大赐福后去壁炉旁与罗德莉卡交谈，再去找铁匠。对话有更新时来回听到重复。',
      'farum.bosses.needle':'击败龙王后，在龙王竞技场中使用米凯拉的针解除癫火。若要走癫火结局，请保留针并跳过这一步。',
      'ng-end.bell-bearings.offer-all':'到大赐福，找孪生老妪献上仍在背包的铃珠。木箱里的先取出，别为了收齐铃珠而中断商人支线。确认后手动勾选。',
      'revisit.diallos-jarburg':'从壶村赐福沿村道到小屋旁，找狄亚罗斯交谈到重复。如果他还未离开火山官邸，先完成那里的对话与委托，再回来坐赐福刷新。',
      'revisit.diallos-jarburg.jarbairn':'到屋前台阶上找小壶，听他谈新来的狄亚罗斯。如果小壶睡着，去赐福消磨时间再回来。',
      'revisit.diallos-jarburg.grace-reload':'回壶村赐福消磨时间，多次刷新村庄。期间反复与小壶和狄亚罗斯交谈，直到小壶移到村北。若没变化，传送去别处再返回。',
      'revisit.diallos-jarburg.wounded':'先找村北的小壶谈话，再回村中央与负伤的狄亚罗斯交谈。回答不影响遗物。若人物位置没变，回壶村赐福继续刷新。',
      'ending.frenzied-lord':'在濒毁玛莉卡前确认触碰将决定结局。若要改走其他结局，先去龙王竞技场使用米凯拉的针，成功解除后再回来。结局选定后可以暂不进入下一周目。',
      'ranni.age-of-stars':'完成菈妮支线，确认已经解除癫火。在濒毁玛莉卡附近选择蓝色召唤记号。触发结局后可以暂不开始下一周目。',
    }
    return human.bodies.get(k,replacements.get(k,compact(s)))
@functools.lru_cache(None)
def pinyin(s):
    words=lazy_pinyin(s)
    return ''.join(words).lower()+' '+''.join(v[:1] for v in words).lower()
atlas=load(ROOT/'data/atlas.json')
guide=load(ROOT/'data/guide.json')
legacy=atlas['loot']
lib=read("library");story=read("story-index")
cat=read("collection-categories")['stepCategories']
modules={m["id"]:m for m in lib["modules"]}
steps={s["id"]:s for m in lib["modules"] for s in m["steps"] if s['status']=='ready'}
order=[k for k in story["order"] if k in steps]
assert len(order)==len(steps)==len(set(order))
world=collections.defaultdict(list)
points=collections.defaultdict(list)
for t in read("world-marker-targets")["targets"]:
    if t['stepId'] in steps:world[t["stepId"]].append(t)
for t in read("map-targets")["points"]:
    if t['stepId'] in steps and t['kind']!='navigation':points[t["stepId"]].append(t)
shops={str(t["rowId"]):t for t in load(APP/"data/shop-stock-detectors.json")}
graceIndex={g[4]:g for g in atlas["graces"] if g[4]>0}
graceNames={k:v[0]for k,v in graceIndex.items()}
graceNames.update({76156:"隐居商人的破屋",76245:"壶村",76304:"穿林大桥",76311:"遁世商人的破屋",71190:"大赐福"})
home={};locs={};refs=collections.defaultdict(list)
for row in legacy:refs[row[5]].append(row)
flags=set()
def absorb(*ids):
    for k in ids:
        if str(k).isdigit() and 0<int(k)<2**32:flags.add(int(k))
def remember(tests):
    for row in tests:absorb(*(abs(f)for f in row))
def fparts(a):
    ids=[-int(str(x)[1:]) if str(x).startswith('!') else int(x) for x in a if re.fullmatch('!?[0-9]+',str(x))]
    absorb(*(abs(x) for x in ids))
    return ids
def xyz(t):return [round(v,3)for v in t["position"]]
def gxz(t):
    x,y,z=t["position"]
    m=t['map']
    if m[:3] in ('m60','m61'):
        _,i,j,k=m.split('_');scale=1<<(int(k)&15)
        return [2 if m[:3]=='m61' else 0,(int(i)+.5)*scale*256-128+x,(int(j)+.5)*scale*256-128+z]
    return None
def projected(t):return [2 if t["page"]==10 else t["page"],round(t["u"]+7040,3),round(16512-t["v"],3)]
def preferred(items):
    return next((a for a in items if a['kind']=='grace'),items[0] if items else None)
def frame(m):return m[:9]+"_00"
pairs=collections.defaultdict(list)
for k in steps:
    for a in world[k]:
        if a['map'].startswith(('m60','m61','m11_10')):continue
        v=next((x for x in points[k] if x.get('sourceId')==a.get('sourceId') and a['map']==x.get('map')),None)
        if not v:continue
        l,x,z=projected(v)
        pairs[frame(a['map'])].append((l,x-a['position'][0],z-a['position'][2]))
frames={}
for m,ps in pairs.items():
    dx,dz=statistics.median(row[1] for row in ps),statistics.median(row[2] for row in ps)
    ok=sum(math.hypot(row[1]-dx,row[2]-dz)<3 for row in ps)
    if ok>=max(1,len(ps)*.51):frames[m]=[collections.Counter(v[0]for v in ps).most_common(1)[0][0],round(dx,3),round(dz,3)]
# Some paired marker IDs use BonfireWarpParam in the atlas and an object ID
# in the route library. Accept an offset only when at least two independent
# objectives in the same room agree on the layer and translation.
secondary=collections.defaultdict(list)
for k in steps:
    if len(world[k])!=1 or len(points[k])!=1:continue
    w,v=world[k][0],points[k][0]
    if w['map']!=v['map'] or w['map'][:3] in ('m60','m61') or frame(w['map']) in frames:continue
    l,x,z=projected(v)
    secondary[frame(w['map'])].append([l,x-w['position'][0],z-w['position'][2]])
for m,rows in secondary.items():
    if len(rows)<2 or len({r[0] for r in rows})>1:continue
    if max(math.dist(rows[0],r) for r in rows)<.1:
        frames[m]=[rows[0][0],round(statistics.median(r[1]for r in rows),3),round(statistics.median(r[2]for r in rows),3)]
# Chapel locations supplied by the local atlas, keyed by their own pickup event.
chapels=[]
for k in ("native.pickup.10017010","native.pickup.10017900","boss.10010800"):
    t=world[k][0];v=refs[int(t['flag'])][0]
    chapels.append([0,v[3]-t["position"][0],v[4]-t["position"][2]])
frames["m10_01_00_00"]=[0,round(statistics.median(x[1]for x in chapels),2),round(statistics.median(x[2]for x in chapels),2)]
# Roundtable interior coordinates are shown in a separate local plane, not on top of a single portal pin.
frames['m11_10_00_00']=[3,0,0]
def pos3d(a):
    coords=gxz(a)
    if coords:return [coords[0],round(coords[1],3),round(coords[2],3)]
    v=frames.get(frame(a['map']))
    if v:return [v[0],round(v[1]+a["position"][0],3),round(v[2]+a["position"][2],3)]
def getpos(k):
    p=preferred(points[k]);w=preferred(world[k])
    if w and (w['map'].startswith(("m11_10","m60","m61")) or not p):
        result=pos3d(w)
        if result:return result
    if p:return projected(p)
    return None
def area(l,x,z,m):
    if l==3 or m.startswith('m11_10'):return '圆桌厅堂'
    if l==2:
        return {'m20_00':'塔之镇贝瑞特','m20_01':'艾尼尔·伊利姆','m21_00':'幽影城','m21_01':'物种保藏库','m21_02':'幽影城','m22_00':'石棺大洞','m28_00':'米德拉府邸'}.get(m[:6],'幽影之地')
    if l==1:
        return {'m12_01':'安瑟尔河与腐败湖','m12_02':'希芙拉河与诺克隆恩','m12_03':'深根底层','m12_04':'腐败湖','m12_05':'蒙格温王朝','m12_07':'希芙拉河与诺克隆恩'}.get(m[:6],'地下世界')
    spec={'m10_01':'候王礼拜堂','m10_00':'史东薇尔城','m11_00':'王城罗德尔','m11_05':'灰城罗德尔','m35_00':'王城下水道','m13_00':'逐渐崩毁的法姆·亚兹拉','m14_00':'魔法学院','m15_00':'米凯拉的圣树','m16_00':'火山官邸','m18_00':'漂流墓地','m19_00':'黄金树内部'}
    if m[:6] in spec:return spec[m[:6]]
    anchors=[g for k,g in graceIndex.items() if 76100<=k<76700 and g[1]==0]
    k=min(anchors,key=lambda g:(g[2]-x)**2+(g[3]-z)**2)[4]
    for n,title in ((76150,'宁姆格福'),(76200,'啜泣半岛'),(76300,'湖之利耶尼亚'),(76350,'亚坛高原'),(76400,'格密尔火山'),(76450,'盖利德'),(76500,'桂奥尔龙墓'),(76550,'巨人山顶'),(76700,'化圣雪原')):
        if k<n:return title
def names(s):
    a=s['plan']
    return [int(n) for n in a['target'].split(',') if n.isdigit()] if a['mode'] in ('flag_true','all_flags_true','any_flags_true','flag_false') else []
def expression(s):
    a=s['plan'];mode=a['mode'];key=a['target'];ids=names(s);absorb(*ids)
    # The hood flag starts high on fresh characters, then resets when the hood
    # replaces the Memento. Require the unlock before accepting a pickup.
    if s['id']=='deferred.stormveil.10007452':
        absorb(11109265);return ['all',11109265,10007452]
    if mode=='flag_true':return ['f',ids[0]]
    if mode=='flag_false':return ['n',ids[0]]
    if mode=='any_flags_true':return ['any',*ids]
    if mode=='all_flags_true':return ['all',*ids]
    if mode=='shop_stock_exhausted':
        if key not in shops:raise ValueError('shop '+key)
        t=shops[key];start=t['stockFlag'];size=t['bitCount']
        absorb(*range(start,start+size))
        return ['shop',start,size,t['quantity']]
    if mode=='geometry_true':return ['geo',key]
    if mode=='weapon_upgrade':return ['upgrade',*map(int,key.split(':'))]
    if mode=='region_arrival':return ['arrival',key]
    if mode=='bell_bearings_offered':return ['confirm']
    raise ValueError(mode)
def itemkind(s,engineKind,c,labels):
    title=s['title'];b=title.split("｜")[-1]
    if (engineKind=="grace" or '赐福' in title) and any(71000<=i<78000 for i in labels) and s['plan']['mode'] in ('flag_true','any_flags_true'):return "赐福"
    if s['id'].startswith(('shop.','reference.shop.','pending.shop.','lantern.buy.')) or s["plan"]["mode"]=="shop_stock_exhausted" or (engineKind=="npc" and re.search(r'购买|商人｜|商贩｜',title)):return "商人"
    if engineKind=="boss" or s['id'].startswith(('boss.','field.night-','field.bellhunter','field.deathbird')) or s.get("bossGoal"):return "首领"
    if "火盆" in b or s['id'].startswith('mechanism.'):return "机关通路"
    if engineKind in ('mechanism','door_operation','door','state_operation','travel'):return "机关通路"
    if engineKind in ('enemy','enemy-guaranteed') or title.startswith(('击败敌人','击败巨手怪')):return "敌人掉落"
    if engineKind=='npc' or s['id'].startswith(('npc.','story.','revisit.')):return "主线支线"
    for k in labels:
        for test in refs[k]:
            if fold(test[0]) and fold(test[0]) in fold(title) and test[1]!="首领":return test[1]
    for key,v in [('地图碎片','地图碎片'),('地图：','地图碎片'),('护符','护符'),('铃珠','铃珠'),('锻造石','强化石'),('铃兰','强化石'),('幽影树碎片','幽影庇佑'),('灵灰','幽影庇佑'),('黄金种子','圣杯强化'),('圣杯露滴','圣杯强化'),('结晶露滴','结晶露滴'),('制作笔记','制作笔记'),('肢体动作','动作'),('画作','绘画'),('骨灰','骨灰'),('战灰','战灰'),('砥石刀','砥石刀')]:
        if key in b:return v
    return {'sacred_growth':'成长道具','weapons_armor_talismans':'武器防具','spells_ashes_tears':'魔法与战技','bells_cookbooks_keys':'关键道具','upgrade_stones':'强化石','story_and_quests':'主线支线','consumables_materials_runes':'消耗品与材料'}.get(c,'其他拾取')
def classification(kind):
    for cat,terms in [
      ('optional_bosses','首领'),('optional_graces','赐福'),('story_and_quests','主线支线'),
      ('sacred_growth','圣杯强化 结晶露滴 幽影庇佑 成长道具 大卢恩'),
      ('upgrade_stones','强化石'),('weapons_armor_talismans','武器 盾牌 护符 防具 武器防具'),
      ('spells_ashes_tears','战灰 魔法 祷告 骨灰 魔法与战技'),
      ('bells_cookbooks_keys','制作笔记 关键道具 铃珠 绘画 地图碎片 动作 砥石刀'),
      ('trade','商人'),('mechanism','机关通路'),('enemy','敌人掉落')]:
        if kind in terms.split():return cat
    return 'consumables_materials_runes'
def gen():
    idx={k:i for i,k in enumerate(order)}
    nodes=[];unprojectable=[];indexByFlag=collections.defaultdict(list)
    for k in order:
        s=steps[k];goal=story['goals'][k];label=cat.get(k,goal.get('category'))
        w=preferred(world[k]);pt=preferred(points[k]);g=getpos(k)
        key=w['map'] if w else (pt['map'] if pt else '')
        if not g:unprojectable.append(k)
        reg=area(*g,key) if g else "其他"
        ids=names(s)
        kind=itemkind(s,(w or pt or {}).get('kind'),label,ids)
        label=classification(kind)
        aliases=set()
        if w:
            for t in world[k]:absorb(t['flag'])
        for a in ids:
            indexByFlag[a].append(k)
            for old in refs.get(a,[]):
                if (g and old[2]==g[0] and math.dist(g[1:],old[3:5])<60) or fold(old[0])in fold(s['title']):
                    if old[0] not in s['title']:aliases.add(old[0])
                    aliases.add(old[7])
        title=human.names.get(k,compact(s['title']))
        if kind=="赐福" and ids and ids[0] in graceNames and graceNames[ids[0]] not in title:aliases.add(graceNames[ids[0]])
        al=' '.join(sorted(aliases))
        row=dict(id=k,name=title,kind=kind,area=reg,module=goal['module'],p=g,block=key,test=expression(s),
                 body=prose(k,s['plan']['instruction']) or title,tags=goal.get('tags',[]),cat=label,role=goal['role'],xyz=xyz(w) if w else None)
        if w:
            landing=pos3d(w)
            if landing and (landing[0]!=g[0] or math.dist(landing[1:],g[1:])>.1):
                if w['kind']=='travel' or landing[0]!=g[0]:
                    # The completion volume lives at the far end. The visible
                    # pin and all comparisons on the departure map use the
                    # actual chest / gate, including the correct vertical level.
                    key0={'weeping.tower-of-return.chest':'tower-return','ranni.renna-rise':'renna-gate','travel.belfries.night-sky':'night-gate'}[k]
                    assert pt and pt['map'].startswith('m60_') and pt.get('height') is not None
                    _,ox,oz=gxz(dict(map=pt['map'],position=[0,0,0]))
                    pos=[round(g[1]-ox,3),pt['height'],round(g[2]-oz,3)]
                    row['departure']=dict(id=key0,block=pt['map'],xyz=pos)
                    row['area']=area(*g,pt['map'])
                    row['projectionNote']='地图标出传送前的位置。到达对岸后，才会检查这一步是否完成。'
                else:
                    # A strategy map can show the entrance or an enemy's home.
                    # On our floor plan place the pin at the actual guide goal.
                    if math.dist(landing[1:],g[1:])>10:row['overview']=g
                    row['p']=landing
        if al:row["alias"]=al
        row['py']=pinyin(fold(title.split("｜")[-1])[:32])
        if s.get('instructionOnly'):row['note']=True
        if s.get('locationVerified')==False:row['approx']=True
        if s.get('irreversibleCheckpoint'):row['limit']=compact(s['irreversibleCheckpoint']['warning'])
        if k in human.warnings:row['limit']=human.warnings[k]
        if k=="ai3.accept-flame":row['limit']='受赐后夏玻利利会离开。癫火会锁定结局，解除需要完成米莉森的协助分支、击败玛莲妮亚并在龙王竞技场使用米凯拉的针。'
        if s.get("unavailableReason"):row['why']=compact(s['unavailableReason'])
        for fr,to in [('unavailableIf','unless'),('unavailableUnless','need'),('unavailableWhenAll','lostAll'),('phaseFlags','phase'),('phaseAnyFlags','phaseOne')]:
            if s.get(fr):row[to]=fparts(s[fr])
        for fr,to in [('requires','pre'),('storyRequires','side')]:
            if s.get(fr):row[to]=[idx[i]for i in s[fr] if i in idx]
        if s.get("choice"):row["choice"]=[s["choice"]["group"],s["choice"]["option"]]
        if s.get("maxClearCount")!=None:row["maxCycle"]=s["maxClearCount"]
        grace=(s.get("backfill") or {}).get("nearestGrace") or {}
        if grace.get("flag") and str(grace["flag"]).isdigit():
            val=int(grace["flag"]);absorb(val)
            if val and grace.get('name'):row["grace"]=[val,grace["name"],grace.get("routeMeters") if grace.get("status")=="verified" else None]
        if len(world[k])>1:
            more=[]
            for t in world[k]:
                if not t['flag'].isdigit():continue
                v=next((x for x in points[k] if x.get("sourceId")==t.get("sourceId") and x["map"]==t["map"]),None)
                pos=pos3d(t) or (projected(v) if v else None)
                if pos:more.append([int(t["flag"]),pos,t["map"],xyz(t)])
            if len(more)>1:row['places']=more
        nodes.append(row)
    print('main data',len(nodes),collections.Counter(n['kind']for n in nodes))
    print('lacking map projection',unprojectable)
    def nc(k):return nodes[idx[k]]
    def pickup(x):return next((idx[i]for i in indexByFlag.get(x,[]) if nc(i)['kind']=="赐福" and nc(i)['xyz']),-1)
    graces=[]
    for n in nodes:
        if n["kind"]=="赐福" and n['test'][0] in ('f','any'):
            graceNames.setdefault(n['test'][1],n['name'].split('｜')[-1].removesuffix("赐福") if n['name']!="大赐福" else n['name'])
    for fl,name in graceNames.items():
        v=graceIndex.get(fl);p=pickup(fl)
        absorb(fl)
        if v or p>=0:graces.append([name,fl,p,nodes[p]["p"] if p>=0 else v[1:4]])
    def shadowArea(f):
        if f in (76821,76822,76823):return '恩希斯城'
        if f in (76935,76936,76937):return '隐匿之地'
        if f in (76903,76904,76905,76906):return '波尼村与教区大道'
        if f in (76912,76913,76914,76940,76941,76942,76943,76944,76945):return '劳弗古遗迹'
        if f in (76930,76931,76960):return '幽影城后方'
        if f in (76916,76917,76918):return '隐者河'
        if f>=76900:return '幽影亚坛'
        if f>=76860:return '谷底森林'
        if f>=76850:return '尖刺山'
        if f>=76840:return '卡罗隐藏墓地与龙飨大祭坛'
        if f>=76830:return '青蓝海岸'
        return '墓地平原'
    shadow={f:p for name,f,i,p in graces if 76800<=f<=76960 and p[0]==2}
    for n in nodes:
        if n['area']=='幽影之地':
            assigned=(n['test'][1] if n['kind']=='赐福' else None)
            nearKey=min(shadow,key=lambda f:math.dist(shadow[f][1:],n['p'][1:]))
            n['area']=shadowArea(assigned if assigned in shadow else nearKey)
            if n['block'].startswith('m25_00'):n['area']='指头产房'
            if n['block'].startswith('m43_01'):n['area']='尖刺山'
        if n['area']=='安瑟尔河与腐败湖':
            n['area']='腐败湖' if n['module'].endswith(('.8','.9')) else '安瑟尔河与诺克史黛拉'
        if n['area']=='希芙拉河与诺克隆恩':
            n['area']='诺克隆恩' if n['module'].startswith('nokron.') else '希芙拉河'
    # Preserve named steps separately from map pins. Link by positive event, then by
    # close NPC/landmark, never claim an NPC step was completed on arrival at a grace.
    mapping={'irina':['irina-edgar'],'d_hunter':['d'],'d_brother':['d'],'brood':['collector-bug'],'jelly':['aurelia'],'shadow':['dlc-main'],'corhyn_goldmask':['corhyn','goldmask'],'priestess':['dragon-priestess'],'grandam':['hornsent-grandam'],'cure':['miquella-needle'],'old_capital':['main'],'deathroot':['gurranq'],'curse':['dung-eater']}
    links=collections.Counter()
    explicit={('roderika',2):'story.godrick.roderika-seed',('varre',1):'story.godrick.enia-audience',('ranni',10):'ranni.renna-rise',('ranni',11):'npc.ranni.miniature-talk',('ranni',14):'native.grace.71218',('tanith',2):'gelmir.manor-quest.istvan-invasion',('kale',2):'story.blaidd-howl'}
    # The Revenger's Shack has five independent dumpling pickups. None is proof
    # of winning the invasion. Guide to the grace without consuming the pickups.
    explicit.update({('irina',6):'native.grace.76218',('hyetta',4):'native.grace.76218'})
    waypoints={}
    for row in (HERE/'checkpoints.tsv').read_text(encoding='utf8').splitlines():
        if row.startswith('#') or not row:continue
        who,step,name,basis,extra_flags=row.split('\t')
        key=(who,int(step))
        assert key not in waypoints and nc(name).get('xyz') and basis in ('near','checked','grace')
        waypoints[key]=(name,basis,[int(f) for f in extra_flags.split(',')if f!='-'])
    checked=0
    for r in guide['routes']:
        tags=mapping.get(r['id'],[r['id'].replace('_','-')])
        r["tags"]=tags
        for q in r['rules']:remember(q['when'])
        for j,s in enumerate(r['steps']):
            if r['id']=='melina' and j==0:s['when']=[[4680]]
            if r['id']=='varre' and j==1:s['when']=[[11109358],[3188]]
            if r['id']=='melina' and '点火'in s['title']:s['when']=[[110],[118],[71303],[71304],[71310]]
            remember(s["when"])
            region=s['where'][1]
            def near(k):
                p=nc(k)['p'];return math.dist(s["where"][2:],p[1:]) if p and p[0]==region else 0 if region==-1 and p and p[0]==3 else 1e6
            def score(k):
                a=nc(k)
                return near(k)+(-130 if set(tags)&set(a['tags']) else 0)+(-35 if a['kind']=='主线支线' else 0)
            matches=[k for clause in s["when"] for fl in clause if fl>0 for k in indexByFlag[fl] if nc(k)['xyz'] and (near(k)<150 or (near(k)<400 and set(tags)&set(nc(k)['tags'])))]
            category='event'
            if not matches:
                matches=[k for k in order if nc(k)['xyz'] and set(tags)&set(nc(k)['tags']) and near(k)<(0.1 if region==-1 else 33) and nc(k)['role'] in ('event','reward','key') and (region!=-1 or nc(k)['kind']=='主线支线')]
                category="near"
            if not matches and region>=0:
                matches=[k for k in order if nc(k)['xyz'] and nc(k)['kind']=='赐福' and near(k)<170]
                category='grace'
            if (r['id'],j) in explicit:
                matches=[explicit[(r['id'],j)]];category='grace' if nc(matches[0])['kind']=='赐福' else 'checked'
            if matches:s["pin"]=idx[min(matches,key=(near if category=='grace' else score))];s["basis"]=category
            key=(r['id'],j)
            if key in waypoints:
                goal,category,also=waypoints[key];checked+=1
                prior=s.get("pin")
                s["pin"]=idx[goal];s["basis"]=category
                if prior is not None and prior!=s['pin']:s['oldPin']=prior
                for f in also:
                    if [f] not in s['when']:s['when'].append([f])
                remember(s['when'])
            if key in {('irina',6),('hyetta',4)}:s['oldPin']=idx['native.pickup.1033447040']
            if key==('grandam',5):s['oldPin']=idx['npc.hornsent-grandam.first-talk']
            links[category if matches else 'text']+=1
    assert checked==len(waypoints)
    for a in guide['alerts']:remember(a['when'])
    regions={}
    for row in read('arrival-regions'):
        after=fparts(row.get('completedByFlags') or [])
        regions[row['id']]=[row['map'],row['min'],row['max'],after]
    for arr in lib['choices']:
        for opt in arr['options']:absorb(opt.get('decidedByFlag',''))
    for k in (20,101,105,108,110,195,118,120,121,122,123,130,131,132,135,138,19000110,4926,4927,330,4680,60000,60100,71000,76100,11000800,11050800,11050850,19000800,400001,10000800,14000800,1252380800,16000800,12050800,15000800,13000800):absorb(k)
    # Mechanisms must be known even when a door or lift is not itself a quest.
    traversals=[int(t) for t in load(HERE/'navigation-flags.json') if t.isdigit() and t!='0']
    absorb(*traversals)
    # Shop availability is a separate event from carrying a bell or clearing a boss.
    absorb(*range(11109751,11109766),10009516)
    groups={int(a):int(b) for a,b in [line.split(',') for line in (HERE/'event-blocks.csv').read_text().splitlines() if line.strip()]}
    missing=sorted(k for k in flags if k//1000 not in groups)
    print("links",links,"flags",len(flags),"unknown",len(missing),missing[:18],"frames",len(frames))
    choices=[dict(id=g['id'],title=g['title'],warning=g['warning'],options=[{k:a[k] for k in ('id','title','summary','decidedByFlag') if k in a}for a in g['options']]) for g in lib['choices']]
    human.choice_copy(choices)
    used={f//1000 for f in flags}
    data=dict(version=2,nodes=nodes,frames=frames,graces=graces,maps=atlas['maps'],groups={k:v for k,v in groups.items() if k in used},signals=sorted(flags),routes=guide["routes"],alerts=guide["alerts"],modules={k:v["title"]for k,v in modules.items()},labels=story["labels"],choices=choices,
              categories={r['id']:r['title'].split('（')[0] for r in read('collection-categories')['categories']},regions={row['id']:[row['map'],row['min'],row['max']]for row in read('arrival-regions')})
    import shared_frames
    data['sharedFrames']=shared_frames.check()
    data['regions']=regions
    data['traversal']=sorted(set(traversals))
    names_by_block=read('ernav-regions')['mapTitles']
    sites={k:names_by_block[k] for k in frames}
    assert len(sites)==92 and all(sites.values())
    sites.update(m18_00_00_00='漂流墓地与边境英雄墓地',m30_06_00_00='断崖下的地下墓地')
    data['moduleKeys']={key:pinyin(fold(value)) for key,value in data['modules'].items()}
    ground={n['area'] for n in nodes if (n.get('departure')or n)['block'].startswith(('m60_','m61_'))}
    data['sites']={k:[v,pinyin(fold(v))] for k,v in sites.items()}
    data['sites'].update({'out/'+v:[v,pinyin(fold(v))]for v in sorted(ground)})
    data['categories'].update(trade="商人",mechanism="机关与通路",enemy="敌人掉落")
    rests=collections.defaultdict(set)
    for name,fl,i,_ in graces:
        if i<0:continue
        t=preferred(world[order[i]]);uid=t.get('sourceId','')
        warp=re.match(r'BonfireWarpParam[: ](\d+)',uid)
        if warp:
            v=warp[1]
            if len(v)==8 and t['map'][:3] in ('m60','m61') and v[2:6]==t['map'][4:6]+t['map'][7:9]:
                prefix=('10' if t['map'][:3]=='m60' else '20')+v[2:6]
            elif len(v)==6 and v[:4]==t['map'][1:3]+t['map'][4:6]:prefix=v[:4]
            else:continue
            rests[int(prefix)*10000+2950+int(v[-2:])].add(fl)
            continue
        if uid.startswith('AEG099_060 bonfire of grace'):
            if 73000<=fl<74000 and int(t['map'][1:3]+t['map'][4:6])==fl-70000:
                rests[(fl-70000)*10000+2950].add(fl)
            if 71250<=fl<=71254 and t['map'].startswith('m12_05'):
                rests[12052950+fl-71250].add(fl)
            continue
        hint=re.search(r'bonfire:(\d+)',uid)
        if hint:
            v=int(hint.group(1));rests[v-v%10000+2950+v%100].add(fl)
            continue
        hint=re.search(r'AEG099_060_9(\d\d\d)$',uid)
        if not hint:continue
        m=re.findall(r'm\d\d_\d\d_\d\d_\d\d',uid)
        zone=(m[-1] if m else t['map']).split('_')
        prefix=('10' if zone[0]=='m60' else '20')+zone[1]+zone[2] if zone[0] in ['m60','m61'] else zone[0][1:]+zone[1]
        rests[int(prefix)*10000+2950+int(hint[1])].add(fl)
    data['rests']={k:list(v)[0]for k,v in rests.items() if len(v)==1}
    assert not missing and all(0<=g[2]<len(nodes)for g in graces)
    assert all('pin'in s and nodes[s['pin']]['xyz'] for r in guide['routes']for s in r['steps'])
    # A boss actor may belong to a separate phase of the fight. In that case
    # the actual approach goes to the recorded encounter entrance.
    for gate in read('boss-fog-gates')['gates']:
        fog=gate.get('entryFront')
        if not fog:continue
        for key in gate['goals']:
            if key not in idx:continue
            n=nc(key)
            assert n['block']==gate['map'] and n['xyz']
            n['fog']='fog-'+gate['defeatFlag']
            if abs(n['xyz'][1]-fog[1])>200:
                assert key=='liurnia.academy.14000800'
                n['battleXYZ']=n['xyz']
                n['xyz']=[round(v,3)for v in fog]
                n['p']=pos3d({'map':n['block'],'position':n['xyz']})
                n['projectionNote']='地图标在大书库门前。搭升降机上楼，推门进入战斗。第二阶段由过场切换，入口和落点高度不同。接近门口不会算作已击败。'
    # The final bell checks the landing in the Finger Birthing Grounds.
    # On the map and for distances lead to the interaction before the warp.
    trigger=nodes[5142];dest=nodes[5143];bell=read('dungeon-entrances')[88]
    assert trigger['test']==['arrival','zy-p15.miyr-bell-floor']
    assert dest['test']==['arrival','zy-p15.metyr-arrival']
    assert trigger['block']==bell['map'] and dest['block']==bell['interiorMap']
    assert math.dist(dest['xyz'],bell['interiorPosition'])<.02 and math.dist(trigger['xyz'],bell['position'])<.02
    dest['p']=list(trigger['p']);dest['area']=trigger['area'];dest['grace']=list(trigger['grace'])
    dest['departure']=dict(id='e88',block=trigger['block'],xyz=list(trigger['xyz']))
    dest['projectionNote']='这里是教堂下方的吊钟。完成交互后等过场进入指头产房，到达水面才会记录完成。'
    import passages,grace_order,challenges
    print('encounters',challenges.apply(nodes,graces,read,lambda v:pinyin(fold(v)[:32])))
    assert nodes[1915]['id']=='nokron.follow.12020850' and nodes[1915]['test']==['f',12020850]
    nodes[1915]['fog']='fog-12020850'
    # The published backfill sends even the ramparts to a church in Limgrave.
    # Keep the local approach. Distance stays unknown until a trace is measured.
    assert pickup(76402)==1566 and nodes[1566]['module']=='caelid.fort-gael'
    for i in [1565,*range(1567,1582)]:
        assert nodes[i]['module'] in ('caelid.fort-gael','caelid.sweep.76402')
        nodes[i]['grace']=[76402,'盖尔要塞北方',None]
    # Using the needle requires the storm, not a victory or an arena grace.
    # Keep the manual ending confirmation and the actual, irreversible flag.
    item=nodes[5584]
    assert item['test']==['f',116] and item['pre']==[4210,4065,4063,4171]
    assert item['choice']==['frenzied-or-cure','cure'] and item['phase']==[108]
    assert nodes[4210]['test']==['all',108,35000500] and nodes[4210]['pre']==[4065,3410]
    item['pre']=[4210,4065,4063]
    nodes[4210]['pre']=[3410]
    item['name']='龙王竞技场｜使用米凯拉的针解除癫火'
    item['py']=pinyin(fold(item['name']))
    item['inStorm']=True
    assert nodes[4171]['xyz']==[14.94,1009.61,330.49]
    centre=nodes[4171]['xyz']
    data['stormArena']=dict(map=item['block'],min=[centre[0]-156,centre[1]-10,centre[2]-156],max=[centre[0]+156,centre[1]+10,centre[2]+156])
    cure=next(r for r in data['routes']if r['id']=='cure')
    approach,needle=cure['steps'][-2:]
    assert approach['pin']==4169 and needle['pin']==5584 and 116 in flags
    approach.update(pin=4170,basis='near',storm=True,title='从大桥侧边下行，到空石槽躺下')
    needle.update(when=[[116]],basis='event',hint='进入竞技场就可使用，无需先击败龙王。使用后会根据解除癫火的事件更新进度。')
    data['battleGraces']=grace_order.validate(nodes,graces)
    passages.apply(nodes,read('door-operations')['operations'],flags)
    assert nodes[5618]['id']=='navigation.door.1035540560'
    nodes[5618]['name']='莱多要塞｜打开楼梯间木门'
    for i in (2678,2679,2680,2681,2682,5618):nodes[i]['tags'].extend(['莱多要塞','莱德要塞'])
    edited=set()
    for line in (Path(__file__).parent/'wayfinding.tsv').read_text('utf8').splitlines():
        if not line or line.startswith('#'):continue
        key,flag,body=line.split('\t');i=int(key)
        assert i not in edited and int(flag) in nodes[i]['test'][1:] and nodes[i].get('xyz')
        nodes[i]['body']=body;edited.add(i)
    print('landmark hints',len(edited))
    import gallery
    gallery.apply(data)
    import stands
    stands.apply(data,read('pickup-approaches'),world,pos3d)
    return data
if __name__=="__main__":
    d=gen()
    write("book.json",d)
    print("book", (ROOT/'data/book.json').stat().st_size)
