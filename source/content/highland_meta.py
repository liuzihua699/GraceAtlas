"""Origins on the correct side of an impassable cliff for field pins."""
BEAR=[5937,5938,5939,5940,5941,5942,5943,5944,5957,5958,5977,5978,5979,7912,7913,7914]
BIRD=[5827,5915,5921,5922,5923]
BRIDGE=[7137,7138,7139]
RAUH=[5862]
def adjust(first,fields,notes,nodes):
    for ids,j,flag,name,text,tiles in [
        (BEAR,5279,76913,'北方无名灵庙高地','从神殿镇废墟往东找石堆，打碎后连续借两处气流上山。留在灵庙所在的高地找采集点。幽影亚坛西边的赐福隔着山谷。',('46_44','46_45')),
        (BIRD,4650,76841,'卡罗隐藏墓地高台','从卡罗隐藏墓地沿崖下找上升气流。骑马跃上守墓鸟骨灰所在的岩台。',('45_39','46_39')),
        (RAUH,5432,76942,'劳弗古遗迹高台','确认崖顶封印已经打碎，回浅水中的气流，骑马起跳到宽石阶旁边。',('45_46',)),
        (BRIDGE,4871,76850,'尖刺山吊桥','从尖刺山的山脚赐福沿吊桥一侧找。第一次来时，从下层借气流跃上来。',('51_41',))]:
        assert nodes[j]['test'][1]==flag
        for i in ids:
            raw=fields[i-first]
            assert raw[0].startswith('g.m61_') and raw[1][4:9] in tiles and raw[-1]==0
            raw[4]=j
            notes[raw[0]]=dict(area=name,text=text)
