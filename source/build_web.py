"""Build the offline single HTML. Only the user's local map folder is needed at run time."""
import json,pathlib,re,base64,hashlib,sys
if sys.argv[1:] not in ([],['--panel']):raise SystemExit('usage: build_web.py [--panel]')
in_game=sys.argv[1:]==['--panel']
def share_starts(record):
    """Factor out byte-identical, base64-encoded walks. No geometry is simplified.
    Split every 16 characters so a busy path does not create one level per byte.
    Parents precede children. Only routes selected for a preview get expanded."""
    import os
    codes=sorted((r[2],i) for i,r in record['rows'].items())
    prefixes=set()
    for (left,_),(right,_) in zip(codes,codes[1:]):
        n=len(os.path.commonprefix((left,right)))//16*16
        if n>=48:prefixes.add(left[:n])
    fragments=[];stack=[]
    for code,i in sorted([(s,None) for s in prefixes]+codes,key=lambda t:(t[0],t[1] is not None)):
        while stack and not code.startswith(stack[-1][0]):stack.pop()
        if stack:
            head,parent=stack[-1]
            item=[parent,code[len(head):]]
        else:item=[-1,code]
        if i is None:
            stack.append((code,len(fragments)))
            fragments.append(item)
        elif stack:record['rows'][i][2]=item
    record['fragments']=fragments

manifest={'schema':2}
root=pathlib.Path(__file__).resolve().parents[1]
web=root/'source/web';data=root/'data'
def read(p):return p.read_text(encoding='utf-8-sig')
reader='function loadSaveCode(){\n'+read(web/'lib/spark-md5.min.js')+';\n'+read(web/'save.js')+'\n}\nloadSaveCode();\n'
js=reader+';\n'.join(read(web/(file+'.js')) for file in ['profile-reader','progress','catalogue','paths','access','journey','icons','markers','tiles','raster','relief','labels','clusters','map','goals','state','collection','approach','chambers','passages','battles','sites','mastery','home','routes','details','storage','dialogs','surface3d','elevation','walkthrough','preview','study','render','controller','events'])
assert not re.search('</script',js,re.I)
css='\n'.join(read(web/file)for file in ['base.css','layout.css','items.css','mastery.css','battles.css','pad.css','theme.css'])
if in_game:
    panel=root/'source/game'
    assert js.rstrip().endswith('initPage();')
    # Separate presentation layers share the map, progress model and gamepad decoder.
    js=js.rstrip().removesuffix('initPage();')+'\n'+read(panel/'compass.js')+'\n'+read(panel/'panel.js')+'\ninitPage();'
    js=js.replace("'GraceAtlas/tiles/","'../tiles/").replace("'QuestTracker/QuestTracker/","'../../QuestTracker/QuestTracker/")
    assert not re.search('</script',js,re.I)
    css+='\n'+read(panel/'panel.css')
else:
    guide=root/'source/guide'
    assert js.rstrip().endswith('initPage();')
    js=js.rstrip().removesuffix('initPage();')+'\n'+read(guide/'desk.js')+'\ninitPage();'
    assert not re.search('</script',js,re.I)
    css+='\n'+read(guide/'desk.css')
html=read(web/'shell.html').replace('/*STYLE*/',css).replace('/*CODE*/','\n(()=>{\n'+js+'\n})();')
html=html.replace('__APP_ICON__',base64.b64encode((data/'guide.ico').read_bytes()).decode('ascii'))
for key,file in [('BOOK','book'),('VIDEO','videos'),('SAMPLES','samples'),('GEAR','gear'),('PATHS','paths'),('ENTRANCES','entrances'),('TILES','tiles'),('RELIEF','relief'),('COLLECTION','collection')]:
    s=read(data/(file+'.json'))
    record=json.loads(s)
    if key=='BOOK':
        base=len(record['nodes']);manifest['steps']=base
    if key=='COLLECTION':
        manifest.update(items=len(record['rows']),extra=len(record['fields']))
    if key=='TILES' and not in_game and (data/'guide-tiles.json').is_file():
        # A guide build can have additional local map art. Keep those paths
        # and projections out of the independently installed game panel.
        guide=json.loads(read(data/'guide-tiles.json'))
        assert guide['version']==1 and re.fullmatch(r'guide-[a-f0-9]{12}',guide['directory'])
        assert (guide['step'],guide['gutter'],guide['native'])==(768,8,2)
        assert set(guide['layers'])=={'0','1','2'} and len(guide['rects'])==3
        for layer,(w,h) in enumerate(((9389,9119),(9389,9119),(4879,5940))):
            sizes=guide['layers'][str(layer)]
            assert sizes==[[(4*v+(1<<z)-1)>>z for v in (w,h)] for z in range(6)]
            l,t,r,b=guide['rects'][layer]
            assert -50<=l<r<=1050 and -50<=t<b<=1050
            folder=root/'tiles'/guide['directory']/str(layer)
            assert (folder/'overview.webp').is_file()
            for z,(width,height) in enumerate(sizes):
                expected={(str(x)+'-'+str(y)+'.webp') for y in range((height+767)//768) for x in range((width+767)//768)}
                assert expected=={p.name for p in (folder/str(z)).glob('*.webp')}, (layer,z,'rebuild incomplete guide tiles')
        record['guide']=guide
        s=json.dumps(record,separators=(',',':'))
    if key=='VIDEO':manifest['videos']=len(record['rows'])
    if key=='SAMPLES':manifest['examples']=len(record['rows'])
    if key=='PATHS':
        share_starts(record)
        record['approaches']=json.loads(read(data/'approaches.json'))
        record['stances']=json.loads(read(data/'stances.json'))
        record['passages']=json.loads(read(data/'passage-paths.json'))
        record['landmarks']=json.loads(read(data/'landmarks.json'))
        record['landings']=json.loads(read(data/'landings.json')) if (data/'landings.json').is_file() else {}
        record['thresholds']=json.loads(read(data/'thresholds.json')) if (data/'thresholds.json').is_file() else {}
        record['links']=json.loads(read(data/'grace-links.json'))
        record['vicinity']=json.loads(read(data/'vicinity.json'))
        record['maneuvers']=json.loads(read(data/'maneuvers.json'))
        s=json.dumps(record,ensure_ascii=False,separators=(',',':'))
    if key=='RELIEF':
        check=json.loads(read(data/'surfaces.json'))
        record['edges']=check['edges']
        s=json.dumps(record,ensure_ascii=False,separators=(',',':'))
    if key=='COLLECTION':
        assert check['size']==record['base']+len(record['fields']) and record['base']==base
    html=html.replace('__'+key+'__',s.replace('<',r'\u003c').replace('>',r'\u003e').replace('&',r'\u0026'))
if in_game:
    html=html.replace('<body>','<body class="game in-game">').replace('data-theme="dawn"','data-theme="night"',1)
    html=html.replace('<title>赐福行旅 · 艾尔登法环中文地图</title>','<title>赐福行旅 · 局内引导</title>')
out=data/'game-panel.html' if in_game else root.parent/'艾尔登法环·赐福行旅.html'
out.write_text(html,encoding='utf-8',newline='\n')
def digest(file):return hashlib.sha256(file.read_bytes()).hexdigest().upper()
manifest['html']=digest(out)
for name in ('book','collection','entrances','videos','samples'):
    manifest[name+'SHA']=digest(data/(name+'.json'))
(data/('game-manifest.json' if in_game else 'page-manifest.json')).write_text(json.dumps(manifest,separators=(',',':')),encoding='utf-8')
print(out.name, out.stat().st_size)
