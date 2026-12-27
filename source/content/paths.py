"""Deterministic offline route examples from sl2-free environmental assumptions."""
from pathlib import Path
import collections,sys,math,json,re
root=Path(__file__).resolve().parents[2];db=root/'data'
base=root/'work/isolated/work/paths'
base.mkdir(parents=True,exist_ok=True)
def load(n):return json.loads((db/(n+'.json')).read_bytes())
book=load('book');N=book['nodes'];G=book['graces']
item=load('collection')
assert item['base']==len(N)
for raw,block,xyz,p,near,k,name,kind in item['fields']:
    N.append(dict(id='atlas.'+raw.replace(':','.'),block=block,xyz=xyz,p=p,extra=True,near=near))
    if raw in item.get('fieldPassages',{}):N[-1]['passage']=item['fieldPassages'][raw]
def globe(n):
    m=n['block'];x,y,z=n['xyz']
    if m.startswith(('m60_','m61_')):
        _,b,w,t=m.split('_');sc=256*(1<<(int(t)&15))
        return m[:3]+'_00_00_00',[(int(b)+.5)*sc-128+x,y,(int(w)+.5)*sc-128+z]
    return m,[x,y,z]
def prepare():
    pts=[globe(n) if n.get('xyz')else (None,None) for n in N]
    anchors=collections.defaultdict(list)
    for name,flag,i,p in G:anchors[pts[i][0]].append(i)
    byflag={s[1]:s[2]for s in G}
    targets=collections.defaultdict(list)
    seed={751:byflag[76217],535:byflag[71005],565:byflag[71005]}
    for i,n in enumerate(N):
        m,v=pts[i]
        if not m:continue
        ref=n.get('grace');recommended=seed.get(i,byflag.get(ref[0])if ref and ref[2]is not None else None)
        def score(j):
            if j==recommended:return -10
            w=pts[j][1]
            return math.dist(v,w)+abs(v[1]-w[1])*.9
        options=[j for j in anchors[m] if i!=j and math.dist(v,pts[j][1])>1.3]
        options=sorted(options,key=score)
        if m[:3] in ('m60','m61'):
            options=[j for j in options if math.dist(v,pts[j][1])<1800]
        if not options:continue
        start=options[0]
        key='base' if not n.get('extra') else 'field'
        region='lands'if m.startswith('m60_')else 'shadow'if m.startswith('m61_')else 'inside'
        targets[key+'-'+region].append([i,start,N[start]['id'],n['id'],options[1:5]])
    def order(t):
        i,j=t[:2];m,v=pts[j]
        return m,round(v[0]/768),round(v[2]/768),j,i
    tasks={}
    for tag,rows in targets.items():
        tasks[tag]=sorted(rows,key=order)
        (base/(tag+'.trials')).write_text('\n'.join(json.dumps(t,separators=(',',':'))for t in tasks[tag])+'\n',encoding='utf8')
    print('candidates',sum(map(len,tasks.values())),{k:len(v)for k,v in tasks.items()})
if __name__=='__main__':prepare()
