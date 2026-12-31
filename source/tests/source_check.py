"""Source-only checks. Never opens player files, a browser, a game or a network connection."""
import json
from pathlib import Path
import subprocess as sp
import ast
import tomllib
ROOT=Path(__file__).resolve().parents[2]
SRC=ROOT/'source'
NOTES=SRC/'content'

def read(file):
    return file.read_text(encoding='utf-8-sig')

def lines(file):
    for text in read(file).splitlines():
        if text.strip() and not text.startswith(('//','# ')):
            yield [v.strip() for v in text.split('|')]

def check():
    if not __debug__:
        raise RuntimeError("Run without -O to enable validation.")
    chapters={}
    for file in sorted(NOTES.glob('*.routes')):
        key=None
        for row in lines(file):
            if row[0].startswith('@'):
                key=row[0][1:]
                assert key and key not in chapters and len(row)==5 and row[1]
                chapters[key]=[]
            elif row[0].startswith(('?','!')):
                assert key and len(row) in (5,6)
            else:
                assert key and len(row) in (5,6) and all(row[:3]), (file.name,row[:2])
                chapters[key].append(row)
    assert len(chapters)==65 and sum(map(len,chapters.values()))==519 and all(chapters.values())
    alerts=list(lines(NOTES/'alerts.txt'))
    assert len(alerts)==45 and all(len(row)==8 for row in alerts)
    boxes=list(lines(NOTES/'dungeons.tsv'))+list(lines(NOTES/'dungeons2.tsv'))
    assert len(boxes)==len(set(v[0] for v in boxes))==76
    for row in boxes:
        times=[int(v.split()[0]) for v in row[2:-1]]
        assert len(times)>=2 and times==sorted(set(times))
    assert len(list(lines(NOTES/'platinum.tsv')))==67
    assert len(json.loads(read(NOTES/'video_cues.json'))['parts'])==146
    cfg=read(ROOT/'launch/GraceAtlas.me3')
    assert 'start_online = false' in cfg and cfg.count('[[natives]]')==1
    parsed=tomllib.loads(cfg)
    assert parsed['natives']==[{'path':r'GraceAtlas\GraceAtlas.dll','initializer':{'delay':{'ms':1000}}}]
    launcher=read(ROOT/'launch/启动游戏-赐福行旅3D.bat').lower()
    assert 'me3.exe launch -g eldenring -p "%profile%"' in launcher
    assert all(x not in launcher for x in ('graceatlas.exe','guidepreview','webview','--play'))
    assert '"--play"' not in read(SRC/'host/Program.cs')
    assert not any(x in read(SRC/'native/Engine.cs') for x in ('Application.Run(', 'MainWindow(', 'StartGame('))
    print('PASS 65 routes, 519 steps, 45 warnings, 76 areas, 146 segments, single offline profile',flush=True)
    for folder in ('content','tests','navigation','native'):
        for p in (SRC/folder).glob('*.py'):
            ast.parse(read(p),filename=p.name)
    ast.parse(read(SRC/'build_web.py'))
    sp.run(['node','source/tests/source_check.cjs'],check=True,cwd=ROOT)

if __name__=='__main__':
    check()
