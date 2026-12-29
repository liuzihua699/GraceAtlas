function followPlan(){
 const a=nextPlan();if(!a)return tabTo('route');
 if(a.decision)return endings();
 if(tracked()===a.index&&prefs.tracking.kind==='journey')inspect(a.index);else inspect(a.index,true,false,'journey');
}
function skipTracked(){
 const t=prefs.tracking;
 if(!t)return toast('还没有正在引导的步骤');
 if(approachNow()){finishAccess(true);return}
 if(t.revisit){clearTarget();toast('已停止重访')}
 else if(t.kind==='npc')markStep(t.key,t.step,'skip');
 else mark(tracked(),'skip');
}
function stepTarget(direction){
 let i=selected>=0?selected:tracked();
 const list=visibleList.includes(i)?visibleList:allIds;
 const j=list.indexOf(i);
 if(!list.length)return;
 const next=list[(j+direction+list.length)%list.length];inspect(next,tracked()===i&&tracked()>=0,true);
}
function back(){
 if(!$('scrim').hidden)return hideModal();
 if(!$('detail').hidden||!$('filters').hidden||!$('group').hidden){hideSide();redraw();return}
 if(term){clearSearch();$('query').blur();redraw();return}
 if(atlas.preview!=null){atlas.preview=null;atlas.path=null;redraw();return}
 if(desk?.back())return;
 if(tab==='items'&&selItem)return itemsAction('item-back','');
 if(tab==='items')return tabTo('map');
 if(npc){npc='';stepView=-1;redraw();return}
 if(chapter>=0){chapter=-1;redraw();return}
 if(game)return send({type:'return',pad:Pad.enabled()});
 if(tab!=='map')tabTo('map');
}
function showNpc(id){
 if(!index.routeById.has(id))return;
 clearSearch();hideModal();hideSide();tab='npc';npc=id;stepView=-1;chapter=-1;
 const current=model.routeStates.get(npc);
 if(current.next)atlas.focusNode(current.next.pin,false,false);
 $('railBody').scrollTop=0;if(touchLayout())toggleRail(true);redraw();
}
function showVideo(i){
 const v=videos[i];if(!v)return;
 hideModal();hideSide();clearSearch();chapter=i;tab='video';videoSection=v.group;filterSub='';
 $('railBody').scrollTop=0;atlas.focusNode(v.pin,false);if(touchLayout())toggleRail(true);redraw();
}
function resetFilters(){filter={source:'guide',states:'todo',area:'',site:'',section:'',kinds:[],cat:[],symbol:'',favorites:false};limits.list=45}
function navigateAction(a,k){
 if(gamePanel?.action(a,k)||desk?.action(a,k))return;
 const i=Number(k);
 if(a==='items'||a==='legendary'||a.startsWith('item-'))return itemsAction(a,k);
 if(['nav','inspect','npc','video','home'].includes(a))hideModal();
 switch(a){
 case 'paintings':paintingMenu();break;
 case 'home':tabTo('map');break;
 case 'nav':tabTo(k);break;
 case 'list':tabTo('list');break;
 case 'sites':listSpaces(k||siteScope);break;
 case 'site':visitSpace(k);break;
 case 'site-part':{const [region,segment]=k.split('|');visitSpace(region,segment);break}
 case 'current-space':currentList();break;
 case 'site-source':if(filter.site&&['guide','all'].includes(k)){filter.source=k;filter.symbol='';limits.list=45;redraw()}break;
 case 'mode':prefs.mode=k;routePage=k;savePrefs();hideSide();redraw();
  if(nextPlan())atlas.focusNode(nextPlan().index,false,false);break;
 case 'journey':routePage=k;tabTo('route',false);break;
 case 'stage':stageDialog(k);break;
 case 'basis':basisDialog();break;
 case 'basis-follow':hideModal();followPlan();break;
 case 'filters':
  if(!$('filters').hidden){show('filters',false);legend();break}
  clearSearch();if(['route','npc','video','items'].includes(tab)){tab='map';selItem=''}
  panelFocus('filters');redraw();break;
 case 'map-key':mapKey();break;
 case 'map-kind':showKind(k);break;
 case 'reset-filter':resetFilters();redraw();break;
 case 'allCats':filter.cat=[];filter.kinds=[];filter.symbol='';redraw();break;
 case 'area':resetFilters();filter.area=k;tabTo('list');if(visibleList.length)atlas.focusNode(visibleList[0]);break;
 case 'sort':listMode=k;redraw();break;
 case 'close-side':hideSide();redraw();break;
 case 'reset-search':clearSearch();redraw();break;
 case 'connect':case 'save':saveDialog();break;
 case 'choose-save':chooseSave();break;
 case 'copy-folder':copySaveFolder();break;
 case 'watch-save':chooseWatchedSave();break;
 case 'manual':goManual();break;
  case 'default-save':if(native&&!game){nativeStopped=false;hideModal();send({type:'defaultSave'})}break;
 case 'refresh':refreshFile(true);break;
 case 'pick-slot':slotSelect(i);break;
 case 'import':$('import').click();break;
 case 'export':exportPrefs();break;
 case 'confirm-import':
  if(pendingImport){prefs=pendingImport;pendingImport=null;savePrefs();buildModel();linkKey='';hideModal();redraw();toast('手动记录已导入')}
  break;
 case 'help':helpDialog();break;
 case 'passage':showPassage(i);break;
 case 'passage-start':startPassage(i);break;
 case 'fight':showFight(i);break;
   case 'fight-stats':showFight(i,true);break;
   case 'access':showAccess(i);break;
   case 'access-fog':showAccess(i,N[i].fog);break;
 case 'chambers':roomFrom(i);break;
 case 'chamber-home':roomFrom(i,'home');break;
 case 'chamber-here':roomFrom(i,portals.rooms.here(i,model));break;
 case 'chamber-start':chamberStart(k);break;
 case 'chamber-preview':chamberExample(k);break;
 case 'via-start':startAccess(k);break;
 case 'via-prepare':prepareAccess(k);break;
 case 'sill':openSill(k);break;
 case 'descent':openDescent(k);break;
 case 'landmark-view':openLandmark(i);break;
 case 'landmark-step':hideModal();inspect(i);break;
 case 'landing-view':openLanding(k);break;
 case 'via-path':openApproachRoute(k,false);break;
 case 'via-inside':openInsideRoute(k);break;
 case 'via-study':openApproachRoute(k,true);break;
 case 'via-focus':focusAccess(approachNow());break;
 case 'via-end':finishAccess(true);break;
 case 'study':studyMenu(i);break;
 case 'study-go':calcStudy(i);break;
 case 'grace-plan':openGracePlan(k);break;
 case 'grace-hop':graceHop(i);break;
 case 'stand-focus':atlas.focusStand(i);if(touchLayout())toggleRail(false);break;
 case 'path-view':openCached(i);break;
 case 'walk-from-here':continueWalk(i);break;
 case 'after-view':openCached(i,null,true);break;
 case 'path-fit':fitFollowPath();break;
 case 'example':exampleMenu(k===''?7:i);break;
 case 'act-next':preview?.next();break;
 case 'leg-prev':preview?.segment(-1);break;
 case 'leg-next':preview?.segment(1);break;
 case 'leg-here':preview?.here();break;
 case 'act-prev':preview?.previous();break;
 case 'camera':preview?.camera();break;
 case 'camera-auto':preview?.toggleReplay();break;
 case 'camera-rate':preview?.changeRate();break;
 case 'camera-terrain':preview?.terrain();break;
 case 'camera-reset':preview?.reset();break;
 case 'preview-map':previewMap(i);break;
 case 'end-example':atlas.path=null;atlas.preview=null;redraw();break;
 case 'omit':omitDialog();break;
 case 'theme':if(!game)selectTheme(daylight()?'night':'dawn',true);break;
 case 'settings':configDialog();break;
 case 'choices':choicesDialog(k);break;
 case 'choice':{
   const [code,opt,id]=k.split('|');
   if(!model.locked[code]){
    if(opt)prefs.choices[code]=opt;else delete prefs.choices[code];
    savePrefs();buildModel();redraw();choicesDialog(id);
   }break;
 }
 case 'close-modal':hideModal();break;
 case 'risk-list':riskDialog(k);break;
 case 'resume-route':resumeRoute(i);break;
 case 'return-route':hideModal();returnRoute();break;
 case 'dismiss-route':prefs.detour=null;savePrefs();redraw();break;
 case 'risk-npc':{
   const rs=model.routeStates.get(k);if(!rs?.next||rs.stop){hideModal();return}
   if(prefs.tracking&&!prefs.detour&&!(prefs.tracking.kind==='npc'&&prefs.tracking.key===k))prefs.detour=readTrack(prefs.tracking);
   showNpc(k);inspect(rs.next.pin,true,false,'npc',k,rs.offer);break;
 }
 case 'alert':alertDialog(k);break;
 case 'alerts':alertDialog();break;
 case 'endings':endings();break;
 case 'smith':smithDialog(k);break;
 case 'bells':bellDialog();break;
 case 'smith-reset':smithDialog(smithChoice.key,smithChoice.id,undefined,undefined,'smithFrom');break;
 case 'trophies':trophies();break;
 case 'trophy-filters':trophies(true);break;
 case 'trophy-mark':trophyMark(k);break;
 case 'npc':showNpc(k);break;
 case 'back-npc':npc='';stepView=-1;hideSide();$('railBody').scrollTop=0;redraw();break;
 case 'view-step':case 'step-now':{
   stepView=a==='step-now'?-1:i;const q=model.routeStates.get(npc),s=q.r.steps[stepView<0?q.offer:stepView];
   hideSide();if(s)atlas.focusNode(s.pin,false);$('railBody').scrollTop=0;redraw();break;
 }
 case 'step-yes':case 'step-skip':case 'step-reset':
   stepView=-1;markStep(npc,i,a.slice(5));break;
 case 'restore-step':{const [id,v]=k.split('.');markStep(id,Number(v),'reset');break}
 case 'track-step':{
   const t=index.routeById.get(npc).steps[i];
   inspect(t.pin,true,false,'npc',npc,i);break;
 }
 case 'video':showVideo(i);break;
 case 'back-vid':chapter=-1;hideSide();$('railBody').scrollTop=0;redraw();break;
 case 'v-group':videoSection=i;chapter=-1;limits.video=20;redraw();break;
 case 'more':limits[k]+=k==='list'?45:26;redraw();break;
 case 'marked':
  if(k==='manual'){filterSub=filterSub==='manual'?'':'manual';redraw();break}
  resetFilters();filter.states=k==='star'?'any':k;filter.favorites=k==='star';tabTo('list');break;
 case 'undo':restoreUndo();break;
 case 'reset':mark(i,'reset');break;
 case 'mark':case 'skip':{
   if(i===tracked()&&approachNow()){finishAccess(true);break}
   const op=a==='skip'?'skip':'yes';
   if(i===tracked()&&prefs.tracking?.revisit){clearTarget();toast('已停止重访')}
   else if(i===tracked()&&activeStep()){const t=prefs.tracking;markStep(t.key,t.step,op)}
   else mark(i,op);
   break;
 }
 case 'star':if(prefs.stars[N[i].id])delete prefs.stars[N[i].id];else prefs.stars[N[i].id]=true;savePrefs();redraw();break;
 case 'tracked':if(tracked()>=0)inspect(tracked(),false,true);break;
 case 'inspect':inspect(i);break;
 case 'pin':inspect(i,clickFollows(),true);break;
 case 'follow':inspect(i,true,true);break;
 case 'spring-first':inspect(i,true,true,'single','seal');break;
 case 'spring-go':inspect(i,true,true,'single','direct');break;
 case 'cancel':clearTarget();break;
 case 'follow-near':case 'follow-list':case 'follow-chapter':case 'follow-clip':
  trackNext(a.slice(7),['follow-clip','follow-chapter'].includes(a)?chapter:'');redraw();break;
 case 'skip-track':skipTracked();break;
 case 'follow-plan':followPlan();break;
 case 'prev':case 'next':stepTarget(a==='prev'?-1:1);break;
 case 'zoom-in':atlas.stepZoom(1.48);break;
 case 'zoom-out':atlas.stepZoom(1/1.48);break;
 case 'fit':atlas.fit();break;
 case 'relief':reliefDialog();break;
 case 'regional':atlas.relief.reset();atlas.zoom=2.7;atlas.clamp();atlas.request();break;
 case 'ground-mode':if(atlas.relief.keepMaps)break;atlas.relief.mode=k;put(stateKey+'ground',k);atlas.relief.reset();if(k==='ground')closerGround();atlas.clamp();hideModal();redraw();break;
 case 'ground-view':hideModal();closerGround(true);redraw();break;
 case 'ground-floor':changeFloor(k);break;
 case 'locate':
   if(model.pos)atlas.focus(model.pos,model.pos[0]===3?1.3:Math.max(4.5,atlas.zoom));
   else if((tracked()>=0||selected>=0||nextPlan()))atlas.focusNode(tracked()>=0?tracked():selected>=0?selected:nextPlan().index);
   else toast('请先读取角色存档。');break;
 case 'return':send({type:'return',pad:Pad.enabled()});break;
 case 'pad-config':Pad.config();break;
 case 'pad-scope':Pad.scope();break;
 case 'scope-exit':Pad.endScope(true);break;
 case 'pad-menu':Pad.menu();break;
 case 'pad-search':Pad.search();break;
 case 'pad-entry':Pad.option(i);break;
 case 'pad-key':Pad.key(k);break;
 case 'pad-quick':Pad.quick(k);break;
 case 'layer':hideSide();atlas.setLayer(i);redraw();break;
 case 'rail':toggleRail($('rail').classList.contains('closed'));break;
 }
}
function installInputs(){
 window.addEventListener('resize',()=>preview?.resize());
 document.addEventListener('click',e=>{
  if(e.target===$('scrim'))return hideModal();
  const el=e.target.closest('button[data-action]');
  if(el&&!el.disabled){navigateAction(el.dataset.action,el.dataset.key||'');return}
 });
 $('query').addEventListener('input',e=>{
   term=e.target.value.trim();resultIds=term?searchIds(term):[];show('searchKbd',!term);show('closeSearch',!!term);
   limits.list=45;hideSide();$('railBody').scrollTop=0;redraw();
 });
 document.addEventListener('change',e=>{
  const t=e.target,k=t.id,v=t.value;
  if(Pad.change(t))return;
  if(k==='craftAmount'){changeBatches(v);return}
  if(k.startsWith('smith')){smithChange(k,v);return}
  if(k==='floorPins'){atlas.relief.filterPins=t.checked;put(stateKey+'floor-pins',t.checked);atlas.request();return}
  if(k==='miniLocator'){atlas.relief.mini=t.checked;put(stateKey+'inset',t.checked);atlas.request();return}
  if(k==='groundSelect'){atlas.relief.reset();atlas.relief.lock=v;atlas.relief.choose();atlas.request();reliefDialog();return}
  if(k==='itemCategory'||k==='itemStatus'){if(k==='itemCategory')category=v;else itemStatus=v;limits.items=40;redraw();return}
  if(t.dataset.filter==='cat'){
    let codes=[...new Set(scopedIds().map(i=>N[i].cat))],set=filter.cat.length?filter.cat.filter(c=>codes.includes(c)):[...codes];
    if(!t.checked)set=set.filter(x=>x!==v);else set.push(v);
    filter.cat=set.length===codes.length?[]:!set.length?['none']:set.filter(x=>x!=='none'||set.length===1);
    filter.kinds=[];filter.symbol='';
  }else if(t.dataset.omit){
    prefs.omit=t.checked?prefs.omit.filter(k=>k!==t.dataset.omit):[...new Set([...prefs.omit,t.dataset.omit])];savePrefs();
  }else if(k==='styleSel'){
    prefs.style=v;savePrefs();send({type:'style',style:v});
  }else if(k==='auto'||k==='riskStop'||k==='autoEntry'||k==='clickNav'||k==='webClick'){prefs[k]=t.checked;savePrefs()}
  else if(k==='graceLeg'){graceHop(+v);return}
  else if(k==='exampleSelect'){exampleMenu(+v);return}
  else if(k==='npcGroup'){filterSub=v;limits.npc=28}
  else if(k==='sourceSel'&&Object.hasOwn(sourceNames,v)){filter.source=v;filter.section='';filter.cat=[];filter.kinds=[];filter.symbol=''}
  else if(k==='statusSel')filter.states=v;
  else if(k==='sitePart'&&filter.site){visitSpace(filter.site,v);return}
  else if(k==='areaSel'){filter.site='';filter.section='';filter.area=v;const i=index.areas.get(v)?.[0];if(i!=null)atlas.focusNode(i,false)}
  else if(k==='kindSel'){filter.kinds=v?[v]:[];filter.cat=[];filter.symbol=''}
  else if(k==='favoritesOnly')filter.favorites=t.checked;
  else return;
  limits.list=45;redraw();
 });
 document.addEventListener('keydown',e=>{
   if(e.isComposing)return;
   if(!$('padChoice').hidden&&e.key==='Escape'){Pad.dismiss();return}
   if(e.key==='Escape'){e.preventDefault();back();return}
   if(!$('scrim').hidden){
    if(e.key==='Tab'){
     const a=[...$('dialog').querySelectorAll('button:not(:disabled),input,select,a[href]')];
     if(a.length&&e.shiftKey&&(document.activeElement===a[0]||document.activeElement===$('dialog'))){e.preventDefault();a.at(-1).focus()}
     else if(a.length&&!e.shiftKey&&document.activeElement===a.at(-1)){e.preventDefault();a[0].focus()}
    }
    return;
   }
   if(e.key==='Enter'&&e.target===$('query')&&resultIds.length){inspect(resultIds[0]);return}
   if(['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;
   if(e.key==='/'||e.ctrlKey&&e.key.toLowerCase()==='k'){e.preventDefault();toggleRail(true);$('query').focus()}
   else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();stepTarget(e.key==='ArrowLeft'?-1:1)}
   else if(e.key==='+'||e.key==='=')atlas.scale(1.4);
   else if(e.key==='-')atlas.scale(.72);
   else if(e.ctrlKey&&e.key.toLowerCase()==='z'){e.preventDefault();restoreUndo()}
 });
}
initPage();
