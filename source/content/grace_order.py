"""Keep first-visit routes on the approach side of an encounter."""
# These are route-order exclusions in the guide, not assertions that a game
# flag is a prerequisite. Do not infer a kill from reaching a site of grace.
# The second approach to Redmane Castle may differ while the festival is on.
labels="""90:91 402:403 502:503 649:650 1170:1171 1214:1215 1293:1294 1659:1660 1722:1724
1828:1829 1834:1835 1915:1916 1985:1986 2077:2078 2135:2136 2252:2253 2338:2339 2849:2850
2937:2938 2940:2941 3015:3017 3284:3285 3311:3313 3397:3398 3569:3570 3575:3577 3698:3699
3942:3943 3988:3989 4063:4064 4117:4118 4170:4171 4203:4204 4216:4217 4219:4220 4279:4281
4519:4521 4572:4573 4832:4834 4856:4857 4884:4885 4964:4966 5075:5076 5095:5096
5144:5146 5221:5223 5270:5272 5469:5471 5533:5536"""
after={int(b):int(a)for a,b in (p.split(':')for p in labels.split())}

def unsuitable(i,j):
    # One raw route to cave moss crossed the closed impaler floor.
    # Always split it at the temporary mechanism.
    # These pickups belong to the ascent below the Ninth Mt. Gelmir Campsite.
    if j==2772 and i in (2763,2764):return True
    if j==338 and (341<=i<=348 or i==20159):return True
    return 0<=i<=after.get(j,-1) or (j==2941 and i==2951)
def validate(N,G):
    graces={int(t[2]) for t in G}
    for j,i in after.items():
        assert j in graces and i<j and (N[i].get('kind')=='首领'or N[i].get('fog')), (i,j,N[i]['name'])
        assert next(f for _,f,k,_ in G if k==j) in N[j]['test'][1:]
    return {str(k):v for k,v in after.items()}
if __name__=='__main__':
    import sys,json,collections,math
    from paths import N,G,globe,load,base
    from pack_examples import read_rows,gap
    from select_trials import records
    validate(N,G)
    known=load('paths')['rows']
    wanted=set()
    for file in sorted(base.glob('*.results')):
        for row in records(file):
            i,j=row['i'],row['j']
            if unsuitable(i,j) and row['state']=='ready':wanted.add(i)
    seen=collections.defaultdict(set)
    for file in sorted(base.glob('*.results')):
        if file.name.startswith('z-'):continue
        for row in records(file):
            i,j=row['i'],row['j']
            if i in wanted and not unsuitable(i,j):
                seen[i].add(j)
                if gap(row['state'],row.get('route'),i,j)=='ready':wanted.discard(i)
    o={t[2]:globe(N[t[2]]) for t in G}
    byflag={int(f):j for _,f,j,_ in G}
    tasks=collections.defaultdict(list)
    for i in sorted(wanted):
        m,p=globe(N[i])
        recommended=byflag.get((N[i].get('grace')or [0])[0])
        def key(j):
            a=o[j][1]
            return (-1 if j==recommended else math.dist(p,a)+.7*abs(p[1]-a[1]) + (80 if j>i else 0))
        if N[i].get('passage') or i in {3573,5075,5221,1827,1828}:continue
        options=sorted([j for j,(mm,q)in o.items() if j<i and mm==m and not unsuitable(i,j)
                        and j not in seen[i]and 1.3<math.dist(q,p)<1180],key=key)
        if not options:
            print('no suitable earlier grace',i)
            continue
        j=options[0]
        tag='gaps-before'if m.startswith(('m60_','m61_'))else'before'
        tasks[tag].append([i,j,N[j]['id'],N[i]['id'],options[1:5]])
    for label,rows in tasks.items():
        rows.sort(key=lambda x:(o[x[1]][0],x[1]))
        target=base/(label+('-retry' if 'retry'in sys.argv else '')+'.trials')
        assert not target.with_suffix('.results').exists()
        target.write_text(''.join(json.dumps(r,separators=(',',':'))+'\n'for r in rows),'utf8')
        print(target.name,len(rows),' '.join(str(i)+'<-'+str(j)for i,j,*_ in rows))
