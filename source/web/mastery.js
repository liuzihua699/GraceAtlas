const Goal=AtlasGoals,smithData=JSON.parse($('atlasGear').textContent);
$('atlasGear').remove();
let smithChoice=null;
const bells=new Map();
for(const [key,src]of Object.entries(smithData.supply)){
 if(!src.bell)continue;
 if(!bells.has(src.bell))bells.set(src.bell,{...src,goods:[]});
 bells.get(src.bell).goods.push(key);
}
function shopState(src){
 const open=model.f[src.flag];
 if(open===true)return {open,text:'已开卖',hint:'商店解锁记录已生效。'};
 if(src.bell&&owned.has(src.bell))return {open,carry:true,text:'待交付',hint:'带着铃珠到大赐福，向孪生老妪献上铃珠。'};
 if(!src.bell)return {open,text:open===false?'尚未开卖':'待核对',hint:'推进涅斐丽、肯尼斯与葛托克相关剧情，回到史东薇尔城王座前再确认库存。'};
 const r=bookItems.items.get(src.bell);
 if(haveItem(r)||r.pins.some(i=>model.done(i)))return {open,text:'待核对',hint:'已有获得或地点记录。请核对背包与孪生老妪的库存。'};
 return {open,text:open===false?'尚未开卖':'待核对',hint:'先取得下方铃珠，再回大赐福交给孪生老妪。'};
}
function bellStatus(src){
 const status=shopState(src);
 return tag(status.text,status.open?'good':status.carry?'gold':'');
}
function bellSummary(){
 const a=[...bells.values()],count=a.filter(q=>model.f[q.flag]===true).length;
 return '开卖 '+count+' / '+a.length;
}
function supplyPanel(r){
 const src=smithData.supply[r.id];
 if(!src){
   if(bells.has(r.id)){
     const group=bells.get(r.id);
     return titlebar(line('gem','解锁商品'),'',bellStatus(group))+
       '<p class="mini mb">'+esc(group.goods.map(k=>bookItems.items.get(k).name).join('、'))+'</p>'+
       button('inspect','大赐福 · 孪生老妪 '+icon('right',14),'secondary full',group.seller);
   }
   return '';
 }
 const state=shopState(src),seller=src.bell?'孪生老妪':'葛托克';
 let html=titlebar(line('gem','购买条件'),'',bellStatus(src))+
   '<div class="inventory-card"><div class="between"><strong>'+seller+'</strong><span>'+src.price.toLocaleString('zh-CN')+' 卢恩 / 个</span></div>'+
   '<p class="mini">'+esc(state.hint)+(src.qty>0?' 限量 1 个，是否还有库存以游戏为准。':'')+'</p></div>';
 const shop=button('inspect',icon('pin',15)+(state.carry?'交铃珠':'找'+seller),'soft',src.seller);
 if(!src.bell)return html+shop;
 const rr=bookItems.items.get(src.bell);
 const bearing=button('item-open',icon('gem',15)+'铃珠位置','soft',src.bell,rr.name);
 return html+'<div class="between mt8"><small>'+esc(rr.name)+'</small>'+button('bells','全部铃珠','link')+'</div>'+
    '<div class="actiongrid mt8">'+(state.carry||state.open?shop+bearing:bearing+shop)+'</div>';
}
function bellDialog(){
 let html='<div class="between mt"><b class="gold">大赐福 · 孪生老妪</b>'+tag(bellSummary())+'</div>'+
  '<p class="mini mt8">核对 15 颗强化铃珠。开卖依据商店解锁事件，拥有铃珠、打败首领和已经交付分别判断。未读到事件时可打开对应地点核对。</p>'+
  button('inspect','前往孪生老妪 '+icon('right',14),'secondary full mt8',bells.values().next().value.seller);
 let series='';
 for(const [key,src]of bells){
   const r=bookItems.items.get(key),s=shopState(src),items=src.goods.map(k=>bookItems.items.get(k).name);
   const family=items[0].split('【')[0];
   if(family!==series){series=family;html+=titlebar(line('gem',series))}
   const sub=items.length>1?items[0]+' ~ '+items.at(-1).slice(family.length):items[0];
   html+=button('item-open','<span class="badge '+(s.open?'good':'square')+'">'+icon(s.open?'check':'pin',15)+'</span>'+
     '<span class="column"><strong>'+esc(r.name)+'</strong><span class="sub">'+esc(sub+' · '+N[r.pins[0]].area)+'</span></span>'+bellStatus(src)+icon('right',14),'linkrow',key);
 }
 modal('强化铃珠',html,true);
}
function procurement(p){
 if(!sample.inventory)return '';
 let cost=0,missing=0,shops=0;
 for(const r of p.rows){
  if(!r.shortage)continue;
  missing+=r.shortage;
  const src=smithData.supply[r.key];
  if(src?.bell&&model.f[src.flag]===true){cost+=r.shortage*src.price;shops+=r.shortage}
 }
 if(!missing)return '';
 const format=n=>n.toLocaleString('zh-CN');
 const charge=cost+p.runes,short=Number.isInteger(sample.runes)?Math.max(0,charge-sample.runes):null;
 return '<p class="mini mt8">'+(shops?'已开卖的缺料共 '+shops+' 个，孪生老妪售价 '+format(cost)+' 卢恩。含强化费共 '+format(charge)+' 卢恩'+
   (short===null?'。':short?'，还差 '+format(short)+'。':'，费用足够。'):'')+
   (missing>shops?(shops?'另有 ':'有 ')+(missing-shops)+' 个需寻找或核对商店，未计入购买费用。':'')+'</p>';
}
function masteryButtons(){
 const n=Goal.awards(model,bookItems,owned,smithData).filter(row=>row.complete).length;
 return '<div class="actiongrid item-calls">'+button('trophies',icon('flag',16)+'白金 '+n+'/42','soft')+
  button('smith',icon('sword',16)+'武器强化','soft')+'</div>';
}
function smithOption(n,title,chosen){return '<option value="'+esc(n)+'"'+(chosen?' selected':'')+'>'+esc(title)+'</option>'}
function smithDialog(key='',id='',start,end,keep=''){
 const copies=Goal.weapons(smithData,sample);
 if(!smithData.data[key])key=copies[0]?.key||'w:8030000';
 const keyOf=w=>w.raw+'-'+w.field;
 const choices=copies.filter(w=>w.key===key);
 if(!choices.length)choices.push({...Goal.weapon(smithData,key.slice(2)),field:'sample'});
 const w=choices.find(v=>id===keyOf(v))||choices[0];
 const p=Goal.plan(w,sample,start,end),name=bookItems.items.get(key).name;
 const choicesText=v=>(v.equipped?'装备中':v.field==='bag'?'随身':v.field==='box'?'木箱':'初始')+' ＋'+v.level;
 const allKeys=[...new Set([key,...copies.map(q=>q.key),'w:8030000',...Object.keys(smithData.data)])];
 const byKey=new Map();for(const v of copies)if(!byKey.has(v.key))byKey.set(v.key,v);
 const options=allKeys.map(k=>{
  const v=byKey.get(k);return smithOption(k,(v?choicesText(v)+'　':'')+bookItems.items.get(k).name,k===key);
 }).join('');
 const strength=['力气','灵巧','智力','信仰','感应'];
 const info=p.requirements.map(({current,need},i)=>need>0?tag(strength[i]+' '+(Number.isInteger(current)?current+' / ':'')+need,
   !Number.isInteger(current)?'':current>=need?'good':'alerttext'):'').join('');
 const deficit=p.requirements.some(({current,need})=>current<need);
 const series=w.max===10?'失色锻造石':w.max===25?'锻造石':'不可强化';
 const choose=(k,label,first,last,selected)=>'<label><span>'+label+'</span><select id="'+k+'" aria-label="'+label+'">'+
   Array.from({length:last-first+1},(_,i)=>smithOption(first+i,'＋'+(first+i),first+i===selected)).join('')+'</select></label>';
 let html='<div class="smith-head"><select id="smithWeapon" aria-label="选择武器或盾牌">'+options+'</select>'+
   button('item-open','获取地点 '+icon('right',14),'chip',key)+'</div>'+
   '<div class="between mt"><b class="gold">'+series+(w.max?' · 上限 ＋'+w.max:'')+'</b><span>重量 '+w.weight+'</span></div>'+
   '<div class="chips mt8">'+info+'</div>'+
   '<p class="mini">'+(sample.stats?'基础能力 / 装备要求，未计入护符、双手共持等修正。':'读取角色后可核对基础能力。')+(deficit?' 橙色项尚有差距。':'')+'</p>';
 if(w.max){
  const actual=choices.length>1?'<select id="smithCopy" aria-label="选择持有的武器">'+choices.map((v,i)=>smithOption(keyOf(v),choicesText(v)+' · '+(i+1),v===w)).join('')+'</select>':
    '<b>'+esc(choicesText(w))+'</b>';
  const canReset=p.from!==w.level;
  html+='<div class="smith-level">'+actual+choose('smithFrom','当前',0,w.max,p.from)+
   choose('smithTo','升至',p.from,w.max,p.to)+'</div>'+
   '<div class="between"><small>'+(w.field==='sample'?'按所选等级试算':(game?'以上次存档为准':'按存档中的武器试算'))+'</small>'+
   button('smith-reset','还原等级','link','','',canReset?'':'disabled')+'</div>';
  if(p.rows.length){
   const next=bookItems.items.get(p.rows[0].key),num=w.stones[p.from][1];
   const money=p.runes.toLocaleString('zh-CN');
   html+='<div class="smith-money"><div><small>下一级 · ＋'+(p.from+1)+'</small><strong>'+esc(next.name)+' ×'+num+'</strong></div>'+
    '<div><small>全部强化费用</small><strong>'+money+' 卢恩</strong></div></div>';
   if(p.gap!=null)html+='<div class="between mt8"><small>持有 '+sample.runes.toLocaleString('zh-CN')+' 卢恩</small>'+
     tag(p.gap?'还差 '+p.gap.toLocaleString('zh-CN'):'费用足够',p.gap?'alerttext':'good')+'</div>';
   if(sample.inventory?.liveMaterials)html+='<p class="mini mt8">随身材料为打开面板时的数量。武器和木箱按上次存档，刚取放过的材料请再核对。</p>';
   html+=procurement(p);
   html+=titlebar(line('gem','强化材料'),'选择材料查看获取地点');
   for(const r of p.rows){
    const lack=r.shortage==null?'待核对':r.shortage?'缺 '+r.shortage:r.need>r.bag?'取木箱':'足够';
    const src=smithData.supply[r.key],where=src&&r.shortage?shopState(src).text:'';
    html+=button('item-open','<span class="badge square">'+icon('gem',16)+'</span><span class="column"><strong>'+
     esc(bookItems.items.get(r.key).name)+' ×'+r.need+'</strong><span class="sub">＋'+r.from+(r.from===r.to?'':' ~ ＋'+r.to)+
     (sample.inventory?'　随身 '+r.bag+' · 木箱 '+r.box:'')+(where?' · '+where:'')+'</span></span>'+tag(lack,r.shortage?'alerttext':r.shortage===0?'good':'')+icon('right',14),'linkrow',r.key);
   }
   if(p.to===w.max)html+=tipBox('最后一级要用古龙岩系列锻造石。每周目数量有限，确认常用武器后再投入。');
  }else html+=tipBox(p.from===w.max?'已选到强化上限。':'起始与目标相同，提高目标等级即可查看材料。');
  html+=button('bells',icon('gem',16)+'强化铃珠　'+bellSummary(),'soft full mt');
  html+=titlebar(line('grace','前往铁匠'))+'<div class="actiongrid">'+button('inspect','大赐福 · 修古','soft',810)+
   button('inspect','通往城寨的道路 · 伊吉','soft',1108)+'</div>';
  if(choices.length===1&&w.field==='sample')html+='<p class="mini">未读取到这件装备。费用按初始质变估算，可自行调整当前等级。</p>';
 }else html+=tipBox(name+' 不接受锻造石强化，可以换一件武器试算。');
 smithChoice={key,id:keyOf(w),end:p.to};
 modal('武器强化规划',html,true);
 if(keep)$(keep)?.focus({preventScroll:true});
}
function smithChange(k,v){
 if(!smithChoice)return;
 const {key,id,end}=smithChoice;
 if(k==='smithWeapon')smithDialog(v,'',undefined,undefined,k);
 if(k==='smithCopy')smithDialog(key,v,undefined,undefined,k);
 if(k==='smithFrom')smithDialog(key,id,+v,Math.max(+v,end),k);
 if(k==='smithTo')smithDialog(key,id,+$('smithFrom').value,+v,k);
}
let trophyMissing=false;
function trophies(toggle=false){
 if(toggle)trophyMissing=!trophyMissing;
 const all=Goal.awards(model,bookItems,owned,smithData),complete=all.filter(r=>r.complete).length,verified=all.filter(r=>r.verified).length;
 const groupKeys=[...new Set(all.map(r=>r.group))];
 let html='<div class="between mt8"><h3>本体清单　'+complete+' / 42</h3>'+
    button('trophy-filters',trophyMissing?'查看全部':'只看缺项','chip '+(trophyMissing?'active':''))+'</div>'+
    '<div class="trophy-progress"><i style="width:'+100*complete/all.length+'%"></i></div>'+
    '<p class="mini">本周目事件与角色收集记录　自动 '+verified+' · 人工确认 '+(complete-verified)+'。传说物品可跨周目，平台成就可跨角色，请按实际解锁补勾。仅在本地记录，不会修改存档或平台数据。</p>'+
    '<div class="actiongrid">'+button('legendary','传说物品清单','soft')+button('endings','六种结局条件','soft')+'</div>';
 if(complete===all.length&&trophyMissing)html+=tipBox('清单已核对完毕，请以平台显示为准。');
 for(const group of groupKeys){
  const g=all.filter(r=>r.group===group),visible=g.filter(r=>!trophyMissing||!r.complete);
  if(!visible.length)continue;
  html+=titlebar(line('flag',group),g.filter(r=>r.complete).length+' / '+g.length);
  for(const r of visible){
    const text=r.verified?'有记录':r.checked?'已勾选':r.assisted?'含手动':'待核对';
    const body='<span class="badge '+(r.complete?'good':'square')+'">'+icon(r.complete?'check':'flag',15)+'</span>'+
     '<span class="column"><strong>'+esc(r.name)+'</strong><span class="sub">'+esc(r.tip)+'</span></span>';
    html+='<div class="award-row">'+(r.key==='all'?'<div class="linkrow">'+body+'</div>':button(r.action,body+icon('right',14),'linkrow',r.target))+
     (r.verified||r.key==='all'||r.assisted&&!r.checked?tag(text,r.complete?'good':''):button('trophy-mark',r.checked?'撤回':'补勾','chip '+(r.checked?'good':''),r.key,(r.checked?'撤回确认':'手动确认')+' · '+r.name))+'</div>';
  }
 }
 modal('白金攻略',html,true);
}
function trophyMark(key){
 if(!Goal.awardIds.includes(key))return;
 if(prefs.awards[key])delete prefs.awards[key];else prefs.awards[key]=true;
 savePrefs();redraw();
 const dlg=$('dialog'),s=dlg.scrollTop,b=[...dlg.querySelectorAll('[data-action="trophy-mark"]')],j=b.findIndex(e=>e.dataset.key===key);
 trophies();dlg.scrollTop=s;
 const items=[...dlg.querySelectorAll('[data-action="trophy-mark"]')];
 (items.find(e=>e.dataset.key===key)||items[Math.min(items.length-1,j)]||dlg.querySelector('[data-action="trophy-filters"]'))?.focus({preventScroll:true});
}
function endings(){
 const info=Goal.finales(model,owned);
 const doneText=model.f[21]?'群星时代':model.f[22]?'癫火之王':model.f[20]?'艾尔登之王（修复类）':'已选择结局';
 const intro=info.post?'本周目 · '+doneText+'。完成结局后，仍可以暂缓进入下一周目。':
  info.win?'先开启濒毁玛莉卡赐福，可以传送离开补做支线。确认结局前先看下面的限制。':'本周目最终只能选择一次。击败艾尔登之兽后先点亮濒毁玛莉卡赐福，再决定如何收尾。';
 let html='<p>'+intro+'</p>';
 if(!info.post&&info.locked){
   html+=tipBox('当前受癫火限制。想走其他结局，须先用米凯拉的针解除。本周目解除后无法再接受癫火。',true,'癫火已生效')+
      button('npc',icon('flag')+(info.needle?'查看龙王竞技场的使用步骤':'查看取得金针与解除步骤'),'secondary full mt','cure');
 }else if(!info.post&&info.cured)html+=tipBox('本周目已解除癫火，可以选择其他结局。');
 if(sample.slot<0)html+=tipBox('尚未选择存档。可查看各条路线，并在支线里手动记录进度。');
 for(const v of info.ways){
   const q=model.routeStates.get(v.route),next=!info.post&&!v.blocked&&!v.ok&&!q?.stop&&q?.next?.title;
   html+=button('npc','<span class="badge">'+icon('flag')+'</span><span class="column"><strong>'+v.title+'</strong><span class="sub">'+v.text+'</span>'+
    (next?'<span class="sub gold">支线进度 · '+esc(next)+'</span>':'')+'</span>'+tag(v.state,v.blocked?'alerttext':v.ok&&!info.post?'good':'')+icon('right',15),'linkrow',v.route);
 }
 html+='<p class="mini">修复类四种结局共用「艾尔登之王」奖杯。菈妮与癫火各计一项。事件标记只作参考，请在现场核对可选交互。</p>';
 if(!info.post)html+=button('inspect',icon('grace')+(info.win?'濒毁玛莉卡赐福':'查看最终首领'),'secondary full mt',info.win?4220:4219);
 if(!info.locked)html+=button('npc','查看解除癫火的完整步骤 '+icon('right'),'soft full mt','cure');
 modal('六种结局与确认顺序',html,true);
}
