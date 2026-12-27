let lastFocus=null;
function modal(title,content,wide=false){
 preview?.dispose?.();preview=null;
 if(studyJob&&!content.includes('id="studyTime"'))endStudy();
 if($('scrim').hidden)lastFocus=document.activeElement;
 const dlg=$('dialog');dlg.classList.toggle('wide',wide);
 fill(dlg,'<div class="popup-head between"><h2>'+esc(title)+'</h2>'+ib('close-modal','close','关闭对话框')+'</div>'+content);
 dlg.setAttribute('aria-label',title);show('scrim');dlg.scrollTop=0;dlg.focus();Pad.refresh();
}
function hideModal(){
 if($('scrim').hidden)return;
 Pad.endScope();Pad.dismiss();endStudy();
 preview?.dispose?.();preview=null;show('scrim',false);fill('dialog','');
 if(lastFocus?.isConnected)lastFocus.focus({preventScroll:true});lastFocus=null;Pad.refresh();
}
function saveDialog(){
 if(desk)return desk.saves();
 const live=game;
 const msg=live?(signal.ready?'读自本次离线游戏。切换角色后自动更新。':'等待本次离线角色载入，连接后自动识别存档槽。'):native?(fileInfo.name&&!fileInfo.auto?'已选用指定文件。需要跟随最新的标准存档时，可在下方恢复自动选择。':'自动查找最近更新的标准存档。可手动更换为 .co2 或备份。'):'直接选择 ER0000.sl2，或把文件拖到页面上。只在本机读取。';
 let html='<p class="mb">'+esc(msg)+'</p>';
 if(!live)html+=button('choose-save',icon('save',27)+'<strong>选择 PC 存档</strong><small>ER0000.sl2　·　.co2　·　.bak</small>','dropzone');
 if(fileInfo.name){
  html+='<div class="between mb"><div class="column spread"><b class="full truncate">'+esc(fileInfo.name)+'</b><small>'+esc(fileInfo.watch?'自动重读已开启':'本次读取')+'　'+new Date(fileInfo.changed).toLocaleString('zh-CN')+'</small></div>'+
     (live?'':button('refresh',icon('reload',16)+(fileInfo.watch?'重读':'重新选择'),'soft'))+'</div>';
 }
 if(native&&!live&&!fileInfo.auto)html+=button('default-save','自动选择最新的标准存档','soft full mb');
 if(live&&signal.ready)html+=tipBox(sample.name+' · Lv. '+sample.level+' · 第 '+(sample.cycle+1)+' 周目',false,'当前角色');
 if(!live)slots.forEach((s,i)=>{
    const placed=A.project(data,s.map,s.xyz),grace=index.grace.get(data.rests?.[s.rested]);
    const where=placed?'已定位':grace&&s.flags?.[grace[1]]?'休息赐福':'暂无坐标';
    html+=button('pick-slot','<span class="badge number">'+(s.slot+1)+'</span><span class="column"><strong>'+esc(s.name)+'</strong><small>Lv. '+s.level+' · 第 '+(s.cycle+1)+' 周目　'+duration(s.playTime)+' · '+where+'</small></span>'+ 
     (sample.slot===s.slot?icon('check'):icon('right')),'slot '+(sample.slot===s.slot?'on':''),i);
 });
 if(!live&&positionNotice())html+=tipBox(positionNotice(),false,'当前角色的定位');
 if(issues.length)html+=tipBox(issues.join('。'),true,'以下角色尚未读取');
 if(!live)html+='<div class="note mt"><strong>存档通常在哪里</strong>'+
   (native?'打开数字文件夹，选用 <b>ER0000.sl2</b>。':'先点“复制路径”，再点“选择 PC 存档”。在文件窗口依次按 <b>Alt + D</b>、<b>Ctrl + V</b>、回车。打开数字文件夹，选 <b>ER0000.sl2</b>。')+
   '<div class="save-path"><code id="saveLocation">'+esc(saveFolder)+'</code>'+button('copy-folder','复制路径','soft')+'</div>备份只反映备份当时的状态。</div>';
 if(!native&&!live){
   html+='<p class="mini mt">这里读取一次进度。需要自动跟踪 AppData 里的原存档时，双击同目录「局外攻略-赐福行旅.bat」。不会启动游戏。</p>';
   if(window.showOpenFilePicker)html+='<details class="mt"><summary class="small gold">其他目录的自动重读</summary><p class="mini mt8">仅用于浏览器允许持续读取的普通目录。如果提示文件夹包含系统文件，取消后使用上方的“选择 PC 存档”。</p>'+button('watch-save','授权自动重读','soft full mt8')+'</details>';
 }else html+='<p class="mini mt">不写入游戏存档，不上传文件。存档仍在写入时会等下一次校验。</p>';
 if(slots.length&&!live)html+=button('manual','改用手动探索','soft full mt');
 modal('存档与角色',html);
}
function helpDialog(){
 if(desk)return desk.help();
 modal('行旅手册',
 '<p>从左侧选择要走的路线。地图上带数字的是重叠目标，点击展开。可以搜索中文、拼音和首字母。点人物头像查看完整对话顺序。</p>'+
 titlebar(line('route','查看三维导航'))+
 '<p>用独立的离线 3D 启动器进入游戏。在无边框窗口模式下长按 View 或按 F6 打开行旅。按 Y 切换到地图，按 A 选择单个地点即可送出目标。轻按 View 或按 F6 返回游戏，沿地面标记走。跨图时先传送到详情里的赐福，等待重算。</p>'+
 button('example',icon('route')+'试走壶村等 '+exampleCount+' 条离线路线','primary mt full',7)+
 '<p class="mini mt8">已收录 '+cachedPaths.count.toLocaleString('zh-CN')+' 个目标的赐福出发路线，含 '+cachedPaths.walk.toLocaleString('zh-CN')+' 条地形步行估算和 '+cachedPaths.branches.toLocaleString('zh-CN')+' 条末段估算。另有 '+cachedPaths.accessCount+' 段入口路线。单独列出 '+cachedPaths.manoeuvreCount+' 个目标和 '+cachedPaths.manoeuvreDoors+' 个入口的动作估算。另为 '+cachedPaths.near+' 个目标和 '+cachedPaths.nearDoors+' 个入口提供仅到附近的步行参考。打开三维预览，按图下方的分段走法跳到相应转弯和动作。存档位置在同一层且靠近唯一路段时，可查看沿线剩余距离。'+(native&&!game?'也可以从角色存档位置重新算路。':'')+'</p>'+
 '<div class="note mt">局外页面读取的是上次落盘进度。3D 显示依赖本次启动的离线游戏和导航组件。室内同一平面位置可能分属不同楼层，遇到未开放的门先核对机关。</div>'+
 titlebar(line('map','操作'))+button('pad-config','手柄按键表与偏好','secondary mb full')+
 [['/','搜索地图和攻略'],['Esc','返回上一级或关闭面板'],['← →','在目标之间切换，地图获得焦点时改为平移'],['F6','显示行旅或返回游戏'],['F7','跳过当前步骤，继续自动引导'],['F8','切换小提示窗']].map(([k,v])=>'<div class="tableline"><kbd>'+k+'</kbd><span>'+v+'</span></div>').join('')+
 titlebar(line('check','进度怎么判定'))+
 '<p>存档事件、完整采集标记、商店库存和指定的到达区域用于跟踪。已进入后段能推断路线进度，不能确认前段物品都拿到了。人物对话可能随游戏阶段变化，分支偏好只影响攻略建议。</p>'+
 '<p class="mt8">共 '+allIds.length+' 个攻略步骤，其中 '+allIds.filter(i=>N[i].xyz).length+' 个有三维目标。图鉴另有 '+(N.length-allIds.length)+' 个参考位置与采集点。统计合并了重复的单一检测条件。通关和全收集可能需要多个周目。</p>'+
 titlebar(line('book','本地资料与来源'))+
 '<p>原始目标、检测和地面路线使用 <a href="https://github.com/jnnpsubm/WitcherGuide-EldenRing-Dev/releases/tag/v0.2.34-alpha" target="_blank" rel="noreferrer">女巫的指引 0.2.34</a>。背景引用本机已有地图文件。事件区索引与依赖授权见 GraceAtlas / credits。点视频链接时才会由浏览器打开原站。</p>'+
 '<p class="mt8">迪克bro 的 76 集按约两秒一次抽取画面。紫雨carol、晚安西西丶和 jnnp 的攻略中已有 '+videoData.stats.otherParts+' 段做了同样的检查。地点和物品时间由画面文字估算，仅供定位。未收录视频、原声或整段字幕。</p>',true);
}
function choicesDialog(id=''){
 let html='<p>偏好只调整行旅的提示和筛选。游戏里已决定的选择优先，未确认前不替你选。</p>';
 for(const c of data.choices.filter(q=>!id||q.id===id)){
  html+=titlebar(line('route',c.title))+'<p class="mini mb">'+esc(c.warning)+'</p>';
  for(const a of c.options){
   html+=button('choice','<span class="column"><strong>'+esc(a.title)+'</strong><small>'+esc(a.summary)+'</small></span>'+
    (model.decisions[c.id]===a.id?icon('check'):''),'slot '+(model.decisions[c.id]===a.id?'on':''),c.id+'|'+a.id+'|'+id,'',model.locked[c.id]?'disabled':'');
  }
  if(!model.locked[c.id])html+=button('choice','暂不决定','link',c.id+'||'+id);
  else html+=tag('游戏已决定','good');
 }
 modal('剧情分支',html,true);
}
function basisDialog(){
 const job=nextPlan(),b=J.explain(model,planResult,job);
 if(!b)return toast('当前行程已到终点，可到旅程里查看其他区域。');
 const target=N[b.idx],route=cachedPaths.at(b.idx),start=b.start;
 let html='<div class="eyebrow">'+icon('grace',16)+esc(b.label)+'</div>'+
   '<h2 class="mt8">'+esc(job.decision?'确认结局条件':target.name)+'</h2>';
 if(b.goal)html+='<p class="mt8">'+esc(b.goal)+'</p>';
 if(b.urgent.length)html+=riskLink(b.idx,true);
 if(b.passed.length||b.skipped.length){
   html+=titlebar(line('check','本次参考的进度'));
   for(const j of b.passed)html+=row(j,'inspect','','',model.state[j]==='read'?'已读取 · '+N[j].area:'手动完成 · '+N[j].area);
   for(const j of b.skipped)html+=row(j,'inspect','','','已跳过 · 不计入完成');
 }else if(sample.slot<0)html+=tipBox('按手动勾选和路线顺序推荐。可以在读取存档后切换角色。');
 else html+=tipBox('根据这位角色可以识别的阶段和路标推荐。单独拾取、对话和分支进度仍要逐项核对。');
 html+=titlebar(line('route','这一段怎么走'))+'<p>'+esc(b.route)+'</p>';
 if(b.crossLayer)html+=tipBox('目标在「'+layers[model.pin(b.idx)[0]][0]+'」。先传送到同一图层的赐福，或按上方说明找入口。');
 if(start!=null)html+=row(start,'inspect','','',b.opened?'已开启 · 可以从这里出发':'出发点参考 · 还没有确认开启');
 if(route&&!game)html+=button('path-view',icon('route',16)+' 从'+esc(shortPlace(N[route[0]]))+(route[6]?'估算到附近':route[4]?'查看估算路线':'预览路线'),'soft full mt8',b.idx);
 if(b.following.length&&!job.decision)html+=titlebar(line('flag','接下来经过'))+b.following.map(i=>row(i)).join('');
 html+=button('basis-follow',icon(job.decision?'book':'arrow',17)+(job.decision?'查看结局条件':'跟随当前建议'),'primary full mt');
 modal('推荐依据',html);
}
function stageDialog(k){
 let [a,j]=k.split('.'),s=J.stages[a][Number(j)];
 const ids=s.path.map(ref);
 modal(s.label,'<p>'+esc(s.note)+'</p>'+tipBox(s.warning,true)+titlebar(line('pin','途经目标'))+ids.map(i=>row(i)).join('')+
  titlebar(line('people','相关支线'))+s.side.map(r=>npcRow(model.routeStates.get(r))).join(''));
}
function configDialog(){
 modal('导航设置','<p>地面引导样式</p><select id="styleSel" class="full mt8">'+[['starry_grace','星光引导'],['cyan_arrows','青色箭头'],['grace_guidance','赐福引导'],['grace_particles','金色粒子'],['off','关闭路线']].map(([k,t])=>'<option value="'+k+'" '+(prefs.style===k?'selected':'')+'>'+t+'</option>').join('')+'</select>'+
   '<label class="check mt"><input id="auto" type="checkbox" '+(prefs.auto?'checked':'')+'>完成后自动继续当前路线</label>'+
   '<label class="check"><input id="riskStop" type="checkbox" '+(prefs.riskStop?'checked':'')+'>自动切换到不可逆节点或已知支线冲突时暂停引导</label>'+
   '<label class="check"><input id="clickNav" type="checkbox" '+(prefs.clickNav?'checked':'')+'>游戏中点击单个地图目标即开启导航</label>'+
   '<label class="check"><input id="autoEntry" type="checkbox" '+(prefs.autoEntry?'checked':'')+'>游戏中自动衔接附近的入口、气流与换层路线</label>'+
   (!game?'<label class="check"><input id="webClick" type="checkbox" '+(prefs.webClick?'checked':'')+'>局外地图单击目标即跟随，显示可用参考线</label>':'')+
   tipBox('自动推进只用于已开始的旅程、人物或清单。自由点选的单个地图目标完成后会停止。')+
   button('pad-config',icon('gear',17)+'手柄与按键提示','primary mt full')+button('omit','设置连续收集类型','secondary mt8 full'));
}
function omitDialog(){
 modal('连续收集偏好','<p class="mb">取消勾选后，附近和分集连续导航会略过这类目标。地图仍可查看它们，已完成数量不会改变。</p>'+
  Object.entries(kinds).map(([k,[name,sym,color]])=>'<label class="switchrow"><input type="checkbox" data-omit="'+k+'" '+(prefs.omit.includes(k)?'':'checked')+'><span style="color:'+color+'">'+icon(sym,17)+'</span><span>'+name+'</span><small>'+index.cats.get(k).length+' 条</small></label>').join('')+
  button('close-modal','完成','primary full mt'));
}
function riskDialog(k){
 const [key,here]=k.split('|'),list=model.risksAt(+key,!!here);
 const title=N[+key]?.name||'下一站';
 let html='<p class="mb">前往 '+esc(title)+' 前，可先检查以下支线。先去处理支线时，行旅会保留原路线，之后可从首页或快捷菜单继续。</p>';
 for(const a of list){
   const s=model.routeStates.get(a.route);
   html+=tipBox(a.body,true,a.short)+npcRow(s);
   if(s.next&&!s.stop&&!s.ended)html+=button('risk-npc',icon('arrow',16)+'先跟随 '+esc(s.r.name),'secondary full mt8',a.route);
 }
 modal('出发前核对',html||'<p>目前没有待处理的提示。</p>');
}
function alertDialog(id=''){
 const list=model.alerts.filter(a=>!id||id===a.id);
 modal('容易错过的步骤',list.map(a=>tipBox(a.body,true,a.short)+npcRow(model.routeStates.get(a.route))).join('')||
 '<p>当前未匹配到可验证的提醒。仍请在推进关键节点前核对分支。</p>');
}
