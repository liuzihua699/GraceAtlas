// Conditions deliberately represent local evidence, never a platform trophy API.
(function(out){
'use strict';
const bosses=[
 [649,'“接肢”葛瑞克'],[1828,'“碎星”拉塔恩'],[3311,'“恶兆王”蒙葛特'],[3575,'“亵渎君王”拉卡德'],
 [4063,'“腐败女神”玛莲妮亚'],[3942,'“鲜血君王”蒙格'],[4186,'“黑剑”玛利喀斯'],[4216,'战士荷莱·露'],
 [4170,'“龙王”普拉顿桑克斯'],[1214,'“满月女王”蕾娜菈'],[2168,'“死龙”弗尔桑克斯'],[4117,'神皮双人组'],
 [3698,'火焰巨人'],[2252,'诺克史黛拉的龙人士兵'],[1959,'祖灵之王'],[1985,'英雄石像鬼'],
 [502,'“恶兆妖鬼”玛尔基特'],[1170,'拉达冈的红狼'],[2849,'神皮贵族'],[2135,'“熔岩土龙”马卡尔'],
 [3284,'初始之王葛孚雷（金色残影）'],[3397,'“恶兆之子”蒙格'],[1915,'仿身泪滴'],[3988,'“圣树骑士”罗蕾塔'],
 [2338,'“黑暗弃子”艾丝缇'],[402,'狮子混种'],[1293,'禁卫骑士罗蕾塔'],[2937,'“铁棘”艾隆梅尔'],
 [1473,'祖灵'],[3569,'老将尼奥']
];
const sets=[
 ['arms','传说中的武器',['weapon']],['spirits','传说中的灵魂',['spirit']],
 ['spells','传说中的魔法、祷告',['sorcery','incantation']],['talismans','传说中的护符',['talisman']]
];
const awardIds=['full','hold','rune','burn','lord','stars','flame',...sets.map(v=>v[0]),...bosses.map(v=>'boss'+v[0])];
function weapon(gear,raw){
 const n=Number(raw);
 if(!Number.isSafeInteger(n)||n<10000)return null;
 const key='w:'+(n-n%10000),base=gear.data[key];
 if(!base)return null;
 const [kind,cost,req,weight]=gear.variants[n-n%100]||base;
 const stones=gear.stones[kind],money=gear.costs[cost],max=stones.length,level=n%100;
 if(level>max)return null;
 return {key,raw:n,req,weight,level,max,stones,money};
}
function weapons(gear,s){
 const list=[],equipped=new Set((s.equipment||[]).map(Number));
 for(const field of ['bag','box']){
  for(const [k,q] of Object.entries(s.inventory?.[field]||{})){
   if(!k.startsWith('w:')||!(q>0))continue;
   const w=weapon(gear,k.slice(2));if(!w)continue;
   list.push({...w,field,q,equipped:field==='bag'&&equipped.has(w.raw)});
  }
 }
 return list.sort((a,b)=>(b.equipped-a.equipped)||(b.level-a.level)||(a.field==='box')-(b.field==='box')||a.raw-b.raw);
}
function plan(w,s,start,end){
 if(!w)return null;
 const clamp=(n,min,max,def)=>Number.isInteger(n)?Math.max(min,Math.min(n,max)):def;
 const from=clamp(start,0,w.max,w.level),to=clamp(end,from,w.max,w.max);
 const rows=[],pack=s.inventory;let runes=0;
 for(let i=from;i<to;i++){
  const [id,n]=w.stones[i],key='g:'+id;
  let r=rows[rows.length-1];
  if(!r||r.key!==key){
   r={key,need:0,bag:pack?.bag?.[key]||0,box:pack?.box?.[key]||0,from:i+1};
   rows.push(r);
  }
  r.need+=n;r.to=i+1;r.shortage=pack?Math.max(0,r.need-r.bag-r.box):null;
  runes+=w.money[i];
 }
 const requirements=w.req.map((need,i)=>({need,current:s.stats?.[i+3]}));
 const gap=Number.isInteger(s.runes)?Math.max(0,runes-s.runes):null;
 return {rows,runes,gap,from,to,requirements};
}
function finales(m,owned){
 const f=m.f,post=!!f[120],cured=!!f[116],locked=!!f[108]&&!cured,win=!!f[19000800]||!!f[71900];
 const has=(i,key)=>m.done(i)||(key&&owned.has(key));
 const sign=!!(m.done(2378)||f[1034509406]);
 const ways=[
  ['age','衰颓时代','触碰濒毁玛莉卡，选择「修复艾尔登法环」。','melina',true],
  ['stars','群星时代','先完成菈妮的委托。在地面使用蓝色召唤记号，避开玛莉卡的交互提示。','ranni',sign],
  ['dusk','潜藏者时代','完成菲雅的委托。修复时选「死王子的修复卢恩」。','fia',has(2169,'g:8183')],
  ['order','律法时代','跟随柯林和金面具。修复时选「完美律法的修复卢恩」。','corhyn_goldmask',has(4200,'g:8182')],
  ['despair','绝望赐福','交付温床的诅咒。修复时选「忌讳诅咒的修复卢恩」。','dung_eater',has(5572,'g:8184')],
  ['flame','癫火之王','先到癫火封印接受三指，保留癫火再触碰濒毁玛莉卡。','hyetta',locked]
 ].map(([key,title,text,route,ok])=>{
  const flame=key==='flame',blocked=flame?cured:locked;
  const chosen=post&&(key==='stars'&&f[21]||key==='flame'&&f[22]);
  const state=post?(chosen?'已达成':'已选结局'):blocked?(flame?'本周目已解除':'受癫火限制'):!ok?'还需核对':!win?'待击败最终首领':key==='stars'?'检查蓝色记号':'条件已具备';
  return {key,title,text,route,ok:!!ok,blocked,state};
 });
 return {post,cured,locked,win,ways,needle:!!has(4065,'g:2190')};
}
function awards(m,book,owned,gear){
 const f=m.f,p=m.prefs,rows=[],weaponsHeld=weapons(gear,m.sample);
 const add=(group,key,name,test,tip='',action='inspect',target='',manual=false)=>{
  const verified=!!test,checked=!!p.awards?.[key],assisted=!!manual;
  rows.push({group,key,name,verified,checked,assisted,complete:verified||checked||assisted,tip,action,target});
 };
 const mark=i=>m.state[i]==='manual';
 const got=book.acquired(m.sample),seen=r=>owned.has(r.id)||got.has(r.id);
 const max=weaponsHeld.find(w=>w.level===w.max&&w.max>0);
 add('成长与主线','hold','圆桌厅堂',f[105]||f[71190],'前往大赐福','inspect',810,mark(810));
 add('成长与主线','rune','大卢恩',[191,192,193,194,195,196].some(k=>f[k]),'在神授塔恢复任一大卢恩的力量','inspect',663,[663,1861,3442,3592,4070].some(mark));
 add('成长与主线','burn','黄金树祝融',f[110]||f[118]||f[13000800],'抵达巨人火焰大锅，先核对支线','inspect',4074,mark(4074));
 add('成长与主线','full','弑神武器',!!max,max?book.items.get(max.key).name+' ＋'+max.max:'将任一武器强化至上限','smith',max?.key||'');
 for(const [key,name,cats]of sets){
  const rs=book.legends.filter(r=>cats.includes(r.cat));
  const missing=rs.filter(r=>!seen(r)&&!p.collected?.[r.id]);
  const v=rs.every(seen);
  const tip=(rs.length-missing.length)+' / '+rs.length+(missing.length?' · 查找「'+missing[0].name+'」':' · 已对齐清单');
  add('传说收集',key,name,v,tip,missing.length?'item-open':'legendary',missing[0]?.id||'',!v&&!missing.length);
 }
 for(const [i,name] of bosses){
  const v=m.state[i]==='read'||i===402&&f[1043300800]||i===3575&&f[16000800];
  add('首领', 'boss'+i,name,v,m.d.nodes[i].area,'inspect',i,mark(i));
 }
 add('三个结局','lord','艾尔登之王',f[120]&&f[20],'四种修复结局共用一项','endings');
 add('三个结局','stars','星星时代',f[120]&&f[21]||m.state[4221]==='read','地面蓝色召唤记号','endings','',mark(4221));
 add('三个结局','flame','癫火之王',m.state[4222]==='read','保留三指的癫火','endings','',mark(4222));
 const done=rows.filter(r=>r.complete).length;
 add('白金','all','艾尔登法环',rows.every(r=>r.verified),'其余 '+done+' / '+rows.length+' 项','trophy-filters','',done===rows.length);
 return rows;
}
Object.assign(out,{weapon,weapons,plan,awardIds,bosses,sets,finales,awards});
})(typeof module!=='undefined'&&module.exports?module.exports:globalThis.AtlasGoals={});
