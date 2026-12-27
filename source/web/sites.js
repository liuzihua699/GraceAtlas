// Each counted objective belongs to exactly one playable space. Outdoor
// landmarks and indoor floors may share a map projection, never a checklist.
const spaces=new Map(Object.entries(data.sites).map(([key,[name,py]])=>[key,{
 key,name,out:key.startsWith('out/'),tokens:[A.fold(name),...py.split(' ')],all:[],guide:[],sections:new Map(),episodes:[]
}]));
const zoneAt=[],surfaceGraces=data.graces.map(g=>N[g[2]]).filter(n=>A.inWorld(n.block));
function surfaceKey(pos,hint){
 if(spaces.has('out/'+hint))return 'out/'+hint;
 let best=Infinity,key='';
 for(const n of surfaceGraces){
  const v=A.distance(n.p,pos);
  if(v<best){key='out/'+n.area;best=v}
 }
 return key;
}
for(const n of N){
 const block=A.pin3(n).block;
 const key=A.inWorld(block)?surfaceKey(n.p,n.area):block;
 if(!spaces.has(key))throw new Error('地图区域与目标无法对应 '+n.i);
 zoneAt[n.i]=key;
}
for(const i of pointGroups.all){
 const s=spaces.get(zoneAt[i]),n=N[i];
 s.all.push(i);
 if(n.extra)continue;
 s.guide.push(i);
 if(!s.sections.has(n.module))s.sections.set(n.module,[]);
 s.sections.get(n.module).push(i);
}
for(const v of videos){
 if(!v.pins.length)continue;
 const s=spaces.get(zoneAt[v.pin]);if(!s)continue;
 const hits=v.pins.filter(i=>zoneAt[i]===s.key).length;
 if(hits>=3)s.episodes.push([v.i,hits]);
}
for(const s of spaces.values()){
 s.layer=N[s.guide[0]??s.all[0]]?.p[0]??0;
 s.title=(s.out?'野外 · ':'')+s.name;
 s.episodes.sort((a,b)=>b[1]-a[1]);
 s.approach=s.out?-1:s.guide.find(i=>portals.options(i).length)??-1;
 s.parts=[...s.sections].filter(([key,ids])=>ids.length>=3);
}
const segmentNames=[];
for(const s of spaces.values()){
 for(const [id,ids]of s.sections){
   if(ids.length<2||s.sections.size===1)continue;
   const name=data.modules[id],keys=[A.fold(name),...(data.moduleKeys?.[id]||'').split(' ')];
   if(name?.includes('｜'))keys.push(A.fold(name.split('｜')[1]));
   if(!name)continue;
   segmentNames.push({s,name,keys:keys.filter(Boolean),ids,id});
 }
}
const placesInOrder=[...spaces.values()].filter(s=>s.all.length).sort((a,b)=>(a.guide[0]??Infinity)-(b.guide[0]??Infinity));
function currentSpace(){
 const placed=model.precise?sample.map:N[model.rested?.[2]]?.block;
 if(!placed)return null;
 if(A.inWorld(placed)){
   const near=N[model.nearest?.[2]];
   return spaces.get(surfaceKey(model.pos,A.inWorld(near?.block)?near.area:''))||null;
 }
 return spaces.get(placed.slice(0,9)+'_00')||null;
}
function siteLine(s,here=false,wide=false){
 const q=model.summary(s.guide),extra=s.all.length-s.guide.length;
 const left=s.guide.filter(i=>model.actionable(i)).length;
 const text=(here?'当前 · ':'')+(left?'待探索 '+left:'待探索 0')+(q.skip?' · 跳过 '+q.skip:'')+(extra&&wide?' · 补充 '+extra:'');
 return button('site','<span class="badge '+(here?'good':'square')+'">'+icon(s.out?'map':'relief',16)+'</span><span class="column"><strong>'+esc(s.title)+'</strong><span class="sub">'+esc(text)+'</span></span>'+
  tag(q.count+' / '+q.total,q.total&&q.count===q.total?'good':'')+icon('right',15),'linkrow',s.key);
}
function siteQuery(text){
 const q=A.fold(text).toLowerCase();if(!q)return '';
 const matches=placesInOrder.filter(s=>s.tokens.some(t=>t.includes(q)));
 const sorted=matches.sort((a,b)=>Number(b.tokens.includes(q))-Number(a.tokens.includes(q)));
 const routes=q.length>1?segmentNames.filter(r=>r.keys.some(t=>t.includes(q))&&!matches.includes(r.s)).sort((a,b)=>Number(b.keys.includes(q))-Number(a.keys.includes(q))||b.ids.length-a.ids.length):[];
 if(!matches.length&&!routes.length)return '';
 return titlebar(line('relief','地点与路线'),(matches.length+routes.length)+' 条')+sorted.slice(0,3).map(s=>siteLine(s)).join('')+
  routes.slice(0,Math.max(0,3-sorted.length)).map(r=>button('site-part','<span class="badge square">'+icon('route',16)+'</span><span class="column"><strong>'+esc(r.name)+'</strong><small>'+esc(r.s.title)+' · '+r.ids.length+' 个目标</small></span>'+icon('right',16),'linkrow',r.s.key+'|'+r.id)).join('');
}
let siteScope='all';
function listSpaces(scope=siteScope){
 siteScope=scope;
 const here=currentSpace();
 const list=placesInOrder.filter(s=>scope==='all'||scope==='field'&&s.out||scope==='room'&&!s.out||
  scope==='begun'&&s.guide.some(model.done)&&s.guide.some(model.actionable)||scope==='dlc'&&s.layer===2);
 const counts=sites=>sites.reduce((n,q)=>n+q.guide.length,0);
 let html='<div class="segments mt">'+[['all','全部'],['room','城与地牢'],['field','野外'],['dlc','幽影之地'],['begun','已探索']].map(([k,v])=>button('sites',v,k===scope?'active':'',k)).join('')+'</div>'+
 '<p class="mini mt8">'+list.length+' 处 · '+counts(list)+' 个攻略目标。按所在地图分别统计，补充采集点单列。可在主搜索框输入地名或拼音首字母。</p>';
 if(here&&list.includes(here))html+=siteLine(here,true,true);
 const parts=new Map();
 for(const s of list){
   if(s===here)continue;
   const n=N[s.guide[0]??s.all[0]],zone=n.area;
   if(!parts.has(zone))parts.set(zone,[]);
   parts.get(zone).push(s);
 }
 for(const [zone,rows]of parts){
   if(rows.length>1||rows[0].name!==zone)html+=titlebar(line('map',zone),rows.length+' 处');
   for(const s of rows)html+=siteLine(s,false,true);
 }
 if(!list.length)html+='<p class="empty">这里会列出已完成部分目标、仍有地点可去的区域。</p>';
 modal('地点清单',html,true);
}
function currentList(){
 const here=currentSpace();
 if(!here)return listSpaces();
 visitSpace(here.key);
}
function visitSpace(key,segment=''){
 const s=spaces.get(key);if(!s)return;
 hideModal();resetFilters();filter.site=key;
 if(s.sections.has(segment))filter.section=segment;
 listMode=s.out?'near':'order';
 const ids=filter.section?s.sections.get(filter.section):s.guide;
 if(!ids.some(i=>['todo','wait','choose'].includes(model.state[i])))filter.states='any';
 tabTo('list');
 const focus=visibleList.find(i=>model.actionable(i))??visibleList[0]??s.all[0];
 if(focus!=null)atlas.fitPins(visibleList,focus);
}
function siteTools(s){
 if(!s)return '';
 const group=filter.section?s.sections.get(filter.section):s.guide;
 const summary=model.summary(group),extras=s.all.length-s.guide.length;
 let html='<div class="mt">'+summaryBar(group,'攻略目标')+'</div>'+
  '<div class="between mt8"><small>自动 '+summary.auto+' · 手动 '+summary.manual+' · 跳过 '+summary.skip+'</small>'+
  button('sites','换地点 '+icon('right',13),'link')+'</div>';
 if(s.parts.length&&s.sections.size>1){
   const label=key=>s.out?data.modules[key]:(data.modules[key]||'').replace(/^.+?｜/,'');
   html+='<select class="full mt8" id="sitePart" aria-label="地点内的探索路线"><option value="">全部路线</option>'+
    [...s.sections.entries()].map(([k,v])=>'<option value="'+esc(k)+'" '+(filter.section===k?'selected':'')+'>'+esc(label(k))+'　'+model.summary(v).count+' / '+v.length+'</option>').join('')+'</select>';
 }
 if(!filter.section&&extras)html+='<div class="segments mt8">'+button('site-source','攻略 '+s.guide.length,filter.source==='guide'?'active':'','guide')+
   button('site-source','含补充 '+s.all.length,filter.source==='all'?'active':'','all')+'</div>';
 const featured=s.episodes.find(([i])=>videos[i].group===1)||s.episodes[0];
 if(s.approach>=0||featured){
   html+='<div class="between mt8">'+(s.approach>=0?button('access',icon('route',16)+'找入口','link',s.approach):'')+
    (featured?button('video',icon('play',16)+'相关视频','link',featured[0]):'')+'</div>';
 }
 return html;
}
