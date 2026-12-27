// Pure state calculations shared by the guide, the in-game browser and offline tests.
(function(out){
'use strict';
const literal=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[\s【】「」：:、查“”｜|\-—_.,。·'（）()]/gu,'');
const fold=s=>literal(s)
  .replaceAll('史东维尔','史东薇尔').replaceAll('史东威尔','史东薇尔').replaceAll('法姆亚兹拉','天空城')
  .replaceAll('雷亚卢卡利亚','魔法学院').replaceAll('罗德莉卡','罗德利卡').replaceAll('拉妮','菈妮').replaceAll('蒙格特','莫格特')
  .replaceAll('瑟濂','瑟廉').replaceAll('玛丽卡','玛莉卡').replaceAll('断崖下的地下墓地','崖底地下墓地').replaceAll('断崖下地下墓地','崖底地下墓地').replaceAll('石棺大裂谷','石棺大洞').replaceAll('幽影地','幽影之地');
const distance=(p,q)=>p&&q&&p[0]===q[0]?Math.hypot(p[1]-q[1],p[2]-q[2]):Infinity;
const inWorld=m=>m?.startsWith('m60_')||m?.startsWith('m61_');
// Never take a transitive closure. The two versions of Leyndell are separate.
const shared=(db,a,b)=>!!a&&!!b&&(a===b||!!db.sharedFrames?.some(group=>group.includes(a)&&group.includes(b)));
const pin3=n=>n?.departure||n;
function project(db,m,pos){
  if(!pos||pos.length!==3||!pos.every(Number.isFinite)||!/^m\d\d_\d\d_\d\d_\d\d$/.test(m))return null;
  if(inWorld(m)){
    const [,a,b,k]=m.split('_'),scale=1<<(Number(k)&15);
    return [m[2]==='1'?2:0,(+a+.5)*scale*256-128+pos[0],(+b+.5)*scale*256-128+pos[2]];
  }
  const f=db.frames[m.slice(0,9)+'_00'];
  return f?[f[0],f[1]+pos[0],f[2]+pos[2]]:null;
}
function match(flags,conditions){
  return !!conditions?.some(row=>row.length&&row.every(x=>flags[Math.abs(x)]===(x>0)));
}
function reached(db,sample,n,p){
  const [op,k,a,b]=n.test,f=sample.flags||{};
  if(op==='f')return f[k];
  if(op==='n')return f[k]===true?false:f[k]===false?true:undefined;
  if(op==='any'||op==='all'){
    let unknown=false;
    for(let j=1;j<n.test.length;j++){
      const v=f[n.test[j]];
      if(op==='any'&&v===true)return true;
      if(op==='all'&&v===false)return false;
      if(typeof v!=='boolean')unknown=true;
    }
    return unknown?undefined:op==='all';
  }
  if(op==='geo'){
    if(typeof sample.geometry?.[k]==='boolean')return sample.geometry[k];
    if(sample.savedGeometry?.[k]===true)return true;
    return sample.geoKnown?false:undefined;
  }
  if(op==='shop'){
    let count=0;
    for(let j=0;j<a;j++){
      if(typeof f[k+j]!=='boolean')return undefined;
      if(f[k+j])count+=1<<j;
    }
    return count>=b;
  }
  if(op==='upgrade'){
    // Somber weapons can move from a hand slot to storage between two saves.
    if(sample.equipment?.some(x=>x>=k+a&&x<=k+10))return true;
    const inv=sample.inventory;
    for(let lv=a;inv&&lv<=10;lv++){
      const id='w:'+(k+lv);
      if(inv.bag?.[id]>0||inv.box?.[id]>0)return true;
    }
    return inv||sample.equipment?.length?false:undefined;
  }
  if(op==='arrival'){
    const [m,lo,hi,flags]=db.regions[k];
    if(flags?.some(id=>f[id]===true))return true;
    if(!p||!sample.xyz)return undefined;
    const outdoor=inWorld(sample.map),map=outdoor?sample.map.slice(0,3)+'_00_00_00':sample.map;
    const here=outdoor?[p[1],sample.xyz[1],p[2]]:sample.xyz;
    return m===map&&here.every((x,i)=>x>=lo[i]&&x<=hi[i]);
  }
  return undefined;
}
const alias={
 'field.darriwil':'猎犬长牙 狗刀 达瑞威尔 猎犬骑士 liequanchangya liequanzhangya lqcy lqzy goudao gd',
 'story.renna':'招魂铃 召魂铃 召唤铃 幽灵召唤铃 离群野狼 三狼骨灰 zhaohunling zhl lqyl',
 'death.uchi':'打刀 武士刀 dadao dd',
 'native.pickup.10007180':'gouzhua',
 'native.pickup.10007230':'gouzhuahufu',
 'altus.second-church.yura-nagakiba':'长牙 尤拉长牙 changya zhangya ylcy',
 'gelmir.manor-quest.rykard':'亵渎圣剑 火山大蛇 拉卡德的追忆 亵渎 亵渎剑 xiedushengjian xdsj xdj',
 'story.torrent':'升级 召唤坐骑 灵马哨笛 马匹 托雷特',
 'story.godrick.enia-audience':'兑换追忆 王城前置 白面具梵雷',
 'ai3.accept-flame':'三指 癫火 受赐 癫火之王',
 'native.grace.76245':'壶村 壶哥 小壶 亚历山大 hc hucun',
 'native.grace.71005':'城墙塔 史东薇尔城 屋顶 屋檐',
 'ending.final.elden-beast':'黄金律法 结局 拉达冈 艾尔登兽 艾尔登之王 神躯化剑 石剑'
};
function catalog(d){
  const byId=new Map(),grace=new Map(d.graces.map(g=>[g[1],g]));
  const routeById=new Map(d.routes.map(r=>[r.id,r]));
  const cats=new Map(),areas=new Map();
  const add=(map,key,x)=>{if(!map.has(key))map.set(key,[]);map.get(key).push(x)};
  const group=new Map();
  for(const [i,n] of d.nodes.entries()){
    n.i=i;byId.set(n.id,i);add(cats,n.cat,i);add(areas,n.area,i);
    n.spell=(n.py||'').split(' ').filter(Boolean);
    n.words=[...(alias[n.id]||'').split(' '),...(n.alias||'').split(' '),n.name.replace(/赐福$/,'')].map(fold).filter(Boolean);
    n.titleKey=fold(n.name);const original=literal(n.name);if(original!==n.titleKey)n.original=original;
    n.primary=fold(n.name+' '+(n.alias||'')+' '+(alias[n.id]||'')+' '+n.py);
    n.search=n.primary+fold(n.kind+n.area+(d.modules[n.module]||'')+n.tags.map(t=>d.labels[t]||'').join(' '));
    const site=d.modules[n.module]||'';
    if(site&&fold(site)!==literal(site))n.search+=' '+literal(site);
    n.text=fold(n.body);
    n.event=['f','shop','geo','upgrade'].includes(n.test[0])?n.test.join('/'):'id/'+n.id;
    add(group,n.event,i);
  }
  for(const r of d.routes)r.search=fold(r.keys+' '+r.group+' '+r.steps.map(s=>s.title).join(' '));
  function ref(k){
    if(Number.isInteger(k))return grace.get(k)?.[2]??-1;
    return byId.get(k)??-1;
  }
  function searchScore(n,terms){
    let score=0;
    for(const t of terms){
      if(!t)continue;
      if((n.titleKey??fold(n.name))===t)score+=140;
      else if(n.words.includes(t))score+=129;
      else if(n.spell.includes(t))score+=120;
      else if(n.primary.startsWith(t)||n.original?.startsWith(t))score+=100;
      else if(n.spell.some(s=>s.startsWith(t)))score+=90;
      else if(n.primary.includes(t)||n.original?.includes(t))score+=65;
      else if(n.search.includes(t))score+=20;
      else if(n.text.includes(t))score+=2;
      else return -1;
    }
    return score;
  }
  return {d,byId,grace,routeById,cats,areas,group,ref,searchScore};
}
const decisionSites={
 'stormveil.godrick':['god_neph','god_rog'],
 'mornecastle.leonine':['irina_morne'],
 'story.ranni.fingerslayer-safe':['seluvis_blade','pidia_blade'],
 'gelmir.manor-quest.rykard':['vol_letters','vol_patches','vol_bernahl','vol_rya'],
 'story.melina.burn-erdtree':['gold_forge','neph_forge'],
 'farum.bosses.maliketh':['mal_bernahl','capital_bolt','capital_curse','gold_capital','cap_gideon'],
 'mohgwyn.extras.mohg':['mohg_mask'],
 'ai3.accept-flame':['hyetta_door'],
 'boss.21010800':['horn_sign','horn_revenge'],
 'story.m61_44_45.sealing-tree-330':['seal_frey','seal_ans','seal_sleep','seal_dane','seal_moore']
};
// A live sample can change events and equipment but cannot mark ordinary
// gathering pins as collected. Pre-index those manual-only pins once. The
// item atlas may be appended after the initial catalogue was constructed.
const evidenceTables=new WeakMap();
function evidenceTable(index){
  const N=index.d.nodes,known=evidenceTables.get(index);
  if(known?.size===N.length)return known;
  const tests=[],manual=new Uint8Array(N.length),alias=new Array(N.length);
  for(const n of N){
    const group=index.group.get(n.event);
    alias[n.i]=N[group[0]].id;
    if(n.extra&&n.test[0]==='confirm'&&group.length===1&&n.maxCycle==null&&
        !(n.choice||n.phase||n.phaseOne||n.unless||n.need||n.lostAll))manual[n.i]=1;
    else tests.push(n);
  }
  const table={size:N.length,tests,manual,alias};evidenceTables.set(index,table);
  return table;
}
function model(index,sample={},prefs={}){
  const {d,ref,grace}=index,N=d.nodes;
  const f=sample.flags||{},p=project(d,sample.map,sample.xyz);
  const last=grace.get(d.rests?.[sample.rested]);
  const rested=last&&f[last[1]]?last:null;
  const observed=new Array(N.length).fill(undefined),decisions={},locked={};
  const {tests,manual,alias}=evidenceTable(index);
  let pending;
  for(const c of d.choices){
    const decided=c.options.find(x=>x.decidedByFlag&&f[x.decidedByFlag]===true);
    if(c.id==='seluvis-potion-ngplus'&&f[11109919]===true){locked[c.id]=decisions[c.id]='puppet'}
    else if(decided){locked[c.id]=decisions[c.id]=decided.id}
    else if(c.options.some(x=>x.id===prefs.choices?.[c.id]))decisions[c.id]=prefs.choices[c.id];
  }
  const state=new Array(N.length).fill('todo'),marks=prefs.mark;
  if(marks)for(const id of Object.keys(marks)){
    const i=index.byId.get(id);
    if(manual[i])state[i]=marks[id]==='yes'?'manual':marks[id]==='skip'?'skip':'todo';
  }
  for(const n of tests){
    let raw=reached(d,sample,n,p);
    if(n.test[0]==='n'&&raw===true){
      // A negative condition by itself is true even on a brand-new character.
      if(n.pre?.length? !n.pre.every(i=>observed[i]===true):!['m34_20','m34_21'].includes((sample.map||'').slice(0,6)))raw=undefined;
    }
    observed[n.i]=raw;
    const user=marks?.[alias[n.i]]||marks?.[n.id],choice=n.choice&&decisions[n.choice[0]];
    let s=raw===true?'read':user==='yes'?'manual':user==='skip'?'skip':'todo';
    if(s==='todo'){
      if(n.maxCycle!=null&&sample.cycle>n.maxCycle)s='cycle';
      else if((n.unless?.some(k=>f[k]===true)||n.lostAll?.length&&n.lostAll.every(k=>f[Math.abs(k)]===(k>0))))s='lost';
      else if(choice&&choice!==n.choice[1])s='other';
      else if(n.choice&&!choice)s='choose';
      else if(n.need?.some(k=>f[k]===false)||n.phase?.some(k=>f[k]===false)||n.phaseOne?.length&&n.phaseOne.every(k=>f[k]===false))s='wait';
    }
    state[n.i]=s;
  }
  const done=i=>state[i]==='read'||state[i]==='manual';
  const passed=i=>done(i)||state[i]==='skip';
  const actionable=i=>i>=0&&state[i]==='todo';
  // A collection sequence must never lead a player across an ending lock.
  // Skipping a prerequisite in this guide is not confirmation of that event.
  function canQueue(i){
    const n=N[i];
    if(!n||!actionable(i)||n.limit||n.note||n.markerOnly||n.stop||n.halt||n.approachOnly)return false;
    if(n.name.includes('结局')&&n.id!=='ending.final.radagon')return false;
    if(['ai3.hyetta.touch-request','ai3.hyetta.touch','revisit.hyetta-touch','revisit.hyetta-seal','ai3.zamor.yura-gear'].includes(n.id)&&!done(ref('ai3.accept-flame')))return false;
    if(['gelmir.manor-finale.tanith-knight','revisit.tanith-remains'].includes(n.id)&&!done(ref('gelmir.manor-finale.tanith-attack')))return false;
    return true;
  }
  function missing(i){
    const n=N[i];
    return [...new Set([...(n?.pre||[]),...(n?.side||[])])].filter(j=>!passed(j)&&!['other','cycle'].includes(state[j]));
  }
  function manualKey(i){
    const n=N[i];return n?N[index.group.get(n.event)[0]].id:'';
  }
  function pin(i){
    const n=N[i];if(!n)return null;
    const place=n.places?.find(row=>f[row[0]]!==true);
    return place?.[1]||n.p;
  }
  const pos=p||rested?.[3]||null;
  // A map projection is two-dimensional. A cave and a cliff above it may
  // share the same XY. Use height only within a shared coordinate frame.
  function location(i){
    if(i==null||i<0){
      if(!p)return rested?location(rested[2]):null;
      return {pt:p,map:sample.map,y:sample.xyz[1],xyz:sample.xyz};
    }
    const n=N[i];if(!n)return null;
    const place=n.places?.find(row=>f[row[0]]!==true);
    return {pt:place?.[1]||n.p,map:place?.[2]||pin3(n).block,y:(place?.[3]||pin3(n).xyz)?.[1],xyz:place?.[3]||pin3(n).xyz};
  }
  const here=location(-1);
  function aligned(a,b){
    if(!a?.map||!b?.map)return false;
    return shared(d,a.map,b.map)||inWorld(a.map)&&inWorld(b.map)&&a.map.slice(0,3)===b.map.slice(0,3);
  }
  function atStand(i){
    const q=N[i]?.stand;
    // Proximity only changes the cue. It must never enter the evidence table.
    return !!(p&&q&&aligned(here,{map:q.block})&&distance(p,q.p)<4.8&&Math.abs(here.y-q.xyz[1])<1.85);
  }
  function rise(i){
    const t=location(i);
    return aligned(t,here)&&Number.isFinite(t?.y)&&Number.isFinite(here?.y)?t.y-here.y:null;
  }
  function offsetFrom(i,j){
    const a=location(j),b=location(i);
    if(!aligned(a,b)||!a.pt||!b.pt||a.pt[0]!==b.pt[0]||!Number.isFinite(a.y)||!Number.isFinite(b.y))return null;
    const local=a.map!==b.map&&a.xyz&&b.xyz&&shared(d,a.map,b.map);
    const x=local?b.xyz[0]-a.xyz[0]:b.pt[1]-a.pt[1],z=local?b.xyz[2]-a.xyz[2]:b.pt[2]-a.pt[2];
    if(!Number.isFinite(x+z))return null;
    return {meters:Math.hypot(x,z),angle:Math.atan2(x,z)*180/Math.PI,height:b.y-a.y};
  }
  function range(i){
    const value=offsetFrom(i,-1)?.meters??distance(pos,pin(i)),dy=rise(i);
    return dy===null?value:Math.hypot(value,dy);
  }
  function proximity(i,origin=-1){
    const start=origin>=0?location(origin):here,end=location(i);
    const flat=start?.map!==end?.map&&start?.xyz&&end?.xyz&&shared(d,start.map,end.map)?
        Math.hypot(start.xyz[0]-end.xyz[0],start.xyz[2]-end.xyz[2]):distance(start?.pt,end?.pt);
    if(!Number.isFinite(flat))return Infinity;
    if(!aligned(start,end))return flat+370;
    const diff=Math.abs(start.y-end.y);
    if(!Number.isFinite(diff))return flat;
    // Soft preference only. The route engine and the saved segments make
    // their own connectivity checks and may require an entrance or a lift.
    return Math.hypot(flat,diff*2)+Math.max(0,diff-3)*1.4+Math.min(36,Math.max(0,diff-3)*5);
  }
  let nearest=null,min=Infinity;
  for(const g of d.graces){
    const gm=N[g[2]]?.block;
    const same=!p||shared(d,sample.map,gm)||inWorld(sample.map)&&inWorld(gm)&&sample.map.slice(0,3)===gm.slice(0,3);
    if(!same)continue;
    const dist=proximity(g[2]);
    if(dist<min){min=dist;nearest=g}
  }
  const nearArea=sample.map?.startsWith('m10_01_')?'候王礼拜堂':nearest&&N[nearest[2]]?.area;
  // A post-battle grace can be a valid choice on return visits only.
  function approachGrace(i,j){
    const stage=d.battleGraces?.[j];
    return (stage==null||i>stage)&&N[i]?.battle?.later!==j||done(j);
  }
  function suggestedGrace(i){
    const n=N[i],pt=pin(i);if(!n)return;
    const vetted=n.grace&&grace.get(n.grace[0]);
    let best=null,shortest=Infinity;
    for(const g of d.graces){
      if(g[2]===i||f[g[1]]!==true)continue;
      if(n.extra&&inWorld(n.block)&&N[g[2]].block.slice(0,3)!==n.block.slice(0,3))continue;
      if(n.extra&&n.block==='m10_01_00_00'&&g[2]!==n.near)continue;
      let dist=proximity(g[2],i);
      if(vetted===g&&n.grace[2]!=null)dist-=180;
      if(dist<shortest){shortest=dist;best=g}
    }
    if(vetted&&vetted[2]!==i&&f[vetted[1]]===true&&n.grace[2]!=null)best=vetted;
    if(!best||distance(pt,best[3])>1500)best=null;
    return {open:best,reference:vetted&&vetted[2]!==i&&approachGrace(i,vetted[2])?vetted:null,meters:n.grace?.[2]};
  }
  const arena=d.stormArena;
  const inStorm=!!(p&&arena&&sample.map===arena.map&&sample.xyz?.length===3&&
      sample.xyz.every((x,j)=>Number.isFinite(x)&&x>=arena.min[j]&&x<=arena.max[j]));
  const routeStates=new Map();
  for(const r of d.routes){
    let stage=0;
    const evidence=r.steps.map(s=>s.storm&&inStorm||match(f,s.when));
    for(const [i,s] of r.steps.entries())if(!s.local&&evidence[i])stage=i+1;
    while(stage<r.steps.length&&r.steps[stage].local&&evidence[stage])stage++;
    const read=stage,manual=prefs.steps?.[r.id]||{};
    while(stage<r.steps.length&&(manual[stage]==='yes'||manual[stage]==='skip'||evidence[stage]))stage++;
    const rules=r.rules.filter(x=>x.start<=stage&&stage<x.end&&match(f,x.when));
    const stop=rules.find(x=>x.stop),offer=rules.reduce((j,x)=>Math.max(j,x.offer??-1),stage);
    let cursor=offer;
    while(cursor<r.steps.length&&(manual[cursor]==='yes'||manual[cursor]==='skip'||evidence[cursor]))cursor++;
    const next=r.steps[cursor],ended=cursor>=r.steps.length;
    routeStates.set(r.id,{r,read,stage,rules,stop,offer:cursor,next,ended,evidence,manual,range:next?range(next.pin):Infinity});
  }
  const alerts=d.alerts.filter(a=>{
    const rs=routeStates.get(a.route);
    return rs&&!rs.stop&&rs.stage<a.until&&match(f,a.when);
  }).map(a=>({...a,dist:distance(pos,[a.where[1]===-1?3:a.where[1],...a.where.slice(2)])})).sort((a,b)=>a.dist-b.dist);
  function risksAt(i,nearby=false){
    const q=pin(i),bindings=decisionSites[N[i]?.id]||[];
    if(!q&&!nearby)return [];
    return alerts.filter(a=>{
      if(bindings.includes(a.id)||nearby&&a.dist<=a.radius)return true;
      const [,layer,x,z]=a.where;
      return distance(q,[layer===-1?3:layer,x,z])<=a.radius;
    }).sort((a,b)=>Number(bindings.includes(b.id))-Number(bindings.includes(a.id))||a.dist-b.dist);
  }
  function sideRanks(ids=[]){
    const scores=[];
    for(const rs of routeStates.values()){
      if(rs.ended||rs.stop||!rs.next)continue;
      const a=N[rs.next.pin];
      // A nearby grace can stand in for a mobile NPC. Its collection state
      // must not complete or block that conversation.
      const anchored=rs.next.basis==='event'&&a?.kind!=='赐福';
      if(anchored&&['lost','cycle','other','wait','choose'].includes(state[rs.next.pin]))continue;
      let w=proximity(rs.next.pin);
      if(!Number.isFinite(w))w=24000;
      if(pos&&pos[0]!==2&&a?.p[0]===2&&rs.stage===0)w+=20000;
      const j=ids.indexOf(rs.r.id);
      if(j>=0)w=Math.min(w,380+j*130);
      if(rs.stage>0)w-=130;
      if(sample.map&&p&&a?.block){
        if(sample.map===a.block)w-=130;
        else if(!inWorld(sample.map)||!inWorld(a.block))w+=210;
      }
      if(alerts.some(x=>x.route===rs.r.id&&x.dist<=x.radius+150)&&w>20000)w=1800;
      if(alerts.some(x=>x.route===rs.r.id&&x.dist<=x.radius+150))w-=3500;
      if(w<20000||j>=0)scores.push({rs,w});
    }
    return scores.sort((a,b)=>a.w-b.w).map(q=>q.rs);
  }
  function summary(indices){
    let auto=0,manual=0,skip=0,other=0,total=0;
    for(const i of indices){
      total++;
      switch(state[i]){
        case 'read':auto++;break;
        case 'manual':manual++;break;
        case 'skip':skip++;break;
        case 'cycle':case 'lost':case 'other':other++;break;
      }
    }
    return {auto,manual,skip,other,total,count:auto+manual,remaining:total-auto-manual-skip-other};
  }
  return {index,d,ref,f,prefs,inStorm,approachGrace,flags:f,sample,pos,precise:!!p,nearest,nearArea,rested,observed,state,decisions,locked,
          get pending(){
            if(!pending){
              pending=new Set();
              for(let i=0;i<state.length;i++)if(state[i]==='todo')pending.add(i);
            }
            return pending;
          },
          done,passed,actionable,canQueue,missing,pin,manualKey,range,rise,offsetFrom,atStand,proximity,suggestedGrace,routeStates,alerts,risksAt,sideRanks,summary};
}
Object.assign(out,{pin3,decisionSites,fold,literal,match,project,reached,distance,catalog,model,inWorld,shared});
})(typeof module!=='undefined'&&module.exports?module.exports:globalThis.AtlasProgress={});
