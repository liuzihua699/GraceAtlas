// Bundled with the native plugin. No DOM, web view or window.
'use strict';
let db,idx,access,info,active=null,mode=0,session=0;
const modes=['main','beginner','region','dlc'];
const labels=['本体主线','萌新开荒','区域顺序','幽影之地'];
let mark={},steps={},previous=null;
function setup(book,collection,entries){
  db=book;
  idx=AtlasProgress.catalog(book);
  const items=AtlasCatalogue.indexItems(collection,idx,AtlasProgress);
  access=AtlasAccess.catalogue(book,entries,AtlasProgress);
  for(const [i,stand] of access.stops)db.nodes[i].halt=stand;
  // Search runs natively. Release the web-only full text index before play.
  for(const n of db.nodes){
    if(n.extra&&!n.py)n.py=n.spell?.join(' ')||'';
    n.words=n.spell=n.primary=n.search=n.text=n.titleKey=n.original=undefined;
  }
  info={base:collection.base,count:db.nodes.length,routes:db.routes.length,items:items.items.size,
    maps:db.maps,frames:db.frames,flags:db.signals.map(Number).sort((a,b)=>a-b)};
  return JSON.stringify(info);
}
function catalogueChunk(start){
  return JSON.stringify(db.nodes.slice(start,start+480).map(n=>[n.id,n.name,n.area,n.kind,n.p,
    n.xyz?.[1]??null,n.py||'',n.cat||'',n.body||'',n.block||'',n.extraType??-1,n.limit||'',!!(n.markerOnly||n.halt?.previewOnly||!n.xyz||n.trap)]));
}
function details(m,i,rs=null,job=null,activeRoute=false){
  const n=db.nodes[i];if(!n)return null;
  const warning=m.risksAt(i,!!job)[0];
  const step=rs?.next;
  const place=step?.where?.[0]||n.area;
  const note=step?.body||n.body||job?.note||'';
  const caution=step?.caution||warning?.short||n.limit||job?.warning||'';
  const blocked=n.markerOnly||n.halt?.previewOnly||!n.xyz||n.trap||job?.decision||
      !rs&&['lost','cycle','other','choose'].includes(m.state[i]);
  const row={i,id:n.id,name:step?.title||n.name,area:place,body:note,warning:caution,
      category:rs?.r.name||job?.label||n.kind,p:m.pin(i)||n.p,xyz:n.xyz,blocked:!!blocked,
      key:rs?.r.id||'',stage:rs?.offer??-1,mode:job?mode:-1};
  if(!activeRoute)return row;
  let via;
  if(active.via){
    via=access.resolve(i,active.via);
    if(!via||access.confirmed(via,m,i)){
      active.landed=active.via;delete active.via;via=null;
    }
  }
  if(!via&&!blocked){
    const v=access.automatic(i,m);
    if(v&&v.id!==active.landed&&!access.confirmed(v,m,i)){active.via=v.id;via=v}
  }
  row.id=via?.wire||n.halt?.wire||(n.stop?access.keys.get(n.stop)?.wire:'')||n.id;
  row.revisit=via||n.halt||n.stop||m.observed[i]===true||['near','grace'].includes(step?.basis)?0:-1;
  if(via){
    row.name='先到'+via.name;row.category='入口 · '+n.name;row.p=via.p;row.xyz=via.xyz;row.body=via.body||note;
  }else if(n.halt){row.p=n.halt.p;row.xyz=n.halt.xyz;row.body=n.halt.body||note}
  if(n.stop&&!via&&!access.keys.get(n.stop))row.blocked=true;
  if(m.inStorm&&n.inStorm){row.blocked=true;row.body='已在竞技场内，在安全处使用米凯拉的针。'}
  if(row.blocked)row.id='';
  return row;
}
function progress(sample,command){
  if(sample.bits){
    for(let i=0;i<sample.bits.length;i++)if(sample.bits[i]===0||sample.bits[i]===1)sample.flags[info.flags[i]]=!!sample.bits[i];
    delete sample.bits;
  }
  if(sample.session!==session){session=sample.session;active=previous=null;mark={};steps={}}
  let m=AtlasProgress.model(idx,sample,{mark,steps,choices:{}}),plan=AtlasJourney.planner(m);
  let job=plan.forMode(modes[mode]);
  const cmd=command?.action||'',i=command?.i??-1;
  const rsByKey=k=>m.routeStates.get(k);
  const select=(i,key='',stage=-1,journey=false)=>{
    if(!db.nodes[i])return;
    const rs=key?rsByKey(key):null;
    if(key&&(!rs?.next||rs.offer!==stage||rs.next.pin!==i||rs.stop))return;
    if(journey&&job?.index!==i)return;
    const row=details(m,i,rs,journey?job:null);
    if(row.blocked)return;
    active={i,key,stage,journey,mode,revisit:m.passed(i)&&!key};
  };
  if(cmd==='mode'){mode=(mode+1)%4;job=plan.forMode(modes[mode]);if(active?.journey)active=null}
  if(cmd==='start')select(i,command.key,command.stage,command.journey);
  if(cmd==='stop')active=null;
  if(cmd==='undo'&&previous){
    ({mark,steps,active}=previous);previous=null;
    return progress(sample,null);
  }
  if((cmd==='skip'||cmd==='done')&&db.nodes[i]){
    const op=cmd==='skip'?'skip':'yes',key=command.key||'';
    previous=JSON.parse(JSON.stringify({mark,steps,active}));
    if(key){
      const rs=rsByKey(key);
      if(rs&&rs.offer===command.stage&&rs.next?.pin===i)(steps[key]??={})[command.stage]=op;
    }else mark[db.nodes[i].id]=op;
    if(active?.i===i&&active.revisit)active=null;
    return progress(sample,null);
  }
  if(active?.key){
    const rs=rsByKey(active.key);
    if(!rs?.next||rs.stop||rs.ended)active=null;
    else if(active.stage!==rs.offer||active.i!==rs.next.pin){
      active=null;select(rs.next.pin,rs.r.id,rs.offer);
    }
  }else if(active?.journey){
    if(!job)active=null;
    else if(active.i!==job.index){
      active=null;
      if(!m.risksAt(job.index,true).length&&!job.decision)select(job.index,'',-1,true);
    }
  }else if(active&&!active.revisit&&m.passed(active.i))active=null;
  const sides=m.sideRanks(job?.side||[]);
  for(const rs of m.routeStates.values())if(!rs.ended&&!rs.stop&&rs.next&&!sides.includes(rs))sides.push(rs);
  const led=active&&details(m,active.i,rsByKey(active.key),active.journey?job:null,true);
  const next=job?details(m,job.index,null,job):null;
  if(next)next.reason=job.note||'';
  const status={read:'r',manual:'m',skip:'s',lost:'x',cycle:'x',other:'x',choose:'?',wait:'w',todo:'.'};
  let state='';
  for(const s of m.state)state+=status[s]||'.';
  const phase=mode===3?plan.shadowPhase:plan.phase;
  return JSON.stringify({state,next,active:led,mode:labels[mode],phase,undo:!!previous,
    pos:m.pos||null,area:m.nearArea||'',sides:sides.map(rs=>details(m,rs.next.pin,rs)),
    alerts:m.alerts.filter(a=>a.dist<=a.radius).map(a=>a.short||a.body).slice(0,2)});
}
