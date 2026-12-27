"""Select existing, unfinished in-area candidates. Never alter a completed batch."""
import argparse, json, re, collections
from paths import base,N
from pack_examples import gap
def records(f):
    if f.is_file():
        with f.open(encoding="utf-8-sig") as fi:
            for line in fi:
                if line.strip():
                    try:yield json.loads(line)
                    except ValueError:
                        if line.endswith('\n'):raise
def main():
    p=argparse.ArgumentParser()
    p.add_argument('label')
    p.add_argument('source',nargs='+')
    p.add_argument('--maps',type=str,default='')
    p.add_argument('--skip',type=str,default='')
    p.add_argument('--attempt',type=int,default=0)
    p.add_argument('--limit',type=int,default=0)
    p.add_argument('--after',type=int,default=0)
    p.add_argument('--refine',action='store_true')
    p.add_argument('--only',type=str,default='')
    args=p.parse_args()
    assert all(re.fullmatch('[a-z0-9-]{3,40}',k)for k in args.source+[args.label])
    dest=base/(args.label+'.trials')
    assert not (base/(args.label+'.results')).exists()
    seen=set();used=set()
    for f in base.glob('*.results'):
        for row in records(f):
            i,j=row['i'],row['j']
            estimate=row.get('navmesh') or row.get('branch') is not None
            if (not args.refine or not estimate) and gap(row['state'],row['route'],i,j)=='ready':seen.add(i)
            if not estimate:used.add((i,j))
    selected=[];ids={int(k)for k in args.only.split(',')if k}
    for t in args.source:
        for i,j,start,goal,other in records(base/(t+'.trials')):
            if i in seen:continue
            if ids and i not in ids:continue
            if args.maps and not re.search(args.maps,N[i]['block']):continue
            if args.skip and re.search(args.skip,N[i]['block']):continue
            candidates=[j,*other]
            opts=[k for k in candidates[args.attempt:]if(i,k)not in used]
            if not opts:continue
            if not args.attempt and opts[0]!=j:continue
            j=opts[0]
            selected.append([i,j,N[j]['id'],goal,opts[1:]])
    selected=selected[args.after:]
    if args.limit:selected=selected[:args.limit]
    dest.write_text(''.join(json.dumps(row,separators=(',',':'))+'\n'for row in selected),encoding='utf8')
    print('selected',len(selected),'for',args.label,'maps',len(set(N[i]['block']for i,*a in selected)))
if __name__=='__main__':main()
