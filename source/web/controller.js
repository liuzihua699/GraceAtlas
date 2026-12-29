// Shared controller interaction for the native dashboard and browser guide.
// Gameplay receives no synthetic input. Destructive shortcuts require an intentional hold in the panel.
const Pad=(()=>{
 const keyName=stateKey+'controls';
 const options={size:'auto',symbol:'auto',opener:'view',hud:true,flip:false,dead:25,speed:1,hints:true,gameGlyphs:true};
 const stored=getLocal(keyName,{});
 for(const [k,values] of Object.entries({size:['small','auto','large'],symbol:['auto','ps','xbox'],opener:['view','sticks','chord','menu','off'],dead:[18,25,33,42],speed:[.65,1,1.5]}))
   if(values.includes(stored[k]))options[k]=stored[k];
 for(const k of ['flip','hud','hints','gameGlyphs'])if(typeof stored[k]==='boolean')options[k]=stored[k];
 let using=false,device='',zone='list',choice=null,frame=null,repeat='',nextRepeat=0,hold=null;
 let target=null,transit=false,searchTerm='',focusHistory=new Map(),scheduled=false;

 const glyphs={
   xbox:{a:'A',b:'B',x:'X',y:'Y',lb:'LB',rb:'RB',lt:'LT',rt:'RT',view:'View',menu:'Menu',ls:'LS',rs:'RS',l3:'L3',r3:'R3',dpad:'十字键'},
   ps:{a:'×',b:'○',x:'□',y:'△',lb:'L1',rb:'R1',lt:'L2',rt:'R2',view:'触摸板',menu:'Options',ls:'左摇杆',rs:'右摇杆',l3:'L3',r3:'R3',dpad:'十字键'}
 };
 const layout=()=>options.symbol==='auto'?(device||'xbox'):options.symbol;
 function symbol(key){
   if(options.flip&&(key==='a'||key==='b'))key=key==='a'?'b':'a';
   return glyphs[layout()][key]||key;
 }
 const badge=k=>k.split('/').map(code=>'<kbd class="padkey k-'+code+'">'+esc(symbol(code))+'</kbd>').join('<span class="plus">/</span>');
 const binding=(k,text)=>'<span class="binding">'+badge(k)+'<span>'+esc(text)+'</span></span>';
 const visible=el=>el&&!el.hidden&&el.getClientRects().length>0;
 const root=()=>choice?$('pickList'):!$('scrim').hidden?$('dialog'):!$('detail').hidden?$('detail'):!$('filters').hidden?$('filters'):!$('group').hidden?$('group'):desk?.padRoot()??$('railBody');
 const context=()=>root().id+'|'+(root()===$('dialog')?root().getAttribute('aria-label'):root()===$('railBody')?[tab,npc,chapter,term,routePage,selItem].join('|'):'');
 const mapZone=()=>using&&zone==='map'&&(root()===$('railBody')||desk&&root()===$('guidebar'));
 const candidate='button:not(:disabled), a[href], select:not(:disabled), input[type=range], input[type=checkbox],summary';
 const controls=(el=root())=>[...el.querySelectorAll(candidate)].filter(visible);
 function id(el){
   if(!el)return '';
   return [el.id,el.dataset.action,el.dataset.key,el.dataset.filter,el.dataset.omit,el.getAttribute('href'),el.tagName==='INPUT'&&el.type==='checkbox'?el.value:''].join('|');
 }
 function before(el){
   if(!using||!el.contains(document.activeElement)||el.padContext!==context())return;
   const a=document.activeElement;
   return {key:id(a),top:el.scrollTop,idx:controls(el).indexOf(a)};
 }
 function after(el,s){
   if(!using||!visible(el)||el!==root())return;
   el.scrollTop=s.top;
   const list=controls(el);
   const match=list.find(x=>id(x)===s.key);
   if(match)focus(match,false);
   else if(list.length&&s.idx>=0)focus(list[Math.min(s.idx,list.length-1)],false);
 }
 function focus(el,scroll=true){
   if(!el||!visible(el))return;
   el.focus({preventScroll:true});
   const r=root();if(!r.contains(el))return;
   r.padContext=context();focusHistory.set(r.padContext,id(el));
   if(focusHistory.size>90)focusHistory.delete(focusHistory.keys().next().value);
   if(scroll){
    const target=el.closest('label')||el,a=target.getBoundingClientRect(),b=r.getBoundingClientRect();
    const sticky=r.querySelector(':scope > .popup-head')?.offsetHeight||0;
    const top=b.top+(el.closest('.popup-head')?0:sticky)+12,bot=b.bottom-12;
    if(a.top<top)r.scrollTop-=top-a.top;
    else if(a.bottom>bot)r.scrollTop+=a.bottom-bot;
   }
 }
 function current(){
   const r=root(),el=document.activeElement;
   return r.contains(el)&&el.matches(candidate)&&visible(el)?el:null;
 }
 function preferred(list){
   const first=selector=>list.find(el=>el.matches(selector));
   if(choice)return first('[aria-selected=true]')||list[0];
   if(paused()&&root()===$('detail')&&selected===tracked()&&root().padContext!==context())return first('[data-action=risk-list]')||first('[data-action=resume-route]')||list[0];
   const priority=gamePanel?.preferred(root(),list);
   if(priority)return priority;
   const same=focusHistory.get(context());
   if(root()===$('detail')&&approachNow()&&selected===tracked()&&!same)return first('[data-action=via-end]')||list[0];
   if(same){const e=list.find(el=>id(el)===same);if(e)return e}
   if(root()===$('dialog')){
     return first('[data-action="chamber-start"]')||first('[data-action="via-start"]')||first('[data-action="pad-key"]')||first('#graceLeg')||first('#exampleSelect')||first('[data-action="pad-quick"]')||first('select')||
      list.find(b=>b.dataset.action!=='close-modal')||list[0];
   }
   if(root()===$('detail')){
     return first('[data-action=via-end]')||first('[data-action=resume-route]')||first('[data-action=follow]')||first('[data-action=study]')||first('[data-action=star]')||list[0];
   }
   if(root()===$('filters'))return first('select')||list[0];
   if(root()===$('group'))return first('[data-action=pin]')||list[0];
   if(!term&&tab==='items'&&selItem)return first('[data-action=item-suggest]')||first('[data-action=item-next]')||first('[data-action=inspect]')||first('[data-action=npc]')||first('[data-action=item-manual]')||list[0];
   if(term)return first('[data-action=inspect]')||first('.linkrow')||list[0];
   if(paused()&&tab==='map')return first('[data-action=tracked]')||list[0];
   return first('[data-action=follow-plan], [data-action=track-step], [data-action=follow-clip], [data-action=follow-chapter]')||
    first('.linkrow')||first('.primary')||list[0];
 }
 function engage(prefer=false){
   const resuming=!using;
   if(resuming){using=true;document.body.classList.add('using-pad')}
   if(resuming&&!prefer&&current()){
     if(mapZone())zone='list';
     focus(current());
   }
   document.body.classList.toggle('ps-pad',layout()==='ps');
   if(!mapZone()&&(prefer||!current()))focus(preferred(controls()));
   paint();
 }
 function refresh(){
   if(!using||scheduled)return;
   scheduled=true;queueMicrotask(()=>{scheduled=false;
     if(!using)return;
     if(!mapZone()&&!current())focus(preferred(controls()));
     paint();
   });
 }
 function report(){
   if(native)send({type:'padPrefs',dead:options.dead,size:options.size,opener:options.opener,symbol:options.symbol,hud:options.hud,gameGlyphs:options.gameGlyphs});
 }
 function resetInput(){frame=null;repeat='';nextRepeat=0;cancelHold()}
 function suspend(){
   using=false;transit=false;resetInput();
   document.body.classList.remove('using-pad','pad-hints','pad-map');
   show('padBar',false);show('padTarget',false);
   if(atlas)atlas.request();
 }
 function showGuide(msg){
   transit=false;resetInput();
   if(msg.pad){
     device=msg.device||device;
     if(touchLayout()&&!mapZone())toggleRail(true);
     engage(true);
   }else suspend();
 }
 function setZone(name){
   zone=name;target=null;show('hover',false);show('padTarget',false);
   desk?.padZone(name==='map');
   if(name==='map'){
     const marker=selected>=0?selected:tracked();
     hideSide();if(!gamePanel&&marker>=0&&atlas.layer===model.pin(marker)[0])atlas.focusNode(marker,false,true);
     $('atlas').focus({preventScroll:true});
     if(touchLayout())toggleRail(false);
     atlas.request();
   }else{
     if(touchLayout())toggleRail(true);
     focus(preferred(controls()));
   }
   paint();atlas.request();
 }
 function canChangeField(){
   return root()===$('detail')&&fieldSite(selected)&&fieldItem(selected)?.field?.length>1&&!approachNow();
 }
 function planBar(){
   if($('padScope'))return [['b','长按返回手柄设置']];
   if(choice)return [['dpad','选择'],['lt/rt','翻页'],['a','应用'],['b','取消']];
   if(!$('scrim').hidden){
     if($('padGrid'))return [['dpad','选字母'],['a','输入'],['x','删除'],['lb','空格'],['y','查看结果'],['b','返回']];
     if(preview)return [['lb/rb',preview.directions?'换路段':'换路线'],['ls','沿线移动'],['rs','旋转'],['lt/rt','缩放'],['x',preview.hasActions?'下个动作':'首尾切换'],['y','跟随视角'],['a','确认'],['b','返回']];
     return [['dpad','移动'],['rs','滚动'],['a','确认'],['b','返回'],['menu','快捷菜单']];
   }
   const allowSkip=tracked()>=0&&(desk?.canHold()??true);
   if(mapZone())return [['ls','平移'],['dpad','选点'],['lt/rt','缩放'],['lb/rb','换层'],['a','选择'],['x',!allowSkip?'筛选':approachNow()?'筛选 / 长按结束入口':'筛选 / 长按跳过'],['y','列表']];
   if(desk?.onGoal())return [['lb/rb','切页'],['a','确认'],['x',desk.canHold()?(approachNow()?'详情 / 长按结束入口':'详情 / 长按跳过'):'详情'],['y','地图'],['r3','搜索'],['menu','更多']];
   const entry=current();
   const choiceAction=entry?.matches('[data-action=inspect],[data-action=pin],[data-action=item-suggest]')?'直接引导':entry?.matches('[data-action=item-open]')?'物品引导':'筛选';
   const shortcut=canChangeField()?(allowSkip?'换点 / 长按跳过':'同种换点'):allowSkip&&approachNow()?'长按结束入口段':allowSkip?(choiceAction==='筛选'?'长按跳过':'引导 / 长按跳过'):choiceAction;
   if(root()!==$('railBody'))return [['dpad','移动'],['rs','滚动'],['a','确认'],['b','返回'],['x',shortcut],['menu','快捷菜单']];
   return [['lb/rb','切页'],['a','确认'],['b','返回'],['x',shortcut],['y','地图'],['r3','搜索'],['menu','快捷菜单']];
 }
 function paint(){
   if(gamePanel)gamePanel.prompts();
   if(!using)return;
   document.body.classList.toggle('pad-hints',options.hints);
   document.body.classList.toggle('pad-map',mapZone());
   document.body.classList.toggle('ps-pad',layout()==='ps');
   show('padBar',options.hints);
   if(!mapZone())show('padTarget',false);
   if(!options.hints||gamePanel)return;
   const entries=planBar();if(game)entries.push(['view','回游戏']);
   fill('padBar',entries.map(v=>binding(v[0],v[1])).join(''));
 }

 // Navigation works with changing event and distance text. Restore by action and target,
 // not by a transient list index, when the game publishes a fresh sample.
 function move(dir,page=false){
   const list=controls(),el=current(),j=list.indexOf(el);
   if(!list.length){root().scrollTop+=dir==='up'?-140:140;return}
   if(j<0){focus(preferred(list));return}
   const sign=dir==='up'||dir==='left'?-1:1;
   const vertical=dir==='up'||dir==='down';
   if(!vertical&&el.type==='range'){
     el.value=+el.value+sign*Math.max(1,Math.floor(el.max/120));
     el.dispatchEvent(new Event('input',{bubbles:true}));return;
   }
   const rect=el.getBoundingClientRect(),cx=rect.left+rect.width/2,cy=rect.top+rect.height/2;
   let score=Infinity,chosen=null;
   for(const item of list){
     if(el===item)continue;
     const r=item.getBoundingClientRect(),dx=r.left+r.width/2-cx,dy=r.top+r.height/2-cy;
     const axis=sign*(vertical?dy:dx),dist=Math.abs(vertical?dx:dy);
     if(axis<5||!vertical&&dist>Math.max(19,r.height*.52))continue;
     const cost=(page?Math.abs(axis-root().clientHeight*.74):axis)+Math.min(64,dist*.4);
     if(cost<score){score=cost;chosen=item}
   }
   if(!chosen){
     if(page){focus(sign>0?list.at(-1):list[0]);return}
     const inGrid=el.closest('#padGrid');
     if(inGrid){const keys=[...inGrid.querySelectorAll('button')];const i=keys.indexOf(el);chosen=keys[(i+(vertical?sign*6:sign)+keys.length)%keys.length]}
     else chosen=list[(j+sign+list.length)%list.length];
   }
   focus(chosen);
 }
 function changeSelect(sel,by){
   if(!sel.length)return;
   const i=(sel.selectedIndex+by+sel.length)%sel.length;
   if(!sel.options[i].disabled){sel.selectedIndex=i;sel.dispatchEvent(new Event('change',{bubbles:true}))}
 }
 function picker(el){
   preview?.pause();
   choice={sel:el,id:el.id};
   const html=[...el.options].map((o,i)=>button('pad-entry','<span>'+esc(o.textContent)+'</span>'+(o.selected?icon('check',18):''),'slot '+(o.selected?'on':''),i,'',
      'role="option" aria-selected="'+o.selected+'" '+(o.disabled?'disabled':''))).join('');
   fill('pickList','<div class="popup-head between">'+line('list',el.getAttribute('aria-label')||'选择')+'</div>'+html);
   show('padChoice');$('pickList').scrollTop=0;focus(preferred(controls()));paint();
 }
 function dismiss(){
   if(!choice)return;
   const el=$(choice.id)||choice.sel;
   choice=null;show('padChoice',false);fill('pickList','');if(visible(el))focus(el);paint();
 }
 function option(i){
   if(!choice)return;
   const el=$(choice.id)||choice.sel;
   dismiss();
   if(el.options[i]&&!el.options[i].disabled){
    el.selectedIndex=i;el.dispatchEvent(new Event('change',{bubbles:true}));refresh();
   }
 }
 const bits={up:1,down:2,left:4,right:8,menu:16,view:32,l3:64,r3:128,lb:256,rb:512,a:4096,b:8192,x:16384,y:32768};
 const dirs={up:'↑',down:'↓',left:'←',right:'→'};
 let scopeSince=0,scopeLast=0,scopeBack=0,scopeOn=false;
 function scope(){
   dismiss();resetInput();scopeSince=scopeLast=scopeBack=0;scopeOn=true;
   const side=(s,label)=>'<div class="sc-side"><b>'+label+'</b><div class="sc-ring"><i style="width:'+options.dead+'%;height:'+options.dead+'%"></i><em id="sc-'+s+'"></em></div><small id="sc-xy-'+s+'">0　·　0</small><div class="sc-track"><b id="sc-trigger-'+s+'"></b></div><small id="sc-t-'+s+'">0%</small></div>';
   modal('手柄检测','<div class="between"><strong class="gold" id="scDevice">等待手柄输入</strong><small>摇杆死区 '+options.dead+'%</small></div>'+
     '<div id="padScope">'+side('l','左摇杆')+'<div class="sc-center"><div id="scButtons"></div><small id="scLast">按任意键开始检测</small></div>'+side('r','右摇杆')+'</div>'+
     '<p class="mini">拨动摇杆，测试十字键、扳机和功能键。内圈是当前死区。此页只显示输入，不修改目标和进度。</p>'+
     '<div class="between mt"><span id="scExit" class="mini">按住返回键约半秒退出</span>'+button('scope-exit','返回设置','primary')+'</div>',true);
   send({type:'padScope',on:true});updateScope({device},0,0);
 }
 function endScope(back=false){
   if(!scopeOn)return;
   scopeOn=false;scopeSince=0;resetInput();send({type:'padScope',on:false});
   if(back){if(gamePanel)hideModal();else config();refresh()}
 }
 function updateScope(m,b,t){
   if(!$('padScope'))return;
   const active=!!m.device;
   const percent=v=>Math.round(Math.max(-1,Math.min(1,v||0))*100);
   const labels=glyphs[layout()],last=[];
   $('scDevice').textContent=!active?'未检测到手柄 · 请按任意键':(m.device==='ps'?'PlayStation':'Xbox / 标准手柄')+'　·　已连接';
   fill('scButtons',['lb','lt','rt','rb','up','left','down','right','x','y','a','b','l3','r3','view','menu'].map(k=>{
     const on=active&&(k==='lt'||k==='rt'?m[k]>.15:!!(b&bits[k])),name=dirs[k]||labels[k];
     if(on)last.push(name);
     return '<span class="'+(on?'pressed':'')+'">'+esc(name)+'</span>';
   }).join(''));
   for(const k of ['l','r']){
     const x=percent(m[k+'x']),y=percent(m[k+'y']),tr=percent(m[k+'t']);
     const stick=$('sc-'+k);
     stick.style.left=(50+x*.45)+'%';stick.style.top=(50+y*.45)+'%';
     stick.classList.toggle('pressed',Math.max(Math.abs(x),Math.abs(y))>=options.dead);
     $('sc-xy-'+k).textContent=x+'%　·　'+y+'%';
     $('sc-trigger-'+k).style.width=tr+'%';$('sc-t-'+k).textContent=labels[k+'t']+'　'+tr+'%';
   }
   if(last.length)$('scLast').textContent='刚才按下　'+last.join(' + ');
   else if(!active)$('scLast').textContent='等待重新连接';
   const back=options.flip?'a':'b';
   if(!active||!(b&bits[back])||t<scopeLast||t-scopeLast>260)scopeSince=0;
   if(active&&(b&bits[back])&&!scopeSince)scopeSince=t;
   scopeBack=scopeSince?Math.max(0,t-scopeSince):0;
   $('scExit').textContent=scopeSince?'返回设置　'+Math.min(100,Math.round(scopeBack/5.5))+'%':'按住 '+labels[back]+' 约半秒退出检测';
   scopeLast=t;
   if(scopeBack>=550){endScope(true);frame={b,t}}
 }
 function config(){
   const select=(name,title,values)=>'<label class="pad-setting"><span>'+title+'</span><select data-pref="'+name+'" id="pref-'+name+'" aria-label="'+title+'">'+
    Object.entries(values).map(([k,t])=>'<option value="'+k+'" '+(String(options[name])===k?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label>';
   const toggle=(name,title)=>'<label class="check pad-toggle"><input type="checkbox" data-pref="'+name+'" '+(options[name]?'checked':'')+' id="pref-'+name+'">'+title+'</label>';
   modal('手柄与按键提示','<p class="mb">在游戏中长按约半秒唤出。松开按键后再操作攻略。'+
   '原游戏仍可能响应唤出键，建议在安全处打开。</p>'+
    button('pad-scope',icon('axis',18)+'手柄检测 · 试按按键与摇杆','secondary full mb')+
    select('symbol','图标样式',{auto:'自动识别',xbox:'Xbox',ps:'PlayStation'})+
    select('opener','唤出攻略',{view:'长按 View / 触摸板',menu:'长按 Menu / Options',sticks:'长按 L3 + R3',chord:'View + Y / 触摸板 + △',off:'只用 F6 唤出'})+
    select('size','游戏面板字号',{auto:'自动',large:'大字 · 远距离',small:'小字 · 多显示内容'})+
    select('dead','摇杆死区',{18:'18%　灵敏',25:'25%　标准',33:'33%　防漂移',42:'42%　大死区'})+
    select('speed','地图移速',{'0.65':'慢速','1':'标准','1.5':'快速'})+
    toggle('flip','交换确认和返回')+toggle('hud','游玩中显示小提示窗')+toggle('gameGlyphs','接近跳台或梯子时提示游戏默认按键')+toggle('hints','攻略底部显示手柄提示')+
    titlebar(line('map','手柄按键表'))+
    '<div id="padGuide">'+guideRows()+'</div>'+
    tipBox('预览三维路线时，左摇杆左右移动进度，右摇杆转视角，扳机缩放。游戏中的跳跃、互动提示采用游戏默认键位。若在游戏内改过键，可以关闭提示。')+
    tipBox('支持 XInput 和原生 DualShock 4、DualSense 的常见报告。以 Xbox 方式连接的手柄可手动换成 PS 图标。浏览器首次使用时请在当前页面按一下手柄按键。')+
    button('close-modal','完成','primary full mt'),true);

 }
 function guideRows(){
   return [['view','面板内轻按返回游戏，局外打开快捷菜单'],['menu','快捷菜单，可停下引导或撤回跳过'],['a','确认，打开详情或选择地图上的目标'],['b','返回上一级'],
    ['x','在物品行上直接引导，其他页面打开筛选。引导中长按 0.7 秒跳过'],['y','切换列表和地图'],['lb/rb','切换栏目，在地图中切换图层'],['dpad','切换按钮，在地图上吸附附近点位'],
    ['ls','移动焦点或平移地图'],['rs','滚动说明，在地图上微调，在路线预览里旋转'],['lt/rt','翻页或缩放地图'],['l3','在地图中定位自己或目标'],['r3','列表中拼音搜索，在地图中回到全图']].map(([k,t])=>'<div class="tableline"><span>'+badge(k)+'</span><span>'+t+'</span></div>').join('');
 }
 function setOption(k,value){
   if(!Object.hasOwn(options,k)||typeof options[k]!==typeof value)return false;
   options[k]=value;put(keyName,options);report();if($('padGuide'))fill('padGuide',guideRows());paint();return true;
 }
 function change(el){
   const k=el.dataset.pref;if(!k||!Object.hasOwn(options,k))return false;
   return setOption(k,el.type==='checkbox'?el.checked:['dead','speed'].includes(k)?Number(el.value):el.value);
 }
 function hud(visible){options.hud=visible;put(keyName,options);if($('pref-hud'))$('pref-hud').checked=visible}
 function menu(allTools=false){
   dismiss();
   if(gamePanel)return gamePanel.menu();
   if($('quickGrid')){hideModal();return}
   const current=tracked(),next=nextPlan(),i=selected>=0?selected:current;
   const entries=[
    ...(fieldSite(i)&&fieldItem(i)?.field?.length>1?[['swap-site','route','同种材料换点']]:[]),
    ...(prefs.detour?[['return-route','route',prefs.detour.prepGate?'返回入口准备':'返回原路线']]:[]),
    ...(next?[[next.decision?'endings':'follow-plan','grace',next.decision?'查看结局':'跟随下一步']]:[]),
    ['follow-near','chest','附近连续收集'],['list','list','收集清单'],['filters','sliders','筛选地图'],
    ['pad-search','search','手柄拼音搜索'],['locate','axis','定位到我'],
    ...(current>=0?[['tracked','arrow','查看正在引导'],['skip-track','skip',approachNow()?'结束入口引导':'跳过这一步'],['cancel','pause','停止引导']]:[]),
    ...(undo?[['undo','reload','撤回上次操作']]:[]),
    ...(i>=0?[['favorite','star',prefs.stars[N[i].id]?'取消收藏':'收藏当前目标']]:[]),
    ['favorites','star','查看收藏'],['items','book','物品图鉴'],['legendary','chest','传说物品'],['trophies','flag','白金攻略'],['smith','sword','武器强化'],['bells','gem','强化铃珠'],['current-space','relief','本地清单'],['sites','map','地点总览'],['example','route','三维路线示例'],['settings','gear','导航设置'],['pad-config','gear','手柄设置'],
    ['hud','flag',options.hud?'隐藏小提示窗':'显示小提示窗'],['save','save','存档与角色'],['help','help','查看手册'],['relief','relief',desk?'楼层标记':'地形与楼层'],['map-key','pin','地图图例'],
    ...(game?[['return','back','返回游戏']]:[['theme',daylight()?'moon':'sun',daylight()?'切换至深色主题':'切换至浅色主题']])];
   const menuEntries=desk&&!game&&!allTools?desk.shortcuts(entries):entries;
   const hero=current>=0?'正在引导　'+N[current].name:next?'下一步　'+N[next.index].name:'自由探索';
   focusHistory.delete('dialog|快捷菜单');
   modal('快捷菜单','<p class="gold mb truncate">'+esc(hero)+'</p><div class="quickgrid" id="quickGrid">'+menuEntries.map(([k,g,t])=>button('pad-quick',icon(g,19)+t,'soft',k)).join('')+'</div>',true);
 }
 function quick(k){
   hideModal();
   if(k==='all-tools')return menu(true);
   if(k==='hud'){hud(!options.hud);report();toast(options.hud?'小提示已打开':'小提示已隐藏');return}
   if(k==='swap-site')return fieldAlternatives(selected>=0?selected:tracked());
   if(k==='favorite')return navigateAction('star',selected>=0?selected:tracked());
   if(k==='favorites'){setZone('list');return navigateAction('marked','star')}
   if(['list','items','legendary','sites','current-space'].includes(k))setZone('list');
   navigateAction(k,'');
   if(k==='locate')setZone('map');
   refresh();
 }

 function search(){
   searchTerm=term&&/^[a-z0-9 ]+$/i.test(term)?term.toLowerCase().slice(0,25):'';
   focusHistory.delete('dialog|手柄搜索');
   modal('手柄搜索','<p class="mini mb">拼音首字母　壶村 HC　·　猎犬长牙 LQCY　·　材料和地点可分开搜，如 MDZH CCDXMD</p><div class="pad-input" id="padText"></div>'+
    '<div id="padGrid">'+[...'abcdefghijklmnopqrstuvwxyz0123456789'].map(s=>button('pad-key',s.toUpperCase(),'soft',s)).join('')+'</div>'+
    '<div class="row mt8">'+button('pad-key','空格','soft','space')+button('pad-key','退格','soft','del')+button('pad-key','清空','soft','reset')+button('pad-key','查看全部','primary spread','show')+'</div><div id="padResults"></div>',true);
   key('');
 }
 function key(s){
   if(s==='del')searchTerm=searchTerm.slice(0,-1);
   else if(s==='reset')searchTerm='';
   else if(s==='space'){if(searchTerm&&!searchTerm.endsWith(' ')&&searchTerm.length<24)searchTerm+=' '}
   else if(s==='show'){
     hideModal();setZone('list');$('query').value=searchTerm;$('query').dispatchEvent(new Event('input'));refresh();return;
   }else if(/^[a-z0-9]$/.test(s)&&searchTerm.length<25)searchTerm+=s;
   const set=searchTerm?searchIds(searchTerm):[];
   fill('padText','<b>'+esc(searchTerm.toUpperCase().replaceAll(' ',' · ')||'输入拼音')+'</b><small>'+set.length+' 个目标</small>');
   fill('padResults',set.length?set.slice(0,3).map(i=>row(i)).join(''):searchTerm?'<div class="mini mt8">未找到地图目标，查看全部可检查人物和视频。</div>':'');
 }
 function selectMap(dir){
   const cx=atlas.w/2,cy=atlas.h/2;
   const [vx,vy]={left:[-1,0],right:[1,0],up:[0,-1],down:[0,1]}[dir];
   const p=target||{x:cx,y:cy};
   let best=Infinity,next=null;
   for(const h of atlas.hits){
     const x=h.x-p.x,y=h.y-p.y,d=x*vx+y*vy;
     if(d<2)continue;
     const off=Math.abs(vy*x-vx*y);
     const score=d+1.65*off+off*off/(d+10);
     if(score<best){next=h;best=score}
   }
   if(next){atlas.x+=(next.x-cx)/atlas.k;atlas.y+=(next.y-cy)/atlas.k}
   else{atlas.x+=vx*atlas.w*.24/atlas.k;atlas.y+=vy*atlas.h*.24/atlas.k}
   target=null;atlas.clamp();atlas.request();
 }
 function onMap(m){
   if(!mapZone())return;
   const x=m.w*.5,y=m.h*.5,c=m.ctx;
   let dist=Infinity,chosen=null;
   for(const h of m.hits){
     const d=Math.hypot(h.x-x,h.y-y);
     if(d<dist-.01||d===dist&&h.ids.length===1){dist=d;chosen=h}
   }
   target=dist<=Math.max(45,Math.min(90,m.w*.12))?chosen:null;
   c.save();c.translate(x,y);c.lineWidth=2;c.shadowColor='#0a1717';c.shadowBlur=3;
   c.strokeStyle='#fff3c7';c.beginPath();
   for(let j=0;j<4;j++){c.moveTo(12,0);c.lineTo(26,0);c.rotate(Math.PI*.5)}
   c.stroke();
   if(target){
     const dx=target.x-x,dy=target.y-y;
     if(dist>26){c.setLineDash([2,5]);c.beginPath();c.moveTo(0,0);c.lineTo(dx,dy);c.stroke();c.setLineDash([])}
     c.translate(dx,dy);c.strokeStyle='#ffea98';c.lineWidth=2.5;c.beginPath();c.arc(0,0,24,0,Math.PI*2);c.stroke();
     if(target.plate){const [l,t,w,h]=target.label;c.beginPath();c.roundRect(l-target.x-3,t-target.y-3,w+6,h+6,7);c.stroke()}
   }
   c.restore();
   let ids=target?.ids,n=ids&&N[ids[0]];
   const text=ids?.length===1?(clickFollows()&&!gamePanel?.viewOnly(ids[0])?'引导　':'查看　')+(target.stand?n.stand.name:n.name):ids?.length?(target.plate?'展开 '+n.area+'　':'展开　')+ids.length+' 个目标':'移动准星靠近目标';
   const el=$('padTarget');
   if(gamePanel){
     // Keep the reticle and player visible. The destination label has its
     // own slot in the bottom strip and never needs a synchronous layout.
     if(!target&&!options.hints){show(el,false);return}
     fill(el,(target&&options.hints?badge('a'):'')+'<strong class="truncate">'+esc(text)+'</strong>');
     show(el);return;
   }
   const bounds=m.c.getBoundingClientRect();
   fill(el,(target?badge('a'):'')+'<strong class="truncate">'+esc(text)+'</strong>');
   el.style.left=bounds.left+x+'px';el.style.top=bounds.top+Math.max(110,y-108)+'px';el.style.maxWidth=Math.max(130,m.w-95)+'px';show(el);
 }
 function cancelHold(){hold=null;show('padHold',false)}
 function skipHold(now){
   if(!hold||hold.type!=='skip')return;
   if(root()!==hold.root||tracked()!==hold.target||wireTarget()!==hold.wire||prefs.tracking?.step!==hold.step||choice||(gamePanel||desk)&&!(gamePanel||desk).canHold()){cancelHold();return}
   const d=now-hold.since;
   if(d>=700){
     const was=hold.target;cancelHold();skipTracked();refresh();
     if(tracked()!==was)toast(gamePanel?'已跳过，可在「更多 · 标记记录」中撤回。':'已跳过这一步。可在快捷菜单撤回。');
   }else if(d>=145){
     const el=$('padHold');show(el);fill(el,badge('x')+'<div class="column"><strong class="truncate">'+(approachNow()?'按住结束入口段　':'继续按住跳过　')+esc(approachNow()?.name||N[hold.target].name)+'</strong><div class="progress"><i style="width:'+Math.floor(d/7)+'%"></i></div></div>');
   }
 }
 function backPad(){
   if(choice)return dismiss();
   if(mapZone())return setZone('list');
   if(root()===$('railBody')&&!term&&tab==='items'&&selItem)return itemsAction('item-back','');
   if(!desk&&root()===$('railBody')&&!term&&!npc&&chapter<0&&tab!=='map')return tabTo('map');
   back();
 }
 function actionX(){
   if(choice)return;
   if($('padGrid'))return key('del');
   if(preview)return preview.next();
   if(desk?.onGoal()){inspect(tracked()>=0?tracked():nextPlan()?.index);return}
   if(canChangeField())return fieldAlternatives(selected);
   const el=current();
   if(el?.dataset.action==='item-suggest')return el.click();
   if(el?.dataset.action==='item-open'){
     const r=bookItems.items.get(el.dataset.key),i=itemShortcut(r);
     itemsAction('item-open',el.dataset.key);
     if(i>=0)inspect(i,true,true);
     else toast('请先核对获取条件，再选择目的地。');
     return;
   }
   if(el?.matches('[data-action=inspect],[data-action=pin]')){
     const i=Number(el.dataset.key);
     hideModal();inspect(i,true,true);return;
   }
   if(!$('scrim').hidden)return;
   navigateAction('filters','');
 }
 function dispatch(code){
   if(transit)return;
   engage();
   const pickerActive=!!choice;
   if(gamePanel&&!choice&&!transit&&code!=='view'&&gamePanel.press(code)){refresh();return}
   if(code==='view'){
     if(game){transit=true;cancelHold();send({type:'return',pad:true});setTimeout(()=>{transit=false},2600)}
     else menu();
   }else if(code==='menu'){if(pickerActive)dismiss();else menu()}
   else if(code==='back'){backPad()}
   else if(code==='accept'){
     if(mapZone()){if(target)atlas.choose(target);else atlas.scale(1.4)}
     else{
       const el=current();
       if(el instanceof HTMLSelectElement)picker(el);
       else if(el?.matches('input[type=range]'))preview?.toggleReplay();
       else el?.click();
     }
   }else if(['up','down','left','right'].includes(code)){
     if(mapZone())selectMap(code);else move(code);
   }else if(code==='pageDown'||code==='pageUp'){
     move(code==='pageDown'?'down':'up',true);
   }else if(!pickerActive){
     const step=code==='rb'?1:-1;
     if(code==='lb'||code==='rb'){
       if($('padGrid')&&code==='lb')key('space');
       else if(preview?.directions)preview.segment(step);
       else if(preview)changeSelect($('exampleSelect'),step);
       else if(!$('scrim').hidden)move(step>0?'down':'up',true);
       else if(mapZone()){target=null;navigateAction('layer',(atlas.layer+step+layers.length)%layers.length)}
       else{
         const keys=desk?.tabs??Object.keys(navTabs),pos=Math.max(0,keys.indexOf(desk?.section()??(tab==='items'?'stats':tab)));
         zone='list';navigateAction('nav',keys[(pos+step+keys.length)%keys.length]);
       }
     }else if(code==='y'){
       if(preview)preview.camera();else if($('padGrid'))key('show');
       else if($('scrim').hidden)setZone(mapZone()?'list':'map');
     }else if(code==='x')actionX();
     else if(code==='l3'&&preview)preview.terrain();
     else if(code==='r3'&&preview)preview.reset();
     else if(code==='l3'&&$('scrim').hidden){navigateAction('locate','');setZone('map')}
     else if(code==='r3'&&$('scrim').hidden){if(mapZone())atlas.fit();else search()}
   }
   refresh();
 }
 function analog(n){
   const dz=options.dead/100;
   return Math.abs(n)<dz?0:Math.sign(n)*Math.min(1,(Math.abs(n)-dz)/(1-dz));
 }
 function accept(m){
   const b=m.buttons|0,t=Number(m.t),dev=m.device||'';
   if(scopeOn&&$('padScope')){
     device=dev;
     if(!using&&(b||m.lt>.15||m.rt>.15))engage(true);
     updateScope(m,b,t);return;
   }
   if(!dev){if(device){device='';suspend();gamePanel?.prompts()}return}
   if(device!==dev){device=dev;resetInput()}
   if(m.reset){resetInput();return}
   const lx=analog(m.lx||0),ly=analog(m.ly||0),rx=analog(m.rx||0),ry=analog(m.ry||0);
   const lt=Math.max(0,(m.lt-.15)/.85)||0,rt=Math.max(0,(m.rt-.15)/.85)||0;
   const moving=!!(lx||ly||rx||ry||lt||rt);
   const prev=frame;
   // Desktop hosts omit neutral samples between movements. An idle gap
   // must not make the first nudge start with four frames of movement.
   const span=prev?t-prev.t:0;
   const dt=span>0&&span<=85?Math.max(1,Math.min(66,span)):16;
   if(!prev||t<prev.t||t-prev.t>260)cancelHold();
   const edge=b&~(prev?.b||0),released=(prev?.b||0)&~b;
   frame={t,b};
   if(!using&&!(edge||moving))return;
   if(transit)return;
   // Preserve a valid focus when moving from mouse/keyboard to gamepad.
   // A deliberate opener still calls engage(true) in showGuide.
   if(!using)engage();
   if((gamePanel||desk)&&hold&&(edge&~0x4000))cancelHold();
   if(edge&0x20){dispatch('view');return}
   if(edge&0x10){dispatch('menu');return}
   if(edge&(options.flip?0x1000:0x2000)){cancelHold();dispatch('back');return}
   if(edge&(options.flip?0x2000:0x1000)){dispatch('accept');return}
   const hit=edge&0x8000?'y':edge&0x0100?'lb':edge&0x0200?'rb':edge&64?'l3':edge&128?'r3':'';
   if(hit){cancelHold();dispatch(hit);return}
   if(edge&0x4000){
     if(tracked()>=0&&$('scrim').hidden&&!choice&&((gamePanel||desk)?.canHold()??true))hold={type:'skip',target:tracked(),wire:wireTarget(),step:prefs.tracking.step,since:t,root:root()};
     else{dispatch('x');return}
   }
   if(b&0x4000&&hold){skipHold(t);return}
   if(released&0x4000&&hold){
     const short=t-hold.since<300;
     cancelHold();if(short)dispatch('x');return;
   }
   let direction=b&1?'up':b&2?'down':b&4?'left':b&8?'right':'';
   if(mapZone()){
     const dx=lx*Math.abs(lx)*.74+rx*.22,dy=ly*Math.abs(ly)*.74+ry*.22;
     if(dx||dy){
       const factor=dt*options.speed*Math.min(1.9,atlas.h/820)/atlas.k;
       atlas.motion();atlas.x+=dx*factor;atlas.y+=dy*factor;target=null;atlas.clamp();atlas.request();
     }
     if(rt!==lt){target=null;atlas.scale(Math.exp((rt-lt)*dt*.00172*options.speed))}
   }else{
     if(preview&&!choice&&Math.abs(lx)>.24&&Math.abs(lx)>Math.abs(ly)){
       preview.seekBy(Math.sign(lx)*Math.max(1,Math.floor(Math.abs(lx)*dt*(+$('seek').max+1)*.00022)));
     }else if(!direction&&(Math.abs(ly)>.28||Math.abs(lx)>.28))direction=Math.abs(ly)>=Math.abs(lx)?ly>0?'down':'up':lx>0?'right':'left';
     if(!choice&&preview){
       if(rx||ry)preview.turn(rx*dt*.0024,ry*dt*.002);
       if(lt!==rt)preview.scale(Math.exp((rt-lt)*dt*.0015));
     }else{
       if(ry)root().scrollTop+=ry*dt*.67;
       if(!direction&&(lt>.4||rt>.4))direction=rt>lt?'pageDown':'pageUp';
     }
   }
   if(!direction){repeat='';return}
   if(repeat!==direction||t>=nextRepeat){
     nextRepeat=t+(repeat===direction?(direction.startsWith('page')?240:mapZone()?182:123):360);
     repeat=direction;dispatch(direction);
   }
 }

 function start(){
   window.addEventListener('blur',()=>{resetInput();transit=false});
   document.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch'&&using)suspend()},true);
   document.addEventListener('keydown',e=>{if(!e.isComposing&&using)suspend()},true);
   $('padChoice').addEventListener('click',e=>{if(e.target===$('padChoice'))dismiss()});
   if(browserHost||!navigator.getGamepads)return;
   let lastSlot=-1,lastDevice='';
   const btnBits=[4096,8192,16384,32768,256,512,0,0,32,16,64,128,1,2,4,8,0,32];
   const loop=t=>{
     requestAnimationFrame(loop);
     if(document.hidden||!document.hasFocus())return;
     let list;
     try{list=Array.from(navigator.getGamepads()).filter(g=>g?.connected&&g.mapping==='standard')}catch{return}
     const p=list.find(v=>v.buttons.some(q=>q.pressed)||v.axes.some(a=>Math.abs(a)>.32))||list.find(v=>v.index===lastSlot)||list[0];
     if(!p){if(lastSlot!==-1){lastSlot=-1;accept({device:''})}return}
     const currentDevice=/054c|dualshock|dualsense|playstation|wireless controller.*sony/i.test(p.id)?'ps':'xbox';
     if(lastSlot!==p.index||lastDevice!==currentDevice)resetInput();
     lastSlot=p.index;lastDevice=currentDevice;
     const [lx,ly,rx,ry]=p.axes;
     const buttons=btnBits.reduce((mask,flag,k)=>mask|(p.buttons[k]?.pressed?flag:0),0);
     accept({buttons,t,lx,ly,rx,ry,lt:p.buttons[6]?.value||0,rt:p.buttons[7]?.value||0,device:lastDevice});
   };
   requestAnimationFrame(loop);
 }
 return {start,accept,scope,endScope,config,menu,quick,key,search,before,after,option,dismiss,paint,refresh,report,change,hud,onMap,show:showGuide,
    setZone,focus,current,options,setOption,badge,binding,layout,mapZone,symbol,move,selectMap,
    suspend,dispatch,enabled:()=>using,gameKeys:()=>options.gameGlyphs&&(using||device||options.symbol!=='auto')?layout():''};
})();
