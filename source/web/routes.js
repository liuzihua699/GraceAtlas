function makeRoutes(){
 const mode=routePage||prefs.mode,list=J.stages[mode],job=planResult.forMode(mode);
 let html='<div class="list-page"><h2>旅程</h2><p class="lead mt8">里程碑用来推断下一站，物品和人物各自判断。</p></div><div class="mt">'+modeSelector()+'</div>';
 if(job){
  html+='<article class="hero"><span class="eyebrow">'+icon('route')+'推荐行程</span><h2 class="mt8">'+esc(job.label)+'</h2><p>'+esc(job.note)+'</p>';
  if(job.warning)html+='<div class="mt8 small alerttext">'+icon('alert',14)+' '+esc(job.warning)+'</div>';
  html+=riskLink(job.index,true);
  html+=button('follow-plan',icon('arrow',17)+'继续引导','primary mt full')+'</article>';
 }
 if(mode==='region'){
   html+='<p class="mini mt">按原区域顺序图梳理，穿插了 4 处选去区域。此页显示地点和关键战，完整清单可在地图筛选。</p>';
   html+='<a class="link mt8" href="https://www.bilibili.com/opus/933022013786685463" target="_blank" rel="noopener noreferrer">查看区域顺序原图 '+icon('open')+'</a>';
 }
 html+=titlebar(line('flag','全部阶段'),list.length+' 段');
 let order=0;
 list.forEach((a,i)=>{
  const ids=a.path.map(ref),complete=ids.every(model.done),current=job?.tag===mode&&job.stage===i;
  const no=a.optional?'支':String(++order).padStart(2,'0');
  const v=complete?'已记录里程碑':current?'当前建议':a.optional?'选去区域':ids.length+' 个路标';
  html+=button('stage','<span class="badge number '+(complete?'good':current?'target':'')+'">'+(complete?icon('check'):no)+'</span><span class="column"><strong class="'+(current?'gold':'')+'">'+esc(a.label)+'</strong><span class="sub">'+esc(v)+'</span></span>'+icon('right',15),'linkrow',mode+'.'+i);
 });
 html+=button('endings',icon('book')+'六种结局与前置条件','secondary mt full')+button('choices',icon('route')+'查看互斥选择','soft mt8 full');
 return html;
}
function makeNpcs(){
 if(!npc){
  const groups=[...new Set(data.routes.map(r=>r.group))];
  const all=[...model.routeStates.values()];
  const visible=all.filter(s=>!filterSub||filterSub==='active'&&s.stage&&!s.stop&&!s.ended||filterSub==='risk'&&model.alerts.some(a=>a.route===s.r.id)||filterSub==='done'&&s.ended||filterSub==='stop'&&s.stop||s.r.group===filterSub);
  let html='<div class="list-page"><h2>人物与支线</h2><p class="lead mt8">'+all.length+' 条路线 · '+data.routes.reduce((s,a)=>s+a.steps.length,0)+' 个步骤</p></div>'+
   '<div class="row mt"><select id="npcGroup" aria-label="支线区域或状态" class="spread">'+
   [['','全部支线'],['active','已开始'],['risk','可能错过'],['stop','路线有变化'],['done','已到结尾'],...groups.map(t=>[t,t])].map(([k,t])=>'<option value="'+esc(k)+'" '+(filterSub===k?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select>'+
   button('choices',icon('route')+'分支','soft')+'</div>';
  if(model.alerts.length&&!filterSub)html+=titlebar(line('alert','接近时留意'),'',button('alerts','全部 '+model.alerts.length+' 条','link'))+
      model.alerts.slice(0,2).map(a=>button('alert','<span class="column"><strong class="alerttext">'+esc(a.short)+'</strong><small>'+esc(a.where[0])+'</small></span>'+icon('right',15),'between full mb',a.id)).join('');
  html+=titlebar(line('npc','支线目录'),visible.length+' 条')+visible.slice(0,limits.npc).map(s=>npcRow(s)).join('');
  if(visible.length>limits.npc)html+=button('more','显示更多人物','soft mt full','npc');
  if(!visible.length)html+='<div class="empty">当前分类中没有支线。</div>';
  return html;
 }
 const q=model.routeStates.get(npc),r=q.r,j=stepView>=0?stepView:q.offer,s=r.steps[j];
 const d=q.rules.find(a=>!a.stop);
 let html=button('back-npc',icon('back')+'人物目录','link')+
   '<div class="between mt8"><h2>'+esc(r.name)+'</h2>'+tag(r.group)+'</div><div class="mt8 between"><small>推断进度 '+q.stage+' / '+r.steps.length+'</small>'+tag(q.stop?'路线变化':q.ended?'已到结尾':q.read?'有存档记录':'可手动跟随',q.stop?'alerttext':'good')+'</div>'+
   '<div class="progress"><i style="width:'+100*q.stage/r.steps.length+'%"></i></div>';
 if(q.stop)html+=tipBox(q.stop.body,true,q.stop.short);
 if(d)html+=tipBox(d.body,false,d.short);
 if(s){
  const previous=j<q.stage||q.evidence[j];
  html+='<article class="hero mt"><span class="eyebrow">'+icon('flag',15)+'第 '+(j+1)+' 步 · '+esc(s.where[0])+'</span><h2 class="mt8">'+esc(s.title)+'</h2><p>'+esc(s.body)+'</p>';
  if(s.hint)html+='<p><em>提示</em> '+esc(s.hint)+'</p>';
  if(s.caution)html+=tipBox(s.caution,true);
  if(s.basis==='grace')html+='<p>先引导到附近赐福，抵达后按以上提示继续。</p>';
  if(s.basis==='near')html+='<p>地图标在附近地标，人物所在位置随任务阶段变化。</p>';
  html+='<div class="row mt">'+button('track-step',icon('arrow')+(previous?'重访此处':'跟随这一步'),'primary spread',j)+button('inspect',icon('focus'),'secondary',s.pin,'在地图上查看')+'</div>';
  if(q.manual[j])html+=button('step-reset','撤销手动记录','link mt8',j);
  else if(!q.evidence[j])html+='<div class="actiongrid">'+button('step-yes',icon('check',15)+'手动完成','soft',j)+button('step-skip',icon('skip',15)+'暂时跳过','soft',j)+'</div>';
  else html+='<div class="small mt8 good">已读取到相应事件</div>';
  html+='</article>';
 }else html+=tipBox(r.finish||'当前路线已经结束。',false,'路线结尾');
 html+=titlebar(line('list','全部步骤'),'',stepView>=0?button('step-now','当前一步','link'):'');
 for(const [k,t] of r.steps.entries()){
  const complete=q.evidence[k]||q.manual[k]==='yes';
  html+=button('view-step','<span class="badge number '+(complete?'good':k===j?'target':'')+'">'+(complete?icon('check',16):q.manual[k]==='skip'?icon('skip',15):k+1)+'</span>'+
  '<span class="column"><strong class="'+(k===j?'gold':'')+'">'+esc(t.title)+'</strong><span class="sub">'+esc(t.where[0]+' · '+(q.evidence[k]?'事件已触发':q.manual[k]==='yes'?'手动完成':q.manual[k]==='skip'?'已跳过':k<q.stage?'阶段已过，未单独核实':k===q.offer?'当前建议':'后续步骤'))+'</span></span>'+icon('right',15),'linkrow',k);
 }
 if(r.links?.length)html+=titlebar(line('people','相关人物'))+r.links.map(k=>npcRow(model.routeStates.get(k))).join('');
 return html;
}
function urlFor(v,sec=0){return 'https://www.bilibili.com/video/'+v.bv+'/?p='+v.part+(sec?'&t='+Math.floor(sec):'')}
function videoLink(v,caption,seconds=0,cls='link'){
 return '<a class="'+cls+'" href="'+esc(urlFor(v,seconds))+'" target="_blank" rel="noopener noreferrer">'+esc(caption)+' '+icon('open',14)+'</a>';
}
function videoRow(v){
 const label=v.i<3?'':v.i>78?'P'+String(v.part).padStart(2,'0'):'第 '+(v.i-2)+' 集';
 return button('video','<span class="badge square gold">'+icon('play',17)+'</span><span class="column"><strong>'+esc(v.name)+'</strong><span class="sub">'+esc([label,v.area||groups[v.group],duration(v.duration),v.clip.length?v.clip.length+' 处定位':''].filter(Boolean).join(' · '))+'</span></span>'+icon('right',15),'linkrow',v.i);
}
function makeVideos(){
 if(chapter<0){
  const set=videos.filter(v=>v.group===videoSection),who=['jnnp 与晚安西西丶','迪克bro','紫雨carol','紫雨carol'][videoSection];
  return '<div class="list-page"><h2>视频攻略</h2><p class="lead mt8">跳转到哔哩哔哩原片，地图和笔记可离线使用。</p></div>'+
   '<div class="chips mt">'+groups.map((g,i)=>button('v-group',g,'chip '+(videoSection===i?'on':''),i)).join('')+'</div>'+
   titlebar(line('play',who),set.length+' 集')+set.slice(0,limits.video).map(videoRow).join('')+
   (set.length>limits.video?button('more','显示更多分集','soft mt full','video'):'');
 }
 const v=videos[chapter];
 let html='<div class="between">'+button('back-vid',icon('back')+'返回目录','link')+'<small>'+duration(v.duration)+'</small></div>'+
 '<h2 class="mt">'+esc(v.name)+'</h2><div class="mt8">'+videoLink(v,'查看原视频')+'</div>';
 if(v.tip)html+='<p class="mt">'+esc(v.tip)+'</p>';
 if(v.marks.length)html+=titlebar(line('clock','视频章节'))+v.marks.map(([s,t])=>'<div class="tableline"><span class="gold">'+duration(s)+'</span>'+videoLink(v,t,s)+'</div>').join('');
 if(v.clip.length){
  html+=titlebar(line('play','按片中时间'),v.clip.length+' 个点位')+
   button('follow-clip',icon('route')+(v.clip.length>1?'按视频顺序引导':'引导到演示地点'),'primary mt8 full')+
   '<p class="mini mt8">按画面文字和场景估算，跳转通常提前约 8 秒。点地点看地图，点时间看原片。下方另附同区域的推荐目标。</p>'+
   '<details class="timepins mt8"><summary>展开本集时间点</summary>'+v.clip.map(i=>'<div class="tableline">'+
     button('inspect',icon(model.done(i)?'check':'pin',14)+esc(N[i].name),'spread',i)+videoLink(v,'约 '+duration(v.moments[i]),v.moments[i])+'</div>').join('')+'</details>';
 }
 html+=titlebar(line('pin',v.pins.length>1?'关联目标':'本集参考点'));
 if(v.pins.length>1)html+=summaryBar(v.pins,'目标进度')+button('follow-chapter',icon('arrow')+'按地图清单连续引导',v.clip.length?'secondary mt full':'primary mt full')+'<div class="mini mt8">含相关地点和补充目标，顺序可能与原片有别。遇到分支选择时请先看风险提示。</div>';
 html+=v.pins.map(i=>row(i)).join('');
 return html;
}
