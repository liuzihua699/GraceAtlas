"""Local walk previews from named places. No grace, unlock or live path implied."""
from collections import defaultdict, Counter
from pathlib import Path
import gc, json, math, sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
from paths import N, G, db, load, root, globe, item
from pack_examples import compress
from grace_order import unsuitable

def generate():
    import footprints as fp
    size = item['base']
    rows = load('paths')['rows']
    entry = json.loads((root/'engine/WitcherGuide/app/data/guides/dungeon-entrances.json').read_bytes())
    portals = {r['id']:r for r in load('entrances')['rows']}
    omit = set(map(int, rows)) | {int(x) for t in ('passage-paths', 'maneuvers') for x in load(t) if x.isdigit()}
    omit.update(int(i) for v in load('landings').values() for i in v)
    omit.update(v[0] for v in load('thresholds').values())
    omit.update(i for k in portals.values() if k.get('battle') for i in k.get('only',[]))
    requests = defaultdict(dict)
    def add(i, j, caption, note, site=None, door=None):
        assert i != j and fp.areas[i][0] == fp.areas[j][0] and caption and note
        if door:
            assert door in portals
            port=portals[door]
            assert N[i]['block'] == port['dest'] or port.get('exit') and N[i]['block'][:3]==port['dest'][:3]
            assert not portals[door].get('only') or i in portals[door]['only']
        requests[i][j] = (caption, site, note, door)
    def portal(index, outside=False):
        row = entry[index]
        assert row.get('exitEnabled' if outside else 'entryEnabled',True) is not False
        xy = (row.get('exteriorExitPosition') or row['position']) if outside else row['interiorPosition']
        m = row['map' if outside else 'interiorMap']
        j = len(N)
        N.append(dict(id='place.'+row.get('id',str(index)),block=m,xyz=xy))
        fp.areas[j] = globe(N[j])
        return j

    assert N[0]['id']=='birth.wizened-finger' and N[11]['id']=='native.grace.76101'
    assert entry[30]['id']=='tutorial.main-exit' and entry[31]['id']=='tutorial.beach-talisman'
    assert N[114]['id'] in entry[31]['goalIds'] and N[5144]['id']=='boss.25000800'
    assert math.dist(N[5143]['xyz'],entry[88]['interiorPosition'])<.02
    add(1,0,'褪色者老指旁','在礼拜堂内找到尸体上的老指，再走到出口推门。',0)
    # Use the outer face of the actual chapel door. Do not join through the
    # collision barrier, and do not display an indoor starting point outside.
    doors=json.loads((root/'engine/WitcherGuide/app/data/guides/door-links.json').read_bytes())
    assert N[1]['id']=='birth.chapel-door'
    d=next(d for d in doors['links'] if d['id']=='door:10018540')
    yaw=math.radians(d['yaw'])
    x,y,z=d['position']
    v=[math.sin(yaw),math.cos(yaw)]
    a,b,c=N[1]['xyz']
    assert (x-a)*v[0]+(z-c)*v[1]>.5 and d['map']==N[2]['block']
    j=len(N)
    N.append(dict(id='place.chapel-outside',block=d['map'],xyz=[x+1.18*v[0],y,z+1.18*v[1]]))
    fp.areas[j]=globe(N[j])
    add(2,j,'候王礼拜堂门外','拿到褪色者老指，推门走到室外后再出发。沿石阶与桥前往庭院，初战落败也能继续剧情。',1)
    add(3,2,'初战庭院','仅限打赢初战后。沿小路走到剧情触发处，无须主动跳崖。战败已转场就跳过本段。',2)
    add(6,5,'葛瑞克的士兵战场','先完成教学战斗，从场地后方的通道回到高台，取到姿势再下台。',5)
    add(11,portal(30,True),'漂流墓地出口','乘升降机上来，推门见到宁姆格福后，从门外沿小路走到第一处野外赐福。',10)
    add(114,portal(31),'海滩后洞入口','先沿海岸到低处洞口，进洞以后再看此段。不要从引导之始的悬崖直跳。',None,'e31')
    add(5144,5143,'指头产房落脚点','沿尤弥尔的任务线吹响吊钟。传送到产房后再往场地中央前进，提前做好战斗准备。',5143,'e88')

    for idx,targets,caption,note,site in [
        (32,[125],'龙飨岛洞口','穿过海岸洞窟首领房后面的长隧道。抵达小岛后，从洞口往教堂方向走。',123),
        (52,[654],'史东薇尔后门外','从王座厅下到房间拿葡萄，沿外侧台阶出城。跟随草地上的小路到赐福。',649),
        (55,[3445],'禁域入口外','乘升降机来到禁域。走出塔楼后，沿台阶走向赐福。',None),
        (58,[1615,1616],'牢狱洞窟后门外','击败发狂斗士后穿过战场后的岩洞。走到悬崖平台上，从这里沿地面找发光的拾取点。不要从上方跳崖。',1614)]:
        j=portal(idx,True)
        for i in targets:add(i,j,caption,note,site,'exit-'+str(idx))

    # A previous fixed step must already have its own route, in the same guide module.
    # Never backtrack from the prize or grace revealed by the fight being approached.
    excluded = {'敌人掉落','首领','主线支线','商人','赐福'}
    for i,n in enumerate(N[:size]):
        if i in omit or i in requests or i not in fp.areas or n.get('approx') or n.get('places') or n.get('passage'):continue
        if n['block'].startswith(('m60_', 'm61_')):continue
        for j in range(i-1,max(-1,i-14),-1):
            m = N[j]
            if n['module']!=m['module'] or n['block']!=m['block'] or str(j) not in rows:continue
            if m['kind'] in excluded or m.get('places') or m.get('approx') or m.get('passage') or m.get('fog'):continue
            if i==rows[str(j)][0] or unsuitable(i,rows[str(j)][0]) or m.get('role') in ('npc','event'):continue
            if not (1.9 < math.dist(n['xyz'],m['xyz'])<=125):continue
            name = m['name']
            if any(x in name for x in ('击杀','打倒','击败','圣甲虫','入侵','对话','敌人','移动','出现','前往','确认','掉落','逃走','跟随','交谈')):continue
            tip='先到前面步骤标出的地点，再按地面路线前往目标。即使已取走物品，也可以查看原位置。'
            if m['kind']=='机关通路':tip='先完成起点所标的机关，再沿地面路线走。'
            if i in (986,987):tip='先打开木门，留意法师。攻击门后左侧的幻影墙，确认墙面消失后再继续。'
            if i==3086:tip='从上一处铃兰出发，沿途先敲击拱门里的幻影墙，再沿阶梯下去。'
            add(i,j,name,tip,j)
    batches = defaultdict(set)
    for i, choices in requests.items():
        tiles = frozenset(fp.block(j) for j in choices.keys()|{i})
        batches[fp.areas[i][0],tiles].add(i)
    results = {}
    # Keep peak memory low. Use exact matching origins, never a route across maps.
    for (world, tiles), targets in sorted(batches.items()):
        files = [fp.folder(world)/key/'block.eblk' for key in tiles]
        if any(not f.is_file() for f in files) or sum(fp.meta(f)['n'] for f in files)>1080000:continue
        g = fp.build(world,tiles)
        if not g:continue
        b, matrix, offsets = g
        del g
        starts = defaultdict(set)
        for i in targets:
            for j in requests[i]: starts[j].add(i)
        keys = fp.nearest(b,offsets,set(starts)|targets)
        # Most points in one room can share a Dijkstra run. Limit the search
        # by source rather than include unrelated origins from other chapters.
        cases = defaultdict(set)
        for i in targets:
            if i in keys: cases[frozenset(requests[i])].add(i)
        for choices, batch in cases.items():
            start = {keys[j][0]:j for j in sorted(choices) if j in keys}
            if not start:continue
            vals, prev, source = fp.dijkstra(matrix,directed=False,indices=list(start),return_predecessors=True,min_only=True,limit=780)
            for i in sorted(batch):
                tip,t=keys[i]
                if not math.isfinite(vals[tip]):continue
                j=start[int(source[tip])]
                origin,s=keys[j]
                if origin==tip:continue
                seq=[tip]
                while seq[-1]!=origin:
                    k=int(prev[seq[-1]])
                    if k<0 or len(seq)>8200:raise ValueError('bad landmark walk tree')
                    seq.append(k)
                pts=fp.segment(b,seq[::-1],s,t)
                if not pts: continue
                if any(math.dist(u,v)>6.01 or abs(u[1]-v[1])>.556 for u,v in zip(pts,pts[1:])):continue
                for key,p in ((i,pts[-1]),(j,pts[0])):
                    v=fp.areas[key][1]
                    assert math.dist(v,p)<1.911 and abs(v[1]-p[1])<1.56
                caption,site,note,door=requests[i][j]
                code,_,_,_=compress(pts,[],.11)
                results[i]=[N[i]['id'],world,[round(v,4)for v in fp.areas[j][1]],code,caption,site,note,door,N[site]['id']if site!=None else None]
            del vals,prev,source
        del b,matrix,offsets,keys
        gc.collect()
    print('landmarks',len(results),'starts',[i for i in (1,2,3,6,11,114,5144) if i in results],Counter(v[1] for v in results.values()).most_common(10))
    if not results:raise ValueError('no preview routes')
    out=db/'landmarks.json'
    out.write_text(json.dumps(dict(sorted(results.items())),separators=(',',':'),ensure_ascii=False),encoding='utf8')
if __name__=='__main__':generate()
