"""Compile original Chinese route cards, using local map coordinates and names only.
No game executable, player files, network or QuestTracker runtime are used."""
import json,sys,re,math,collections,functools,itertools
from pathlib import Path
HERE=Path(__file__).resolve().parent
BASE=HERE.parent.parent
SRC=BASE.parent/"QuestTracker"/"QuestTracker"
sys.path.insert(0,str(BASE/"work"/"python"))
from pypinyin import lazy_pinyin
@functools.lru_cache(None)
def py(s):
    return ''.join(lazy_pinyin(s)).lower().replace(' ','')
def read(p):
    return json.loads((SRC/p).read_text(encoding="utf-8-sig"))
def write(name,data):
    dest=BASE/"data"/name
    dest.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),encoding="utf8")
def lines(file):
    for l in (HERE/file).read_text(encoding='utf8').splitlines():
        if not l.strip() or l.startswith('//') or l.startswith('# '): continue
        yield [x.strip() for x in l.strip().split('|')]
world=read('quests.json')
db=read('items.json')
names=read('names.json')['names']
zh=read('lang/names/zh-Hans.json')['names']
spots=db["spots"]
def name(s):
    n=names.get(s,[])
    if type(n)==str:n=[n]
    return next((zh[x] for x in n if zh.get(x)),None)
graceName={int(k):v for k,v in lines("graces.txt")}
graces={}
byNum={}
# Some Royal Capital entries carry the world-state selector (118) instead of
# their own activation IDs. Use the individual bonfire flags on this map.
royal=dict(zip(["Elden Throne","Erdtree Sanctuary","East Capital Rampart","Lower Capital Church",
    "Avenue Balcony","West Capital Rampart","Queen's Bedchamber","Fortified Manor, First Floor","Divine Bridge"],
    [71100,71101,71102,71103,71104,71105,71107,71108,71109]))
for it in db['items']:
    if it['c']!='grace':continue
    for o in it['src']:
        if 's' not in o:continue
        i=o['s'];p=spots[i];fl=p[4]
        if it['id'].count(':')==2 and fl>0:byNum[fl]=i
        else:
            fl=royal.get(it['n'],0)
            if fl:byNum[fl]=i
        title=graceName.get(fl) or name(it['n']) or it['n']
        graces[i]=[title,*p[1:4],fl]
land={x['id']:[x['name'],x['layer'],*x['world']] for x in world['landmarks'] if 'world' in x}
def place(k):
    if k in land:return land[k]
    if k.startswith('g') and k[1:].isdigit():return graces[byNum[int(k[1:])]][:4]
    if k.startswith('#'):
        i=int(k[1:]);p=spots[i]
        if i in graces:return graces[i][:4]
        return [near(*p[1:4]),*p[1:4]]
    v=k.split()
    assert len(v)==3,k
    return ['',int(v[0]),float(v[1]),float(v[2])]
def near(l,x,y):
    return min((g for g in graces.values() if g[1]==l), key=lambda g: (g[2]-x)**2+(g[3]-y)**2)[0]
placed=set()
for fields in lines("places.txt"):
    k,title,*rest=fields
    assert k not in placed,k
    placed.add(k)
    loc=place(rest[0] if rest else k)
    land[k]=[title,*loc[1:]]
meetings=set()
for k,title,coord,src in lines("meetings.txt"):
    assert k not in meetings,k
    meetings.add(k)
    assert re.fullmatch('n[0-9]+',src)
    land[k]=[title,*place(coord)[1:]]
def flags(expr):
    if not expr or expr=='-':return []
    counted=re.fullmatch(r'(\d+)of\(([\d,]+)\)',expr)
    if counted:
        n=int(counted[1]);options=list(map(int,counted[2].split(',')))
        assert len(set(options))==len(options) and 0<n<=len(options)<=10 and min(options)>0
        return list(itertools.combinations(options,n))
    tests=[[int(k.replace('!','-')) for k in branch.split('+')] for branch in expr.split(',')]
    assert all(0<abs(k)<2**31 for row in tests for k in row),expr
    return tests
def checkspot(p):
    assert len(p)==4 and p[0] and p[1] in [-1,0,1,2] and (p[1]==-1 or all(math.isfinite(v) and 0<v<30000 for v in p[2:])),p
    return p
def routedata():
    chapters=[]
    for f in sorted(HERE.glob('*.routes')):
        ch=None
        for row in lines(f):
            head=row[0]
            if head.startswith('@'):
                _,title,group,aliases,finish=row
                ch=dict(id=head[1:],name=title,group=group,keys=' '.join([head[1:],title,py(title),aliases]+[py(k) for k in aliases.split()]),finish=finish,steps=[],rules=[])
                chapters.append(ch)
            elif head.startswith(('?','!')):
                # active from step 1..n, inclusive; ! redirects a lost branch, ? gives softer advice
                test,start,end,short,body,*nextstep=row
                assert len(nextstep)<=1 and (not nextstep or head.startswith('?')),row
                ch['rules'].append(dict(stop=head.startswith('!'),when=flags(test[1:]),start=int(start)-1,end=int(end),short=short,body=body,offer=int(nextstep[0])-1 if nextstep else -1))
            else:
                point,short,body,extra,trigger,*opts=row
                auto=trigger.startswith('~')
                spotOnly=trigger.startswith('=')
                if spotOnly or auto:trigger=trigger[1:]
                p=checkspot(place(point))
                if auto:
                    assert point.startswith('#'),row
                    trigger=str(spots[int(point[1:])][4])
                    spotOnly=True
                assert 1<=len(short)<=24 and 4<=len(body)<=116 and len(extra)<=98,(len(short),len(body),len(extra),row)
                assert len(opts)<2,row
                ch['steps'].append(dict(where=p,title=short,body=body,hint=extra,when=flags(trigger),local=spotOnly,caution=opts[0] if opts else ''))
    lookup={ch['id']:ch for ch in chapters}
    assert len(lookup)==len(chapters)
    for route,nexts in lines('links.txt'):
        links=nexts.split(',')
        assert route in lookup and 'links' not in lookup[route] and all(x in lookup and x!=route for x in links)
        lookup[route]['links']=links
    for c in chapters:
        assert 2<=len(c['steps'])<=120,c["id"]
        for r in c["rules"]:
            assert 0<=r['start']<r['end']<=len(c['steps']),(c["id"],r)
            assert r["offer"]==-1 or r["end"]<=r["offer"]<len(c["steps"]),(c["id"],r)
    alerts=[]
    for row in lines('alerts.txt'):
        key,point,rangeM,expr,character,step,short,body=row
        assert character in lookup and 0<int(step)<=len(lookup[character]["steps"]),row
        assert 0<float(rangeM)<2500 and flags(expr) and len(short)<=24 and len(body)<=120,row
        points=[checkspot(place(k)) for k in point.split(',')]
        alerts.append(dict(id=key,where=points[0],paths=points[1:],radius=float(rangeM),when=flags(expr),route=character,until=int(step),short=short,body=body))
    assert len({a["id"] for a in alerts})==len(alerts)
    return chapters,alerts
cats=dict(weapon="武器",shield="盾牌",armor="防具",talisman="护符",ash="战灰",sorcery="魔法",incantation="祷告",spirit="骨灰",key="关键道具",seed="圣杯强化",blessing="幽影庇佑",crystaltear="结晶露滴",cookbook="制作笔记",bell="铃珠",whetblade="砥石刀",greatrune="大卢恩",map="地图碎片",painting="绘画",gesture="动作",upgrade="强化石",boss="首领")
special={'g:2010000':'幽影树碎片','g:2010100':'灵灰','g:2008010':'幽影之地的地图'}
local_names=dict(lines("item-names.txt"))
def catalog():
    allspots={}
    for it in db['items']:
        cat=it['c']
        if cat not in cats: continue
        nm=special.get(it['id']) or zh.get(it['id']) or name(it['n']) or local_names.get(it['n'])
        if not nm:
            if cat in ('map','boss','talisman','weapon','ash','sorcery','incantation','spirit','armor','bell','whetblade','cookbook','key','blessing'):
                nm=it['n']
            else:continue
        if ' (unused)' in nm.lower() or '[error]' in nm.lower():continue
        for s in it['src']:
            if 's' not in s or s.get('approx'):continue
            i=s['s'];p=spots[i];flag=s.get('f') or p[4]
            if not flag or flag<=0 or not 0<=p[1]<=2:continue
            if not (3000<p[2]<25000 and 3000<p[3]<25000):continue
            if cat=='boss' and it['id'].count(':')!=2:continue
            key=(it["id"],flag)
            if key in allspots:continue
            nearest=near(*p[1:4])
            typ=cats[cat]
            # Preserve map/world coordinates; distances are horizontal only.
            important=cat in ('seed','map','blessing','whetblade') or it['n'] in ('Deathroot','Memory Stone','Talisman Pouch','Ancient Dragon Smithing Stone','Somber Ancient Dragon Smithing Stone','Seedbed Curse')
            kind='boss' if cat=='boss' else ('enemy' if 'dropped' in s['t'].lower() else 'pickup')
            alias=it['n'].casefold()
            search=py(nm)+' '+alias+' '+re.sub('[^a-z0-9]','',alias)
            allspots[key]=[nm,typ,*p[1:4],flag,nearest,search,int(important),kind,it['id']]
    return list(allspots.values())
if __name__=='__main__':
    if '--missing' in sys.argv:
        print(' / '.join(str(fl)+' '+g[0] for fl,i in byNum.items() if (g:=graces[i])[0].isascii()));exit()
    chapters,alerts=routedata()
    rows=catalog()
    write('guide.json',dict(version=1,routes=chapters,alerts=alerts))
    write('atlas.json',dict(version=1,maps=world['maps'],graces=list(graces.values()),loot=rows))
    steps=[s for c in chapters for s in c['steps']]
    print('Routes',len(chapters),'steps',len(steps),'with event conditions',sum(bool(s['when']) for s in steps),'alerts',len(alerts),'rules',sum(len(c['rules']) for c in chapters))
    print('Graces',len(graces),'loot',len(rows),'priority',sum(row[8] for row in rows),'categories',collections.Counter(x[1] for x in rows))
