"""Distinct inventory IDs, grouped rewards and recipe quantities.

The local annotated checklist sometimes groups items that share a translated
name or a chest. Keep navigation, inventory and quest progression separate.
"""
from __future__ import annotations
from collections import defaultdict
import re

def correct(rows,items,nodes,new,py):
    def point(i):
        assert nodes[i].get('xyz')
        return ['pin','',i]
    def separate(key,keep,tag,hint,choices):
        r=rows[key];base=r['name']
        forms=[(key,tag,hint,keep),*choices]
        for k,desc,note,points in forms:
            name=base+'（'+desc+'）'
            if k!=key:
                assert k not in rows
                new(k,name,r['en'],r['cat'])
            a=rows[k];a.update(name=name,py=py(name),hint=note,alias=[base],src=[point(i)for i in points])
            if 'routes' in r:a['routes']=list(r['routes'])
    recipe=[s for s in rows['g:6600']['src']if s[0]=='craft']
    assert len(recipe)==1 and recipe[0][-1]=='g:2009339'
    separate('g:6600',[2610],'祷告','本体祷告。到格密尔火山飘尸臭的破屋搜寻，不需要制作笔记。',[
        ('g:2003170','消耗品','幽影之地的道具版本。和祷告、战灰分别记录，可拾取或制作。',[4811,4893,4898])])
    rows['g:2003170']['cat']='consumable'
    rows['g:2003170']['src']+=recipe
    separate('g:8109',[979],'进入学院','辉石龙身后的尸体上有进入学院用的钥匙。给托普斯的是另一把。',[
        ('g:8174','交给托普斯','从学院屋顶进入杜鹃教堂上层，落到吊灯上。回伊利斯教堂交给托普斯。',[1199])])
    separate('g:8127',[2801],'第一封','火山官邸客房中的委托。行动前留意尚未完成的支线。',[
        ('g:8132','第二封','回官邸交付第一份委托后，再去客房桌上查看。',[2885])])
    separate('g:8196',[5561],'圣树取回','沿米莉森支线走到圣树。协助她后再回来取针，保留后续交换的机会。',[
        ('g:8975','折断','在艾奥尼亚沼泽击败欧尼尔，拿着针去找格威。',[1659]),
        ('g:8976','修好','交给格威修理后，刷新区域再与他交谈。带着修好的针去腐败病教堂。',[1701])])
    merchants=[s for s in rows['g:8185']['src']if s[0]=='shop']
    separate('g:8185',[s[2]for s in rows['g:8185']['src']if s[0]=='pin' and not 5377<=s[2]<=5386],
        '交界地','在满月女王处重新分配能力值。幽影之地拾取的版本单独统计。',[
        ('g:2008033','幽影之地','入夜后寻找发光的墓碑圈。本页九处与交界地取得的版本分开记录。',list(range(5377,5385))+[5386])])
    rows['g:8185']['src']+=merchants
    # Preserve vendor, NPC and craft alternatives, replacing neighbouring
    # proxy flags from the same spot with the actual item-specific flags.
    def pins(k,targets):
        row=rows[k];assert all(isinstance(i,int)for i in targets)
        row['src']=[point(v)for v in targets]+[s for s in row['src']if s[0]!='pin']
    for k,targets in {
        'g:103':[9],'g:110':[308],'e:50200':[25],'g:11001':[55],
        'g:11002':[48,3075],'g:11004':[1027,3531],'g:11016':[1028,3831],
        'g:11019':[3076],'g:2001420':[4534],'g:2009336':[5407],
        'g:2009341':[5295],'g:2011000':[4432],'g:2011010':[4804],
        'g:2001201':[4968,4970],'p:990100':[]
    }.items():pins(k,targets)
    for i in [100000,100100,100200,100300]:pins('p:'+str(i),[1586])
    for i in [5000000,5000200,5000300,5002100]:pins('p:'+str(i),[4388])
    # The two scorpion stew states, quest cloth variants and duplicate
    # copies of the same mixing tear keep their own pickup flags.
    for k,aka in {250:251,8154:8155,11002:11003,11004:11005,11016:11017,2001200:2001202,2001201:2001203}.items():
        key='g:'+str(aka);assert key not in rows
        rows['g:'+str(k)]['equivalent']=[key]
    # English is only used for a checked one-to-one material join. Leave
    # source text out of the output. Recipes are per operation, not per arrow.
    index=defaultdict(list)
    for k,r in rows.items():index[r['en'].strip().casefold()].append(k)
    seen=set()
    for a in items:
        for s in a['src']:
            if s['k']!='craft':continue
            k='g:2003170' if a['id']=='g:6600'else a['id']
            assert k not in seen
            seen.add(k)
            result=rows[k];assert result['cat']in ('consumable','ammo','multiplayer')
            cost=[]
            for part in s['t'].split(': ',1)[1].split(', '):
                qty,name=re.fullmatch(r'(?:(\d+) )?(.+)',part).groups()
                [mat]=index[name.strip().casefold()]
                count=int(qty or '1')
                assert 0<count<100 and mat!=k
                cost.append([mat,count])
            assert cost and len(cost)==len(dict(cost))
            result['recipe']=cost
            words=a.get('x','').lower()
            for term,vessel in (('hefty cracked pot',2009500),('cracked pot',9500),('ritual pot',9501),('perfume bottle',9510)):
                if term in words:
                    result['vessel']='g:'+str(vessel)
                    assert result['vessel']in rows
                    break
    assert len(seen)==187
    assert sum('vessel'in r for r in rows.values())==56
