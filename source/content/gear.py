"""Build the local smithing table. Materials come from this installation."""
import json
from pathlib import Path
root=Path(__file__).resolve().parents[2]
src=root/'engine/WitcherGuide/app/data/preparation-catalog.json'
catalog=json.loads(src.read_bytes())
eq=catalog['equipment']
items=json.loads((root/'data/collection.json').read_bytes())['rows']
ids={r['id'] for r in items}
costs=[];stones=[];data={};variants={}
def unique(arr,q):
    if q not in arr:arr.append(q)
    return arr.index(q)
def recipe(e):
    stats=e['requirements'];uses=[];money=[]
    for j,step in enumerate(e['upgrades'],1):
        assert step['level']==j and len(step['materials'])==1
        mat=step['materials'][0]
        assert 'g:'+str(mat['id']) in ids and mat['quantity']>0
        uses.append([mat['id'],mat['quantity']]);money.append(step['runes'])
    assert len(money)in (0,10,25) and all(c>=0 for c in money)
    return [unique(stones,uses),unique(costs,money),[stats[k] for k in ['strength','dexterity','intelligence','faith','arcane']],e['weight']]
for r in items:
    if r['cat'] not in ('weapon','shield'):continue
    k=r['id'];assert k.startswith('w:')and int(k[2:])%10000==0
    e=eq[k[2:]]
    data[k]=recipe(e)
for k,e in eq.items():
    if e['kind']!='weapon':continue
    key='w:'+str(int(k)//10000*10000)
    if key not in data or key=='w:'+k:continue
    assert int(k)%100==0
    v=recipe(e)
    if v!=data[key]:variants[k]=v
assert len(data)==487 and len(stones)==3
def compile_shops():
    # Bell IDs parallel the shop release groups in this game version. Require
    # a second match by material ID, row ID, merchant and name before using it.
    lib={r['id']:r for r in items}
    mat={r['id'] for r in items if r['cat']=='upgrade'}
    stock=catalog['shops']
    events=json.loads((src.parent/'shop-detectors.json').read_bytes())['records']
    sig=json.loads((root/'data/book.json').read_bytes())['signals']
    sources={}
    for e in events:
        flag=int(e['id'])
        if not 11109751<=flag<=11109765 and flag!=10009516:continue
        key='g:'+str(e['equipId'])
        if key not in mat:continue
        label='孪生老妪' if flag!=10009516 else '葛托克'
        bell='g:'+str(flag-11100800) if flag!=10009516 else ''
        s=stock[str(e['rowId'])]
        assert s['type']==3 and s['item']==e['equipId'] and s['price']>0
        assert flag in sig and e['expectedValue']==1
        if bell:
            assert s['quantity']==-1 and 'Twin Maiden Husks' in e['name']
            assert '铃珠' in lib[bell]['name'] and key not in sources
        else:assert s['quantity']==1 and 'Gatekeeper Gostoc' in e['name']
        seller,=[i for t,title,i,*extra in lib[key]['src'] if t=='shop' and label in title and i>=0]
        sources[key]=dict(bell=bell,flag=flag,seller=seller,price=s['price'],qty=s['quantity'])
    assert len(sources)==36 and len({s['bell'] for s in sources.values() if s['bell']})==15
    assert mat-set(sources)=={'g:10168','g:10909','g:10919'}
    return sources
payload=dict(data=data,costs=costs,stones=stones,variants=variants,supply=compile_shops())
file=root/'data/gear.json'
file.write_text(json.dumps(payload,separators=(',',':')),encoding='utf8')
print('gear',len(data),'levels',[len(g)for g in stones],'variants',len(variants),'cost tables',len(costs),'bytes',file.stat().st_size)
