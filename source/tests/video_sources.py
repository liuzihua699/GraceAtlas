"""Cross-check local screen sample indices, episode links and in-guide timestamps.
No network and no video playback. Metadata only. Run from GraceAtlas.
"""
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[2]
def load(p):
    return json.loads(p.read_bytes())

def verify_sources(require_raw=True):
    ref=ROOT/'work/reference/video'
    data=ROOT/'data'
    source=ROOT/'source/content'
    meta=load(source/'video_cues.json')
    extra=load(source/'part_cues.json')
    book=load(data/'book.json')
    lookup={v['id']:i for i,v in enumerate(book['nodes'])}
    lookup.update({str(g[1]):g[2] for g in book['graces']})
    vid=load(data/'videos.json')
    rows=vid['rows']
    sections=meta['screen']
    assert set(sections)==set(map(str,range(3,79)))
    assert set(extra)==set(map(str,range(146)))-set(sections)
    assert len(rows)==len(meta['parts'])==146
    assert len({(r['bv'],r['part'])for r in rows})==146
    assert len({r['name']for r in rows[3:79]})==76
    assert len({r['tip'] for r in rows})==146
    assert [r['part'] for r in rows[79:]]==list(range(1,68))
    assert {r['bv'] for r in rows[79:]}=={'BV1Z34y1r7ZV'}
    assert [r['bv'] for r in rows[:4]]==['BV1uwUezSEfC','BV1gwUezSEea','BV1iLEw61EiA','BV18G411D7yf']
    raw=load(ref/'list.json') if require_raw else None
    if raw:assert len(raw)==len(rows)
    counts=[0,0]
    for i,r in enumerate(rows):
        bv,part,seconds,area=meta['parts'][i]
        assert (r['i'],r['bv'],r['part'],r['duration'])==(i,bv,part,seconds),i
        district=str(i) in sections
        expected=(sections if district else extra)[str(i)]
        count=expected['count']
        assert abs(count*2-seconds)<=3,i
        if raw:
            record=raw[i]
            assert record[0]==bv and record[2:4]==[part,seconds],i
            folder=ref/f's{i:03d}'
            if district:
                stamps=sorted(map(int,load(folder/'read.json')))
                assert len(stamps)==count and 0<=stamps[0]<=2 and -1<=seconds-stamps[-1]<=3,i
                assert all(b-a==2 for a,b in zip(stamps,stamps[1:])),i
            else:
                assert load(folder/'markers.json')['count']==count,i
        counts[0 if district else 1]+=count
        assert r['name'].strip() and len(r['tip'].strip())>=30 and r['pin'] in r['pins'],i
        assert len(r['pins'])==len(set(r['pins'])),i
        assert all(0<=j<len(book['nodes'])and book['nodes'][j].get('xyz') for j in r['pins']),i
        marks=r['marks']
        if district:
            assert r['group']==1 and r['area']==area and len(marks)>=2,i
        assert all(label.strip() and 0<=t<seconds for t,label in marks),i
        assert all(a[0]<b[0] for a,b in zip(marks,marks[1:])),i
        cues={str(lookup[k]):t for k,t in expected['at'].items() if lookup[k] in r['pins']}
        assert cues and r['moments']==cues and all(0<=t<seconds for t in cues.values()),i
    stat=vid['stats']
    assert counts==[stat['samples'],stat['otherSamples']]
    assert sum(r['duration'] for r in rows)==stat['seconds']+stat['otherSeconds']
    return dict(segments=len(rows),districts=len(sections),platinum=len(rows)-79,
                districtSamples=counts[0],otherSamples=counts[1],
                chapters=sum(len(r['marks'])for r in rows),times=sum(len(r['moments'])for r in rows),
                mapLinks=sum(len(r['pins'])for r in rows),rawIndex=bool(raw))
if __name__=='__main__':
    import sys
    print('PASS video references',verify_sources('--packed' not in sys.argv))
