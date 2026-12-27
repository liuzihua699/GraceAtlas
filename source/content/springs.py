"""Link mounted jump regions with their actual destructible seals."""
import math,collections,hashlib,re

def add(data,point,fields,book,py):
    first=len(book['nodes'])
    names={i:name for name,_,i,_ in book['graces']}
    travel={}
    def label(i,kind):
        row=fields[i-first];pt=row[3];j=row[4]
        pos=book['nodes'][j]['p']
        dx,dz=pt[1]-pos[1],pt[2]-pos[2]
        compass=('北','东北','东','东南','南','西南','西','西北')[round(math.atan2(dx,dz)*4/math.pi)%8]
        where=names[j]+compass+'侧' if math.hypot(dx,dz)>24 else names[j]+'附近'
        text=kind+' · '+where
        row[6]=text
        return text
    def link(code,i,kind,flag,body):
        title=label(i,kind)
        travel[code]=dict(body=body,flag=flag,pair=-1,spell=py(title).split()+['lhql','qiliu','spiritspring','灵泉','上升气流'])
        return travel[code]
    flags=set()
    for r in data['points']:
        assert r['kind']=='spirit_spring' and r['requiresTorrent']
        key=r['id'].split(':')[-1]
        if not re.fullmatch(r'[a-z0-9]{12,32}',key):
            key=hashlib.sha256(r['id'].encode('utf8')).hexdigest()[:16]
        code='spring.'+key
        assert code not in travel
        i=point(code,dict(map=r['map'],localPosition=r['position']),'','',5)
        assert i>=first
        flag=int(r.get('requiredOpenFlag')or 0)
        text='引导到气流底部。骑上托雷特，在气流中按跳跃键升空。先看清落脚平台，图标不保证能安全跳下。'
        s=link(code,i,'灵魂气流',flag,text)
        if not flag:
            assert not r['locked']
            continue
        args=r['unlockEvent']['args']
        assert flag in book['signals'] and flag==args[2] and r['locked'] and flag not in flags
        flags.add(flag)
        rock,=[o for o in r['sealObjects']if o['model']=='AEG463_200' and o['entity']==args[3]]
        stone='seal.'+key
        j=point(stone,rock,'','',6)
        assert j>=first
        t=link(stone,j,'封印石堆',flag,'找到叠在一起的小石堆并击碎，解除对应气流的封印。确认气流恢复后再骑马起跳。')
        t['spell']+=['fysd','封印石碓','封印石圈','解封','碎石堆']
        a,b=fields[i-first],fields[j-first]
        assert a[3][0]==b[3][0]
        d=round(math.dist(a[3][1:],b[3][1:]))
        dy=round(b[2][1]-a[2][1])
        note='石堆和气流平面相距约 '+str(d)+' 米'
        note+=('，石堆比起跳处'+('高'if dy>0 else '低')+'约 '+str(abs(dy))+' 米。留意分层。')if abs(dy)>=3 else '。'
        s.update(pair=j,note=note)
        t.update(pair=i,note=note)
    assert len(flags)==5 and len(travel)==62
    # Ensure repeated compass labels are distinguishable on a controller list.
    counts=collections.Counter(row[6]for row in fields if row[0]in travel)
    for row in fields:
        if row[0] in travel and counts[row[6]]>1:
            name,_,where=row[6].partition(' · ')
            g=book['nodes'][row[4]]
            row[6]=name+' · '+where+' '+str(round(math.dist(row[3][1:],g['p'][1:])))+' 米'
    return travel
