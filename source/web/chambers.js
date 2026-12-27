// Multiple landings can share one map ID. Only advance across a verified
// change in walkable region, or on the player's explicit request.
function chamberAttach(i,t,origin){
 const leg=portals.rooms.plan(i,origin)?.[0];
 if(!leg||!t||t.id!==N[i].id)return false;
 delete t.landed;delete t.fromSame;delete t.via;
 t.chamber=origin;if(leg.via)t.via=leg.via.id;
 return true;
}
function enterChamber(i,t){
 if(!game||!prefs.autoEntry||sample.source!=='live'||!portals.rooms.info(i))return false;
 const origin=portals.rooms.here(i,model);
 return origin!=null&&chamberAttach(i,t,origin);
}
function chamberLink(i){
 const r=portals.rooms.info(i);if(!r)return '';
 const trackedLeg=tracked()===i&&portals.rooms.current(i,prefs.tracking);
 const origin=trackedLeg?.origin||portals.rooms.here(i,model)||'home';
 const legs=portals.rooms.plan(i,origin);
 if(!legs?.length||i===r.grace&&origin==='home')return '';
 const description=legs.length===1?'当前区域内 · 无需换层':legs[0].caption+' 出发 · '+(legs.length-1)+' 次换区';
 return button('chambers',icon('route',17)+'<span class="column"><strong>传送箱与楼层</strong><small>'+esc(description)+'</small></span>'+icon('right',16),'linkrow mt8',i);
}
function roomFrom(i,key){
 const r=portals.rooms.info(i);if(!r)return;
 const origin=key||portals.rooms.current(i,prefs.tracking)?.origin||portals.rooms.here(i,model)||'home';
 const plan=portals.rooms.plan(i,origin);if(!plan?.length)return;
 const zone=r.anchors[origin][0],me=portals.rooms.zoneAt(r,model);
 const read=zone===me;
 const intro=read?(sample.source==='live'?'角色位置在':'存档位置在')+r.names[zone]+'。步行线从这一区域的落脚点起算。':
    origin==='home'?'从墓地入口赐福出发。两套房间形状相似，认清楼层再走。':'从「'+r.names[zone]+'」内的落脚处开始。';
 let html='<div class="eyebrow">'+icon('pin',16)+'最终目标 · '+esc(N[i].name)+'</div>'+
    tipBox(intro+'开箱时留在烟雾中。传送、落差和梯子分别操作，线段不会跨过它们。',false,r.title)+
    button('chamber-start',icon('arrow',17)+(game?'分段引导':'在地图上跟随')+' · '+esc(r.names[zone]),'primary full mt8',i+'|'+origin);
 if(origin!=='home')html+=button('chamber-home',icon('grace',16)+'从入口赐福重新看','link mt8',i);
 if(me&&!read)html+=button('chamber-here',icon('focus',16)+'改从'+esc(r.names[me])+'出发','link mt8',i);
 for(const [j,leg] of plan.entries()){
   const k=leg.via,end=k?k.name:shortPlace(N[i]),title=k?k.kind:'最终目标';
   const note=k?k.body:N[i].body;
   const length=leg.meters>.5?'步行约 '+distanceText(leg.meters):'落点旁';
   html+='<article class="hero mt"><small>'+(j+1)+' / '+plan.length+'　'+esc(leg.caption)+' · '+length+'</small>'+
      '<h3 class="mt8">'+esc(title)+' · '+esc(end)+'</h3><p>'+esc(note)+'</p>'+
      (leg.meters>.5?button('chamber-preview',icon('route',16)+'预览本段','soft full mt8',i+'|'+origin+'|'+j):'')+
      (j?button('chamber-start','从本段接着走 '+icon('right',14),'link mt8',i+'|'+leg.origin):'')+'</article>';
 }
 html+=tipBox('传送箱可以重复使用，不计入收集。没有位置记录时，请在落地后手动继续。长按跳过键只推进当前一段。');
 modal('传送箱与楼层',html);
}
function chamberStart(key){
 const [value,origin]=key.split('|'),i=Number(value);
 if(!portals.rooms.plan(i,origin))return;
 hideModal();
 if(tracked()!==i)assignTrack(i);
 if(!chamberAttach(i,prefs.tracking,origin))return;
 updateChamber(i,true);
}
function updateChamber(i,select){
 savePrefs();linkKey='';
 const k=approachNow();
 if(atlas){
   atlas.path=null;atlas.preview=null;
   if(select){selected=i;openDetail()}
   if(select||selected===i||selected<0){
      if(k)focusAccess(k,selected===i);
      else atlas.focusNode(i,selected===i);
   }
 }
 if(select)redraw();
 toast(paused()?'已保留分段。先核对剧情条件。':k?'下一段 · '+k.name:'最后一段 · '+shortPlace(N[i]));
}
function chamberNext(i,k,manual){
 if(!chamberAttach(i,prefs.tracking,k.id))return false;
 updateChamber(i,manual);return true;
}
function chamberCard(i,k){
 const r=portals.rooms.info(i),cur=portals.rooms.current(i,prefs.tracking);
 if(!cur||!r)return '';
 const sub=cur.meters>.5?button('chamber-preview',icon('route',16)+' 预览本段 · 从'+esc(cur.caption)+'出发','soft full mt8',i+'|'+cur.origin+'|0'):'';
 if(!k)return '<article class="hero mt"><small>最后一段 · '+esc(cur.caption)+'</small><p>确认楼层后继续到目标。请按实际拾取或交互结果记录进度。</p>'+sub+chamberLink(i)+'</article>';
 const jump=k.kind==='传送箱'?'传送后继续':k.kind==='单向下落'?'落地后继续':'到达另一层后继续';
 return '<article class="hero mt"><small>'+esc(cur.caption)+' → '+esc(r.names[k.end])+'</small><h2 class="mt8">'+esc(k.name)+'</h2>'+
    '<p>'+esc(k.body)+'</p>'+sub+'<div class="row mt">'+button('via-end',icon('next',16)+jump,'primary spread')+ib('via-focus','axis','定位本段终点')+'</div>'+
    chamberLink(i)+'</article>';
}
function chamberExample(key){
 const [value,origin,pos]=key.split('|'),legs=portals.rooms.plan(Number(value),origin);
 if(legs?.[+pos])graceHop(+pos,legs);
}
function chamberRecord(leg){
 if(!leg||leg.meters<=.5)return null;
 const {i,via,scene,caption,code}=leg;
 const title=via?.name||shortPlace(N[i]);
 return {cached:true,walkOnly:true,manual:true,room:true,landmark:true,doorName:title,
    originCaption:caption,originNote:via?via.body:'走到本段终点后核对目标。',to:N[i].id,
    map:scene,actions:[],points:AtlasPaths.unpack(code)};
}
function chamberPicker(row){
 const legs=row.legs,c=row.hop,i=legs[0].i;
 const go=(a,b)=>{for(let j=a;legs[j];j+=b)if(legs[j].meters>.5)return j;return -1};
 const prev=go(c-1,-1),next=go(c+1,1);
 return '<div class="roadbook">'+(prev>=0?ib('grace-hop','left','上一段路线',prev):'<span style="width:36px"></span>')+
    '<select id="graceLeg" aria-label="传送箱与楼层分段">'+legs.map((v,j)=>'<option value="'+j+'" '+(j===c?'selected':'')+(v.meters<=.5?' disabled':'')+'>'+esc((j+1)+' / '+legs.length+'　'+v.caption+' → '+(v.via?.name||shortPlace(N[i]))+(v.meters<=.5?' · 落点旁':''))+'</option>').join('')+'</select>'+
    (next>=0?ib('grace-hop','right','下一段路线',next):'<span style="width:36px"></span>')+'</div>'+
    '<p class="mini mt8">最终目标 · '+esc(N[i].name)+'。只显示当前房间的步行路线。经过箱子或楼层后再换到下一段。</p>';
}
