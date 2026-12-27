// Exercise the exact packed browser code in a JS-only, memory-bounded fixture.
// This also checks all card and detail templates. The separate Edge tests are for layout.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),vm=require('node:vm');
const file=path.resolve(__dirname,'../../../艾尔登法环·赐福行旅.html');
const page=fs.readFileSync(file,'utf8'),table=new Map();
for(const match of page.matchAll(/<script type="application\/json" id="(\w+)">([^<]+)<\/script>/g)){
  table.set(match[1],{textContent:match[2],remove(){}});
}
assert.equal(table.size,9);
const input=page.slice(page.lastIndexOf('(()=>{\n',page.indexOf('/* PC BND4'))+7,page.lastIndexOf('initPage();'));
assert.ok(input.includes('const smithData=')||input.includes('smithData=JSON.parse'));
const sandbox={console,atob,btoa,TextDecoder,TextEncoder,assert,performance,matchMedia:()=>({matches:false}),
 window:null,navigator:{language:'zh-CN'},document:{hidden:false,getElementById:id=>table.get(id)||{hidden:true}},localStorage:{getItem:()=>null,setItem(){}}};
sandbox.window=sandbox;
const checks=String.raw`
let docTitle='',detail='';
modal=(title,content)=>{docTitle=title;detail=content;test(content,title)};
const test=(text,id)=>{
 if(!text||/>undefined<|NaN|\[object Object\]|data-key="undefined"|\bTypeError\b/.test(text))throw new Error('invalid card '+id+' '+text?.match(/.{0,20}(?:undefined|NaN|object Object).{0,20}/)?.[0]);
};
atlas={path:null,preview:null,layer:0,relief:{},request(){}};
sample={slot:0,flags:{},cycle:0,source:'file',level:12,xyz:[141.61,110.65,-17.79],map:'m60_10_09_02',
 inventory:{bag:{'w:8030004':1,'g:10163':1},box:{'w:8030008':1},bound:{},gestures:{'g:9036':1}},
 equipment:[8030004],history:[0x40000000+10164,2140000],trophies:[1,0,0],stats:[15,10,14,18,14,11,10,9],runes:300};
prefs=sanitize({awards:{lord:true,invalid:true},style:'invalid',collected:{'g:9030':true,invalid:true}});
assert.equal(prefs.style,'starry_grace');assert.equal(Object.keys(prefs.awards).length,1);assert.equal(Object.keys(prefs.collected).length,1);
buildModel();
visibleList=listForMap();
for(const n of N){assert.ok(Object.hasOwn(glyphs,markerIcon(n)),n.id);assert.ok(Object.hasOwn(pinLegend,markerIcon(n)),n.id)}
assert.equal(markerIcon(N[535]),'talisman');
assert.equal(allCounted.filter(i=>markerIcon(N[i])==='map').length,24);
for(const [code]of Object.entries(Catalog.categories)){
 assert.ok(Object.hasOwn(glyphs,Catalog.icons[code]),code);
 category=code;assert.ok(itemResults().length);assert.ok(itemMap().length);test(itemListPage(),'category '+code);
}
category='';itemKinds();mapKey();
assert.match(graceOffset(16,model.suggestedGrace(16)),/艾雷教堂.*西方/);
assert.match(graceOffset(24,model.suggestedGrace(24)),/关卡前方.*低约/);
assert.equal(model.offsetFrom(535,19),null);
assert.equal(gracePlan(21),null);sample.flags[76100]=true;buildModel();
const chain=gracePlan(21);
assert.ok(chain&&chain.length>=2);
assert.equal(chain[0].start,15);assert.equal(chain.at(-1).i,21);
assert.match(graceStart(21),/艾雷教堂/);
for(const [hop,node]of chain.entries()){
 assert.match(hopControls({hop,legs:chain}),/君王军大剑/);
}
assert.ok(!model.done(21));
delete sample.flags[76100];buildModel();
console.log('PASS 已开赐福到君王军大剑',chain.length);
const filteredIcons=new Set(allCounted.map(i=>markerIcon(N[i])));
assert.ok(filteredIcons.size>=28);
filter.symbol='talisman';assert.ok(listForMap().length>80&&listForMap().every(i=>N[i].kind==='护符'));filter.symbol='';
test(makeHome(),'home');test(makeStats(),'stats');test(makeList(),'list');test(filtersHtml(),'filters');
trophies();assert.equal((detail.match(/class="award-row"/g)||[]).length,42);
assert.ok(detail.includes('1 / 9'));endings();assert.ok(detail.includes('绝望赐福'));
sample.flags={108:true};buildModel();endings();assert.ok(detail.includes('癫火已生效'));
sample.flags={108:true,116:true,120:true,21:true};buildModel();endings();assert.ok(detail.includes('本周目 · 群星时代'));
smithDialog();assert.ok(detail.includes('猎犬长牙')&&detail.includes('装备中 ＋4')&&detail.includes('木箱 ＋8'));
assert.ok(detail.includes('g:10164')&&!detail.includes('g:10163'));
smithDialog('w:8030000','8030008-box',8,9);assert.ok(detail.includes('g:10200')&&!detail.includes('g:10168'));
smithDialog('w:33250000');assert.ok(detail.includes('不接受锻造石'));
assert.equal(holding(bookItems.items.get('g:9036')),'已学会');assert.equal(holding(bookItems.items.get('g:10164')),'曾获得');
itemStatus='history';assert.equal(itemResults().length,2);itemStatus='current';assert.equal(itemResults().length,3);
itemStatus='';sample.flags={};buildModel();
assert.equal(bells.size,15);assert.equal(Object.keys(smithData.supply).length,36);
bellDialog();assert.match(detail,/开卖 0 \/ 15/);
for(const [key,src]of bells){
 assert.ok(data.signals.includes(src.flag));assert.ok(src.price>0);
 assert.equal(N[src.seller].name,'孪生老妪');
 assert.ok(bookItems.items.get(key).name.includes('铃珠'));
 assert.ok([1,2,3].includes(src.goods.length));
 for(const k of src.goods)assert.equal(smithData.supply[k].bell,key);
}
const stone=bookItems.items.get('g:10164'),merchant=smithData.supply[stone.id].seller,orb=bookItems.items.get('g:8957');
assert.ok(itemShortcut(stone)>=0&&itemShortcut(stone)!==merchant);
assert.ok(itemShortcut(orb)!==merchant);
sample.inventory={...sample.inventory,bag:{...sample.inventory.bag,'g:8957':1}};
sample.flags={11109757:false};buildModel();
assert.match(supplyPanel(stone),/待交付/);
assert.equal(itemShortcut(orb),merchant);
assert.notEqual(itemShortcut(stone),merchant);
sample.flags[11109757]=true;buildModel();
assert.equal(itemShortcut(stone),merchant);
assert.match(itemSuggestion(stone),/前往购买/);
smithDialog('w:8030000','',4,5);assert.match(detail,/9,000 卢恩/);
assert.match(supplyPanel(bookItems.items.get('g:10140')),/限量 1 个/);
assert.equal(supplyPanel(bookItems.items.get('g:10168')),'');
sample.flags={};buildModel();
assert.deepEqual(Array.from(N[14710].passage),[3101]);
assert.deepEqual(Array.from(N[14711].passage),[3101,3105]);
for(const id of [9241,17639,20322]){
  assert.ok(N[id].approachOnly&&!model.canQueue(id));
  assert.match(detailHtml(id),id===20322?/终点下方约/:/终点上方约/);
}
assert.ok(searchIds('mdzh ccdxmd').includes(20158));
assert.ok(searchIds('墓地紫花 壁龛').includes(20158));
assert.equal(new Set([20157,20158,20159].map(fieldWhere)).size,3);
assert.ok(fieldWhere(14711).includes('战场内')&&fieldWhere(14710).includes('雾门前'));
assert.ok(searchIds('ylsfmd gz').includes(14710));
assert.ok(searchIds('亚雷萨副墓地 根脂').includes(14710)&&searchIds('根脂 亚雷萨副墓地').includes(14711));
assert.ok(N[20158].stand&&N[20158].stop&&!model.canQueue(20158)&&!completeField(20158));
assert.match(detailHtml(20158),/尖刺机关前停步/);
for(const id of [10345,16079,16086,15935]){
  const n=N[id],r=fieldItem(id),alts=otherFields(id);
  assert.ok(n.trap||n.markerOnly);assert.ok(!model.canQueue(id));assert.ok(r?.field.includes(id));
  assert.ok(alts.length>0&&alts.length<=4);
  assert.ok(alts.every(({j})=>j!==id&&completeField(j)&&fieldItem(j)===r));
  assert.notEqual(itemShortcut(r),id);
  assert.match(detailHtml(id),/item-field-other/);
  if(n.markerOnly)assert.doesNotMatch(detailHtml(id),/data-action="follow"/);
  fieldAlternatives(id);assert.match(detail,/引导到这里/);
  const first=alts[0].j,key=model.manualKey(first);
  prefs.mark[key]='skip';buildModel();
  assert.ok(!otherFields(id).some(x=>x.j===first));assert.ok(!model.passed(id));
  delete prefs.mark[key];buildModel();
}
const uncertain=N.filter(n=>fieldSite(n.i)&&(n.approachOnly||n.markerOnly||n.stop||n.trap));
assert.deepEqual(pointGroups.caution.map(String),uncertain.map(n=>String(n.i)));
assert.ok(portals.stops.size>=85);
assert.equal(pointGroups.halts.length,portals.stops.size);
assert.equal(pointGroups.untraced.length,35);
assert.ok(pointGroups.untraced.every(i=>!N[i].halt&&!model.canQueue(i)&&N[i].body.length>24));
console.log('UNTRACED',JSON.stringify(pointGroups.untraced));
assert.ok(N[10597].halt?.floorStop&&N[11711].halt?.peak&&N[11712].halt?.peak);
assert.match(detailHtml(10597),/尖刺升降地板/);
assert.match(detailHtml(11711),/坠星成兽/);
assert.ok(N[15946].halt?.gated&&haltNeedsPassage(15946)&&cachedPaths.read(15946).conditional);
assert.ok(N[15946].passage.length===1&&N[15946].passage[0]===1170);
assert.equal(N[15946].near,1171);
assert.ok(searchIds('水车底层 辉石萤火虫').filter(i=>i>=15951&&i<=15961).length===11);
assert.ok(N[11170].halt?.gated&&haltNeedsPassage(11170));
assert.match(detailHtml(11170),/先确认通路/);
assert.ok([...portals.stops.keys()].filter(i=>N[i].halt?.close).length>=1);
for(const [i,stop] of portals.stops){
 const n=N[i],row=cachedPaths.read(i),u=row.points.at(-1);
 assert.ok(n.stand?.halt&&n.halt===n.stand&&!n.stop&&n.approachOnly==='仅到附近');
 assert.equal(n.halt.wire,stop.previewOnly?'':'atlas.entry.near-'+i);
 assert.ok(row.partial&&row.gap&&row.halt===n.halt&&row.to===n.id);
 assert.ok(row.start===stop.start&&A.distance(A.project(data,row.map,u),stop.p)<.02&&Math.abs(u[1]-stop.xyz[1])<.02);
 assert.ok(Math.abs(stop.dy-(n.xyz[1]-u[1]))<.02&&Math.abs(stop.gap-row.gap)<.12);
 const m=A.model(index,{map:stop.map,xyz:stop.xyz,flags:{},slot:0,source:'live',cycle:0},{});
 assert.ok(m.atStand(i)&&!m.passed(i)&&!m.canQueue(i)&&!completeField(i));
 assert.deepEqual(m.pin(i),n.p);
 assert.match(detailHtml(i),/定位停步位置/);
 assert.ok(row.hint.includes(n.halt.body));
}
console.log('PASS',portals.stops.size,'stop positions, unreached items and separate progress evidence');
const none=[];
for(const n of uncertain){
 const r=fieldItem(n.i),alts=otherFields(n.i);
 assert.ok(!model.canQueue(n.i));
 assert.ok(!alts.some(q=>fieldItem(q.j)!==r||!eligibleField(n.i,q.j)));
 if(!alts.length)none.push(n.i);
}
assert.deepEqual(none,[]);
console.log('PASS alternative check',uncertain.length,'pins in',new Set(uncertain.map(n=>fieldItem(n.i)?.id)).size,'materials, none for',none.length,none.slice(0,12));
console.log('PASS same ingredient alternatives, including unverified positions and collapsing cliff');
const seeds=bookItems.items.get('g:20660'),spots=seeds.field.filter(i=>N[i].extra&&model.canQueue(i));
const end=spots.at(-1);sample.map=N[end].block;sample.xyz=N[end].xyz;buildModel();
const other=spots.find(i=>model.proximity(i)>125),start=spots.find(i=>i!==other&&i!==end);
const lineUp=[start,other,end];
prefs.tracking={kind:'list',queue:lineUp,nearest:false};
assert.equal(nextIn('list','',start).index,other);
prefs.tracking.nearest=true;
assert.equal(nextIn('list','',start).index,end);
assert.ok(model.proximity(itemShortcut(seeds))<1);
prefs.tracking=null;
const riskModel=(flags)=>{sample.flags=flags;buildModel()};
riskModel({10000850:true,71006:true,10000800:false,10009706:false,10009709:false});
assignTrack(615,'journey');assert.ok(!paused());
riskModel({...sample.flags,71007:true});
advanceIfRead();assert.ok(paused());assert.equal(tracked(),649);
assert.match(makeHome(),/出发前核对/);assert.match(detailHtml(649),/已核对，继续引导/);
assert.match(checkpointText(),/涅斐丽/);
prefs.detour=readTrack(prefs.tracking);
let clone=sanitize(prefs);assert.equal(clone.detour.id,N[649].id);assert.ok(clone.tracking.checkpoint);
const broken=sanitize({detour:{id:'bad',kind:'list'},tracking:{id:1828}});
assert.equal(broken.detour,null);assert.equal(broken.tracking,null);
assert.equal(readTrack({id:N[649].id,kind:'npc',key:'bogus'}).kind,'single');
prefs.detour=null;prefs.tracking=null;
riskModel({13000850:true,71310:true});assert.equal(nextPlan().index,4186);
assignTrack(4186,'journey','',-1,undefined,false,true);assert.ok(paused());
assert.ok(!approachNow());assert.match(checkpointText(),/灰城/);
prefs.riskStop=false;assignTrack(4186,'journey','',-1,undefined,false,true);assert.ok(!paused());
prefs.tracking=null;prefs.riskStop=true;
riskModel({});
assert.equal(placesInOrder.length,113);
assert.equal(new Set(placesInOrder.flatMap(s=>s.guide)).size,allCounted.length);
assert.equal(new Set(placesInOrder.flatMap(s=>s.all)).size,pointGroups.all.length);
assert.ok(placesInOrder.every(s=>s.guide.length&&s.all.length>=s.guide.length));
for(const s of placesInOrder){
  filter.site=s.key;filter.states='any';filter.source='guide';
  assert.deepEqual(listForMap(),s.guide);visibleList=listForMap();test(makeList(),s.key);
  filter.source='all';assert.deepEqual(listForMap(),s.all);test(siteTools(s),s.key);
}
resetFilters();listSpaces();assert.match(detail,/113 处/);
assert.match(siteQuery('sdwec'),/史东薇尔城/);
assert.match(siteQuery('崖底地下墓地'),/断崖下的地下墓地/);
assert.match(siteQuery('壶村'),/壶村周边/);
assert.match(siteQuery('摩恩城'),/摩恩城/);
assert.equal(zoneAt[470],'out/啜泣半岛');
assert.equal(zoneAt[535],'m10_00_00_00');
assert.equal(zoneAt[1547],'m32_07_00_00');
sample.map=N[1547].block;sample.xyz=N[1547].xyz;buildModel();
assert.equal(currentSpace().name,'盖尔坑道');assert.match(makeHome(),/盖尔坑道/);
const room=currentSpace();assert.ok(room.guide.length>=16&&room.guide.length<27);
filter.site=room.key;visibleList=listForMap();assert.ok(seqCandidates('list').every(i=>zoneAt[i]===room.key));
assert.ok(nextIn('list','').queue.every(i=>zoneAt[i]===room.key));
resetFilters();visibleList=listForMap();
let recipes=0,altered=0,readyToGuide=0;
for(const r of bookItems.rows){
 selItem=r.id;itemOrder=sortedPins(mappedItem(r));const html=oneItem(r);test(html,r.id);
 if(!r.prereq)continue;
 const original=mappedItem(r);
 assert.equal(r.pins.length,0);assert.ok(original.pins.length&&!original.prereq);
 assert.equal(itemMap(),original.pins);assert.match(html,/地图标出的是/);
 if(r.prereq.kind==='craft')recipes++;else altered++;
 const i=itemShortcut(r);
 if(i>=0){
   readyToGuide++;assert.match(html,/先取(制作笔记|原版衣装)/);
   assert.ok(original.pins.includes(i)&&model.canQueue(i));
   const before=haveItem(r);owned.set(original.id,{bag:1});
   assert.equal(itemShortcut(r),-1);assert.equal(haveItem(r),before);
   owned.delete(original.id);
 }
}
assert.equal(recipes,108);assert.equal(altered,82);assert.ok(readyToGuide>95);
console.log('PASS prerequisite map sources',recipes,altered,readyToGuide);
selItem='';
for(const mode of Object.keys(modes)){prefs.mode=mode;test(makeHome(),mode)}
for(const v of videos){chapter=v.i;test(makeVideos(),'vid'+v.i)}
chapter=-1;
for(const r of data.routes){
 npc=r.id;test(makeNpcs(),npc);
 for(const [j,step] of r.steps.entries()){
   const n=N[step.pin];
   assert.ok(n&&n.xyz,npc+' missing '+j);
   prefs.tracking={id:n.id,key:npc,step:j,kind:'npc'};
   const card=detailHtml(step.pin);
   test(card,npc+' active '+j);
   assert.ok(card.includes(esc(step.title)),npc+' active step title '+j);
   if(step.oldPin!=null){
     const migrated=readTrack({...prefs.tracking,id:N[step.oldPin].id});
     assert.ok(migrated.kind==='npc'&&migrated.id===n.id,npc+' migrated '+j);
   }
 }
 prefs.tracking=null;
}
assert.match(detailHtml(640),/圆桌厅堂 · 壁炉旁/);
for(const [key,i,expected]of [['hyetta',9,3317],['tanith',6,3509],['ansbach',8,5531],['leda',5,4920],['jerren',6,2748],['thiollier',7,4861],['gowry',3,1728],['nepheli',4,1042],['boc',6,3447]]){
 assert.equal(index.routeById.get(key).steps[i].pin,expected,key+' navigation');
}
console.log('PASS all active NPC handoffs and route migrations');
npc='';
for(let i=0;i<bookItems.base;i++){test(detailHtml(i),'detail '+i)}
for(let i=bookItems.base;i<N.length;i+=101)test(detailHtml(i),'extra '+i);
{
 game=true;testing=true;sample.source='live';prefs=sanitize({autoEntry:true});
 toast=()=>{};redraw=()=>{};openDetail=()=>{};
 atlas={preview:null,path:null,relief:{reset(){}},focusNode(){},focus(){},request(){}};
 const stepTo=(map,xyz,flags={})=>{sample.map=map;sample.xyz=xyz;sample.flags=flags;buildModel()};
 const scene=portals.rooms.info(3101);
 stepTo(scene.map,N[3081].xyz);assignTrack(3101);
 for(const id of ['chest-0','chest-4','edge-lower','chest-6','stair-up-82']){
   const k=portals.keys.get(id);
   assert.equal(wireTarget(),k.wire);
   stepTo(scene.map,k.xyz);advanceIfRead();
   assert.equal(wireTarget(),k.wire);
   stepTo(scene.map,k.arrival.map((x,j)=>j===1?x+110:x));advanceIfRead();
   assert.equal(wireTarget(),k.wire);
   const w=JSON.parse(JSON.stringify(prefs.tracking));prefs.tracking=readTrack(w);
   assert.equal(prefs.tracking.chamber,w.chamber);assert.equal(wireTarget(),k.wire);
   stepTo(scene.map,k.arrival);
   advanceIfRead();
   assert.equal(tracked(),3101);assert.equal(prefs.tracking.chamber,id);
   assert.ok(!model.done(3101)&&Object.keys(prefs.mark).length===0);
 }
 assert.equal(wireTarget(),N[3101].id);
 advanceIfRead();assert.equal(wireTarget(),N[3101].id);
 stepTo(scene.map,N[3101].xyz,{30130540:true});advanceIfRead();assert.equal(tracked(),-1);
 stepTo(scene.map,N[3096].xyz);assignTrack(3104);assert.equal(approachNow().id,'chest-3');
 skipTracked();assert.equal(approachNow().id,'chest-4');assert.equal(tracked(),3104);
 assert.ok(!model.passed(3104)&&Object.keys(prefs.mark).length===0);
 stepTo(scene.map,N[3097].xyz);assignTrack(3101);assert.equal(approachNow().id,'stair-up-82');
 const mismatch=readTrack({...prefs.tracking,chamber:'chest-0'});assert.ok(!mismatch.via&&!mismatch.chamber);
 prefs.autoEntry=false;assignTrack(3101);assert.ok(!approachNow()&&!prefs.tracking.chamber);
 advanceIfRead();assert.ok(!approachNow()&&!prefs.tracking.chamber);
 console.log('PASS position-driven interior transitions, saved chain restore, skip, no false pickup, latch event, auto off');
}
console.log('PASS packed templates for',bookItems.rows.length,'items,',videos.length,'episodes,',data.routes.length,'quests,',bookItems.base,'guide cards and sampled gathering sites');
`;
vm.runInNewContext('(()=>{'+input+'\n'+checks+'})();',sandbox,{filename:'atlas-views',timeout:85000});
