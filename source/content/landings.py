"""Preview the two sides of a same-scene warp. Never draw a line across empty space."""
import sys,json,math,collections,gc
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from paths import N,globe,db,base,load
from pack_examples import compress
from approach_paths import entries,first,access
def inside(box,v):
    return all(u<=p<=w for u,p,w in zip(box['min'],v,box['max']))
def allowed(k):
    m=k['dest']
    ids=set(k['only'])
    if k.get('extraZone'):
        ids.update(i for i,n in enumerate(N[:first])if n.get('extra')and n['block']==m and inside(k['landingBox'],n['xyz']))
    return ids
def main():
    import footprints as fp
    from grace_network import tilesclose
    data={}
    for n,k in enumerate(entries):
        if not k.get('handoff')or k.get('temporary') or k.get('ledge') or k.get('rim'):continue
        world=k['dest']
        field=k.get('fieldGate')
        if field:
            assert world in fp.outdoor
            # The battle starts across open water. Give a hand-off, not a
            # walk across the sea or a route that assumes a boss has died.
            if k.get('arena'):continue
        else:assert world==k['map']and world not in fp.outdoor
        if k.get('breakSeal'):continue
        p=k['arrival'];targets=allowed(k)
        if k.get('climb') and k.get('onward'):
            nxt=next(t for t in entries if t['id']==k['onward'])
            targets-=set(nxt['only'])
            if not targets:continue
        marker=len(N);N.append(dict(id='landing.'+k['id'],block=world,xyz=p))
        fp.areas[marker]=(world,p)
        out={}
        def walks():
            if field:
                near={i for i in targets if math.dist(p,globe(N[i])[1])<375 and i not in (1827,1828,1829)}
                if not near:return
                for tiles,starts,ids in tilesclose(fp,world,{marker},near):
                    yield from fp.walks(world,tiles,ids,origins=starts)
            else:yield from fp.walks(world,{world},targets,origins={marker})
        for r in walks():
            i=r['i'];path=r['route'];v=path['points']
            assert i in targets and r['j']==marker and not path['actions'] and path['map']==world
            m,q=globe(N[i]);assert m==world and math.dist(v[0],p)<=1.911 and math.dist(v[-1],q)<=1.911
            assert all(abs(a[1]-b[1])<=.556 and math.dist(a,b)<6.01 for a,b in zip(v,v[1:]))
            if k['id']=='warp-pillar' and any(not inside(k['landingBox'],x)for x in v):continue
            code,_,__,___=compress(v,[],.11)
            out[i]=[N[i]['id'],code]
        data[k['id']]=out
        print(k['id'],len(out),'of',len(targets),sorted(i for i in out if i<5630)[:10],flush=True)
        del fp.areas[marker];N.pop()
        gc.collect()
    (db/'landings.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),encoding='utf8')
def pack_springs():
    # Reuse the checked local survey. It contains no estimated segment in
    # the air, teleport, inter-map seam, reverse or unreported height jump.
    from spring_routes import hits,checked_stages
    native=checked_stages()
    data=load('landings')
    previous={key for key in data if key.startswith('spring-')}
    for key in previous:del data[key]
    count=0
    for k in entries:
        if not k.get('climb') or k.get('breakSeal'):continue
        targets=allowed(k)
        if k.get('onward'):
            nxt=next(t for t in entries if t['id']==k['onward'])
            targets-=set(nxt['only'])
        if not targets:continue
        out={}
        for i,r in hits(k['springKey']).items():
            if i not in targets:continue
            assert math.dist(r['points'][0],k['arrival'])<1.912
            code,_,__,___=compress(r['points'],[],.11)
            out[i]=[N[i]['id'],code]
        for i in sorted(targets & native.keys()):
            r=native[i];pts=r['points']
            if math.dist(r['origin'],k['arrival'])>.01 or i in out:continue
            assert math.dist(pts[0],k['arrival'])<.761
            assert math.dist(pts[-1],globe(N[i])[1])<=1.91
            code,acts,_,_=compress(pts,r['actions'],.095)
            item=[N[i]['id'],code,acts]
            dy=pts[-1][1]-N[i]['xyz'][1]
            if abs(dy)>1.55:
                assert i==4883 and 1.70<dy<1.78
                item.append(round(dy,2))
            out[i]=item
        data[k['id']]=out;count+=len(out)
    (db/'landings.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),encoding='utf8')
    print('grounded traces after a spiritspring',count)
if __name__=='__main__':
    if sys.argv[1:]==['pack-springs']:pack_springs()
    else:main()
