"""Approved streaming pairs are not transitive. In particular never route
from the royal to the ashen capital through the shared sewer coordinates.
"""
import ast,json
from pathlib import Path
root=Path(__file__).resolve().parents[2]
def key(m):return 'm'+m+'_00_00'
groups=[[key(m) for m in row.split()]for row in (
 '12_02 12_07','10_00 34_10','11_00 35_00 34_14','21_00 21_01 21_02',
 '11_05 35_00','11_05 34_14')]
pairs={(a,b)for row in groups for a in row for b in row if a!=b}
def common(a,b):return a==b or (a,b)in pairs
def check():
    file=root/'engine/WitcherGuide/app/navigation/route_server.py'
    source=ast.parse(file.read_text('utf-8-sig'))
    names={node.targets[0].id:ast.literal_eval(node.value)for node in source.body
           if isinstance(node,ast.Assign) and isinstance(node.targets[0],ast.Name)
           and node.targets[0].id in ('SHARED_FRAMES','CROSS_ONLY_FRAMES')}
    assert [list(q)for q in names['SHARED_FRAMES']+names['CROSS_ONLY_FRAMES']]==groups
    assert not common(key('11_00'),key('11_05'))and len(pairs)==20
    assert groups==json.loads((root/'source/host/shared-frames.json').read_bytes())
    return groups
if __name__=='__main__':
    import sys
    if '--write'in sys.argv:(root/'source/host/shared-frames.json').write_text(json.dumps(groups,indent=1)+'\n',encoding='utf8')
    print('shared groups',len(check()),'directional pairs',len(pairs))
