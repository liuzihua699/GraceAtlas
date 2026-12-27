"""Write an offline, redacted verification summary from measured results.
Requires the matching build, per-suite pass records, controller/bridge output
and zoom traces. Never opens save files or launches a game.
"""
from datetime import datetime
import sys,re,json,statistics,collections,os
from pathlib import Path
from verify_release import ROOT,WORK,APP,DLL,PAGE,DISPLAYS,UI,NODES,PANEL,identity,read,sha
from video_sources import verify_sources
sys.path.insert(0,str(ROOT/'source/content'))
from coverage_counts import coverage
from paths import load,N,item
os.chdir(ROOT)

def log(name):
    return read(WORK/name)
def numbers(name):
    return load_work(name+'.json')
def load_work(name):
    return json.loads((WORK/name).read_bytes())
def zoom_metrics(name):
    rows=numbers('zoom-'+name)
    assert [len(v['details'])for v in rows]==[50,54,72,42,48]
    assert [v['kind']for v in rows]==['wheel','wheel','pad','drag','wheel']
    if name!='baseline':
        for row in rows:
            assert row['terrain']and row['worker']and row['waiting']==row['errors']==0
            assert row['fullPixels'][-1]==int(name[-1])
            assert 0<row['settled']<3400
    d=sorted(t['dt']for r in rows for t in r['details'])
    return dict(samples=len(d),median=round(statistics.median(d)+1e-6,1),p95=round(d[int(len(d)*.95)],1),
                longest=round(max(d),1),slow=sum(n>50 for n in d),settled=max(v.get('settled',0)for v in rows))

def validate_suites(release):
    suites={}
    required={
      'model':NODES+['videos','compatibility'],
      'ui':['ui-'+k for k in UI],
      'desktop':['panel-'+k for k in PANEL]+['host-web','host-study','input-published'],
      'measure':['zoom-'+k for k in DISPLAYS]+['gestures-desktop','gestures-uhd','ui-import-drag','ui-live-zoom','ui-map-revisit'],
      'local':['check-guide','check','test-pad','cliff-check','cliff-real','batch-check']}
    for suite,tests in required.items():
        result=numbers('tested-'+suite)
        assert result['identity']==release and result['suite']==suite,suite
        assert tests==[r['test'] for r in result['results']],suite
        for r in result['results']:
            if 'log' in r:assert sha(WORK/r['log'])==r['sha'],r['log']
        suites[suite]=dict(finished=result['finished'],tests=tests)
    return suites

def verify_links(output):
    for name in ['使用说明.md','资料与实现.md','离线验收.md']:
        content=output if name.startswith('离线')else read(ROOT/name)
        for link in re.findall(r'\]\((?!https?:|#)([^)]+)\)',content):
            file=ROOT/link.split('#')[0].strip('<>')
            assert file.exists() or file in {ROOT/'离线验收.md',ROOT/'credits/offline-check.json'},(name,link)

def summary():
    sig=identity()
    suites=validate_suites(sig)
    source=verify_sources()
    assert source['districts']==76
    assert f"PASS video menus {source['segments']} timepoints {source['times']} chapters {source['chapters']} local actions only" in log('review-ui-video-ui.log')
    compiled=coverage()
    book=load('book');access=load('entrances')
    counts={k:(len(s),sum(i<item['base']for i in s))for k,s in compiled.items()}
    pins={i for i,n in enumerate(N)if n.get('xyz')}
    assert set.union(*compiled.values())==pins and sum(a for a,b in counts.values())==len(pins)
    assert not counts['untraced'][1]and all(item['fields'][i-item['base']][-1]in (0,1) for i in compiled['untraced'])
    pathdb=load('paths')
    techniques=collections.Counter(r[4]if len(r)>4 else 0 for r in pathdb['rows'].values())
    assert sum(techniques.values())==counts['direct'][0]
    assert "PASS routes "+str(pathdb['count'])in log('review-paths.log')
    assert "restored exactly"in log('review-fragments.log')
    assert 'PASS 1636844' in log('review-batch-check.log')
    assert 'PASS' in log('review-cliff-real.log')
    assert 'PASS installed 6726' in log('review-compatibility.log')
    checks=re.search(r'PASS alternative check (\d+) pins in (\d+) materials, none for 0 ',log('review-views.log'))
    assert checks
    view_marks=re.search(r'^UNTRACED (\[.*\])$',log('review-views.log'),re.M)
    assert view_marks and set(json.loads(view_marks[1]))==compiled['untraced']
    tested=re.search(r'PASS (\d+) simulated input',log('pad-check.log'))
    assert tested
    bridge=log('bridge-last.log')
    m=re.search(r'^Pass (\d+)/(\d+)\s*$',bridge,re.M)
    assert m and int(m[1])==int(m[2]) and int(m[1])>=86
    assert 'PASS planner release and delayed recovery'in bridge
    assert not re.search('^(MISS |FAIL |Budget limit)',bridge,re.M)
    assert 'watch=7431 geo=526'in bridge
    assert len(re.findall(r'^PASS (?!planner )',bridge,re.M))==int(m[1])
    isolated=WORK/'isolated'
    for file in [DLL,*[ROOT/'data'/(k+'.json')for k in ('book','collection','entrances')]]:
        assert sha(file)==sha(isolated/file.relative_to(ROOT)),file.name
    stops={s['pin']for s in access['stops']if not s.get('previewOnly')}
    endpoints=re.findall(r'^END atlas\.entry\.near-(\d+) (\S+) gap=([0-9.]+) dy=([0-9.]+)',bridge,re.M)
    assert {int(i)for i,*_ in endpoints}==stops
    maxgap=max(float(g)for i,u,g,d in endpoints)
    maxdy=max(float(d)for i,u,g,d in endpoints)
    assert maxgap<=1.2 and maxdy<=.6
    landings=load('recovery-walks')
    wheel=re.findall(r'^WHEEL (\S+) steps=(\d+) y=(-?\d+(?:\.\d+)?)',bridge,re.M)
    assert len(wheel)==len(landings)==11 and {w[0]for w in wheel}=={v['goal']for v in landings.values()}
    assert all(int(n)>0 and -47<float(y)<-43 for goal,n,y in wheel)
    assert bridge.count('MECHANISM hall before floor')==1 and bridge.count('MECHANISM Gelmir spring')==2
    assert int(m[1])==86+len(stops)+len(set(map(int,landings))-stops)
    engine=[json.loads(x)for x in log('strict-health.jsonl').strip().splitlines()]
    assert [e['releaseName']for e in engine]==['GraceAtlas '+mode+' 7 (ERNav v0.2.34-alpha)'for mode in ['local','offline test']]
    assert all(e['manifestOk']and e['manifestChecked']==64 and not e['manifestMismatches']for e in engine)
    assert 'No game started.' in log('preflight.txt')
    launch=ROOT.parent/'GraceAtlas.me3'
    assert 'start_online = false' in read(launch) and read(launch).count('[[natives]]')==1
    assert 'PASS local web host' in log('web-guide.log') and 'PASS WebView2 synthetic controller' in log('web-game.log')
    assert 'Verified full routes 9/9' in log('study-check.log')
    assert 'PASS read-only desktop stream' in log('web-stream.log')
    old,stream=(re.search(r'host steps=(\d+) reads=(\d+).*?maxMs=(\d+) over50=(\d+)',log(k))for k in ('old-stream.log','web-stream.log'))
    assert old and stream and int(stream[2])>=3
    save={k:int(v) for k,v in re.findall(r'(\w+): (\d+)',log('review-check_saves.log'))}
    assert save['profiles']==save['ok'] and not save['errors'] and not save['unresolved']
    assert save['modeChecks']==4*save['ok'] and save['sideChecks']>=0
    assert 'PASS real local slot' in log('review-panel-browser.log')and'PASS primary import' in log('review-panel-browser.log')
    assert 'PASS shared buffer, file drop' in log('review-ui-import-drag.log')
    zooms={'baseline':zoom_metrics('baseline'),**{k:zoom_metrics('ship-'+k)for k in DISPLAYS}}
    moves={k:numbers('gesture-ship-'+k)for k in ('desktop','uhd')}
    assert all(q['actualDpr']==q['screenDpr']and max(q['drift'].values())<1.55 for q in moves.values())
    live=numbers('live-zoom-ship')
    before=numbers('live-zoom-before')
    streamload=numbers('timing-read-ship')
    assert streamload['valid'] and len(streamload['reads'])==3
    assert live['updates']['n']==21 and live['flags']==7431
    targets={'page':PAGE,'guide':ROOT.parent/'局外攻略-赐福行旅.bat','play':ROOT.parent/'启动游戏-赐福行旅3D.bat',
             'config':launch,'executable':DLL.with_suffix('.exe'),'library':DLL,'metadata':ROOT/'data/page-manifest.json',
             'transport':APP/'data/guides/cyclic-transports.json','release':APP/'data/guides/content-release.json',
             'waterwheel':ROOT/'data/recovery-walks.json',
             'renderer':APP/'ground-guide/elden_ground_guide.dll','router':APP/'navigation/ernav_router.py'}
    artifacts={k:{'file':p.relative_to(ROOT.parent).as_posix(),'sha256':sha(p)} for k,p in targets.items()}
    assert 'PASS missing routes, wheel filter, trap bypass' in log('review-ui-stands-ui.log')
    assert log('review-ui-map-revisit.log').count('ms max settle')==3
    hops=numbers('revisit-summary')
    assert [v['variant']for v in hops]==['ordinary','interrupted','local']
    assert [v['hops']for v in hops]==[36,36,12] and all(len(v['layers'])==4 and v['scales']==[1.5]for v in hops)
    assert hops[0]['workers']==36 and 0<hops[1]['workers']<36 and hops[2]['workers']==0
    report=dict(revisit=hops,build=sig,checks=suites,artifacts=artifacts,videos=source,coverage=counts,techniques=dict(techniques),
                saves=save,zoom=zooms,mouse=moves,refresh=streamload,live={x:live[x]for x in ['timing','updates','model','paint','routes','count','flags']},
                controller=int(tested[1]),simulation=int(m[1]),stops=len(stops),maxStopGap=maxgap,maxStopDy=maxdy,
                wheel=[dict(id=goal,steps=int(n),y=float(y))for goal,n,y in wheel],
                health=engine,bridgeSHA=sha(WORK/'bridge-last.log'))
    lines=[]
    add=lines.append
    add('# 赐福行旅 · 本机离线验收\n')
    add(datetime.now().strftime('%Y 年 %m 月 %d 日')+'，Windows 本机。对应[当前 HTML](../艾尔登法环·赐福行旅.html)和[同版桌面组件](credits/offline-check.json)。\n')
    add('**没有启动游戏。** 导航测试在隔离副本中输入模拟角色位置，接收给地面渲染器的数据包。没有读取运行中的游戏进程。游戏内画面、真实手柄、Steam 输入配置、全部事件与实际可达性仍待实机核对。\n')
    add('## 读取存档\n')
    add('普通文件框和拖放都通过。浏览器主按钮不请求持久文件权限。测试模拟浏览器拒绝该权限的情况，验证主按钮仍能拿到普通文件框。用浏览器测试接口选入原路径里的本机文件，没有手动操作系统窗口。未发现向外部服务发送存档的请求，测试前后所读存档的修改时间一致。\n')
    add(f"只读检查覆盖 {save['files']} 份本机存档及备份，合计 {save['profiles']} 个角色记录，包含重复备份。{save['ncoord']} 个有精确位置，{save['areaOnly']} 个只有载入区域，{save['atRest']} 个回退到休息赐福，另有 {save['noPoint']} 个没有位置。背包、木箱、装备和动作共核对 {save['packs']} 组。记录中没有角色姓名、账号、存档内容或文件名。\n")
    add(f"对每个角色分别在本体、萌新开荒、区域顺序和幽影之地四种模式下检查推荐，合计 {save['modeChecks']} 次。如果有下一步，则校验推荐依据和可用赐福。支线候选包含跨存档和模式的重复项，逐项检查是否有指向已中止任务的情况。此项只能确认程序是否遵循已登记的规则。\n")
    add('校验失败、快速切换文件、读取过程中切换角色或返回手动探索、后台读取线程中断都做了回归。对于无法定位的角色，页面显示进度并清除上一角色的地图预览。读取或选错文件不会改写存档。\n')
    add('## 地图缩放和清晰度\n')
    add('本机无头 Edge，按动画帧模拟滚轮、手柄扳机与摇杆平移。每种显示设置测 266 个输入间隔。包括壶村、史东薇尔城、幽影地区与含采集点的地图。时间单位为毫秒，P95 为第 95 百分位，补绘指停止输入后达到完整地形精度的最长等待。数据反映页面表现，不能代替游戏帧率。\n')
    add('| 显示设置 | 中位数 | P95 | 最长 | 超过 50 毫秒 | 补绘 |')
    add('| --- | ---: | ---: | ---: | ---: | ---: |')
    for key,v in zooms.items():
        title=DISPLAYS.get(key,'优化前 1440 × 900 · 100%')
        add(f"| {title} | {v['median']} | {v['p95']} | {v['longest']} | {v['slow']} | {v['settled']or'未记录'} |")
    add('')

    now=[v for name,v in zooms.items()if name!='baseline']
    worst=max(max(v['drift'].values())for v in moves.values())
    add(f"优化后共记录 {sum(q['samples'] for q in now):,} 个输入间隔，其中 {sum(q['slow'] for q in now)} 个超过 50 毫秒。另用普通屏和 4K 的浏览器输入事件验证缩放中心。滚轮、拖动时缩放、双指缩放，以及抬起一指后继续拖动的最大偏移为 {worst:g} 个页面像素。\n")
    add(f"- 边收位置边看图。模拟 {live['flags']:,} 个事件位，连续送入 {live['updates']['n']} 次进度和 {live['routes']['n']} 次路线更新。{live['timing']['n']} 帧的 P95 从 {before['timing']['p95']} 降到 {live['timing']['p95']} 毫秒。")
    add(f"- 边读档边放大。浏览器在 {streamload['inputs']} 次输入中读档三次，输入间隔最长 {streamload['max']} 毫秒。桌面宿主同时处理缩放和 {stream[2]} 次文件读取，最长调度间隔从 {old[3]} 降到 {stream[3]} 毫秒。")
    add(f"- 连续切区。150% 显示缩放下，累计在四个图层间切换地点 {sum(v['hops']for v in hops)} 次，输入 {sum(v['inputs']for v in hops)} 次滚轮缩放。还模拟了绘图线程意外中断、浏览器缺少离屏绘图接口两种情况。每次停止后都检查图层、主题、目标视野和最终绘制精度。")
    add('- [浅色首页](work/dawn.png) · [存档入口](work/dawn-save.png) · [城堡放大](work/dawn-castle.png) · [地形与跟随视角](work/follow3d.png)。底图有原始分辨率上限。近距离用可缩放的地形、路线和独立图标保留可读性。\n')
    add('## 路线能引到哪儿\n')
    add(f"地图里有 {len(pins):,} 个带三维位置的点。下表按可用的离线参考路线分类，每个点只算一次。「攻略」含主线、支线、赐福和收集，「补充」含材料等其他位置。另有 {len(N)-len(pins)} 条没有独立坐标的文字提示。\n")
    add('| 页面能提供的引导 | 攻略 | 补充 | 合计 |')
    add('| --- | ---: | ---: | ---: |')
    for kind,name in zip(('direct','alternate','transition','approach','untraced'),
        ['有常规路线','另有落地段、站位或特殊走法','引到入口、首道机关或战前位置','引到附近、路段起点或中转处','仅有位置，须自行找路']):
        total,primary=counts[kind]
        add(f'| {name} | {primary:,} | {total-primary:,} | {total:,} |')
    add('')
    add(f"常规路线和其他走法合计 {counts['direct'][0]+counts['alternate'][0]:,} 个位置。部分从指定赐福、落地点或机关开始，仍需按说明完成跳跃、射击、传送等操作。路线覆盖不代表从任意存档位置都能自动走通。到达站位或跳过目标均不判定拾取成功。\n")
    add(f"另有 {len(access['rows'])} 处入口等引导节点和 {len(stops)} 个单独的停步点。对 {checks[1]} 处需自行确认的采集点，已逐一检查同材料的其他去处，共 {checks[2]} 种材料。空白进度下每个都能提供有路线的替代点。具体可选项取决于你的角色和当前筛选。\n")
    labels={r['id']:r['name'] for r in item['rows']}
    def name_of(i):
        r=item['fields'][i-item['base']]
        return labels.get(r[5],r[6])
    missing=sorted(compiled['untraced'])
    def note(i):
        return item['fieldNotes'][item['fields'][i-item['base']][0]]
    assert all(note(i)['text'].strip() for i in missing)
    group=collections.Counter((name_of(i),N[N[i]['near']]['name'].split('｜')[0],note(i).get('spot',''))for i in missing)
    assert all(label and place for label,place,spot in group)
    report['manualPins']=[dict(pin=i,material=name_of(i),near=N[N[i]['near']]['name'],hint=note(i)['text'])for i in missing]
    add(f"### 仅有位置的 {len(missing)} 个采集点\n")
    add(f"这 {len(set(n for n,p,s in group))} 种材料均有其他获取点。在「筛选 → 点位来源 → 只看尚无参考线的采集点」里查材料，详情按 X / □ 换点。下表的赐福只用于辨认大致区域，可能隔着楼层或障碍。[同材料换点](work/same-material.png) · [手柄操作](work/pad-material.png) · [停步示例](work/siofra-halt.png) · [只有标记时的提示](work/no-route.png)。\n")
    add('| 材料 | 附近赐福或地名 | 标记方位 | 需自行找路 |')
    add('| --- | --- | --- | ---: |')
    for (label,place,spot),n in sorted(group.items()):
        add(f"| {label} | {place} | {spot or '见点位说明'} | {n} |")
    add('')
    add('## 手柄、3D 导航与资料检查\n')
    add(f"- 手柄。{tested[1]} 项模拟按键、映射、长按和界面检查通过。另在桌面组件和浏览器里测试选目标、拼音首字母搜索、切地图、看预览和换采集点。")
    add(f"- 导航。隔离环境中 {m[1]} 个场景全部收到路线，覆盖壶村、城堡、洞窟、地下、幽影地区和特殊动作等。{len(stops)} 个停步点的路线终点与设定站位相比，最大偏差 {maxgap:.2f} 米，最大垂直偏差 {maxdy:.2f} 米。此数值只衡量规划器与设定坐标的一致性。")
    add(f"- 机关与楼层。从校舍内的教室出发，[水车底层](work/wheel-preview.png)的 {len(wheel)} 个目标均保留乘轮动作，终点高度落在底层。另检查了两处灵魂气流、[威达姆墓地机关前的停步点](work/wyndham-stop.png)与[王室赏月地的通路要求](work/moongazing-firefly.png)。")
    add(f"- 桌面和启动检查。局外从指定位置重算了 9 组路线。两种入口只运行预检，部署和隔离环境分别校验 {engine[0]['manifestChecked']} 个组件。已检查寻路暂停、释放与恢复，未连接游戏验证。")
    add(f"- 资料。{len(book['nodes']):,} 条攻略，{len(book['routes'])} 条任务线，{len(book['alerts'])} 组提醒，{len(book['graces'])} 个赐福，{len(book['frames'])} 张室内地图坐标表，{len(item['rows']):,} 个图鉴条目。已检查存档事件数据与进度规则的读取。标志位存在不代表事件含义或所有分支都已实机证实。")
    add(f"- 视频。{source['segments']} 段视频包含全部 {source['districts']} 集分区攻略，按约两秒一帧抽样、识别文字，再编写中文手记。核对 {source['districtSamples']+source['otherSamples']:,} 帧的索引、{source['chapters']} 个章节、{source['times']:,} 个目标时间点和 {source['mapLinks']:,} 个地图关联。逐一打开本机[分集目录](work/video-index.png)核对跳转链接，并在史东薇尔城测试[按片中时间开始引导](work/video-follow.png)。没有完整听写每段解说，时间定位可能略有偏差。\n")
    add(f"共通过 {sum(len(s['tests'])for s in suites.values())} 组自动测试，另附导航通信和组件校验记录。可核对[测试项目、性能数据与版本摘要](credits/offline-check.json)，或查看[操作说明](使用说明.md)和[资料来源与重建步骤](资料与实现.md)。")
    output='\n'.join(lines)+'\n'
    verify_links(output)
    (ROOT/'credits/offline-check.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    (ROOT/'离线验收.md').write_text(output,encoding='utf8')
    print('PASS',len(artifacts),'artifacts',sum(len(s['tests']) for s in suites.values()),'suite checks',m[1],'simulations',counts)
    print('PASS zoom summaries',[(k,v['p95'],v['longest'],v['slow'],v['settled'])for k,v in zooms.items()])
if __name__=='__main__':summary()
