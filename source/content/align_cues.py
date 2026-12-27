"""Derive time offsets for the indexed public timestamp references from local screen OCR.
Inputs are optional research intermediates. Rebuilding the app needs only video_cues.json.
No original audio, image, transcript or copied video is included in this result.
"""
from pathlib import Path
import collections,json,unicodedata,re
HERE=Path(__file__).resolve().parent;root=HERE.parents[1];data=root/'data'
raw=root/'work/reference/video'
load=lambda p:json.loads(p.read_bytes())
if not (raw/'list.json').exists():raise SystemExit("OCR intermediates not present. Use the committed video_cues.json and run video_index.py.")
M=load(raw/'list.json')
N=load(data/'book.json')['nodes'];V=load(data/'videos.json')['rows']
C=load(data/'collection.json')['rows']
def norm(s):
    k=re.sub(r'[^0-9a-z一-龥]','',unicodedata.normalize('NFKC',s).lower())
    return k.replace('肢体动作','').replace('姿势','').replace('动作','').replace('骨灰','').replace('战灰','').replace('魔法','').replace('祷告','').replace('墓地铃兰','墓地铃兰').replace('煅造石','锻造石')
loot=collections.defaultdict(list)
for r in C:
    for t,info,i,*more in r['src']:
        if t in ('pin','legend') and 0<=i<len(N):loot[i].append(r['name'])
def terms(i):
    n=N[i];v=n['name'].split('｜')[-1]
    v=re.sub(r'（[^（）]*）|×\d+','',v)
    v=re.sub(r'^(激活|击败|触碰|获得|顺路|购买|拾取|开启|收集)|赐福$','',v)
    tags=loot[i]+v.split('、')
    if n['kind']=='赐福':tags.append(n['name'].split('｜')[-1])
    for phrase in tags:
        t=norm(phrase)
        if 2<=len(t)<=20 and not re.search('赐福$|小恶魔|大卢恩|辉石魔砾$|^(蜗牛|弩箭|机关|火盆|解除|头目|拉杆|战车|收集|钥匙|首领|对话|交谈|石门|隐藏门|墓地铃兰|锻造石|卢恩|灵药|法师|士兵|商人|地图|赐福|强化|捷径|退路|宝箱|火把|石剑钥匙)$',t):yield t
def matches(video,rec):
    result={};alternatives=collections.defaultdict(set)
    for i in video['pins']:
        for t in terms(i):alternatives[t].add(i)
    unique={k:next(iter(a)) for k,a in alternatives.items()if len(a)==1}
    candidates=collections.defaultdict(list)
    for sec,txt in rec:
        if not re.search('获得|到手|得到|拿到|取得|激活|打开|拾取|掉落|入手|捡到|拿走|拾得|点亮|战胜|亮光点|搜刮|击败|击杀',txt):continue
        found=[k for k in unique if k in txt]
        for k in found:
            if any(other!=k and k in other for other in found):continue
            i=unique[k];left=txt.split(k)[0];right=txt.split(k,1)[1]
            n=N[i]
            isBoss=n['kind']=='首领';isGrace=n['kind']=='赐福'
            words='获得|到手|得到|拿到|取得|拾取|掉落|入手|捡到|拿走|拾得'
            if isBoss:words+='|战胜|击败|击杀'
            if isGrace:words+='|激活|点亮'
            direct=re.search('(?:'+words+').{0,10}$',left)
            if not direct and len(k)<=2:continue
            if not direct and not re.search('获得|拾取|得到|取得|捡到|亮光点|入手|拿到|掉落',txt):continue
            if isGrace and not direct or not direct and not left:continue
            quality=10*bool(direct)+4*bool(re.search('(?:'+words+')$',left))+min(len(k),7)+3*bool(re.search('亮光点|尸体|宝箱|死亡|房间|打开|平台|角落|尽头',txt))
            if re.search('^\\d+[^0-9]|本期|本集|包含|流程|开始前|可以选择|后续|预览|首先介绍|接下来给大家',txt):quality-=9
            if len(found)>=3:quality-=7
            if right.startswith(('的方法','的位置','后再','后记')):quality-=3
            if quality>=8:candidates[i].append((quality,sec))
    for i,allmatches in candidates.items():
        q,sec=max(allmatches,key=lambda z:(z[0]+min(2,sum(1 for _,s in allmatches if abs(s-z[1])<6)), -z[1]))
        result[N[i]['id']]=max(0,sec-8)
    return result
meta=[];cues={}
for i,(bv,cid,part,duration,title,section) in enumerate(M):
    meta.append([bv,part,duration,section if 3<=i<79 else ''])
    if not 3<=i<79:continue
    rows=load(raw/f's{i:03}/read.json')
    assert abs(2*len(rows)-duration)<=3
    rec=[(int(k),norm(''.join(t for t,confidence in src if confidence>=.71)))for k,src in rows.items()if int(k)>max(21,min(85,duration*.10))]
    result=matches(V[i],rec)
    if i==3:
        for j,sec in [(592,341),(516,833),(527,965),(542,1191),(544,1317),(533,1407),(535,1453),(591,1519),(565,1781)]:
            assert j in V[i]['pins'];result[N[j]['id']]=sec
    manual={5:[(4,69),(5,141),(7,187)],7:[(213,65),(217,103)],11:[(120,73),(123,121)],
            36:[(3081,89),(3085,199)],70:[(3637,89)]}
    for idx,offset in manual.get(i,[]):
        assert idx in V[i]['pins'];result[N[idx]['id']]=offset
    cues[str(i)]=dict(count=len(rows),at=result)
    if not result:print('no cue',i,V[i]['name'])
out={'parts':meta,'screen':cues}
print('saved cue count',sum(len(g['at'])for g in cues.values()),'episodes',len(cues))
(HERE/'video_cues.json').write_text(json.dumps(out,ensure_ascii=False,separators=(',',':')),encoding='utf8')
