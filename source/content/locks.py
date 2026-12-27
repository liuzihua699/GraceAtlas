"""Isolated first-visit examples for grouped, labelled gates."""
from collections import Counter
from paths import N,G,load,globe
from passage_paths import folder,accepted,events
from grace_order import unsuitable
import math,json

def prepare():
    # Origins match the side of each change being demonstrated. Never ask
    # a newly defeated boss's grace to guide the approach to that boss.
    batches=[
        (1171,[*range(1172,1213),1215]),(1215,[2746,2748]),
        (2797,[2884,2885,2886,2887,2890,2891,3446,3582]),
        (2850,[*range(2851,2868),2869,2900,3583,3584]),
        (4461,[4479,4480,4481,4525,4526,4527,4968,4969,4970]),
        (4455,list(range(4484,4500))),(4516,[4521]),(4521,[4523,4524]),
        (4725,[*range(4737,4758),5627])]
    ready=set(map(int,load('paths')['rows']))|{i for i,j,r in accepted()}
    graces={i for _,_,i,_ in G}
    out=[]
    for j,targets in batches:
        assert j in graces
        for i in targets:
            if i in ready:continue
            a,b=N[i],N[j]
            assert a['block']==b['block'] and 1<=len(a['passage'])<=4
            assert j!=i and j not in a['passage']
            if unsuitable(i,j)or math.dist(a['xyz'],b['xyz'])<1.4:continue
            out.append([i,j,b['id'],a['id'],[],events(i)])
    p=folder/'doors-rooms-locks.trials'
    assert not p.exists() and not p.with_suffix('.results').exists()
    assert len(set(row[0]for row in out))==len(out)
    p.write_text(''.join(json.dumps(q,separators=(',',':'))+'\n'for q in out),encoding='utf8')
    print('locks',len(out),Counter(q[1] for q in out))

if __name__=='__main__': prepare()
