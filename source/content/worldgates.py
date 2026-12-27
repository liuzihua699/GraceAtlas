"""Allow-listed outdoor travel. Entry and landing are distinct objectives.

Use the same global X/Y/Z convention as the native waygate table. Keep a
real entry tile on the wire. Do not draw a walk between the transfer ends.
"""
import math
SURFACE='m60_00_00_00'

def tile(point):
    x,y,z=point
    a=math.floor((x+128)/256);b=math.floor((z+128)/256)
    assert 0<a<100 and 0<b<100
    return f'm60_{a:02d}_{b:02d}_00',[x-a*256,y,z-b*256]

def world(block,xyz):
    _,a,b,t=block.split('_')
    scale=256*(1<<(int(t)&15))
    return [(int(a)+.5)*scale-128+xyz[0],xyz[1],(int(b)+.5)*scale-128+xyz[2]]

def build(rows,lifts,N,graces):
    source={r['id']:r for r in rows}
    result=[]
    def add(id,targets,j,entry,block,landing,title,kind,body,**properties):
        assert len(set(targets))==len(targets)>0 and j in graces
        assert all(N[i]['block'].startswith('m60_') and N[i].get('xyz')and not N[i].get('departure') for i in targets)
        assert all(math.isfinite(p)and abs(p)<20000 for p in [*entry,*landing])
        place=N[j]
        if block.startswith('m60_'):
            assert place['block'].startswith('m60_')
            assert math.dist(world(block,entry),world(place['block'],place['xyz']))<350
            # Even when an elevator leaves X/Z unchanged it must change Y.
            assert math.dist(world(block,entry),landing)>85
        else:
            assert block==place['block'] and math.dist(entry,place['xyz'])<70
        result.append(dict(id='field-'+id,map=block,dest=SURFACE,xyz=[round(t,5)for t in entry],
            arrival=[round(t,5)for t in landing],name=title,body=body,kind=kind,
            handoff=True,fieldGate=True,fromGrace=j,only=targets,**properties))
    def gate(key,id,targets,j,title,kind,note,**properties):
        e=source[key]
        assert e['map']==SURFACE and len(e['entry'])==len(e['arrival'])==3
        block,xyz=tile(e['entry'])
        assert all(N[i]['id'] in e['goalIds'] for i in targets)
        add(id,targets,j,xyz,block,e['arrival'],title,kind,note,**properties)
    gate('festival-greatbridge-waygate','redmane',list(range(1820,1829)),1505,
         '不破大桥 · 祭典传送门','传送门',
         '先确认祭典已开启。到不破大桥赐福旁的传送门，传送到红狮子城，再沿通道进入广场前房间。传送门未亮时先推进菈妮支线，或先核对人物支线再到亚坛高原点亮赐福。',
         onward='field-radahn',stopGrace=1820)
    gate('festival-radahn-waygate','radahn',[1827,1828,1829],1820,
         '红狮子城 · 海滩传送门','战场传送门',
         '先在广场听完杰廉的宣告。穿过他身后的教堂，到祭坛旁的门外搭升降机下到海滩。触碰海滩传送门进入战场，切勿涉水。进场后利用掩体避箭，留意金色召唤记号。',
         arena=True)
    gate('dectus-cutscene-lift','dectus',[2143],875,
         '迪可达斯大升降机 · 下层','符节升降机',
         '先核对左右两半符节，走到大厅内高举符节的位置。等过场结束再从上层出口前往亚坛高原赐福。上下层在地图上重叠。')
    gate('altus.forest-bridge-gate','forest',[2539,2540,2541,2543],2461,
         '穿林大桥 · 商人旁的传送门','断桥传送门',
         '在南端赐福旁找商人，用附近的传送门去北端。回头沿完整桥面走向金面具，别从断口往下跳。')
    gate('academy.south-seal-in','south',[*range(1112,1129)],932,
         '学院南门 · 进正门','蓝色封印',
         '从雷亚卢卡利亚南门走向蓝色封印，用学院辉石钥匙调查封印。到达正门先点亮赐福。想去桥上找商人或尤拉，沿断桥走，别再调查封印。')
    gate('academy.north-seal-in','east',[1112],834,
         '学院东门 · 回正门','蓝色封印',
         '从彼鲁姆大道一侧沿桥到学院东门，用辉石钥匙调查蓝色封印。传送回来后走向正门中央的赐福。')
    gate('academy.north-seal-out','bellum',[834,850,851],1112,
         '学院正门 · 去彼鲁姆大道','蓝色封印',
         '在学院正门调查东北侧蓝色封印。传到对岸后沿桥前往东门赐福，继续去彼鲁姆大道。想做尤拉支线，先在桥上找红色召唤记号。')
    gate('academy.south-seal-out','thops',[1216,1217,1218],1112,
         '学院正门 · 回到湖区','蓝色封印',
         '在正门调查通往南门的封印。从南门回湖区找托普斯，也可直接传到傍湖断崖再去伊利斯教堂。要交的是学院屋顶下方的另一把钥匙。')
    gate('d.third-marika-bestial-waygate','sanctum',[250],45,
         '第三玛莉卡教堂 · 北侧水边','传送门',
         '从教堂向北到浅水处，在水边草丛中找到传送门。传送后向神殿大门走，先在殿内点亮赐福。门外的黑剑眷属可以绕开。')
    gate('grand-lift-of-rold-up','rold',[3459,3460,3461,*range(3463,3470)],3458,
         '洛德大升降机 · 前往雪山','符节升降机',
         '从赐福往北上石阶，在圆形平台上高举洛德符节。想去萨米尔废墟就选普通符节，别切换到秘密符节。过场后从雪山一侧离开。')
    lift=lifts[12021520]
    assert lift['toMap']=='m12_02_00_00' and lift['fromMap']=='m60_49_40_00' and lift['unlockFlag']=='12020524'
    add('deep-well',[1472],1469,lift['toPosition'],lift['toMap'],world(lift['fromMap'],lift['fromPosition']),
        '希芙拉河 · 出口井底','石剑钥匙升降机',
        '从井下赐福沿长阶上去，准备两把石剑钥匙，解开小恶魔像封印。乘升降台到地表再出井，点亮峡谷底部的赐福。请从井底上去，别从盖利德崖顶直接下落。')
    assert len({k['id']for k in result})==len(result)
    return result
