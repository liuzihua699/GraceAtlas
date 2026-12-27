"""Build additional time cues from short, locally recognized on-screen labels.
This is an optional research tool. Only derived IDs and offsets go into the guide.
The ordinary build uses the committed part_cues.json and requires no media.
"""
from pathlib import Path
import json,collections,re,unicodedata,sys
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1];work=ROOT/'work/reference/video'
load=lambda p:json.loads(p.read_bytes())
N=load(ROOT/'data/book.json')['nodes'];C=load(ROOT/'data/collection.json')['rows']
M=load(HERE/'video_cues.json')['parts']
def norm(s):
    s=unicodedata.normalize('NFKC',s).lower().replace('煅造','锻造').replace('蔷薇教会','蔷薇教堂')
    s=re.sub(r'(?:×|x) *\d+$|[（(]第\d+个[）)]|肢体动作|^获得|^取得|^击败|^头目｜','',s)
    return re.sub(r'[^0-9a-z一-龥]','',s)
options=collections.defaultdict(set)
def add(label,i):
    if not (0<=i<len(N)and N[i]['xyz']):return
    n=N[i];v=norm(label)
    if n['kind'] in ['赐福','消耗品与材料','敌人掉落','强化石','幽影庇佑','机关通路','圣杯强化']:return
    if not 2<=len(v)<=27:return
    if re.search(r'^([锻煅]造石|失色[锻煅]造石|灵依墓地铃兰|墓地铃兰|黄金卢恩|地图|钥匙|战灰|祷告|宝箱|卢恩|灵药|石剑钥匙|圣杯露滴|黄金种子|护符皮袋|铃珠|龙心脏|古龙岩|弩箭|露滴|头目|卷轴|回忆石|泪滴幼体|卢恩弯弧|骨灰|死根|死亡咒痕碎片|岩石球|暗器|制作笔记|恶兆笑脸|坐下|复原|点亮|咒痕|确认|火焰|披风|匕首|短剑|长剑|战斧|盾牌|弓箭|腐败眷属|信仰|出血|灵马|短弓|法杖|战技|恢复|毒雾|火把|结晶飞刀|松脂|小恶魔|神皮|铁球|工匠的制作笔记|黄金树的化身|黄金卢恩|矛|大剑|重弩|鞭子|长矛)(\d+)?$',v):return
    if re.match(r'^失色锻造石|^锻造石|^英雄卢恩|^稀人卢恩|^灵依墓地铃兰|^墓地铃兰',v):return
    if n['block'].startswith(('m61','m20','m21','m22','m28')):return
    options[v].add(i)
for row in C:
    for k,info,i,*more in row['src']:
        if k in ('legend','pin'):add(row['name'],i)
for i,n in enumerate(N):
    for phrase in n['name'].split('｜')[-1].split('、'):add(phrase,i)
unique={v:next(iter(a))for v,a in options.items()if len(a)==1}
def collect(i):
    data=load(work/f's{i:03}/markers.json');count=data['count']
    assert abs(2*count-M[i][2])<=3,(i,count,M[i][2])
    marks=collections.defaultdict(list)
    for t,kind,s,q in data['labels']:
        if kind in ('b','r','u')and q>=.76 and t>=12:
            label=norm(s)
            if label in unique:marks[kind,label].append((t,q))
    assigned={}
    for (kind,v),ts in sorted(marks.items(),key=lambda r:r[1][0][0]):
        j=unique[v];n=N[j]
        if kind=='b'and n['kind'] not in ('首领','主线支线'):continue
        if kind=='u'and (len(v)<4 or len(ts)<2):continue
        if max(q for t,q in ts)<.88 and len(ts)<2 or len(v)<3 and max(q for t,q in ts)<.94:continue
        if (len(v)<3 and len(ts)<2 or len(ts)<3)and kind=='b':continue
        if j not in assigned:assigned[j]=ts[0][0]
    return count,assigned
def instructions():
    file=HERE/'part_times.tsv'
    res={}
    if not file.exists():return {}
    for line in file.read_text(encoding='utf8').splitlines():
        if line and not line.startswith('#'):
            number,*details=line.split();i=int(number)
            assert i not in res,i
            res[i]=details
    return res
def confirmed(i,manual):
    count,a=collect(i)
    for directive in manual.get(i,[]):
        if directive=='clear':a.clear()
        elif directive.startswith('-'):a.pop(-int(directive),None)
        else:
            k,t=map(int,directive.split('@'))
            assert N[k]['xyz']and 0<=t<M[i][2],(k,t)
            a[k]=t
    return count,a
def preview(ids,manual):
    for i in ids:
        if not(work/f's{i:03}/markers.json').exists():continue
        count,a=confirmed(i,manual)
        print(i, ' '.join(f"{j}{N[j]['name'].split('｜')[-1][:8]}@{t}" for j,t in sorted(a.items(),key=lambda p:p[1])))
def save(manual):
    cues={}
    for i in (0,1,2,*range(79,146)):
        if i not in manual:continue
        count,a=confirmed(i,manual)
        cues[str(i)]=dict(count=count,at={N[j]['id']:max(0,t-8)for j,t in a.items()})
    print('verified episodes',len(cues),'frame total',sum(q['count'] for q in cues.values()),'time points',sum(len(q['at'])for q in cues.values()))
    (HERE/'part_cues.json').write_text(json.dumps(cues,ensure_ascii=False,separators=(',',':')),encoding='utf8')
if __name__=='__main__':
    manual=instructions()
    if 'save'in sys.argv:save(manual)
    else:preview([int(v) for v in sys.argv[1:]] or [0,1,2,*range(79,146)],manual)
