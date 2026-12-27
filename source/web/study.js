// Local route requests are available in the desktop guide. A browser-only URL
// never opens a local service. The dedicated .NET host owns and stops the calculation.
const exampleCount=examples.rows.length;
let studyToken=0,studyJob=null;
function endStudy(drop=false){
 if(studyJob){
   send({type:'cancelStudy'});clearInterval(studyJob.timer);studyJob=null;
 }
 if(drop){
   if(atlas?.preview>=exampleCount){atlas.preview=null;atlas.path=null}
   examples.rows.length=exampleCount;
 }
}
function studyMenu(i,prior='',error='',via=null){
 if(!native||game||!N[i]?.xyz)return;
 endStudy();
 if(!via&&N[i].battleXYZ)via=portals.resolve(i,N[i].fog);
 const halt=!via&&N[i].halt;
 if(halt?.previewOnly)return toast('这里暂时只能查看参考线。');
 if(haltNeedsPassage(i))return showPassage(i);
 const n=via?{block:via.map}:halt||A.pin3(N[i]),g=model.suggestedGrace(i),dest=via?.p||halt?.p||model.pin(i);
 const help=via||halt?data.graces.find(u=>u[2]===cachedPaths.at(i,via)?.[0]):g.open||g.reference;
 const label=via?'第一段 · '+via.name:N[i].name+(halt?'附近 · 只到青色圆环':''),key=via?i+'|'+via.id:i;
 const eligible=data.graces.filter(u=>N[u[2]]?.xyz&&u[2]!==i&&model.approachGrace(i,u[2])&&u[3][0]===dest[0]);
 const sorted=eligible.map(u=>{
    const d=A.distance(dest,u[3]),open=model.f[u[1]]===true,same=A.shared(data,n.block,N[u[2]].block)||A.inWorld(n.block)&&N[u[2]].block?.slice(0,3)===n.block.slice(0,3);
    const score=d+(open?0:350)+(same?0:via?2200:160)-(u===help?200:0);
    return {u,score,d,open};
 }).sort((a,b)=>a.score-b.score);
 const starts=[];
 if(sample.map&&sample.xyz&&model.precise&&!pastFloorStop(i))starts.push(['player','存档位置 · '+(model.nearest?model.nearest[0]+'附近':model.nearArea||layers[model.pos[0]][0])]);
 for(const {u,d,open} of sorted){
   starts.push([N[u[2]].id,(u===help?'推荐 · ':'')+u[0]+(open?'（已开启）':'')+' · 直线 '+distanceText(d)]);
 }
 if(!starts.length)return toast('此图层没有可用的三维起点。');
 const isClose=sample.map&&model.precise&&A.distance(model.pos,dest)<1500&&
    (A.shared(data,n.block,sample.map)||A.inWorld(n.block)&&sample.map?.slice(0,3)===n.block.slice(0,3));
 const selected=prior||(isClose?'player':help&&N[help[2]].id)||starts[0][0];
 const manually=sample.source==='manual';
 modal('在本机规划三维路线','<div class="eyebrow">'+icon('pin',16)+'前往 '+esc(label)+'</div>'+ (halt?standTip(i):via?.battle?tipBox('路线终点在战斗入口外。到门口不会记为击败。'):via?tipBox('只规划到「'+via.name+'」。抵达后还需要前往「'+shortPlace(N[i])+'」。'):N[i].departure?tipBox('只规划到传送装置的路段。到达后按游戏提示操作。'):'')+
   (error?tipBox(error,true,'未能生成完整路线')+(cachedPaths.at(i,via)?button(via?'via-path':'path-view',icon('route',15)+'直接看已有参考线','secondary full mt8',key):'')+(portals.options(i,model).length?button('access',icon('pin',15)+'找入口与出发点','soft full mt8',i):''):'')+
   titlebar(line('grace','从哪里出发'))+
   '<select class="full" aria-label="规划起点" id="studyStart" data-via="'+esc(via?.id||'')+'">'+starts.map(([k,label])=>'<option value="'+esc(k)+'" '+(k===selected?'selected':'')+'>'+esc(label)+'</option>').join('')+'</select>'+
   '<p class="mini mt8">赐福按距离、地图和解锁情况排列。可以试算未开启的起点，结果只用于查看路线。</p>'+
   tipBox(manually?'没有读取角色。将按初始机关状态估算，并假设你已到达起点。':'使用当前角色存档中能识别的通行记录，无法预知移动平台、敌人和现场变化。')+
   '<p class="mt">建议先选同一片区域的起点。长途和跨图路线可能仅到入口或传送点。首次加载地图可能需要几分钟，可随时取消。</p>'+
   '<div class="actiongrid">'+button('study-go',icon('route')+'计算路线','primary',i)+button('close-modal','返回','soft')+'</div>');
}
function calcStudy(i){
 if(!native||game||!N[i]?.xyz||!$('studyStart'))return;
 const list=$('studyStart'),start=list.value,caption=list.selectedOptions[0].textContent,via=list.dataset.via?portals.resolve(i,list.dataset.via):null;
 if(list.dataset.via&&!via||!via&&N[i].halt?.previewOnly)return;
 if(start==='player'&&pastFloorStop(i))return studyMenu(i);
 if(haltNeedsPassage(i))return showPassage(i);
 endStudy(true);
 const token=++studyToken,now=Date.now(),goal=N[i].id;
 modal('正在计算三维路线','<h3>'+esc(via?'第一段 · '+via.name:N[i].name+(N[i].halt?'附近':''))+'</h3><p class="mt8">'+esc(caption)+'</p>'+
   '<div class="note mt"><strong id="studyPhase">准备本机地图</strong><span id="studyTime">已用 0 秒</span></div>'+
   '<p class="mt">正在检查可走地面、楼层落差和机关。此过程不会打开游戏。</p>'+button('close-modal','取消计算','soft full mt'));
 const timer=setInterval(()=>{if($('studyTime'))$('studyTime').textContent='已用 '+Math.floor((Date.now()-now)/1000)+' 秒'},500);
 studyJob={i,via,start,caption,token,timer,goal,profile:keyFor(sample),manual:sample.source==='manual'};
 const device=N[i].departure&&portals.resolve(i,N[i].departure.id);
 send({type:'study',token,start,goal:via?.wire||device?.wire||N[i].halt?.wire||goal,map:sample.map,position:sample.xyz,flags:sample.flags||{}});
}
function studyUpdate(m){
 const job=studyJob;
 if(!job||job.token!==m.token||job.profile!==keyFor(sample)||!$('studyTime'))return;
 if(m.type==='studyProgress'){
   $('studyPhase').textContent=({loading_dungeon_cache:'加载室内楼层',building_ow_shards:'连接大地图区块',prewarming:'预热寻路组件'})[m.stage]||'检查地形与可通行路线';return;
 }
 clearInterval(job.timer);studyJob=null;
 if(m.state!=='ready'||!Array.isArray(m.points)||m.points.length<2||!m.map){
  const reason=({in_game:'游戏内 3D 引导正在使用寻路组件。可以查看参考路线或在游戏内选择目标。',low_memory:'本机内存或磁盘余量不足，已停止本次计算。可先看现成的参考线或文字走法。',cancelled:'已取消或超过时限。',planner_timeout:'本次计算超时，试试更近的赐福。',endpoint_off_navmesh:'起点或终点附近没有可用的地面。',error:'未能加载离线寻路组件，请检查安装目录。',navmesh_disconnected:'这两个位置之间没有找到连通的可走地面。',target_across_closed_door:'通往目标的门还没有打开。'})[m.state]||'当前通行条件下未找到可用路线。';
  studyMenu(job.i,job.start,reason+(['low_memory','in_game'].includes(m.state)?'':' 请试试同一区域内的其他赐福，并核对任务前置。'),job.via);return;
 }
 const halt=!job.via&&!m.partial&&N[job.i].halt;
 examples.rows[exampleCount]={dynamic:true,to:job.goal,entrance:job.via?.id,doorName:job.via?.name,start:job.start,caption:job.caption.split(' · 直线')[0],map:m.map,points:m.points,
     actions:m.actions||[],stand:!job.via&&!m.partial&&!halt?N[job.i].stand:null,halt,gap:halt?.gap||0,partial:!!halt||!!m.partial||(!job.via&&!!N[job.i].departure),hint:m.hint||(halt?'只引到停步位置。'+halt.name+'。'+halt.body:'')||(!job.via&&N[job.i].departure?'本路段到达传送装置。传送后再核对目的地。':''),manual:job.manual};
 exampleMenu(exampleCount);
}
