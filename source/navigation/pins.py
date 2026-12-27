"""Retain the HUD's return marker while selecting the authored passage.
Only the exact pickup on the Siofra platform shares this terminal climb.
"""
from corridors import change
from pathlib import Path
import math,json
STEP='siofra.daggers'
PIN='atlas.entry.siofra-daggers'
POINT=[840.909,-878.048,1228.971]
FRAME='m12_07_00_00'
def validate(app):
    folder=app/'data/guides'
    goals=json.loads((folder/'world-marker-targets.json').read_bytes())['targets']
    goal,=[g for g in goals if g['stepId']==STEP]
    assert goal['map']==FRAME and math.dist(goal['position'],POINT)<.001 and goal['kind']=='item'
    registry=json.loads((folder/'traversal-links.json').read_bytes())['links']
    link,=[e for e in registry if e['id']=='field.auto.'+STEP]
    assert link['goalIds']==[STEP] and link['fieldVerified'] and link['status']=='released'
    assert link['map']==FRAME and math.dist(link['to'],POINT)<1.
    return True

# Keep the external request identity and account state untouched. In particular
# do not write to any saved flags when revisiting a previously collected item.
PREFIX="""def _atlas_goal_at_platform(req):
 if req.get('goalId') in ('atlas.entry.siofra-daggers','visit.return:atlas.entry.siofra-daggers','visit.return:siofra.daggers') and req.get('targetMap')=='m12_07_00_00':
  p=req.get('target')
  if isinstance(p,(tuple,list)) and len(p)==3 and all(type(a) in (float,int) and math.isfinite(a) for a in p) and math.dist(p,(840.909,-878.048,1228.971))<.001:
   return dict(req,goalId='siofra.daggers')
 return req

"""
PREAMBLE=' req=_atlas_goal_at_platform(req)\n'
def patch(raw):
    return change(raw,'def plan(req):\n',PREFIX+'def plan(req):\n'+PREAMBLE)
def original(raw):
    return change(raw,PREFIX+'def plan(req):\n'+PREAMBLE,'def plan(req):\n')
