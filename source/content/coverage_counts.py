"""Disjoint offline reference coverage. Count pins, never infer a game event."""
from paths import N,load
def coverage():
    access=load('entrances')
    pins={i for i,n in enumerate(N)if n.get('xyz')}
    base=set(map(int,load('paths')['rows']))
    approach=load('approaches')
    def numeric(name):return {int(i)for i in load(name)if i.isdigit()}
    spots=load('landmarks')
    short={int(i)for i,v in spots.items()if len(v)>11 and v[11]}
    exact=numeric('maneuvers')|numeric('passage-paths')|numeric('stances')|(set(map(int,spots))-short)
    for v in load('landings').values():
        for i,r in v.items():
            (short if len(r)>3 and r[3] else exact).add(int(i))
    from paths import item
    stops={i for i,v in enumerate(item['fields'],item['base'])if item['fieldNotes'].get(v[0],{}).get('stop')}
    stops.update(i for k in access['rows']if k.get('manualGap')for i in k['only'])
    exact-=stops
    # Prompts can end at the correct entrance, battle fog, or a waypoint
    # instead of the actual collectible. These are counted separately.
    rooms={int(i) for r in access['rooms'] for i in r['goals']}
    partial={i for k in access['rows'] if k.get('battle') and k['id']in approach for i in k.get('only',[])}
    partial.update(v[0] for v in load('thresholds').values())
    partial.update(rooms)
    partial.update(k['atGoal'] for k in access['rows']if k.get('atGoal')!=None and k['id'] in approach)
    near=short|stops|numeric('vicinity')|{i for i,n in enumerate(N)if n.get('departure')}
    near.update(i for k in access['rows'] if any(k.get(t)for t in ('exit','ledge','rim','temporary','island','fieldGate'))or k.get('waypoint') is not None for i in k.get('only',[]))
    tally={}
    for key,values in [('direct',base),('alternate',exact),('transition',partial),('approach',near),('untraced',pins)]:
        tally[key]=pins&values
        pins-=values
    assert not pins
    return tally
