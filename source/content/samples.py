"""Build reproducible walk-throughs from route samples obtained by protocol.py."""
from pathlib import Path
import json,math,re
root=Path(__file__).resolve().parents[2]
src=root/'work/isolated/engine/WitcherGuide/app'
bridge=(root/'source/host/BridgeTest.cs').read_text(encoding='utf8')
pairs=re.findall(r'\("([\w.-]+)","([\w.-]+)"\),?',bridge.split('var cases=')[1].split('int ok=')[0])
rows=[]
for start,end in pairs:
 data=json.loads((src/f'test-{end}.json').read_bytes())
 assert data['schema']==45 and data['enabled']
 r=data['offlineRoute'];p=r['points']
 assert r['goalId'].removeprefix('visit.return:')==end
 if end.startswith('atlas.entry.'):continue # a temporary approach, not a full destination
 def along(q):return min(range(len(p)),key=lambda j:math.dist(q,p[j]))
 a=[]
 for step in r.get('actions')or[]:
  i,j=along(step['from']),along(step['to'])
  if i>j:i,j=j,i
  a.append([i,j,step['kind']])
 rows.append({'start':start,'to':end,'map':r['map'],'points':[[round(x,2)for x in row]for row in p],'actions':a})
assert len(rows)==18
(root/'data/samples.json').write_text(json.dumps(dict(rows=rows),separators=(',',':')),encoding='utf-8')
from pack_examples import defaults
defaults()
print('previews',len(rows),'points',sum(len(q['points']) for q in rows))
