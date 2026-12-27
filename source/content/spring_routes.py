"""Direction-specific rides. The spring path ends at the wind, never in mid-air.
Only the two grounded portions can receive a cached walking path.
"""
import json,math
from pathlib import Path
from highlands import N,camps,links,dir,points,springs,base
from paths import globe,load
from pack_examples import read_rows,gap
import ledge
from highland_meta import BEAR,BIRD,BRIDGE,RAUH

def hits(name):
    r=json.loads((dir/(str(name)+'.json')).read_bytes())
    step,world,origin,link=camps[str(name)]
    assert r['source']==N[step]['id'] and r['world']==world and r['link']==link and r['origin']==origin
    result={}
    for k,row in r['hits'].items():
        i=int(k)
        assert row['end']==N[i]['id']
        v=row['points']
        assert globe(N[i])[0]==world and math.dist(v[0],origin)<1.912 and math.dist(v[-1],globe(N[i])[1])<1.912
        assert all(abs(a[1]-b[1])<.556 and math.dist(a,b)<6.01 for a,b in zip(v,v[1:]))
        result[i]=row
    return result

def checked_stages():
    found={}
    for f in sorted((base/'foyer').glob('stages-riding-*.results')):
        cases={a[0]:a for a in map(json.loads,f.with_suffix('.trials').read_text().splitlines())}
        for t in read_rows(f):
            if t['state']!='ready':continue
            i=t['i'];_,j,src,end,r=cases[i];d=t['route'];pts=d['points']
            assert j==i==t['j'] and src==t['start'] and end==N[i]['id']==t['goal']
            assert not t.get('conditions')
            world,origin=globe(dict(block=r['map'],xyz=r['position']))
            # ERNav attaches a virtual landing to the actual foot polygon. Retain
            # that start (within one step), without bridging it to the airborne arc.
            if d['map']!=world or math.dist(pts[0],origin)>.76 or math.dist(pts[-1],globe(N[i])[1])>1.91:continue
            length=sum(math.dist(a,b) for a,b in zip(pts,pts[1:]))
            if length>math.dist(pts[0],pts[-1])*3.1+37:continue
            if any(t in ('lift_a','lift_b','lift')for a,b,t in d['actions']):continue
            z=len(N)
            N.append(dict(block=world,xyz=origin))
            try:state=gap('ready',d,i,z,True)
            finally:N.pop()
            if state!='ready' or any(q in ('ledge_check','spring','spiritspring','torrent_spring_drop')for a,b,q in d['actions']):continue
            found[i]=dict(origin=origin,points=pts,actions=ledge.tag(world,pts,d['actions']))
    return found

def build():
    data=[]
    choices=checked_stages()
    targets=set()
    def ride(label,hub,goals,legs):
        assert len(set(goals))==len(goals) and not targets.intersection(goals)
        targets.update(goals)
        assert all(N[i].get('xyz') and not N[i].get('departure')and not N[i].get('trap') for i in goals)
        assert any(hub==g[2] for g in load('book')['graces'])
        series=[]
        for j,(leg,title,body) in enumerate(legs):
            code=str(leg)
            i,world,to,tag=camps[code]
            before=globe(N[i])[1]
            rock=code.endswith('s')
            assert world==globe(N[hub])[0] and all(globe(N[g])[0]==world for g in goals)
            if rock:
                assert j==0 and N[i]['test'][0]=='f'
                nxt=camps[str(legs[1][0])][0]
                assert N[i]['test'][1]==int(points[springs.index(nxt)]['requiredOpenFlag'])
                arrival=globe(N[nxt])[1]
                kind='解封石堆'
            else:
                move=links[tag]
                assert move['kind']=='spring' and to[1]>before[1]+5
                arrival=to
                kind='骑马借气流'
            key='spring-'+label+'-'+str(j+1)
            rec=dict(id=key,map=N[i]['block'],xyz=N[i]['xyz'],dest=world,arrival=arrival,
                     fieldGate=True,handoff=True,climb=label,springKey=code,stop=j+1,total=len(legs),only=list(goals),
                     name=title,body=body,kind=kind,fromGrace=hub,pointIndex=i)
            if rock:rec['breakSeal']=N[i]['test'][1]
            else:
                rec['rise']=round(to[1]-before[1])
                if j and series[0].get('breakSeal'):
                    m=series[0]['pointIndex']
                    rec['checks']=[[m,'need','先打碎气流的封印石堆','看到解封提示后再骑乘托雷特。']]
            if j:
                origin=series[-1]
                origin['onward']=key
                origin['legLabel']=('已解封' if origin.get('breakSeal')else '已落稳')+' · 前往下一处气流'
                origin['legToast']=('确认已解封。' if origin.get('breakSeal')else '先在高处落稳。')+'接下来去「'+title+'」。'
                prior=legs[j-1][0]
                path=hits(prior).get(i)
                check=choices.get(i)
                start=camps[str(prior)][2]
                if path:
                    rec['balcony']=dict(points=path['points'],actions=[],terrain=True)
                elif check and math.dist(start,check['origin'])<.01:
                    rec['balcony']=dict(points=check['points'],actions=check['actions'])
                if rec.get('balcony'):
                    rec['origin']=origin['name']+('' if origin.get('breakSeal')else '的上层落点')
            series.append(rec)
        assert not series[-1].get('breakSeal')
        for j,r in enumerate(series):
            if label=='summit' and j<2:r['only'].append(4881)
            r['last']=series[-1]['id']
            if j:r['prior']=series[j-1]['id']
            # The second jump itself can also be a requested marker.
            # End the sequence before that jump if it is the final goal.
            if not r.get('breakSeal') and j and label!='road':
                point=r['pointIndex']
                if series[j-1].get('breakSeal'):continue
                for prior in series[:j]:
                    prior['only'].append(point)
        data.extend(series)
    bear=[5301,5475,*BEAR]
    assert set(bear[1:])<=hits(23319).keys()
    ride('bear',5279,bear,[
        ('23320s','神殿镇废墟东边 · 石堆','从神殿镇废墟往东进入峡谷。在崖边低墙后找发光石堆，打碎后确认解封提示。小心谷中的魔像。'),
        (23320,'北方无名灵庙 · 谷底气流','从石堆往东北回谷底，在山壁边找第一股气流。骑上托雷特，借风跳到南侧较低的石台。落稳后再向东找第二股气流。'),
        (23319,'北方无名灵庙 · 岩台气流','沿中层岩台向东找气流，再次骑马起跳，落在东南侧高地。沿高地往南，灵庙在前方。找画家可从灵庙旁绕过，继续往南找斜坡。')])
    common=[
        ('23324s','老者的破屋北边 · 石圈','沿墓地平原东面的谷底到老者的破屋北边。找到靠近崖壁的石圈，用武器击碎，等解封提示。'),
        (23324,'幽影亚坛崖下 · 第一股气流','从石圈往西找谷底气流，骑马对准东边山壁上的中层岩台起跳。在岩台上停稳，再找下一股气流。')]
    ride('fort',4254,[4420,4688],common+[
        ('23323b','惩罚要塞 · 后门高台','从中间岩台骑马起跳，对准北面的要塞后方高台。落稳后沿石阶去惩罚要塞后方赐福。')])
    ride('road',4254,[4417,4418,4419],common+[
        (23323,'惩罚要塞 · 旁侧平地','借第二股气流跃向要塞旁边的东侧平地。要拿玛莉卡的赐福，落地后先看附近。前往穆斯大道南方就继续沿外侧道路走。')])
    ride('cross',4419,[4723,4724],[
        ('23326s','灵火龙东边 · 岩坡石堆','从穆斯大道南方到灵火龙所在的水边。沿东边岩坡找发光石堆，攻击石堆解封。'),
        (23326,'远望幽影树的十字记号 · 崖下气流','从岩坡回到西北侧气流。骑马跃上山崖，沿高地往东南方的十字记号走。')])
    ride('cannon',5025,[5027],[
        ('23330s','拉巴斯魔法师塔 · 阳台','进塔上到二楼，攻击尽头的幻影墙。穿过去到阳台，打碎封印石堆。沿原路下楼出塔，不要从阳台直跳。'),
        (23330,'拉巴斯魔法师塔 · 塔外气流','从塔外骑马借气流上升，往塔的高层平台落下。沿楼梯走到顶层开宝箱，别从旁边悬崖硬爬。')])
    ride('rauh',5432,[5453,5454,*RAUH],[
        ('23314s','劳弗古遗迹 · 崖顶封印','先从劳弗古遗迹西方沿遗迹上层绕到树林后的崖顶。打碎发光石堆，原路绕回下层。两处高差大，别从石堆旁跳崖。'),
        (23314,'劳弗古遗迹 · 浅水气流','从劳弗古遗迹西方前往下层浅水中的气流。骑马借风跃上石阶所在的高台。要拿项链，沿大石阶往上，在最高处开宝箱。')])
    ride('town',5279,[5291,5292],[
        (23316,'神殿镇废墟 · 北侧气流','从神殿镇废墟沿北侧找气流。上马起跳，往南边高出一层的石台落下。留在这一层找拾取光点。')])
    ride('bird',4650,[4661,*BIRD],[
        (23318,'卡罗隐藏墓地 · 崖侧气流','在墓地的山壁旁找旋风。骑上托雷特借风上升，往西边岩台落下。先确认脚下平台，再往目标方向走。')])
    ride('bridge',4640,[4871,*BRIDGE],[
        (23328,'尖刺山 · 吊桥下气流','从龙飨大祭坛一带沿上山路到悬崖边。骑马借气流跳到吊桥一侧，再过桥找山脚的赐福。')])
    ride('ravine',4871,[4875,4876],[
        (23332,'尖刺山峡谷 · 下段气流','从山脚往双龙交战的区域走，想推埃贡的支线先处理双龙再交谈。沿山道找到第一股气流，骑马上升到中间一层。'),
        (23333,'尖刺山峡谷 · 上段气流','沿石台向东到下一股气流，骑马跳上东南侧高地。留意山道滚石，贴近有掩护的一侧通过。')])
    ride('summit',4877,[4883],[
        (23336,'尖刺山中段 · 山道旁气流','从中段赐福沿山道上行，找山壁旁的气流。骑马起跳，落稳后沿岩石向南，找下一段风柱。'),
        (23334,'尖刺山高处 · 山壁边气流','骑马跃上高处平台。前往山顶要沿山路继续往东。遇到雷击先离开红色落雷点。'),
        (23335,'尖刺山山顶 · 最后一跃','对准山顶一侧，借气流跃上贝勒门外的高地。先找到山顶赐福，准备好再进雾门。')])
    ride('shell',364,[372,373],[
        (23299,'摩恩城城墙 · 塔顶气流','在摩恩城城墙前方的赐福往东找上升气流。骑马起跳时调整方向，落到圆塔顶部，附近可以一起拿大乌龟壳和温热石。')])
    ride('fan',3033,[3080],[
        (23304,'王城外围 · 西南石台气流','到崖下的气流，骑马向西南侧石台起跳。确认已落稳再拾取，回程请先核对下降路线。')])
    for k in data:
        assert k['pointIndex'] not in k['only']
    return data
