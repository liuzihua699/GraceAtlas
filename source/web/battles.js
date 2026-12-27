// Encounter notes are informational. A spawn location does not prove a win.
const physicalTypes=['普通','斩击','打击','突刺','魔力','火','雷','圣'];
const statusTypes=['中毒','猩红腐败','出血','冻伤','睡眠','发狂'];
function defenceLine(b){
 const low=Math.min(...b.defence);
 if(!Number.isFinite(low))return '';
 const labels=physicalTypes.filter((_,i)=>b.defence[i]===low);
 return labels.length>3?'查看减伤与异常抗性':labels.join('、')+'的基础减伤最低';
}
function fightLink(i){
 const q=N[i],b=q.battle;
 if(!b)return '';
 const later=b.later!=null&&!model.done(b.later)&&!model.done(i);
 const label=later?'首次挑战从场外出发，战后可找「'+shortPlace(N[b.later])+'」。':'';
 if(!b.defence&&!b.tips?.length&&!b.optional?.length)return later?'<p class="mini mt8">'+esc(label)+'</p>':'';
 const sub=b.defence?defenceLine(b):label||'入场前检查与应对';
 return button('fight',icon('boss',18)+'<span class="column"><strong>'+(b.defence?'备战 · 打法与抗性':'备战建议')+'</strong><span class="sub">'+esc(sub)+'</span></span>'+icon('right',16),'linkrow mt8',i);
}
function defenceGrid(b){
 const low=Math.min(...b.defence);
 const dmg=physicalTypes.map((s,k)=>{
   const v=b.defence[k];
   return '<div class="battle-value'+(v===low?' best':'')+'"><small>'+s+'</small><strong>'+(v<0?'−'+Math.abs(v):v)+'%</strong></div>';
 }).join('');
 const states=statusTypes.map((s,k)=>{
   const v=b.status[k];
   return '<div class="battle-value"><small>'+s+'</small><strong class="'+(v==null?'sub':'')+'">'+(v==null?'免疫':v)+'</strong></div>';
 }).join('');
 return titlebar(line('sword','基础减伤'))+'<div class="battle-grid">'+dmg+'</div>'+
  '<p class="mini">数值越低，同等面板下这一类伤害被抵消得越少。负值表示该类伤害有额外增幅。</p>'+
  titlebar(line('magic','异常状态 · 基础累积门槛'))+'<div class="battle-grid status">'+states+'</div>'+
  '<p class="mini">门槛越低，首次触发需要的累积量越少。睡眠有时只会造成短暂硬直。</p>'+
  tipBox('常态、单体参考值。未计入部位、盾牌、阶段增益、环境与周目变化。多人战或组合敌人请以当前对手为准。',false,'数值范围');
}
function showFight(i,stats=false){
 const n=N[i],b=n?.battle;if(!b)return;
 const g=model.suggestedGrace(i),s=g.reference?.[2]??g.open?.[2];
 let t='<div class="eyebrow">'+icon('boss',17)+esc(n.name)+'</div>';
 if(b.defence)t+='<div class="actiongrid mt8">'+button('fight',icon('sword',16)+'打法与通路',stats?'soft':'secondary',i)+button('fight-stats',icon('stats',16)+'减伤与异常',stats?'secondary':'soft',i)+'</div>';
 if(stats&&b.defence){
    t+=defenceGrid(b);
 }else{
    if(b.tips?.length)t+='<ol class="battle-advice">'+b.tips.map(t=>'<li>'+esc(t.replace(/([^！。？])$/,'$1。'))+'</li>').join('')+'</ol>';
    if(!b.tips?.length)t+='<p class="bodycopy">'+esc(n.body)+'</p>';
    if(b.later!=null&&!model.done(b.later)&&!model.done(i))t+=tipBox('首次前往时，先找场外的路。打完再去找「'+shortPlace(N[b.later])+'」。',false,'战后赐福');
    if(n.fog)t+=button('access-fog',icon('flag',17)+'查看战前入口','primary full mt8',i);
    t+=passageLink(i);
    for(const j of b.optional||[]){
       t+=button('inspect',icon(model.done(j)?'check':'npc',16)+'<span class="column"><small>支线与召唤 · '+(model.done(j)?'已有记录':'可选')+'</small><strong>'+esc(shortPlace(N[j]))+'</strong></span>'+icon('right',16),'linkrow mt8',j);
    }
    if(s!=null&&N[s]&&s!==i&&s!==b.later){
       t+=button('inspect',icon('grace',17)+'<span class="column"><strong>从'+esc(shortPlace(N[s]))+'出发</strong><small>'+(model.done(s)?'已有记录':'参考起点 · 先确认已开启')+'</small></span>'+icon('right',16),'linkrow mt8',s);
    }
 }
 t+=button('close-modal',icon('left',16)+'返回地点','soft full mt',i);
 modal('备战建议',t);
}
