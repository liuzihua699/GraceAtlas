// Optional in-area instructions. Each stop is a real, separate objective.
// A key does not prove a door is open. A skipped stop never counts as a key.
function passageNext(i){
 const steps=N[i]?.passage||[];
 let next=0;
 for(let j=0;j<steps.length;j++)if(model.done(steps[j]))next=j+1;
 return steps[next]??-1;
}
function haltNeedsPassage(i){
 return !!N[i]?.halt?.gated&&passageNext(i)>=0;
}
function passageLink(i){
 const t=prefs.tracking;
 const active=t?.kind==='passage'&&tracked()===i;
 const dest=active?ref(t.key):i,steps=N[dest]?.passage;
 if(!steps?.length)return '';
 const next=passageNext(dest),title=active?'正在准备 · '+(steps.indexOf(i)+1)+' / '+steps.length:'通路准备';
 const hint=active?'之后前往'+N[dest].name:next>=0?'先到'+N[next].name:'前置已确认，查看通路';
 return button('passage',icon(next<0?'check':'route',17)+'<span class="column spread"><strong>'+title+'</strong><small>'+esc(hint)+'</small></span>'+icon('right',15),'linkrow mt8',dest);
}
function afterLink(i){
 const r=cachedPaths.passage(i);if(!r)return '';
 return button('after-view',icon('route',17)+'<span class="column spread"><strong>通路开启后 · 三维预览</strong><small>从 '+esc(shortPlace(N[r[0]]))+' 出发</small></span>'+icon('right',15),'linkrow mt8',i);
}
function showPassage(dest){
 const n=N[dest],steps=n?.passage;if(!steps?.length)return;
 const next=passageNext(dest),t=prefs.tracking,active=t?.kind==='passage'&&t.key===n.id;
 let html='<p class="mini mb">从尚未完成的一步开始。读到完成记录或手动确认后'+(prefs.auto?'会继续引导。':'可回来选下一步。')+'跳过会停止这段准备。</p>';
 if(n.shortcut)html+=tipBox('这条路线从地底大道旁出发，按已开启的捷径计算。首次探索可以沿通道绕到门后开门，已经在另一侧时可直接前往目标。',false,'可选捷径');
 for(const [idx,j]of [...steps,dest].entries()){
   const step=N[j],done=model.done(j),current=active&&tracked()===j,end=j===dest;
   const label=model.observed[j]===true?'已读取':done?'手动确认':model.state[j]==='skip'?'已跳过':current?'引导中':(next===-1?end:next===j)?'接下来':'待核对';
   html+=button('inspect',icon(done?'check':end?'pin':'flag',17)+'<span class="column spread"><strong>'+tag(label,done?'good':current?'gold':'')+' '+(end?'目标':(idx+1))+ ' · '+esc(step.name)+'</strong><span class="sub">'+esc(step.body)+'</span></span>'+icon('right',16),'linkrow',j);
 }
 if(next>=0&&model.state[next]==='skip')html+=tipBox('这一步曾被跳过。恢复后会清除该步的跳过标记，再次引导。',true);
 const cta=next<0?'前往最终目标':active&&tracked()===next?'查看当前引导':model.state[next]==='skip'?'恢复此步并引导':prefs.auto?'依次引导至目标':'前往这一步';
 html+=afterLink(dest)+button('passage-start',icon('arrow',18)+cta,'primary full mt',dest);
 modal('通路准备',html);
}
function stagePassage(dest,j){
 assignTrack(j,'passage',N[dest].id,-1,undefined,false,true);
}
function startPassage(dest){
 const n=N[dest];if(!n?.passage?.length)return;
 const next=passageNext(dest),old=prefs.tracking;
 if(next>=0&&model.state[next]==='skip'){
   delete prefs.mark[model.manualKey(next)];buildModel();
 }
 if(old&&tracked()===dest&&old.kind!=='single'&&old.kind!=='passage'&&!prefs.detour)prefs.detour=readTrack(old);
 hideModal();
 if(next<0){inspect(dest,true);return}
 if(old?.kind!=='passage'||old.key!==n.id||tracked()!==next)stagePassage(dest,next);
 inspect(next);
 if(approachNow())focusAccess(approachNow());
 toast(paused()?'先核对支线和选择，再继续。':'通路准备 · '+N[next].name);
}
function advancePassage(t,i){
 const dest=ref(t.key),n=N[dest];
 if(!n?.passage?.includes(i)){clearTarget(false);return}
 const next=passageNext(dest);
 if(next===i&&!model.passed(i)&&!model.done(dest))return;
 const showing=selected===i,stop=model.state[i]==='skip'||!prefs.auto||model.done(dest)||next>=0&&model.state[next]==='skip';
 if(stop){
   clearTarget(false);
   if(showing&&atlas){selected=dest;atlas.focusNode(dest,true,true);openDetail()}
   toast(model.done(dest)?'目标已有记录。':next>=0&&model.state[next]==='skip'?'准备已停止。跳过不代表已完成。':'可在「通路准备」选择下一步。');
   return;
 }
 if(next>=0)stagePassage(dest,next);
 else if(prefs.detour?.id===n.id&&!prefs.detour.prepGate){
   const original=prefs.detour;prefs.detour=null;prefs.tracking=original;
   if(mustCheck(original))original.checkpoint=true;
   linkKey='';if(atlas){atlas.path=null;atlas.preview=null}savePrefs();
 }else assignTrack(dest,'single','',-1,undefined,false,true);
 if(showing&&atlas){
   selected=tracked();
   if(approachNow())focusAccess(approachNow());else atlas.focusNode(selected,true,true);
   openDetail();
 }
 toast(next>=0?'下一步 · '+N[next].name:'通路准备完成，接回原目标。');
}
