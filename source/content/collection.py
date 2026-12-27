"""Build Chinese item cross-references and supplemental 3D points. No save files needed.
Local metadata: Map for Goblins (Harmonixer), Paramdex via items.json. Coordinates and
item lots: jnnpsubm's WitcherGuide regional atlas. See credits and 使用说明.md.
"""
from pathlib import Path
import collections, sys, re, math, json, unicodedata
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]; DB=ROOT/'data'
LIB=ROOT/'engine/WitcherGuide/app/data'
LOCAL=ROOT.parent/'QuestTracker/QuestTracker'
sys.path.insert(0,str(ROOT/'work/python'))
from pypinyin import lazy_pinyin
def load(f):return json.loads(f.read_bytes())
def lines(name,sep='\t'):
    return [r.split(sep) for r in (HERE/name).read_text(encoding='utf-8-sig').splitlines() if r and not r.startswith(('#','//'))]
def folded(s):return re.sub(r'[^0-9a-z\u4e00-\u9fff]','',unicodedata.normalize('NFKC',s or '').lower())
def py(s):
    a=lazy_pinyin(folded(s.replace('长牙','常牙').replace('长剑','常剑').replace('长矛','常矛').replace('长弓','常弓')))
    return ' '.join([''.join(a),''.join(k[0] for k in a)])
def write(name,data):
    (DB/name).write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'),allow_nan=False),encoding='utf8')
book=load(DB/'book.json');nodes=book['nodes'];first=len(nodes)
meta=load(LOCAL/'items.json');loc=load(LOCAL/'lang/names/zh-Hans.json')['names']
eq=load(LIB/'preparation-catalog.json')['equipment'];raw=load(LIB/'guides/regional-atlas.json')
items=[x for x in meta['items'] if not x['id'].startswith('x:')]
byid={n['id']:i for i,n in enumerate(nodes)}
g={r[1]:r[2] for r in book['graces']}
def ident(i):return g[int(i[1:])] if i.startswith('@')else byid[i]
routes={r['id']:r for r in book['routes']}
fmap=collections.defaultdict(set);geom={}
for i,n in enumerate(nodes):
    if n['test'][0] in ('f','all','any'):
        for f in n['test'][1:]:fmap[f].add(i)
    if n['test'][0]=='geo':geom[n['test'][1]]=i
lotnames={};lotflags=collections.defaultdict(set)
def token(a):
    return {1:'g:',2:'w:',3:'p:',4:'a:',5:'e:'}.get(a['category'],'?')+str(a['itemId'])
for s in load(LIB/'guides/native-item-names.json'):
    for a in s['items']:
        if a['zh']:lotnames[a['en']]=a['zh']
        if s['flag']>0 and a['chance']==1000 and s['lotType']=='map':
            lotflags[token(a)].add(s['flag'])
extra=dict(lines('item-extra.tsv'));alt=dict(lines('item-names.txt','|'))
def label(a):
    k=a['id'];pre,uid=k.split(':')
    return extra.get(k)or loc.get(k)or lotnames.get(a['n'])or eq.get(str({'w':0,'p':0x10000000,'a':0x20000000}.get(pre,1<<34)+int(uid)),{}).get('name')or alt.get(a['n'])
rows={};en={}
def new(k,name,eng,cat):
    assert name and re.search('[一-龥]',name), (k,name,eng)
    if k in rows:return
    row=rows[k]=dict(id=k,name=name,py=py(name),en=eng,cat=cat,src=[])
    en[eng.lower()]=row
for a in items:new(a['id'],label(a),a['n'],a['c'])
def pos(m,xyz):
    x,_,z=xyz
    if m.startswith(('m60_','m61_')):
        h,b,w,t=map(int,m[1:].split('_'));sc=256*(1<<(t&15))
        return [int(h==61)*2,round((b+.5)*sc-128+x,3),round((w+.5)*sc-128+z,3)]
    f=book['frames'].get(m[:9]+'_00')
    if f:return [f[0],round(f[1]+x,3),round(f[2]+z,3)]
def dist(p,q):
    return math.hypot(p[1]-q[1],p[2]-q[2]) if p and q and p[0]==q[0] else math.inf
glayers=collections.defaultdict(list);gblocks=collections.defaultdict(list);gw=collections.defaultdict(list)
for _,fl,i,pt in book['graces']:
    glayers[pt[0]].append((i,pt));gblocks[nodes[i]['block']].append((i,pt))
    if nodes[i]['block'].startswith(('m60_','m61_')):gw[nodes[i]['block'][:3]].append((i,pt))
fields=[];done={}
def point(code,s,key,text='',kind=0):
    # Compact tuple. An opaque ID selects a fixed validated XYZ on the host.
    if code in done:return done[code]
    b=s['map'];v=[round(a,3) for a in s['localPosition']]
    p=pos(b,v)
    if not p or not all(math.isfinite(a) and abs(a)<100000 for a in v):return -1
    outside=b.startswith(('m60_','m61_'))
    choices=gw[b[:3]] if outside else gblocks.get(b)
    if choices and b in {'m12_07_00_00','m12_02_00_00'}:
        # The slopes below the Mistwood well overlap the city and roofs
        # entered from the crater. No route here connects floors vertically.
        choices=[(j,q) for j,q in choices if (nodes[j]['xyz'][1]>-720)==(v[1]>-720)]
        assert choices,code
    # A dungeon under the same painted map pixel is not an outdoor
    # starting point. Rank same-world graces in XYZ, keeping strata local.
    def rank(pair):
        j,q=pair
        dy=abs(nodes[j]['xyz'][1]-v[1])
        return math.hypot(dist(q,p),2*dy)+max(0,dy-3)*1.4 if outside else dist(q,p)
    j=min(choices or glayers[p[0]],key=rank)[0]
    assert not outside or nodes[j]['block'][:3]==b[:3] and nodes[j]['p'][0]==p[0]
    i=first+len(fields)
    fields.append([code,b,v,p,j,key,text,kind])
    done[code]=i
    return i
# kind 0 repeatable field, 1 limited gathering, 2 merchant, 3 pickup
for s in raw['records']:
    if s['kind']!='gathering':continue
    a=s['items'][0];k=token(a)
    assert len(set(token(x) for x in s['items']))==1
    if k not in rows:
        if not a.get('zh'):continue
        new(k,a['zh'],a['en'],'material')
    code=s['geometryKey']
    if code in geom:i=geom[code]
    else:i=point('g.'+code,s,k,'',int(bool(s.get('repickChanges'))))
    if i>=0:rows[k].setdefault('field',[]).append(i)
tradeActor={a['map'][:9]:a for a in raw['actors'] if 'Merchant'in a.get('name','')}
traders={
  'Abandoned Merchant (Siofra River)':('见弃商人 · 希芙拉河',1415),
  'Hermit Merchant (Ainsel River)':('遁世商人 · 安瑟尔河',2210),
  'Hermit Merchant (Leyndell)':('遁世商人 · 王城外围',3042),
  'Hermit Merchant (Mountaintops of the Giants)':('遁世商人 · 巨人山顶',3522),
  'Imprisoned Merchant (Mohgwyn Palace)':('受囚商人 · 蒙格温王朝',3930),
  'Isolated Merchant (Dragonbarrow)':('隐居商人 · 龙墓',1761),
  'Isolated Merchant (Raya Lucaria)':('隐居商人 · 学院桥',1115),
  'Isolated Merchant (Weeping Peninsula)':('隐居商人 · 啜泣半岛',493),
  'Nomadic Merchant (Aeonia Swamp)':('流浪商人 · 艾奥尼亚沼泽','m60_48_38'),
  'Nomadic Merchant (Altus Plateau)':('流浪商人 · 穿林大桥',2467),
  'Nomadic Merchant (Coastal Cave)':('流浪商人 · 海岸洞窟外','m60_41_36'),
  'Nomadic Merchant (East Limgrave)':('流浪商人 · 宁姆格福东','m60_45_36'),
  'Nomadic Merchant (East Weeping Peninsula)':('流浪商人 · 摩恩城城墙',365),
  'Nomadic Merchant (Liurnia of the Lakes)':('流浪商人 · 利耶尼亚湖边','m60_38_41'),
  'Nomadic Merchant (Mt. Gelmir)':('流浪商人 · 格密尔火山','m60_37_54'),
  'Nomadic Merchant (North Limgrave)':('流浪商人 · 圣人桥',249),
  'Nomadic Merchant (North Liurnia)':('流浪商人 · 彼鲁姆教堂',839),
  'Nomadic Merchant (South Caelid)':('流浪商人 · 盖利德南',1500),
}
named={
 'roundtable_hold':('孪生老妪',255),'church_of_vows':('结缘教堂 · 米利耶',g[76224]),
 'church_of_elleh':('艾雷教堂 · 咖列',172),'main_gate_cross':('正门前方 · 穆尔',4363),
 'seluvis_rise':('赛尔维斯魔法师塔 · 赛尔维斯',1361),'murkwater_cave':('蒙流洞窟 · 帕奇',185),
 'stormveil_gate':('史东薇尔城 · 葛托克',600),'pillar_path_cross':('通柱坡 · 休里耶',g[76810]),
 'waypoint_ruins':('驿站街遗迹 · 瑟濂',g[76120]),'warmasters_shack':('习战者的破屋 · 贝纳尔',g[76118]),
 'caria_manor':('卡利亚城寨 · 毕迪',1309),'manus_metyr':('玛努斯·美特大教堂 · 尤弥尔',g[76906]),
 'ranni_rise':('通往城寨的道路 · 伊吉',1109),'gowrys_shack':('格威的破屋 · 格威',1675),
 'boilprawn_shack':('煮虾子的破屋 · 流氓',g[76216])
}
roundtable={'Finger Reader Enia':'解指恩雅','Brother Corhyn':'柯林（后期会搬到亚坛）',"D's twin brother":'D','Sorcerer Rogier':'罗杰尔'}
for merchant,(lbl,anchor) in list(traders.items()):
    if isinstance(anchor,str):
        actor=tradeActor[anchor]
        traders[merchant]=(lbl,point('merchant.'+anchor,actor,'',lbl,2))
    else:
        # Only reuse the physical spot. The other sale counter is not proof of this purchase.
        n=nodes[anchor]
        traders[merchant]=(lbl,point('merchant.'+n['id'],{'map':n['block'],'localPosition':n['xyz']},'',lbl,2))
for landmark,(lbl,anchor)in list(named.items()):
    n=nodes[anchor]
    if n['kind']!='赐福':
        named[landmark]=(lbl,point('merchant.'+n['id'],{'map':n['block'],'localPosition':n['xyz']},'',lbl,2))
drops={r[0]:(r[1],g[int(r[2])] if len(r)>2 else -1)for r in lines('drops.txt','|')}
legend={s[0]:s[1:]for s in lines('legendary.tsv')}
assert len(legend)==30
def add(row,kind,text='',i=-1,other=''):
    a=[kind,text,i]
    if other:a.append(other)
    if a not in row['src']:row['src'].append(a)
def precise(row,i,label=''):
    if i<0:return
    if not any(s[2]==i and s[0]in ('pin','legend') for s in row['src']):
        add(row,'pin',label,i)
def select(k,candidates,pt=None):
    valid=[i for i in candidates if nodes[i]['xyz'] and nodes[i]['test'][0]!='n']
    if not valid:return -1
    def key(i):
        n=nodes[i];distn=dist(n['p'],pt)
        return (distn if pt else 0,folded(rows[k]['name'])not in folded(n['name']+n.get('alias','')),n['kind']=='主线支线',i)
    return min(valid,key=key)
# Map the published reward flags first. A flag can describe a boss or an unlocking action.
for a in items:
    k=a['id'];row=rows[k]
    if k in legend:
        target,hint,*warning=legend[k]
        row.update(trophy=1,hint=hint)
        if warning:row['warning']=warning[0]
        if k=='g:7090':
            add(row,'area','先到法洛斯要塞附近击败桂奥尔',g[76453])
            add(row,'shop','大龙飨教堂 · 3 颗龙心脏',g[76404])
            continue
        add(row,'legend','传说物品',ident(target))
    for src in a['src']:
        typ=src['k'];t=src['t'];q=src.get('quest','')
        if typ=='spot':
            s=meta['spots'][src['s']];flag=s[4]
            if flag<=0:continue
            j=select(k,fmap[flag],s[1:4])
            if j>=0:precise(row,j)
        elif typ=='event':
            if q in routes and q not in row.setdefault('routes',[]):row['routes'].append(q)
            j=select(k,fmap[src.get('f',0)])
            if j>=0:precise(row,j)
        elif typ=='shop':
            if t.startswith('Dragon'):
                if k in ('g:2007000','g:2007010'):add(row,'shop','龙飨大祭坛 · 贝勒的心脏',g[76840])
                elif k=='g:2007020':add(row,'shop','龙飨大祭坛 · 3 颗龙心脏',g[76840])
                else:
                    if not any(s[0]=='shop' for s in row['src']):add(row,'shop','大龙飨教堂 · '+re.search(r'\d+',t)[0]+' 颗龙心脏',g[76404])
                continue
            merchant=t.split(' for ')[0].removeprefix('Sold by ')
            price=re.search(r' for (\d+) runes',t)
            if merchant in traders:seller,i=traders[merchant]
            else:
                seller,i=named[src['lm']]
                for person,translation in roundtable.items():
                    if merchant.startswith(person):seller,i='大赐福 · '+translation,g[71190]
            add(row,'shop',seller+(' · '+price[1]+' 卢恩' if price else ''),i)
        elif typ=='trade':
            name=t.split(' with Finger Reader')[0].removeprefix('Trade the ').lower()
            related=en.get(name)
            add(row,'trade','大赐福 · 恩雅 · '+(related['name'] if related else '对应追忆'),g[71190],related['id']if related else '')
        elif typ=='craft':
            name=re.search(r'needs (.+?)\):',t)
            b=en.get(name[1].lower())if name else None
            add(row,'craft','道具制作'+(' · '+b['name']if b else ''),-1,b['id']if b else '')
        elif typ=='alter':
            name=t.split(' at a Site of Grace')[0].removeprefix('Alter ').removesuffix(' back').lower()
            b=en.get(name)
            add(row,'alter','在赐福处修改服装'+(' · '+b['name'] if b else ''),-1,b['id'] if b else '')
        elif typ=='drop':
            mob=re.sub(r' \([^()]+% chance\)','',t).removeprefix('Dropped by ')
            who,where=drops[mob]
            add(row,'drop',who,where)
    for f in sorted(lotflags[k]):
        if row.get('trophy'):break
        picks=fmap.get(f,[])
        # Ignore shared quest stage flags without a matching reward reference.
        if picks and (f>1000000 or any(folded(row['name'])in folded(nodes[i]['name']+nodes[i].get('alias',''))for i in picks)):
            precise(row,select(k,picks))
# Other published XYZs with an unambiguous item on the map (one particular lot, 100%).
for rec in raw['records']:
    if rec['kind']not in ('treasure','enemy-guaranteed') or not rec.get('localPosition'):continue
    for part in rec['items']:
        k=token(part);row=rows.get(k)
        if not row or part['chance']!=1000 or row.get('trophy'):continue
        if rec.get('flag')and fmap.get(rec['flag']):continue
        if not part.get('zh')or folded(part['zh'])!=folded(row['name']):continue
        # A supplemental drop position does not create a new progression flag.
        if any(s[0]=='pin'for s in row['src']):continue
        j=point('lot.'+str(rec['lot'])+'.'+rec['map']+'.'+rec['part'],rec,k,'此点是人物活动位置，物品可能需要特定分支或人物离场。动手前先核对支线。' if rec['kind']=='enemy-guaranteed'else '检查地面与容器',4 if rec['kind']=='enemy-guaranteed'else 3)
        if rec['kind']=='enemy-guaranteed':
            if j>=0:add(row,'area','相关人物位置',j)
            row['warning']='条件奖励。先确认人物分支与后果，避免误伤角色或提前结束支线。'
        else:precise(row,j,'补充位置')
# High-value anchors and handoffs that are not direct proof of ownership.
for k in ['w:3500000','e:400000']:
    r=rows[k];r['hint']='幽影城后门击败盖乌斯。在大赐福把山猪骑士的追忆换成剑型长矛，重力旋刺装在这把武器上。'
    add(r,'area','先取得山猪骑士的追忆',5095)
    add(r,'trade','大赐福 · 恩雅 · 山猪骑士的追忆',g[71190],'g:2002900')
rows['g:2008023']['hint']='塔之镇贝瑞特使用的城墙钥匙。沿民宅小祭坛往水道上游探索，从屋顶绕到相邻房间。'
add(rows['g:2008023'],'area','塔之镇 · 民宅小祭坛',g[72002])
for k,name,anchors,hint in lines('item-links.tsv'):
    target=rows[k];assert target['name']==name
    target['hint']=hint
    target['src']=[s for s in target['src']if s[0]not in ('pin','drop')]
    for pointname in anchors.split(','):
        if pointname=='-':
            add(target,'manual','在动作列表确认')
        else:
            area=pointname.startswith('~')
            add(target,'area' if area else 'pin','附近位置'if area else '',ident(pointname.lstrip('~')))
# These are rewards for the scripted invasion, not the loose items on the floor.
for k in ['w:18030000','g:1240']:
    add(rows[k],'area','复仇者的破屋 · 击败入侵的爱德格',g[76218])
for k,alts in {'g:2009001':['期待切磋'],'g:2009003':['伴你同行'],'g:9001':['礼貌敬礼'],'g:9017':['点头同意'],'g:9018':['下跪求饶'],'g:9026':['拍手喝彩'],'g:9045':['睿智'],'g:2009000':['米凯拉之环']}.items():
    rows[k]['alias']=[v for a in alts for v in [a,*py(a).split()]]
from item_variants import correct
correct(rows,items,nodes,new,py)
for r in rows.values():
    if 'field' in r:r['field']=list(dict.fromkeys(r['field']))
    if not r.get('trophy'):r['src'].sort(key=lambda s:0 if s[0]=='pin'else 1 if s[0]in ('shop','trade')else 2)
# Source connections are one level only. A recipe can point to a cookbook or vendor.
def reach(r,deep=True):
    return any(s[0]=='manual' or s[2]>=0 or deep and len(s)>3 and reach(rows[s[3]],False) for s in r['src'])or bool(r.get('routes')or r.get('field'))
assert all(r.get('src') or r.get('field') for r in rows.values())
assert all(0<=s[2]<first+len(fields) or s[2]==-1 for r in rows.values()for s in r['src'])
from springs import add as spring_points
travel=spring_points(load(LIB/'guides/traversal-landmarks.json'),point,fields,book,py)
assert len(done)==len(fields)
assert all(re.fullmatch(r'[A-Za-z0-9_.-]{2,125}', 'atlas.'+r[0].replace(':','.'))for r in fields)
assert all(len(rr[0])<120 and rr[1].startswith('m') for rr in fields)
assert all(not r.get('trophy')or reach(r) for r in rows.values())
# Collection pins are separate from boss-room rewards. The optional
# preparation is attached by the stable geometry ID, never by item name.
fieldPassages={}
for ids,j in [
    (range(5718,5740),4671),([10574,10575],3349),([10603,10604],2574),
    ([15949,15950],1158),([15969],828),([15973],709),(range(15940,15943),3126),
    ([9504],3490),([20166,20167],265),([10612,10613],2418),([14715],1520),
    ([14727],1881),([9500,9501],3681),([8972,8973],3754),(range(16026,16030),984),
    ([5741,5742,5744],5627),([14710],3101),([14711],3105),([15946,15947,15948],1170),([11170],1293)]:
    trail=nodes[j].get('passage',[])+[j]
    assert all(nodes[t]['test'][0]=='f'and nodes[t]['test'][1]in book['signals'] for t in trail)
    for i in ids:
        code,block,xyz,p,near,key,text,kind=fields[i-first]
        # The northern shore of the Royal Moongazing Grounds is in the adjacent tile.
        same=block==nodes[j]['block']
        assert same or (i,j,block,nodes[j]['block'])==(11170,1293,'m60_35_51_00','m60_35_50_00')
        assert code.startswith('g.'+block+':') and code not in fieldPassages
        fieldPassages[code]=trail
fieldNotes={}
import highland_meta
highland_meta.adjust(first,fields,fieldNotes,nodes)
# Two root resin nodes on opposite sides of the arena fog, both past the
# lever door. Being near the duplicate chest rooms is not sufficient.
tomb='m30_13_00_00'
gate=next(r for r in load(LIB/'guides/boss-fog-gates.json')['gates'] if r.get('map')==tomb and nodes[3105]['id'] in r.get('goals',[]))
door=next(r for r in load(LIB/'guides/door-links.json')['links'] if r['id']=='door:30131540')
assert door['map']==tomb and str(nodes[3101]['test'][1])==str(door['openFlag'])
assert str(nodes[3105]['test'][1])==str(gate['requiredOpenFlag']) and nodes[3105]['passage']==[3101]
for i in [14710,14711]:
    code,block,xyz,p,near,key,text,kind=fields[i-first]
    assert (block,near,key,kind)==(tomb,3081,'g:20775',0)
    gap=min(math.dist(xyz,pt) for pt in gate['arena']['faceCentroids'])
    if i==14710:
        assert gap>16 and math.dist(xyz,door['position'])+math.dist(xyz,gate['entryFront'])<math.dist(door['position'],gate['entryFront'])+1
        note='拉动副墓地高台机关后，回到入口赐福。穿过敞开的头目门，下楼在雾门前找根脂，不用进入战场。'
    else:
        assert gap<1
        note='这处根脂在守墓斗士的战场内。先开头目门并击败斗士，再在场地边缘找，别从相邻的宝箱房跳下。'
    fieldNotes[code]=dict(area='亚雷萨副墓地',spot='雾门前'if i==14710 else'守墓斗士战场内',text=note)
assert nodes[1293]['test']==['f',1035500800] and nodes[1294]['test']==['f',76232]
assert fields[11170-first][0]=='g.m60_35_51_00:10099812:9002' and fields[11170-first][4]==1294
fieldNotes[fields[11170-first][0]]=dict(area=nodes[1294]['area'],text='先击败禁卫骑士罗蕾塔。由王室赏月地赐福出发，在水池北侧找辉石萤火虫。')
assert nodes[1205]['passage']==[1170] and fields[15948-first][0]=='g.m14_00_00_00:10099651:9017'
for i in (15946,15947):
    code=fields[i-first][0]
    assert code=='g.m14_00_00_00:10099651:'+str(9015+i-15946)
    fields[i-first][4]=1171
    fieldNotes[code]=dict(area=nodes[1171]['area'],spot='讨论室外的庭院',
        text='击败拉达冈的红狼后，从讨论室赐福往北走出雾门，在庭院中沿'+('西南侧靠墙处' if i==15946 else '东侧水池一带')+'找睡莲。别在水车下方绕路。')
for i in range(15951,15962):
    code=fields[i-first][0]
    assert code=='g.m14_00_00_00:10099812:'+str(9000+i-15951)
    assert fields[i-first][4]==1149
    fieldNotes[code]=dict(area=nodes[1149]['area'],spot='水车底层',
        text='从校舍内的教室赐福往回走，等水车下行的一侧有平台靠近再上。坐到最低处，确认脚下的固定岩台再离开。小心掳人少女人偶的抓取。找完辉石萤火虫，沿底层斜坡回到上行侧。')
fields[15948-first][4]=1171
fieldNotes[fields[15948-first][0]]=dict(area=nodes[1171]['area'],text='击败拉达冈的红狼后，从讨论室进入庭院。睡莲标记在滚石机关楼外侧、黄金卢恩【４】附近的高度。留意回廊与屋檐的间隔。')
for i in (12267,12268,12269,12270,12277,12308,12309,12310,12311):
    code,block,xyz,p,near,key,text,kind=fields[i-first]
    assert block=='m60_37_54_00' and near in (2772,2785)
    fields[i-first][4]=2612
    fieldNotes[code]=dict(area=nodes[2612]['area'],spot='梯脚西南侧岩坡',text='格密尔火山 · 目标在流浪商人梯脚的西南侧岩坡。梯脚与坡面没有连续的路线记录。请看「入口与走法」，不要从第９休息站直接往下跳。')
# Use the grace above each proven descent instead of a closer bridge
# or the wrong side of a cliff in the paper map.
for i in [*range(15831,15849),6021,6022,6030,6031,6032,12396,19251]:
    row=fields[i-first]
    code,block,xyz,p,near,key,text,kind=row
    if 15831<=i<=15848:
        assert block=='m60_51_43_00' and near in (250,1802)
        row[4]=250
        where='野兽神殿'
        level='上层圆廊' if i==15831 else '中层石台' if xyz[1]>220 else '下层石台'
        note='从神殿出门沿西北侧树根逐层向下。目标在'+level+'一带。沿墙找落脚点，不要从法姆大桥直接向下跳。'
        if i in (15841,15843):note+='它与附近的主平台有断差，还没有完整步行线。'
    elif i in (12396,19251):
        assert (key,near)==(('g:20680',850)if i==12396 else('g:20691',237))
        where='癫火村外' if i==12396 else '圣人桥'
        note='标记在较低的平台，先看「分层下降」。不要直接从高处追着标点跳，无法确认落点请换另一处。'
    else:
        assert block=='m61_46_46_00' and near==5428
        row[4]=5440;where='劳弗古遗迹'
        note='从古遗迹（大楼梯）赐福出发，分段下到遗迹暗林一带。留意附近的神兽舞狮。'
    fieldNotes[code]=dict(area=nodes[row[4]]['area'],spot=level if where=='野兽神殿' else '暗林下侧' if where=='劳弗古遗迹' else '下层平台',text=where+' · '+note)
# The grave violet above the moving plate must not inherit the water-level
# route. Use the real fixed entrance for the final standing point instead.
floor=next(r for r in load(LIB/'guides/moving-passages.json')['passages'] if r['id']=='impaler.trap-floor')
code,block,xyz,p,near,key,text,kind=fields[20158-first]
assert (code,near,key,kind)==('g.m30_01_00_00:10099654:9001',338,'g:20654',0) and block==floor['map']
spot=floor['entry']
assert spot==floor['triggerFrom'] and spot==floor['descentFrom'] and 15<math.dist(spot,xyz)<17
st=dict(name='尖刺机关前停步',body='只引到门槛石沿。地板会顶向尖刺，不要停在上面等它上升。能从左侧看清壁龛再决定是否采集，想绕开机关可换一处。',block=block,xyz=spot,
    p=[p[0],p[1]-xyz[0]+spot[0],p[2]-xyz[2]+spot[2]],gap=round(math.dist(spot,xyz),2),dy=round(xyz[1]-spot[1],3))
for j,tag in ((20157,'入口楼梯'),(20159,'地板下方积水层')):
    src=fields[j-first]
    assert src[1]==block and src[4]==338 and src[5]==key
    fieldNotes[src[0]]=dict(area=nodes[338]['area'],spot=tag,
        text='穿刺地下墓地 · '+('顺着入口的石阶向下走，留意左侧的小恶魔。' if j==20157 else '等升降地板完全升起，再从石沿查看下方的积水通道。这处紫花在下层，上方壁龛还有另一株。'))
fieldNotes[code]=dict(area='穿刺地下墓地',spot='尖刺机关上层壁龛',text='在升降地板上层左侧的壁龛，和下方积水层的紫花是两处。下去后请先走下层路线，切勿从下面追着标点往上跳。',stand=st,stop='impaler-floor')
for i in (15935,15936):
    code,block,xyz,p,near,key,text,kind=fields[i-first]
    assert (block,key,kind)==('m10_01_00_00','g:20800',1)
    assert code=='g.m10_01_00_00:10099800:'+str(9000+i-15935)
    # No grace on this island. The castle is close only on the paper map.
    assert nodes[1071]['test']==['f',76227]
    fields[i-first][4]=1071
    trap=i==15935
    fieldNotes[code]=dict(area='候王礼拜堂',trap=trap,
        text='在四钟楼使用「候王断崖」传送门回到礼拜堂。'+
          ('这处蜕生蝶靠近会坍塌的崖边。不要追着标点走出平台，回访时直接转身过桥。' if trap else '沿过桥方向找靠近庭院的蜕生蝶，留意身后的崖边。这里与史东薇尔城之间没有步行通路。'))
# The asset coordinates remain searchable, but do not steer a collection tour
# to a different river or through the solid outer wall of the crystal tunnel.
for i in [10345,*range(16079,16087)]:
    code,block,xyz,p,near,key,text,kind=fields[i-first]
    if i==10345:
        assert (code,near,key)==('g.m12_01_00_00:10099710:9000',2179,'g:20710')
        note='这条夜露赫帕草记录的地图与地形无法对齐。保留原标点供核对，采集时建议改选有路线的同种材料。'
    else:
        assert code=='g.m32_02_00_00:10099780:'+str(9075+i-16079) and key=='g:20780'
        note='这组崩解结晶的位置离结晶坑道可走的地面较远。只保留图鉴标记，不建议朝岩壁或高处跳。'
    fieldNotes[code]=dict(area=nodes[near]['area'],markerOnly=True,text=note)
# Supplementary sites where crossing the last gap is not supported by
# local terrain. These hints describe the marker, never promise a path.
def near_note(i,world,token,first_mark,grace,spot,description,n=1,marker=False):
    for z in range(n):
        idx=i+z
        code,block,xyz,pt,near,key,text,kind=fields[idx-first]
        assert code==f'g.{world}:{token}:{first_mark+z}' and kind in (0,1)
        assert near==grace and code not in fieldNotes and nodes[near]['p'][0]==pt[0]
        origin=nodes[near]
        dy=xyz[1]-origin['xyz'][1]
        dx,dz=pt[1]-origin['p'][1],pt[2]-origin['p'][2]
        bearing='北 东北 东 东南 南 西南 西 西北'.split()[round(math.atan2(dx,dz)*4/math.pi)%8]
        where=next(name for name,flag,j,p in book['graces'] if j==near)
        height='高度相近' if abs(dy)<2.5 else ('高' if dy>0 else '低')+'约 '+str(round(abs(dy)))+' 米'
        lead=f'标记在「{where}」{bearing}侧，平面相距约 {round(math.hypot(dx,dz))} 米，{height}。'
        fieldNotes[code]=dict(area=origin['area'],spot=spot,text=lead+description)
        if marker:fieldNotes[code]['markerOnly']=True

near_note(5895,'m61_46_35_00',10463770,9000,4595,'青蓝海岸西南','此处缺少连续地形。沿海岸核对岬角和水面的位置，别从断崖直下。')
near_note(6880,'m61_50_42_00',10463780,9006,5226,'谷底森林西侧','附近有高低两层。先检查上坡通道，谷底看到图标也不要顺着岩壁硬跳。')
near_note(8780,'m12_05_00_00',10099710,9001,3886,'王朝崖上道路东侧','这组草在赐福上方。先查看崖顶一侧，不要往下方血池方向跳。',5)
near_note(9379,'m60_50_55_00',10099800,9000,3770,'雪原东侧高地','这一层比雪原高得多。查看高处的地形边缘，若只想拿到蜕生蝶，可换别处。')
near_note(11111,'m60_35_50_00',10099730,9042,1302,'城寨后方西北','附近缺少可核对的路面。标记低于城寨后方的道路，不要从城墙上跳下。')
near_note(12417,'m60_38_48_00',10099685,9008,804,'群集灵庙以东','两株花的标记靠得很近，附近路面与花有高度差，留意岩坡两侧。',2)
near_note(13249,'m60_39_54_00',10099801,9000,2932,'日荫城内门东侧','附近有锻造石【５】。蝶的标记比锻造石高约 10 米，先核对城墙上层。',2)
near_note(15693,'m60_51_36_00',10099660,9006,1820,'红狮子城西南','附近几处发光物隔着上下层。请先辨认城墙与坡道，不要按图标直跳。')
near_note(15945,'m14_00_00_00',10099651,9014,1149,'水车中下段','标记约在鸟身人偶士兵骨灰下方 21 米、底层锻造石【５】上方 37 米的高度。未确认有出口可以下车，切勿跳向井壁。')
near_note(17632,'m60_37_42_00',10099795,9002,892,'远眺岛东北','这两处石材的标记高于附近另一处神殿石，湖面和遗迹顶部容易重叠。先查看高处。',2)
near_note(19221,'m60_43_39_00',10099651,9001,237,'圣人桥东南','标记低于赐福。先查看桥下河谷一带有没有入口，不要从桥上跳下。')
near_note(19940,'m12_02_00_00',10099825,9000,1929,'诺克隆恩屋顶','与附近卢恩弯弧的标记高度相近，平面相距约 29 米。屋顶之间可能有缺口，先沿当前楼层找路。')
near_note(20825,'m60_42_35_00',10099680,9010,439,'巡礼教堂西侧','标记与最近的地形采样相差超过 100 米，位置需要核对。采集时建议换一处落叶花。',marker=True)
near_note(22214,'m60_44_35_00',10099720,9025,97,'亚基尔湖南方东北侧','这两个果实标记与附近的可走地形相距超过 30 米，位置需要核对。采集时可换同种果实。',2,True)
near_note(21532,'m60_43_35_00',10099651,9000,107,'海边遗迹崖下','看起来离赐福很近，实际有一段垂直落差。先找能下到海岸的缓坡，不要直接跳下。')
print('field preparations',len(fieldPassages))
# A gamepad search can use a second group of initials to match the
# destination area or its departure grace. Only store aliases once per site.
places={i:name for name,flag,i,p in book['graces']}
placeTerms={}
for j in sorted({row[4] for row in fields}):
    n=nodes[j]
    parts=dict.fromkeys(filter(None,[places.get(j),n['area'],*n['name'].split('｜')]))
    placeTerms[j]=' '.join(a+' '+py(a)for a in parts)
write('collection.json',dict(base=first,placeTerms=placeTerms,rows=list(rows.values()),fields=fields,travel=travel,fieldPassages=fieldPassages,fieldNotes=fieldNotes))
print('catalogue',len(rows),'linked',sum(reach(r)for r in rows.values()),'locations',len(fields),collections.Counter(s[-1] for s in fields))
print('unlinked',collections.Counter(r['cat']for r in rows.values() if not reach(r)))
