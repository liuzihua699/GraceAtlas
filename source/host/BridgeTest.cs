using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Pipes;
using System.Linq;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using System.Runtime.InteropServices;

namespace GraceAtlas;
static class BridgeTest
{
    [DllImport("kernel32.dll",SetLastError=true)]
    static extern bool GetNamedPipeServerProcessId(Microsoft.Win32.SafeHandles.SafePipeHandle h,out uint pid);
    public static int Run()
    {
        // The isolated fixture must never be used alongside an actual renderer.
        if(!File.Exists(Path.Combine(Program.AppDir,"ATLAS_MOCK_ONLY"))
            ||Process.GetProcessesByName("eldenring").Length!=0)
            throw new InvalidOperationException("离线模拟需要独立测试目录且未运行游戏。");
        var dir=Program.AppDir;
        using var log=new StreamWriter(Path.Combine(dir,"bridge-test.log"),false,Encoding.UTF8){AutoFlush=true};
        Directory.CreateDirectory(Path.Combine(dir,"ground-guide"));
        using var nav=new Navigation();
        log.WriteLine($"targets={nav.Count} fields={nav.FieldCount} traversal flags={nav.WatchIds().Length} style={nav.Style}");
        var watch=Install.Signals(nav.WatchIds(),nav.Locations);
        File.WriteAllBytes(Path.Combine(Program.Home,"work","nav-watch.json"),JsonSerializer.SerializeToUtf8Bytes(nav.WatchIds()));
        log.WriteLine($"watch={watch.Length} geo={watch.Count(a=>a.StartsWith("geo|"))}");
        using var all=JsonDocument.Parse(File.ReadAllBytes(Path.Combine(dir,"data","guides","world-marker-targets.json")));
        var nodes=all.RootElement.GetProperty("targets").EnumerateArray().ToLookup(e=>e.GetProperty("stepId").GetString()!);
        BinaryReader Connect(){
            var client=new NamedPipeClientStream(".",Navigation.WireName,PipeDirection.In,PipeOptions.Asynchronous|PipeOptions.CurrentUserOnly);
            client.Connect(5000);
            if(!GetNamedPipeServerProcessId(client.SafePipeHandle,out uint pid)||pid!=Environment.ProcessId)
                throw new InvalidOperationException("找不到当前测试进程的管道");
            return new BinaryReader(client);
        }
        var read=Connect();
        var mockFile=Path.Combine(dir,"ground-guide","native-status.json");
        var cases=new List<(string start,string goal)>{
            ("grove.grace","grove.pot"),
            ("native.grace.76100","native.grace.76111"),
            ("native.grace.76100","atlas.entry.e8"),
            ("liurnia.roads-end.73003","liurnia.roads-end.30030540"),
            ("native.grace.71005","native.pickup.10007230"),
            ("native.grace.71005","native.pickup.65610"),
            ("liurnia.stillwater.73104","liurnia.stillwater.31047060"),
            ("native.grace.76244","native.grace.76221"),
            ("native.grace.76217","native.grace.76245"),
            ("native.grace.76111","native.grace.76100"),
            ("story.godrick.fia","story.godrick.enia-audience"),
            ("liurnia.academy.71403","liurnia.academy.14000850"),
            ("river.bank","river.map"),
            ("river.bank","river.crab-eggs"),
            ("dlc1.entry.gravesite-grace","native.pickup.2046407000"),
            ("native.grace.76352","atlas.spring.b588b59d478b93e3"),
            ("native.grace.76111","atlas.g.m60_42_37_00.10099680.9028"),
            ("native.grace.76245","atlas.g.m60_39_44_00.10099690.9000"),
            ("native.grace.76803","atlas.g.m61_45_42_00.10463650.9012"),
            ("native.grace.76100","atlas.merchant.pending.shop.goods9500.row100506")
        };
        using var gates=JsonDocument.Parse(File.ReadAllBytes(Path.Combine(Program.Home,"data","entrances.json")));
        var entries=Install.Destinations(gates.RootElement).ToDictionary(g=>g.Str("id"));
        // Feed simulated landings to the same bridge as the HUD. Each stage
        // must terminate on the correct floor, without a line across the warp.
        var after=new List<(string start,string goal)>{
            ("outskirts.auriza-side.73013","atlas.entry.chest-0"),
            ("after.chest-0","atlas.entry.chest-2"),
            ("after.chest-2","outskirts.auriza-side.67860"),
            ("after.chest-0","atlas.entry.chest-4"),
            ("after.chest-4","atlas.entry.edge-lower"),
            ("after.edge-lower","atlas.entry.chest-6"),
            ("after.chest-6","atlas.entry.stair-up-82"),
            ("after.stair-up-82","outskirts.auriza-side.30130540"),
            ("after.edge-lower","atlas.entry.chest-8"),
            ("after.chest-8","atlas.entry.stair-up-80"),
            ("after.stair-up-80","atlas.entry.chest-20"),
            ("after.chest-20","outskirts.auriza-side.66480"),
            ("boss.31210800","atlas.entry.exit-58"),
            ("after.exit-58","native.pickup.31217350"),
            ("regional.impaler.grace","atlas.entry.impaler-floor"),
            ("after.impaler-floor","native.pickup.30017020"),
            ("native.grace.76105","atlas.entry.crater"),
            ("native.grace.76227","atlas.entry.belfry-night"),
            ("travel.belfries.night-sky","atlas.entry.ledge-night"),
            ("after.ledge-night","native.pickup.12027000"),
            ("siofra.depths-grace","atlas.entry.siofra-daggers"),
            ("claimed.daggers","atlas.entry.siofra-daggers"),
            ("siofra.daggers","siofra.oracle-scarab"),
            ("nokron.pickup.12077470","atlas.entry.fog-12020850"),
            ("native.grace.72014","atlas.entry.spire-stop"),
            ("after.ledge-spire","atlas.entry.e97"),
            ("after.e97","native.pickup.20007820"),
            ("native.pickup.20007820","mechanism.m20_00_00_00.velvet-room-door.20000548"),
            ("mechanism.m20_00_00_00.velvet-room-door.20000548","native.pickup.20007330"),
            ("native.grace.74100","native.pickup.66900"),
            ("native.grace.71306","atlas.entry.ledge-dragon"),
            ("after.ledge-dragon","native.pickup.13007890"),
            ("native.grace.72109","atlas.entry.exit-84"),
            ("native.grace.74002","atlas.entry.exit-91"),
            ("river.below-well","atlas.entry.field-deep-well"),
            ("native.grace.76205","atlas.entry.field-south"),
            ("liurnia.academy-gate.76206","atlas.entry.field-bellum"),
            ("native.grace.76104","atlas.entry.field-sanctum"),
            ("after-deeproot.76209","atlas.entry.field-dectus"),
            ("native.grace.76502","atlas.entry.field-rold"),
            ("festival.bridge","atlas.entry.field-redmane"),
            ("festival.chamber","atlas.entry.field-radahn")
        };
        cases.AddRange(after);
        // Check the actual renderer path against the ground position, not
        // only a valid goal ID. Aerial enemies can be 40 m above the player.
        using var guide=JsonDocument.Parse(File.ReadAllBytes(Install.Book));
        using var items=JsonDocument.Parse(File.ReadAllBytes(Path.Combine(Program.Home,"data","collection.json")));
        var gathered=items.RootElement.Part("fields").EnumerateArray().ToDictionary(f=>"atlas."+f[0].GetString()!.Replace(':','.'),f=>f);
        var positions=guide.RootElement.Part("nodes").EnumerateArray().Where(n=>n.Part("stand").ValueKind==JsonValueKind.Object)
            .ToDictionary(n=>n.Str("id"),n=>n.Part("stand"));
        var checks=new (string start,string goal)[]{
            ("liurnia.stillwater.73104","liurnia.stillwater.31047990"),
            ("native.grace.76236","native.pickup.540202"),
            ("native.grace.76211","liurnia.testu.tortoise-e"),
            ("ranni.moonlight","puzzle.chelona-beast-sky"),
            ("native.grace.76918","mechanism.m61_50_44.cliff-pot-2050440520"),
            ("native.grace.76900","native.pickup.540904"),
            ("native.grace.76351","native.grace.76352"),
            ("native.grace.76860","native.grace.76861"),
            ("native.grace.76936","npc.ymir.p15-bell-dheo"),
            ("native.grace.76913","atlas.entry.spring-bear-1"),
            ("native.grace.76905","atlas.entry.spring-cannon-1"),
            ("native.grace.76851","atlas.entry.spring-summit-1"),
            ("native.grace.76906","native.pickup.540900")
        };
        if(Environment.GetEnvironmentVariable("GRACE_ATLAS_BRIDGE_PART")=="stations")cases.Clear();
        cases.AddRange(checks);
        var fieldChecks=new (string start,string goal)[]{
            ("outskirts.auriza-side.73013","atlas.g.m30_13_00_00.10099775.9000"),
            ("outskirts.auriza-side.73013","atlas.g.m30_13_00_00.10099775.9001"),
            ("liurnia.academy.71401","atlas.g.m14_00_00_00.10099651.9017"),
            ("native.grace.74002","native.pickup.40027900"),
            ("native.grace.72117","atlas.entry.loft-beam"),
            ("native.grace.71123","atlas.entry.e67"),
            ("native.grace.76117","atlas.entry.rim-leaf-1"),
            ("liurnia.frenzied-burst-early.76239","atlas.entry.rim-flower-1"),
            ("d.bestial.grace","atlas.entry.rim-sanctum-1"),
            ("native.grace.76944","atlas.entry.rim-lion-1"),
            ("native.grace.76351","atlas.entry.gelmir-slope")
        };
        var group=Environment.GetEnvironmentVariable("GRACE_ATLAS_BRIDGE_PART");
        if(group=="fields")cases.Clear();
        if(group=="fields"||string.IsNullOrEmpty(group))cases.AddRange(fieldChecks);
        var stops=entries.Values.Where(s=>s.Str("id").StartsWith("near-",StringComparison.Ordinal))
            .Select(s=>(start:s.Str("start"),goal:"atlas.entry."+s.Str("id"))).ToArray();
        if(group=="stops"||group=="retry"){
            cases.Clear();
            var focus=(Environment.GetEnvironmentVariable("GRACE_ATLAS_STOP_IDS")??"").Split(',');
            cases.AddRange(stops.Where(t=>group!="retry"||focus.Contains(t.goal["atlas.entry.near-".Length..])));
            if(cases.Count==0)throw new InvalidOperationException("未找到停步位置。");
        }else if(string.IsNullOrEmpty(group))cases.AddRange(stops);
        var wheel=new[]{9000,9001,9003,9005,9006,9007,9009,9010}
            .Select(k=>(start:"liurnia.academy.71403",goal:"atlas.g.m14_00_00_00.10099812."+k))
            .Concat(stops.Where(t=>t.goal is "atlas.entry.near-15953" or "atlas.entry.near-15955" or "atlas.entry.near-15959"))
            .ToArray();
        if(group=="wheel"){
            if(wheel.Length!=11)throw new InvalidDataException("Missing waterwheel landings");
            cases.Clear();cases.AddRange(wheel);
        }else if(string.IsNullOrEmpty(group))cases.AddRange(wheel.Where(t=>!stops.Contains(t)));
        bool transfers=group=="islands";
        if(transfers)cases.RemoveAll(p=>p.goal is not ("atlas.entry.siofra-daggers" or "atlas.entry.belfry-night" or "atlas.entry.ledge-night" or "native.pickup.12027000" or "siofra.oracle-scarab"));
        if(transfers&&cases.Count!=6)throw new Exception("island tests");
        int ok=0;
        foreach(var pair in cases)
        {
            var uid=pair.goal;
            JsonElement src;
            if(pair.start.StartsWith("after.",StringComparison.Ordinal)){
                var e=entries[pair.start[6..]];
                var outward=e.IsTrue("exit");
                src=JsonSerializer.SerializeToElement(new{
                    position=e.Part(outward?"outside":"arrival"),map=e.Str(outward||e.IsTrue("annex")?"dest":"map"),
                    flag=outward?"31210800":pair.start switch{
                        "after.impaler-floor"=>"73001","after.ledge-spire" or "after.e97"=>"72014",
                        "after.ledge-dragon"=>"71306","after.ledge-night"=>"76227",_=>"73013"
                    }
                });
            }else src=nodes[pair.start=="claimed.daggers"?"siofra.depths-grace":pair.start].First();
            bool revisit=uid=="native.grace.76100"||uid.StartsWith("atlas.");
            if(!nav.Supports(uid))throw new InvalidDataException("Unknown destination "+uid);
            var wireId=revisit?"visit.return:"+uid:uid;
            var pos=src.GetProperty("position").Deserialize<float[]>()!;
            var map=src.GetProperty("map").GetString()!;
            var currentStyle=nav.Style;
            if(nav.Enter(map)){
                read.Dispose();read=Connect();
                if(nav.Style!=currentStyle)throw new Exception("style lost");
                nav.Hide(false);
                log.WriteLine("RECONNECT "+map);
            }
            var flags=watch.Where(x=>!x.StartsWith("geo|")).ToDictionary(x=>x,x=>false);
            flags[src.GetProperty("flag").GetString()!]=true;
            foreach(var target in nodes[uid])flags[target.GetProperty("flag").GetString()!]=revisit;
            if(uid=="atlas.entry.siofra-daggers"){
                flags["12077120"]=pair.start=="claimed.daggers";
                log.WriteLine("DAGGERS previously picked="+flags["12077120"]);
            }
            if(uid is "atlas.entry.ledge-night" or "native.pickup.12027000")flags["1033470610"]=true;
            if(after.Contains(pair)){
                if(map=="m30_13_00_00")flags["30130570"]=uid!="atlas.entry.chest-0"&&uid!="atlas.entry.chest-2";
                else if(uid=="atlas.entry.exit-58"||pair.start=="after.exit-58")flags["31210600"]=flags["31210800"]=true;
                else if(uid=="atlas.entry.crater"||map=="m12_07_00_00"&&pos[1]>-720)flags["1252380800"]=true;
                else if(map=="m20_00_00_00")flags["72014"]=true;
                else if(uid=="atlas.entry.field-dectus")flags["1046367500"]=flags["1051397900"]=true;
                else if(uid=="atlas.entry.field-south"||uid=="atlas.entry.field-bellum")flags["1034457100"]=true;
                else if(uid=="atlas.entry.field-rold")flags["400001"]=true;
                else if(uid=="atlas.entry.field-radahn")flags["9411"]=flags["60821"]=true;
            }
            // These graces are inside arenas that can be used only after
            // their bosses. Set the corresponding flags on synthetic samples.
            if(uid=="atlas.entry.near-15946"&&pair.start=="liurnia.academy.71401")flags["14000850"]=true;
            if(uid=="atlas.entry.near-11170"&&pair.start=="caria.moongazing")flags["1035500800"]=true;
            if(fieldChecks.Contains(pair)){
                if(map=="m30_13_00_00"){
                    flags["30130540"]=true;
                    flags["30130800"]=uid.EndsWith(".9001",StringComparison.Ordinal);
                }
                if(map=="m14_00_00_00")flags["14000850"]=true;
                if(map=="m40_02_00_00")flags["40020460"]=true;
            }
            if(uid=="story.godrick.enia-audience")
                foreach(var id in new[]{"11108548","10000800","10000850","71190","11109006","101"})flags[id]=true;
            var sample=JsonSerializer.SerializeToElement(new{type="sample",map,position=new{x=pos[0],y=pos[1],z=pos[2]},
                flags,geometry=new{},ui=new{known=true,menuOpen=false},presentation=new{known=true,hudHidden=false,bossBarVisible=false},
                saveSlot=0,session=new{known=true,online=false,remote=false},combat=new{known=true,active=false},hp=900,level=1});
            string status="";bool ready=false;
            var started=DateTime.UtcNow;
            var timeout=Stopwatch.StartNew();
            while(timeout.Elapsed.TotalSeconds<100){
                var data=JsonSerializer.Serialize(new{map,atMs=DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),state="ready",
                    block=pos,routeState="local_route_pending",hp=900,loadedMaps=new[]{map}});
                File.WriteAllText(mockFile+".tmp",data);
                File.Move(mockFile+".tmp",mockFile,true);
                nav.Update(uid,sample,revisit?0:-1);
                if(nav.Error.Length>0)throw new Exception(nav.Error);
                var len=read.ReadInt32();
                if(len<20||len>262144)throw new InvalidDataException("wire length");
                using var doc=JsonDocument.Parse(read.ReadBytes(len));
                var msg=doc.RootElement;
                if(msg.GetProperty("schema").GetInt32()!=45)throw new InvalidDataException("wire schema");
                if(nav.Status!=status){status=nav.Status;log.WriteLine(uid+" :: "+status+" "+nav.Hint);}
                if(msg.GetProperty("enabled").GetBoolean()&&msg.TryGetProperty("offlineRoute",out var route)
                    &&route.ValueKind==JsonValueKind.Object&&route.GetProperty("goalId").GetString()==wireId
                    &&route.GetProperty("points").GetArrayLength()>=2){
                    var pts=route.GetProperty("points");
                    if(!pts.EnumerateArray().All(row=>row.GetArrayLength()==3&&row.EnumerateArray().All(c=>float.IsFinite(c.GetSingle()))))
                        throw new InvalidDataException("XYZ");
                    var liveTarget=msg.GetProperty("targets")[0];
                    if(liveTarget.GetProperty("id").GetString()!=wireId||liveTarget.GetProperty("map").GetString()!=route.GetProperty("map").GetString())
                        throw new InvalidDataException("renderer frame");
                    if(uid is "atlas.entry.near-10597" or "atlas.entry.near-11711" or "atlas.entry.near-11712"){
                        var hints=TrailPrompts.From(route)??throw new InvalidDataException("Missing approach instructions");
                        var kinds=hints.MapActions.Select(a=>a[2].ToString()).ToHashSet();
                        if(uid=="atlas.entry.near-10597"){
                            if(!kinds.Contains("ladder")||kinds.Contains("rising_floor")||pts[pts.GetArrayLength()-1][2].GetSingle()<84)
                                throw new InvalidDataException("Must stop before the rising floor");
                            log.WriteLine("MECHANISM hall before floor");
                        }else{
                            if(!kinds.Contains("spring"))throw new InvalidDataException("Missing Gelmir ascent");
                            log.WriteLine("MECHANISM Gelmir spring");
                        }
                    }
                    if(wheel.Contains(pair)){
                        var hints=TrailPrompts.From(route)??throw new InvalidDataException("Missing wheel instructions");
                        var wheels=hints.MapActions.Count(v=>v[2]?.ToString()=="wheel");
                        var finalY=pts[pts.GetArrayLength()-1][1].GetSingle();
                        if(map!="m14_00_00_00"||finalY>=-42||finalY<=-47||wheels<2||!route.Str("operation",350).Contains("水车")){
                            log.WriteLine($"MISS {uid} wheel steps={wheels} y={finalY:F2}");
                            break;
                        }
                        log.WriteLine($"WHEEL {uid} steps={wheels} y={finalY:F2}");
                    }
                    if(checks.Contains(pair)||fieldChecks.Contains(pair)||stops.Contains(pair)||wheel.Contains(pair)){
                        bool entry=uid.StartsWith("atlas.entry.",StringComparison.Ordinal);
                        bool ground=positions.TryGetValue(uid,out var stand);
                        var field=gathered.TryGetValue(uid,out var marker);
                        var end=ground?stand:entry?entries[uid["atlas.entry.".Length..]]:field?
                            JsonSerializer.SerializeToElement(new{map=marker[1],position=marker[2]}):nodes[uid].First();
                        var coords=end.Part(ground||entry?"xyz":"position");
                        var (endMap,aim)=StudyRoutes.Global(end.Str(ground?"block":"map"),coords.Deserialize<float[]>()!);
                        var p=pts[pts.GetArrayLength()-1].Deserialize<float[]>()!;
                        double gap=Math.Sqrt(aim.Zip(p,(a,b)=>(a-b)*(a-b)).Sum());
                        double dy=Math.Abs(aim[1]-p[1]);
                        log.WriteLine($"END {uid} {route.Str("map")} gap={gap:F2} dy={dy:F2}");
                        if(!StudyRoutes.SameFrame(route.Str("map"),endMap)||gap>4||dy>2||
                           (stops.Contains(pair)&&(gap>1.2||dy>.6))){
                            log.WriteLine($"MISS {uid} expected {endMap}");
                            break;
                        }
                    }
                    if(after.Contains(pair)){
                        var end=uid.StartsWith("atlas.entry.",StringComparison.Ordinal)?
                            entries[uid["atlas.entry.".Length..]]:nodes[uid].First();
                        var coords=end.Part(uid.StartsWith("atlas.entry.",StringComparison.Ordinal)?"xyz":"position");
                        var (endMap,aim)=StudyRoutes.Global(end.Str("map"),coords.Deserialize<float[]>()!);
                        var p=pts[pts.GetArrayLength()-1].Deserialize<float[]>()!;
                        double gap=Math.Sqrt(aim.Zip(p,(a,b)=>(a-b)*(a-b)).Sum());
                        if(!StudyRoutes.SameFrame(route.Str("map"),endMap)||gap>4||Math.Abs(aim[1]-p[1])>2){
                            log.WriteLine("MISS "+uid+" expected "+endMap+" got "+route.Str("map")+" gap "+gap);
                            break;
                        }
                    }
                    File.WriteAllText(Path.Combine(dir,"test-"+uid+".json"),msg.GetRawText());
                    log.WriteLine("PASS "+uid+" "+pts.GetArrayLength()+" points "+msg.GetProperty("routeStyle"));
                    ready=true;ok++;break;
                }
                if(timeout.Elapsed.TotalSeconds>30&&nav.Status.Contains("无法"))break;
                if(timeout.Elapsed.TotalSeconds>15){
                    try{
                        var statusPath=Path.Combine(dir,"offline-navigation-status.json");
                        if(File.GetLastWriteTimeUtc(statusPath)<started)continue;
                        using var statusFile=JsonDocument.Parse(File.ReadAllBytes(statusPath));
                        var note=statusFile.RootElement.Part("result").Str("error");
                        if(note.Contains("Unable to allocate")){log.WriteLine("Budget limit "+note);break;}
                    }catch(Exception ex)when(ex is IOException or JsonException){}
                }
            }
            if(!ready)log.WriteLine("FAIL "+uid+" :: "+nav.Status+" "+nav.Hint+" "+nav.Error);
        }
        nav.Clear();
        string styleBefore=nav.Style;
        read.Dispose();
        nav.Reserve(1,false);
        if(!nav.Suspended||nav.Connected||nav.Route!=null||nav.Style!=styleBefore)throw new Exception("pause");
        nav.Reserve(2000,true);nav.Reserve(31999,true);
        if(!nav.Suspended)throw new Exception("short recovery");
        nav.Reserve(32000,false);nav.Reserve(33000,true);nav.Reserve(64000,true);
        if(nav.Suspended||nav.Style!=styleBefore||nav.WatchIds().Length<100)throw new Exception("resume");
        log.WriteLine("PASS planner release and delayed recovery");
        log.WriteLine($"Pass {ok}/{cases.Count}");
        return ok==cases.Count?0:1;
    }
}
