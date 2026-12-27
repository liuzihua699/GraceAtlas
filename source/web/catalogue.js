// Pure index for inventory, delivery points and optional gathering layers.
(function(out){
'use strict';
const categories={weapon:'武器',shield:'盾牌',armor:'防具',talisman:'护符',sorcery:'魔法',incantation:'祷告',ash:'战灰',spirit:'骨灰',crystaltear:'结晶露滴',cookbook:'制作笔记',map:'地图碎片',blessing:'幽影庇佑',seed:'圣杯强化',whetblade:'砥石',key:'关键道具',bell:'铃珠',painting:'绘画',remembrance:'追忆',greatrune:'大卢恩',upgrade:'强化材料',material:'制作素材',consumable:'消耗品',ammo:'箭矢弹药',gesture:'肢体动作',info:'文件',multiplayer:'多人道具'};
const icons={weapon:'sword',shield:'shield',armor:'helmet',talisman:'talisman',sorcery:'magic',incantation:'prayer',ash:'ashwar',spirit:'ashes',crystaltear:'tear',cookbook:'book',map:'map',blessing:'shadow',seed:'seed',whetblade:'steel',key:'key',bell:'bell',painting:'picture',remembrance:'boss',greatrune:'grace',upgrade:'gem',material:'herb',gesture:'gesture',info:'book',ammo:'arrow',consumable:'flask',multiplayer:'people'};
function normal(k,items){
 if(items.has(k))return k;
 if(items.equivalent?.has(k))return items.equivalent.get(k);
 if(k.startsWith('w:')){
    const x=Number(k.slice(2)),base='w:'+(x-x%10000);
    if(items.has(base))return base;
 }
 if(k.startsWith('g:')){
    const x=Number(k.slice(2)),base='g:'+(x-x%100);
    if(x>=8148&&x<=8153&&items.has('g:'+(x-8148+191)))return 'g:'+(x-8148+191);
    if(x%100<=10&&items.get(base)?.cat==='spirit')return base;
 }
 return null;
}
function inventory(pack,items){
 const known=new Map();
 if(pack)for(const section of ['bag','box','bound','gestures']){
   for(const [raw,count]of Object.entries(pack[section]||{})){
     const k=normal(raw,items);if(!k||!count)continue;
     if(!known.has(k))known.set(k,{bag:0,box:0,bound:0,gestures:0,level:0,count:0});
     const lot=known.get(k);
     lot[section]+=count;lot.count+=count;
     if(k!==raw&&items.get(k).cat==='greatrune')lot.inactive=true;
     else if(k!==raw)lot.level=Math.max(lot.level,Number(raw.slice(2))%100);
   }
 }
 return known;
}
function currentMaterials(saved,stock,keys){
 if(!saved||!stock||Array.isArray(stock)||typeof stock!=='object'||!keys?.size)return saved;
 const held=Object.entries(stock);
 if(held.some(([k,v])=>!keys.has(k)||!Number.isInteger(v)||v<1||v>9999))return saved;
 const bag={...saved.bag};
 for(const k of keys)delete bag[k];
 for(const [k,v]of held)bag[k]=v;
 return {...saved,bag,liveMaterials:true};
}
function craftPlan(r,batches,stock){
 if(!r?.recipe)return null;
 const amount=Math.max(1,Math.min(99,Math.floor(Number(batches)||1)));
 const cost=r.recipe.map(([key,per])=>{
    const need=per*amount;
    if(!stock)return {key,per,need,unknown:true};
    const {bag=0,box=0}=stock.get(key)||{};
    const take=Math.min(box,Math.max(0,need-bag));
    return {key,per,need,bag,box,take,missing:Math.max(0,need-bag-take)};
 });
 const withBag=stock?Math.min(...cost.map(s=>Math.floor(s.bag/s.per))):null;
 const withBox=stock?Math.min(...cost.map(s=>Math.floor((s.bag+s.box)/s.per))):null;
 return {cost,amount,withBag,withBox,kind:r.vessel,book:r.src.find(s=>s[0]==='craft')?.[3]};
}
function indexItems(db,idx,progress){
 const items=new Map(),awards=new Map(),base=db.base,N=idx.d.nodes,fold=progress.fold;
 if(base!==N.length)throw new Error('图鉴和地图版本不一致');
 const append=(i,r,search)=>{
    if(!awards.has(i))awards.set(i,[]);
    const rewards=awards.get(i);
    if(!rewards.includes(r))rewards.push(r);
    if(search){
       const n=N[i],keys=[r.name,...r.py.split(' '),r.en,...r.alias||[]].map(fold).filter(Boolean);
       n.words.push(...keys);
       const blob=keys.join(' ');n.primary+=' '+blob;n.search+=' '+blob;
    }
 };
 const names=['可采集素材','限量采集','商人位置','补充位置','人物位置','灵魂气流','封印石堆'];
 const hints=['沿标记寻找素材。刷新后可能再次出现，单独记在图鉴，地图完成率不受影响。','留意墙面、地面和高低差。采集后会在存档更新时核对位置。部分点位需要手动勾选。','找到对应人物后打开商店，库存、价格和可购阶段以游戏内显示为准。人物可能随支线转移。'];
 items.equivalent=new Map();
 for(const r of db.rows){
   items.set(r.id,r);
   for(const key of r.equivalent||[])items.equivalent.set(key,r.id);
   const cn=fold(r.name);
   r.tokens=[cn,...r.py.split(' '),fold(r.en),...(r.alias||[]).map(fold)];
   if(progress.literal(r.name)!==cn)r.tokens.push(progress.literal(r.name));
   r.search=r.tokens.join(' ')+' '+fold(categories[r.cat]);
 }
 for(const [code,block,xyz,p,near,key,title,type] of db.fields){
   const r=items.get(key),i=N.length,id='atlas.'+code.replaceAll(':','.'),event='id/'+id;
   const name=type===2||type>=5?title:r.name;
   const node={i,event,id,name,kind:names[type],area:N[near].area,p,block,xyz,tags:[],role:'extra',
     body:hints[type]||title,test:['confirm'],cat:type===2?'trade':type===4?'story_and_quests':r?.cat==='upgrade'?'upgrade_stones':'consumables_materials_runes',
     extra:true,extraType:type,near,limit:type===4?'这个位置涉及人物奖励。请选择希望保留的支线，再决定是否进行下一步。':'',
     spell:r?.py.split(' ')||[],words:[fold(name)],titleKey:fold(name),original:progress.literal(name),primary:fold(name),search:fold(name+N[near].area+N[near].name),text:''};
   const note=db.fieldNotes?.[code];
   if(note){
     node.area=note.area;node.body=note.text;node.text=fold(note.text);node.search=fold(name+note.area+N[near].name);
     if(note.spot){node.spot=note.spot;node.search+=' '+fold(note.spot)}
     if(note.stop&&note.stand){node.stop=note.stop;node.stand=note.stand}
     if(note.markerOnly)node.markerOnly=true;
     if(note.trap){node.trap=true;node.limit='崖边会坍塌，可能坠亡。只标记位置，不纳入连续引导。'}
   }
   if(db.placeTerms?.[near])node.search+=' '+db.placeTerms[near];
   if(db.fieldPassages?.[code])node.passage=db.fieldPassages[code];
   if(type===1&&code.startsWith('g.'))node.test=['geo',code.slice(2)];
   if(type>=5){
     const guide=db.travel[code];node.cat='mechanism';node.travel=guide;node.body=guide.body;
     node.spell=guide.spell;node.words.push(names[type]);node.text=fold(guide.body);
     node.search+=fold(guide.spell.join(' ')+N[near].name);
     if(type===6){node.test=['f',guide.flag];node.event='f/'+guide.flag}
   }
   if(idx.group.has(node.event))idx.group.get(node.event).push(i);else idx.group.set(node.event,[i]);
   idx.byId.set(id,i);N.push(node);
   if(r)append(i,r,false);
 }
 for(const r of items.values()){
    const places=new Set();
    for(const [t,,i]of r.src){
      if(i<0)continue;
      if(!places.has(i)&&['legend','pin'].includes(t))append(i,r,true);
      places.add(i);
    }
    for(const i of r.field||[]){places.add(i);if(i<base)append(i,r,false)}
    r.pins=Array.from(places);
 }
 // Link a recipe or a piece of armor to an obtainable prerequisite once.
 // Do not attribute its reward, acquisition history or auto-completion to the result.
 for(const r of items.values()){
    if(r.pins.length)continue;
    const methods=r.src.filter(([kind,,,key])=>['craft','alter'].includes(kind)&&items.get(key)?.pins.length);
    if(methods.length===1)r.prereq={kind:methods[0][0],key:methods[0][3]};
 }
 const legends=db.rows.filter(r=>r.trophy);
 // GaitemGameData is character-wide history. Never use it to consume route
 // steps, gate a current-cycle quest, or estimate material quantities.
 const trophyGroups=['w','g','a'].map(prefix=>legends.filter(r=>r.id.startsWith(prefix+':')).sort((a,b)=>Number(a.id.slice(2))-Number(b.id.slice(2))));
 let previous,previousBits,known;
 const acquired=sample=>{
   const raw=sample?.history,bits=sample?.trophies;
   if(known&&raw===previous&&bits===previousBits)return known;
   previous=raw;previousBits=bits;known=new Set();
   for(const k of raw||[]){
     const prefix=({0:'w:',1:'p:',2:'a:',4:'g:',8:'e:'})[k>>>28];
     if(!prefix)continue;
     const key=normal(prefix+(k&0xfffffff),items);
     if(!key||items.get(key).cat==='gesture')continue;
     known.add(key);
   }
   if(bits)for(let j=0;j<3;j++)for(const [bit,r]of trophyGroups[j].entries()){
     if(bits[j]&(1<<bit))known.add(r.id);
   }
   return known;
 };
 const matches=(q,limit=Infinity)=>{
   const words=String(q).trim().split(/\s+/).map(fold).filter(Boolean);
   if(!words.length)return [];
   const top=[],rest=[];
   for(const r of db.rows)if(words.every(t=>r.search.includes(t))){
     (words.some(t=>r.tokens.includes(t))?top:rest).push(r);
   }
   return top.concat(rest).slice(0,limit);
 };
 const materialKeys=new Set(db.rows.filter(r=>r.cat==='material'||r.cat==='upgrade').map(r=>r.id));
 for(const r of db.rows)for(const [k]of r.recipe||[])materialKeys.add(k);
 return {rows:db.rows,items,awards,base,legends,matches,acquired,inventory:s=>inventory(s,items),
    materialKeys,livePack:(saved,stock)=>currentMaterials(saved,stock,materialKeys)};
}
Object.assign(out,{categories,icons,normal,indexItems,inventory,craftPlan});
})(typeof module!=='undefined'&&module.exports?module.exports:globalThis.AtlasCatalogue={});
