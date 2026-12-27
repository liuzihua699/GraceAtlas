'use strict';
const assert=require('node:assert/strict');
const d=require('../../data/book.json'), V=require('../../data/videos.json').rows, samples=require('../../data/samples.json').rows;
const A=require('../web/progress.js'),J=require('../web/journey.js'),index=A.catalog(d),F=index.ref,N=d.nodes;
const model=(ids=[],p={},q={})=>A.model(index,{flags:Object.fromEntries(ids.map(i=>[Math.abs(i),i>0])),cycle:0,...q},p);
const phase=ids=>J.planner(model(ids));
const name=id=>N[F(id)].name;
const state=(k,fs,p={})=>model(fs,p).state[F(k)];
function validateBook(){
 const all=new Set(d.signals);
 assert.equal(all.size,d.signals.length);
 assert.ok(d.signals.every(k=>Object.hasOwn(d.groups,Math.floor(k/1000))));
 assert.equal(index.byId.size,5630);
 assert.equal(N.filter(n=>n.xyz).length,5629);
 assert.equal(d.graces.length,419);
 assert.equal(d.routes.length,65);
 assert.equal(d.routes.reduce((a,r)=>a+r.steps.length,0),519);
 for(let n of N){
   assert.equal(F(n.id),n.i);
   assert.ok(n.name&&n.body&&/[\u4e00-\u9fff]/.test(n.name));
   assert.ok(n.p.length===3&&n.p.every(Number.isFinite)&&n.p[0]<4&&n.p[0]>=0);
   if(n.xyz){
     const loc=A.pin3(n);assert.ok(A.distance(n.p,A.project(d,loc.block,loc.xyz))<=.1,'3D and map projection '+n.id);
     assert.ok(n.xyz.length===3&&n.xyz.every(Number.isFinite));
     const p=A.project(d,n.block,n.xyz);
     assert.ok(p&&p.every(Number.isFinite),'projection '+n.id);
   }
   for(const j of [...n.pre||[],...n.side||[]])assert.ok(N[j]);
   for(const k of [...n.need||[],...n.unless||[],...n.phase||[],...n.phaseOne||[],...n.lostAll||[]])assert.ok(all.has(Math.abs(k)),n.id+' '+k);
   for(const a of n.places||[])assert.ok(all.has(a[0]),'place '+n.id);
   const [op,...v]=n.test;
   if(['all','any','f','n'].includes(op))for(const id of v)assert.ok(all.has(id),'test '+id);
   if(op==='shop')for(let j=0;j<v[1];j++)assert.ok(all.has(v[0]+j));
   if(op==='arrival')assert.ok(d.regions[v[0]]);
 }
 for(const r of d.routes){
   for(const s of r.steps){
     assert.ok(N[s.pin]?.xyz,r.id+' has a broken pin');
     for(const row of s.when)for(const x of row)assert.ok(all.has(Math.abs(x)));
   }
   for(const k of r.links||[])assert.ok(index.routeById.has(k));
   for(const rule of r.rules)assert.ok(rule.start>=0&&rule.end<=r.steps.length&&rule.offer<r.steps.length);
 }
 for(const row of Object.values(J.stages).flat()){
   for(const k of row.path)assert.ok(F(k)>=0,String(k));
   for(const npc of row.side)assert.ok(index.routeById.has(npc),'side '+npc);
 }
 for(const a of d.alerts)assert.ok(index.routeById.has(a.route));
 for(const g of d.graces){assert.ok(N[g[2]]);assert.ok(all.has(g[1]))}
 const stats=require('../../data/videos.json').stats;
 assert.equal(stats.otherParts,70);
 assert.equal(stats.episodes,76);
 assert.equal(V.filter(v=>Object.keys(v.moments||{}).length>0).length,146);
 assert.equal(V[0].moments[698],667);
 assert.ok(!V[0].pins.includes(1048)&&!Object.hasOwn(V[0].moments,1048));
 assert.equal(V[81].moments[372],867);
 assert.equal(V[142].moments[649],0);
 assert.equal(V[145].moments[71],609);
 assert.equal(V[129].moments[4201],349);
 assert.ok(!V[129].moments[4197]);
 const fresh=model(),consented=model([108,35000500]);
 assert.ok(!fresh.canQueue(4210)&&!fresh.canQueue(4214)&&!fresh.canQueue(4215));
 assert.ok(!model([],{mark:{'ai3.accept-flame':'skip'}}).canQueue(4214));
 assert.ok(consented.canQueue(4214)&&consented.canQueue(4215));
 assert.ok(fresh.canQueue(4218)&&fresh.canQueue(4219)&&!fresh.canQueue(4221)&&!fresh.canQueue(4222));
 for(const id of [2746,2748,3575,3587,3588,3589,4071,4073,4074,4186,4210,4642,4884,4964,5472,5570,5584])assert.ok(!fresh.canQueue(id),'manual decision '+id);
 assert.equal(model([11109919]).locked['seluvis-potion-ngplus'],'puppet');
 assert.equal(model([35009326]).locked['seluvis-potion-ngplus'],'puppet');
 assert.equal(model([11109553]).locked['seluvis-potion-ngplus'],'gideon');
 assert.equal(V.length,146);assert.equal(V.filter(v=>v.group===1).length,76);
 for(const v of V){
   assert.ok(N[v.pin]&&v.tip&&v.name,v.name);
   for(const i of v.pins)assert.ok(N[i]);
   for(const [time]of v.marks)assert.ok(time>=0&&time<=v.duration);
   for(const [i,time]of Object.entries(v.moments||{}))assert.ok(N[i]&&time>=0&&time<=v.duration);
 }
 const extra=new Set(require('../../data/collection.json').fields.map(f=>'atlas.'+f[0].replaceAll(':','.')));
 assert.equal(samples.length,18);assert.ok(samples.find(q=>q.to==='liurnia.academy.14000850').partial);
 for(const r of samples){
   assert.ok(F(r.start)>=0&&(F(r.to)>=0||extra.has(r.to))&&r.points.length>1);
   for(const p of r.points)assert.ok(p.length===3&&p.every(Number.isFinite)&&A.project(d,r.map,p));
   for(const [a,b]of r.actions)assert.ok(a<=b&&b<r.points.length&&a>=0);
 }
 console.log('PASS catalogue, references, event mapping, 146 video entries and 18 route previews');
}
function progress(){
 // Defaults that can be set before the first grace, not proof of an NPC meeting.
 const opening=[101,3420,3460,3626,3940,4125,4205,4240,4360,4385,4440,4465,60000,60210,400357,10000515,10007452,10009614,10010801,10018540,1050389259];
 const young=model(opening,{}, {map:'m18_00_00_00',xyz:N[7].xyz});
 for(const [id,rs]of young.routeStates){assert.equal(rs.stage,0,id);assert.equal(rs.evidence.filter(Boolean).length,0,id)}
 assert.equal(J.planner(young).main.index,F(71801));
 assert.ok(!young.done(648));
 assert.equal(model([11109265,10007452]).done(648),true);
 assert.equal(model([11109506,11109507]).routeStates.get('rogier').stage,6);
 assert.equal(model([1044389206]).routeStates.get('yura').stage,3);
 assert.equal(model([1034509256]).routeStates.get('sellen').stage,10);
 assert.equal(young.routeStates.get('dung_eater').r.steps[7].pin,5569);
 assert.equal(young.routeStates.get('yura').r.steps[6].pin,2510);
 assert.equal(young.routeStates.get('stormveil').r.steps[27].pin,639);
 assert.equal(model([],{}, {map:N[0].block,xyz:N[0].xyz}).nearArea,'候王礼拜堂');
 const atPoint=i=>J.planner(model([],{}, {map:N[i].block,xyz:N[i].xyz})).main;
 assert.equal(atPoint(7).index,F(71801));
 assert.equal(atPoint(11).index,F(76101));
 assert.equal(atPoint(19).index,F(76100));
 assert.equal(phase([]).main.index,F('birth.wizened-finger'));
 assert.equal(phase([101]).main.index,F(71801));
 assert.equal(phase([76101]).main.index,F(76100));
 assert.equal(phase([4680]).main.index,F(71002));
 assert.equal(phase([10000850]).main.index,F(71008));
 assert.equal(phase([10000800,105]).main.index,F('story.godrick.enia-audience'));
 assert.equal(phase([10000800,11109358]).phase,4);
 assert.equal(phase([14000800,11109358]).phase,2);
 assert.equal(phase([14000800,1252380800,11109358]).phase,5);
 assert.equal(phase([10000800,14000800,76300,11109358]).phase,6);
 assert.equal(phase([71102]).phase,7);
 assert.equal(phase([11000800,108]).phase,8);
 assert.equal(phase([400001,108]).phase,9);
 assert.equal(phase([1052520800,108]).phase,10);
 assert.equal(phase([110]).phase,11);
 assert.equal(phase([13000800]).phase,12);
 assert.equal(phase([19000800]).phase,13);
 assert.ok(phase([19000800,71900]).main.decision);
 assert.equal(phase([120]).main,null);
 assert.equal(phase([12050800]).shadowPhase,0);
 assert.equal(phase([1252380800]).shadowPhase,1);
 assert.equal(phase([1252380800,12050800]).shadowPhase,2);
 assert.equal(phase([76805,76800]).shadowPhase,3);
 assert.equal(phase([76900]).shadowPhase,4);
 assert.equal(phase([21010800]).shadowPhase,5);
 assert.equal(phase([330]).shadowPhase,6);
 assert.equal(phase([20017981]).shadowPhase,7);
 assert.equal(state('ranni.age-of-stars',[108,-116]),'lost');
 assert.notEqual(state('ranni.age-of-stars',[108,116]),'lost');
 assert.notEqual(state('ranni.age-of-stars',[108]),'lost');
 assert.equal(state('pending.shop.gostoc.row100004',[-10009353,-10009516]),'lost');
 assert.equal(state('story.renna',[60110,400390]),'read');
 assert.notEqual(state('story.renna',[60110,-400390]),'read');
 assert.notEqual(state('navigation.state.study-normal',[-370]),'read');
 assert.equal(state('native.grace.76245',[],{mark:{'native.grace.76245':'skip'}}),'skip');
 assert.equal(state('native.grace.76245',[76245],{mark:{'native.grace.76245':'skip'}}),'read');
 const g=N.find(n=>n.test[0]==='geo');
 assert.equal(model([],{}, {geometry:{[g.test[1]]:true}}).state[g.i],'read');
 assert.equal(model([],{}, {equipment:[8030004]}).state[F('preparation.somber34.reinforce')],'read');
 assert.equal(model([],{}, {equipment:[8030003]}).state[F('preparation.somber34.reinforce')],'todo');
 for(const place of ['bag','box']){
  for(const v of [3,4,9,10,11,1004]){
   const m=model([],{}, {equipment:[],inventory:{[place]:{['w:'+(8030000+v)]:1}}});
   assert.equal(m.state[F('preparation.somber34.reinforce')],v>=4&&v<=10?'read':'todo');
  }
 }
 const savedGeometry={[g.test[1]]:true};
 assert.equal(model([],{}, {savedGeometry,geometry:{}}).state[g.i],'read');
 assert.equal(model([],{}, {savedGeometry,geometry:{[g.test[1]]:false}}).state[g.i],'todo');
 const shopName='pending.shop.goods9500.row100506';
 assert.equal(state(shopName,[66030,66031,-66032,-66033,-66034,-66035,-66036,-66037]),'read');
 assert.notEqual(state(shopName,[66030,-66031,-66032,-66033,-66034,-66035,-66036,-66037]),'read');
 assert.equal(model([10000800]).routeStates.get('varre').offer,1);
 assert.equal(model([10000800],{steps:{varre:{1:'skip'}}}).routeStates.get('varre').offer,2);
 const oldCity=model([13000800]).routeStates.get('old_capital');assert.ok(oldCity.stop);
 const ng=model([],{}, {cycle:1});
 for(const n of N.filter(v=>v.maxCycle===0))assert.equal(ng.state[n.i],'cycle',n.id);
 for(const c of d.choices){
  const first=c.options[0],second=c.options[1],state=model([+first.decidedByFlag],{choices:{[c.id]:second.id}});
  assert.equal(state.locked[c.id],first.id);assert.equal(state.decisions[c.id],first.id);
 }
 console.log('PASS main and DLC gates, alternate shards, NG+, negative conditions, jumps, shop/loot/weapon tests');
}
function follow(){
 let stats={};
 for(let mode of Object.keys(J.stages)){
  for(const marking of ['skip','yes']){
   let prefs={mark:{}},seen=new Set(),stages=[],job;
   for(let j=0;j<300;j++){
     const m=model([],prefs);
     job=J.planner(m).forMode(mode);if(!job||job.decision)break;
     assert.ok(!m.passed(job.index)&&!seen.has(job.index),mode+' repeated '+N[job.index].id);
     seen.add(job.index);prefs.mark[m.manualKey(job.index)]=marking;stages.push(job.label);
   }
   assert.ok(seen.size>14&&seen.size<230);
   if(['main','beginner'].includes(mode))assert.ok(job.decision,mode+' must stop at ending');
   if(marking==='yes'&&mode==='beginner'){
    assert.ok(stages.indexOf('做完委托再换亵渎圣剑')>stages.indexOf('穿过禁域去巨人山顶'));
    assert.ok(stages.indexOf('从陨石坑拿仿身泪滴')>stages.indexOf('前往亚坛高原'));
   }
   stats[mode+'-'+marking]=seen.size;
  }
 }
 for(const [t,k]of Object.entries({hc:'native.grace.76245',hucun:'native.grace.76245',lqcy:'field.darriwil','招魂铃':'story.renna',gz:'native.pickup.10007180','打刀':'death.uchi','狗刀':'field.darriwil','铁制砥石刀':'native.pickup.65610','钩爪护符':'native.pickup.10007230','近林洞窟法姆':'grove.boss','近林洞窟法姆·亚兹拉兽人':'grove.boss','威达姆废墟击败提比亚':'boss.1038520800','迦鲁':'boss.2047450800'})){
  const a=N.map(n=>[index.searchScore(n,[A.fold(t)]),n]).sort((a,b)=>b[0]-a[0]);
  assert.equal(a[0][1].id,k,'search '+t);
 }
 console.log('PASS full manual walkthroughs and aliases',JSON.stringify(stats));
}
validateBook();progress();follow();
