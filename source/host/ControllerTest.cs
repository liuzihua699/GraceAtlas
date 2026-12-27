using System;
using System.IO;
using System.Linq;
using System.Drawing;
using System.Drawing.Imaging;
using System.Text.Json;
using System.Threading.Tasks;

namespace GraceAtlas;

internal static class ControllerTest
{
    public static int Run(){
        int passed=0;
        void Check(bool pass,string message){
            if(!pass)throw new Exception("Pad regression: "+message);
            passed++;
        }
        Check(Path.GetFullPath(Path.GetTempPath()).TrimEnd(Path.DirectorySeparatorChar)==MemoryReserve.Temporary,"local worker temp");
        var launcher=new System.Diagnostics.ProcessStartInfo();
        MemoryReserve.ParentEnvironment(launcher);
        Check(launcher.Environment.Count>0,"preserve launcher environment");
        var before=launcher.Environment.TryGetValue("TMPDIR",out var temp)?temp:null;
        launcher.Environment["TMPDIR"]="sentinel";
        MemoryReserve.ParentEnvironment(launcher);
        Check((launcher.Environment.TryGetValue("TMPDIR",out var after)?after:null)==before,"restore launching environment");
        Check(Environment.GetEnvironmentVariable("TMPDIR")==MemoryReserve.Temporary,"restore is child-only");
        var requestReturn=JsonSerializer.SerializeToElement(new{depart=true,slot=5,cycle=1,target="spot"});
        Check(MainWindow.RouteAccepted(requestReturn,true,5,1,"spot"),"return to same profile");
        Check(!MainWindow.RouteAccepted(requestReturn,true,4,1,"spot"),"hold on slot change");
        Check(!MainWindow.RouteAccepted(requestReturn,true,5,2,"spot"),"hold on cycle change");
        Check(!MainWindow.RouteAccepted(requestReturn,true,5,1,"old"),"hold on rejected target");
        Check(!MainWindow.RouteAccepted(requestReturn,false,5,1,"spot"),"hold on missing state");
        Check(!MainWindow.RouteAccepted(requestReturn,true,5,1,""),"hold on empty target");
        var ordinary=JsonSerializer.SerializeToElement(new{pad=true});
        Check(MainWindow.RouteAccepted(ordinary,false,-1,-1,""),"ordinary back remains available");
        var releaseRequest=new MainWindow.ReleaseWait();
        bool IsResult(long ms,bool down,MainWindow.ReleaseWait.Result value,int slot=5,string dest="spot")=>
            releaseRequest.Update(ms,down,slot>=0,slot,1,dest)==value;
        releaseRequest.Start(requestReturn,100);
        Check(IsResult(110,true,MainWindow.ReleaseWait.Result.Waiting)&&releaseRequest.Pending,"held confirmation");
        Check(IsResult(145,false,MainWindow.ReleaseWait.Result.Waiting)&&IsResult(234,false,MainWindow.ReleaseWait.Result.Waiting),"wait for quiet");
        Check(IsResult(235,true,MainWindow.ReleaseWait.Result.Waiting)&&IsResult(250,false,MainWindow.ReleaseWait.Result.Waiting),"held bounce");
        Check(IsResult(339,false,MainWindow.ReleaseWait.Result.Waiting)&&IsResult(340,false,MainWindow.ReleaseWait.Result.Return)&&!releaseRequest.Pending,"return after quiet");
        releaseRequest.Start(requestReturn,1000);
        Check(IsResult(1020,false,MainWindow.ReleaseWait.Result.Waiting)&&IsResult(1110,false,MainWindow.ReleaseWait.Result.Changed,3)&&!releaseRequest.Pending,"slot changed during release");
        releaseRequest.Start(requestReturn,2000);
        Check(IsResult(2100,true,MainWindow.ReleaseWait.Result.Changed,5,"other"),"target changed while held");
        releaseRequest.Start(requestReturn,3000);
        Check(IsResult(3100,false,MainWindow.ReleaseWait.Result.Changed,-1),"data unavailable while releasing");
        releaseRequest.Start(ordinary,4000);
        Check(IsResult(4010,false,MainWindow.ReleaseWait.Result.Waiting,-1)&&IsResult(4100,false,MainWindow.ReleaseWait.Result.Return,-1),"back when disconnected");
        releaseRequest.Start(requestReturn,8000);
        Check(IsResult(10401,true,MainWindow.ReleaseWait.Result.Held)&&!releaseRequest.Pending,"long press returns control to panel");
        releaseRequest.Start(ordinary,11000);releaseRequest.Reset();
        Check(!releaseRequest.Pending&&IsResult(11900,false,MainWindow.ReleaseWait.Result.Waiting),"cancel pending request on window change");
        var locations=Install.ReadFields();
        int limited=0,readable=0;
        var request=new System.Collections.Generic.HashSet<string>(Install.Signals(Array.Empty<string>(),locations.Values));
        foreach(var field in locations.Values){
            if(field.Limited==null)continue;
            limited++;
            if(request.Contains("geo|"+field.Limited))readable++;
        }
        Check(limited==1065,"limited collectibles are separate from respawning ones");
        Check(readable==113,"employ only catalogued extra live geometry");
        Check(request.Count<=8180,"probe request headroom");
        static JsonElement Pack(bool known,params (uint id,int qty)[] entries)=>System.Text.Json.JsonSerializer.SerializeToElement(
            new {known,inventory=entries.Select(e=>new {id=e.id,quantity=e.qty})});
        const uint stone=0x40000000+10163;
        var liveBag=LiveSession.MaterialsOnHand(Pack(true,(stone,3),(stone,1),(0x40000000+8174,1),(10163,9)));
        Check(liveBag?.Count==1&&liveBag["g:10163"]==4,"live bag counts, key items excluded");
        Check(LiveSession.MaterialsOnHand(Pack(false,(stone,3)))==null,"stale bag ignored");
        Check(LiveSession.MaterialsOnHand(Pack(true,(stone,9999),(stone,1)))==null,"impossible total");
        Check(LiveSession.MaterialsOnHand(Pack(true,(stone,-1)))==null,"bad count");
        Check(LiveSession.MaterialsOnHand(Pack(true))==null,"empty during handoff");
        Check(LiveSession.MaterialsOnHand(Pack(true,(0x40000000+300,1)))?.Count==0,"known empty materials");
        const long future=100*TimeSpan.TicksPerSecond;
        Check(LocalStore.ShouldFollow(true,null,-1,"a.sl2",10,future),"late first save");
        Check(LocalStore.ShouldFollow(true,"a.sl2",1,"b.sl2",10,future),"newer account");
        Check(!LocalStore.ShouldFollow(true,"a.sl2",10,"b.sl2",9,future),"ignore fallback during writes");
        Check(!LocalStore.ShouldFollow(true,"a.sl2",10,"b.sl2",future-10,future),"wait for stable save");
        Check(!LocalStore.ShouldFollow(false,null,-1,"a.sl2",100,future),"manual mode remains manual");
        Check(!LocalStore.ShouldFollow(false,"a.co2",11,"a.sl2",100,future),"pin manually chosen file");
        Check(!LocalStore.ShouldFollow(true,"a.sl2",11,"A.SL2",100,future),"same file keeps its timestamp");
        var queue=new SnapshotQueue();
        var delayRead=new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        int loads=0;bool explicitRead=false;
        async Task Load(bool user)
        {
            if(++loads==1)await delayRead.Task;
            explicitRead=user;
        }
        var ongoing=queue.Run(false,Load);
        queue.Run(true,Load).GetAwaiter().GetResult();
        queue.Run(false,Load).GetAwaiter().GetResult();
        queue.Run(true,Load).GetAwaiter().GetResult();
        Check(queue.Busy&&loads==1&&!explicitRead,"only one snapshot in progress");
        delayRead.SetResult();ongoing.GetAwaiter().GetResult();
        Check(!queue.Busy&&loads==2&&explicitRead,"newest explicit save after concurrent clicks");
        try{queue.Run(false,_=>throw new IOException("test")).GetAwaiter().GetResult();}
        catch(IOException){}
        Check(!queue.Busy,"release snapshot after failure");
        var watch=new SaveWatch();
        watch.Select("active.sl2",true);
        Check(watch.ShouldRead("active.sl2",100,future),"first load");
        var firstRead=watch.Sent(100,12);
        Check(watch.Pending(175)&&!watch.Pending(30013),"bounded receipt wait");
        Check(watch.Confirm(firstRead,true)&&watch.Active.Stamp==100,"valid only after checksums");
        Check(!watch.ShouldRead("active.sl2",100,future),"skip unmodified");
        watch.Select("broken.bak",false);
        var badRead=watch.Sent(127,201);
        Check(!watch.Confirm(firstRead,false)&&watch.Awaiting&&watch.Switching,"ignore stale receipt");
        Check(watch.Confirm(badRead,false)&&watch.Rejected("broken.bak",127),"bad backup rejected");
        Check(watch.Active==new SaveWatch.Choice("active.sl2",true,100),"restore monitor after bad backup");
        Check(!watch.Rejected("broken.bak",128),"repair is eligible");
        watch.Select("gone.bak",false);
        watch.Restore();
        Check(watch.Active.Auto&&watch.Active.Path=="active.sl2"&&!watch.Switching,"restore on file error");
        watch.Select("first.bak",false);
        var abandoned=watch.Sent(170,300);
        watch.Select("second.bak",false);
        var accepted=watch.Sent(173,301);
        Check(!watch.Confirm(abandoned,true)&&watch.Confirm(accepted,true),"latest explicit choice");
        Check(watch.Active==new SaveWatch.Choice("second.bak",false,173),"switch to good file");
        for(int i=0;i<4;i++)watch.Confirm(watch.Sent(187,310+i),false);
        Check(!watch.ShouldRead("second.bak",187,future)&&watch.Active.Stamp==173,"bounded invalid retries");
        Check(watch.ShouldRead("second.bak",188,future),"accept corrected file");
        watch.Refresh();
        Check(watch.ShouldRead("second.bak",187,future),"explicit reload after failures");
        var pending=watch.Sent(192,600);
        watch.Select(null,false);
        Check(!watch.Confirm(pending,true)&&!watch.Active.Auto&&watch.Active.Path==null,"return to manual mode");
        var manifest=System.Text.Json.JsonSerializer.SerializeToElement(new {schema=2,steps=5630,items=2707,extra=17645,videos=146,examples=18});
        Check(Install.Matches(manifest,manifest),"matching offline bundle");
        Check(!Install.Matches(manifest,System.Text.Json.JsonSerializer.SerializeToElement(new {steps=5630,items=2701,extra=17645,videos=146,examples=18})),"stale page rejected");
        Check(!Install.Matches(default,manifest),"manifest required");
        Check(Navigation.Frame("m60_44_37_00")==Navigation.Frame("m60_11_09_02"),"one surface frame");
        Check(Navigation.Frame("m61_44_37_00")!=Navigation.Frame("m60_44_37_00"),"shadow frame");
        Check(Navigation.Frame("m30_01_00_00")!=Navigation.Frame("m30_03_00_00"),"different caves");
        Check(Navigation.Frame("m10_00_00_00")!=Navigation.Frame("m10_01_00_00"),"castle and chapel");
        Check(Navigation.Frame("xx")=="","unknown map ignored");
        Check(!MemoryReserve.CommitFits(0,0,true),"no performance counters");
        Check(!MemoryReserve.CommitFits(896,1000,false),"global commit pressure");
        Check(!MemoryReserve.CommitFits(835,1000,true),"avoid resuming too early");
        Check(MemoryReserve.CommitFits(834,1000,true),"resume with system headroom");
        Check(MemoryReserve.CommitFits(866,1000,false),"avoid stopping on normal fluctuation");
        Check(Environment.GetEnvironmentVariable("ERNAV_OW_SHARD_CACHE")=="8","local shard setting");
        Check(MemoryReserve.Safe(8100,6200,0,true),"desktop preview has enough memory");
        Check(!MemoryReserve.Safe(8100,2047,0,true),"commit reserve at start");
        Check(!MemoryReserve.Safe(8100,2200,91,false),"commit reserve mid-route");
        Check(!MemoryReserve.Safe(800,4200,600,false),"physical memory mid-route");
        Check(!MemoryReserve.Safe(7000,8000,5390,false),"private preview budget");
        Check(MemoryReserve.Room(2048,4096,true),"drive space available");
        Check(!MemoryReserve.Room(1500,4096,true),"system drive startup reserve");
        Check(!MemoryReserve.Room(1000,4096,false),"system drive running reserve");
        Check(!MemoryReserve.Room(3000,900,false),"working drive running reserve");
        Check(MemoryReserve.Room(1600,1200,false),"avoid repeated stop/start near storage threshold");
        var drift=new PadSample("xbox",LX:8250);
        Check(drift.Above(5898)&&drift.Above(8192)&&!drift.Above(10813),"adjustable stick threshold");
        Check(new PadSample("ps",RT:120).Above(13763),"triggers independent of stick drift");
        foreach(var (pid,id,length,offset,modern) in new (int,byte,int,int,bool)[]{
            (0x05c4,1,64,1,false),(0x09cc,0x11,78,3,false),(0x09cc,1,10,1,false),
            (0xce6,1,64,1,true),(0xdf2,0x31,78,2,true),(0xce6,1,10,1,false)
        }){
            var data=new byte[length];data[0]=id;data.AsSpan(offset,4).Fill(128);
            int a=offset+(modern?7:4);
            data[a]=8;
            var pad=Controllers.ParseSony(pid,data);
            Check(pad.Present&&!pad.Active&&pad.Device=="ps","rest");
            foreach(var (mask,expect) in new(int,int)[]{(1,9),(3,10),(5,6),(7,5),(24,0x4000),(40,0x1000),(72,0x2000),(136,0x8000)}){
                data[a]=(byte)mask;
                Check(Controllers.ParseSony(pid,data).Buttons==expect,"face and dpad");
            }
            data[a]=8;data[a+1]=0xe3;data[a+2]=2;
            data[offset+(modern?4:7)]=86;data[offset+(modern?5:8)]=182;
            data[offset]=0;data[offset+1]=255;
            pad=Controllers.ParseSony(pid,data);
            Check(pad.Buttons==0x3f0&&pad.LT==86&&pad.RT==182&&pad.LX==-32768&&pad.LY>32000,"triggers and shoulders");
            var packet=JsonSerializer.SerializeToElement(pad.ToPage(456));
            Check(packet.Str("device")=="ps"&&packet.Num("buttons")==pad.Buttons&&packet.Num("t")==456,"page packet");
        }
        Check(!Controllers.ParseSony(0x1111,new byte[80]).Present,"non Sony");
        Check(!Controllers.ParseSony(0x09cc,new byte[9]).Present,"truncated");
        Check(!Controllers.ParseSony(0xce6,new byte[72]).Present,"unknown report ID");
        var gate=new PadShortcut();
        foreach(var (mode,bits) in new (string,int)[]{("view",32),("menu",16),("sticks",192),("chord",0x8020)}){
            gate.Reset();gate.Configure(mode,"auto",true);
            PadSample rest=new("xbox"),press=new("xbox",bits);
            Check(!gate.Update(press,1)&&!gate.Update(press,2000),"require neutral");
            Check(!gate.Update(rest,2100)&&!gate.Update(press,2300)&&!gate.Update(press,2350),"short press");
            Check(!gate.Update(rest,2360)&&!gate.Update(press,2550),"cancelled");
            Check(gate.Update(press,3031),"open");
            Check(!gate.Update(press,4800)&&!gate.Update(press,5390),"no repeat");
            Check(!gate.Update(rest,5600)&&!gate.Update(press,5800)&&gate.Update(press,6440),"rearmed");
        }
        gate.Configure("off","ps",false);
        Check(!gate.Update(new("xbox"),7000)&&!gate.Update(new("xbox",32),7400)&&!gate.Update(new("xbox",32),9000),"disabled");
        Check(!gate.ShowHud&&gate.Sony(new("xbox")),"glyph override");
        const string world="m60_00_00_00";
        var origin=new float[]{0,0,0};var b=new float[]{30,0,0};var c=new float[]{32,1,0};var d=new float[]{65,1,0};
        var trial=JsonSerializer.SerializeToElement(new{map=world,points=new[]{origin,b,c,d},
            actions=new[]{new{kind="jump",from=b,to=c}}});
        var ticket=new StudyRoutes.Ticket(5,"fixture","sample",world,d,"{}");
        JsonElement ReadTrip(bool segment){
            var response=JsonSerializer.SerializeToElement(new{state="ready",map=world,points=new[]{origin,b,c,d,c,b,origin,b,c,d},
                actions=new[]{new{kind="jump",from=b,to=c},new{kind="drop",from=d,to=b},new{kind="ladder",from=b,to=c}},partialRoute=segment});
            return JsonSerializer.SerializeToElement(StudyRoutes.Result(ticket,response));
        }
        Check(TrailPrompts.DescribeStep(world,"mount_jump",new(3,99,1),new(2,10,0))=="ledge_check","unknown mounted cliff");
        var sharedTicket=ticket with {EndMap="m12_02_00_00"};
        JsonElement Crossing(string startMap,string goalMap,bool partial,float y=1f){
            var part=JsonSerializer.SerializeToElement(new{state="ready",map=startMap,points=new[]{origin,b,new float[]{65,y,0}},partialRoute=partial});
            return JsonSerializer.SerializeToElement(StudyRoutes.Result(sharedTicket with {EndMap=goalMap},part));
        }
        Check(!Crossing("m12_07_00_00","m12_02_00_00",false).IsTrue("partial"),"Nokron continuous coordinates");
        Check(!Crossing("m34_10_00_00","m10_00_00_00",false).IsTrue("partial"),"tower bridge coordinates");
        Check(Crossing("m12_07_00_00","m12_02_00_00",true).IsTrue("partial"),"explicit partial overrides stream");
        Check(Crossing("m12_07_00_00","m12_02_00_00",false,4.7f).IsTrue("partial"),"height mismatch at the transition");
        Check(Crossing("m11_00_00_00","m11_05_00_00",false).IsTrue("partial"),"do not cross time variants");
        Check(Crossing("m20_01_00_00","m20_00_00_00",false).IsTrue("partial"),"spire has its own transform");
        var sampleRoute=ReadTrip(false);var legs=sampleRoute.Part("actions");
        Check(!sampleRoute.IsTrue("partial")&&legs.GetArrayLength()==3,"3D preview actions");
        Check(legs[0][0].GetInt32()==1&&legs[1][1].GetInt32()==5&&legs[2][1].GetInt32()==8,"repeated corners in travel order");
        var segment=ReadTrip(true);
        Check(segment.IsTrue("partial")&&segment.Str("hint").Contains("末端"),"respect partial replies even at nearby destination");
        const string castleWorld="m10_00_00_00";
        var slab=new System.Numerics.Vector3(-310.01f,51.29f,174.6f);
        var bottom=new System.Numerics.Vector3(-310.48f,-27.02f,171.44f);
        var collapsed=TrailPrompts.From(JsonSerializer.SerializeToElement(new{map=castleWorld,
            points=new[]{new[]{slab.X,slab.Y,slab.Z},new[]{bottom.X,bottom.Y,bottom.Z}},
            actions=new[]{new object[]{0,1,"drop_move"}}}))!;
        var alarm=collapsed.Check(castleWorld,slab);
        Check(alarm.Message.Contains("塌落")&&alarm.Button==null,"scripted collapse, no jump key");
        Check(TrailPrompts.DescribeStep(world,"drop_move",slab,bottom)=="ledge_check","no reuse in another dungeon");
        Check(TrailPrompts.DescribeStep(castleWorld,"drop_move",slab+new System.Numerics.Vector3(1,0,0),bottom)=="ledge_check","not the same ledge");
        Check(TrailPrompts.DescribeStep(castleWorld,"jump",slab,bottom)=="ledge_check","no jump hint across abnormal height");
        using(var source=typeof(TrailPrompts).Assembly.GetManifestResourceStream("GraceAtlas.verified-actions.json"))
        using(var pairs=JsonDocument.Parse(source!)){
            static System.Numerics.Vector3 ToVec(JsonElement v)=>new(v[0].GetSingle(),v[1].GetSingle(),v[2].GetSingle());
            Check(pairs.RootElement.GetArrayLength()>=95,"checked actions loaded");
            foreach(var entry in pairs.RootElement.EnumerateArray()){
                string stage=entry[0].GetString()!,tag=entry[3].GetString()!,src=entry[4].GetString()!;
                string raw=src=="ride"?"lift_b":src=="roof"?"walk_gap":"drop_move";
                var start=ToVec(entry[1]);var end=ToVec(entry[2]);
                var labelled=TrailPrompts.From(JsonSerializer.SerializeToElement(new{map=stage,
                    points=new[]{entry[1],entry[2]},actions=new[]{new object[]{0,1,raw}}}))!;
                var hint=labelled.Check(stage,start);
                Check(!string.IsNullOrEmpty(hint.Message)&&hint.Button==null&&(string)labelled.MapActions[0][2]==tag,"matched "+tag);
                Check(TrailPrompts.DescribeStep("m00_00_00_00",raw,start,end)!=tag,"map required for "+tag);
                Check(TrailPrompts.DescribeStep(stage,tag,start,end+new System.Numerics.Vector3(10,0,0))=="ledge_check","landing required for "+tag);
                if(src=="roof")Check(TrailPrompts.DescribeStep(stage,"drop_move",start,end)!=tag&&TrailPrompts.DescribeStep(stage,"walk_gap",end,start)!=tag,"lift roof direction and action");
                if(src=="wind")Check(TrailPrompts.DescribeStep(stage,"mount_jump",start,end)=="spring_landing","registered spring descent");
                if(src=="run")Check(TrailPrompts.DescribeStep(stage,"jump",start,end)=="sill","sprint over the roof gap");
                if(src=="cage")Check(TrailPrompts.DescribeStep(stage,"lift_b",start,end)==tag,"corrected lift for "+tag);
            }
        }
        var rt=TrailPrompts.From(trial)!;
        Check(rt!=null,"parsed v45 path");
        Check(rt!.Check(world,new(0,0,0))==default,"hide distant action");
        Check(rt.Check(world,new(10,7,0))==default,"ignore different floor");
        Check(rt.Check("m10_00_00_00",new(15,0,0))==default,"do not leak across worlds");
        var action=rt.Check(world,new(21,0,0));
        Check(action.Message.Contains("9 米")&&action.Label(true,false).EndsWith("[A]"),"XInput jump prompt");
        Check(action.Label(true,true).EndsWith("[×]")&&!action.Label(false,true).Contains("["),"PS and custom glyphs");
        Check(rt.Check(world,new(45,1,0))==default,"hide completed action");
        var here=JsonSerializer.SerializeToElement(new{map="m60_01_01_00",position=new{x=-235,y=0,z=-256}});
        Check(rt.Read(here).Button=="jump","world position");
        var corner=new float[]{0,0,30};
        TrailPrompts BendTest(params float[][] points)=>TrailPrompts.From(JsonSerializer.SerializeToElement(new{map=world,points}))!;
        var right=BendTest(origin,corner,new[]{24f,0,30});
        Check(right.Check(world,new(0,0,4))==default,"avoid premature turn notices");
        Check(right.Check(world,new(0,0,4),true).Message.Contains("26 米后右转"),"mounted look-ahead");
        Check(right.Check(world,new(0,0,22)).Message.Contains("8 米后右转"),"walking turn");
        Check(right.Check(world,new(0,5,22))==default,"hide bend across floors");
        Check(right.Check(world,new(4,0,30))==default,"turn finished");
        var left=BendTest(origin,corner,new[]{-20f,0,30});
        Check(left.Check(world,new(0,0,29)).Message.Contains("左转"),"close left turn");
        var bendBack=BendTest(origin,corner,new[]{-4f,0,10});
        Check(bendBack.Check(world,new(0,0,22)).Message.Contains("折返"),"hairpin");
        var cross=BendTest(origin,corner,new[]{20f,0,30},new[]{20f,0,20},new[]{-25f,0,20});
        Check(cross.Check(world,new(0,0,20))==default,"crossing hides ambiguous turn");
        Check(BendTest(origin,corner,new[]{2f,0,60}).Check(world,new(0,0,20))==default,"slight bend");
        Check(BendTest(origin,corner,new[]{8f,24,30}).Check(world,new(0,0,20))==default,"non-walking turn");
        var records=JsonDocument.Parse(File.ReadAllBytes(Path.Combine(Program.Home,"data","samples.json"))).RootElement.Part("rows");
        int actions=0;
        foreach(var route in records.EnumerateArray()){
            var trail=TrailPrompts.From(route);
            foreach(var step in route.Part("actions").EnumerateArray()){
                var kind=step[2].GetString();
                if(kind=="walk_gap")continue;
                var spot=route.Part("points")[step[0].GetInt32()].Deserialize<float[]>()!;
                var cue=trail!.Check(route.Str("map"),new(spot));
                Check(!string.IsNullOrEmpty(cue.Message),"walk-through action "+kind+" "+route.Str("to"));
                if(kind=="ladder")Check(cue.Label(true,true).EndsWith("[△]"),"ladder hint");
                actions++;
            }
        }
        Check(actions>45,"sample actions");
        {
            var basic=HudLine.Compose("壶村赐福","导航 [ERNav]：路线已生成 · 距目的地 385 米","","","",true,"按住 View");
            var cue=HudLine.Compose("史东薇尔城｜钩爪护符","距目的地 385 米",action.Label(true,true),"","",true,"按住触摸板");
            var fall=HudLine.Compose("野兽神殿 · 神殿石","距离 27 米","眼前 · 下梯子","有落差","",true,"F6");
            var intro=HudLine.Compose("艾雷教堂赐福","主线 · 直线 280 米","","","",false,"按住 View");
            Check(basic.Name=="壶村赐福"&&basic.Suffix=="385 米"&&basic.Note=="","One-line HUD");
            Check(cue.Name=="钩爪护符"&&cue.Note.Contains('×')&&cue.Note.Length<22,"PS cue");
            Check(fall.Caution&&fall.Note.Contains("落脚点"),"Keep hazard");
            Check(!intro.Caution&&intro.Suffix=="按住 View"&&intro.Note=="","Short welcome");
            Check(HudLine.Range("距目的地 1.3 千米")=="1.3 千米"&&HudLine.Range("等待定位")=="","Range labels");
            Check(HudLine.ShortName("先到入口 · 结晶洞窟")=="先到结晶洞窟","Keep entrance");
            Check(HudLine.Compose("目标","已在升降地板附近 · 不折返穿越机关","","","",false,"").Caution,"Emergency suggestion");
            var arrive=HudLine.Compose("关卡前方","距目的地 2 米","","","",true,"按住 View","在赐福坐下，与梅琳娜交谈");
        Check(arrive.Suffix==""&&arrive.Note.StartsWith("在赐福"),"Station action replaces trivial distance");
        Check(HudLine.Compose("目标","距目的地 1 米","眼前 · 跳跃","","",true,"","靠近赐福").Note=="跳跃","Traversal before interactions");
        Check(HudLine.Compose("目标","距目的地 1 米","","落差","",true,"","靠近赐福").Caution,"Hazard before interaction");
        Check(HudLine.Compose("目标","距目的地 1 米","","","",true,"","在附近停步，查看上方约 4 米").Caution,"Stop at reachable shelf");
        foreach(var (key,row) in new[]{("hud-arrival",arrive),("hud",basic),("hud-action",cue),("hud-risk",fall),("hud-welcome",intro)}){
                using var frame=GuideHud.Render(row,2);
                Check(frame.Width<=860&&frame.Height==(row.Note.Length>0?174:116)&&frame.GetPixel(0,0).A==0,"HUD transparent edge "+key);
                frame.Save(Path.Combine(Program.Home,"work",key+".png"),ImageFormat.Png);
            }
            foreach(float size in new[]{.79f,1f,1.25f,1.5f,2.6f,3.3f}){
                using var img=GuideHud.Render(new("法姆·亚兹拉的漫长道路与最后一段入口引导","2.5 千米","18 米后  头顶有刺，尽快离开地板"),size);
                Check(img.Width<=Math.Ceiling(430*size)&&img.Height<=Math.Ceiling(87*size),"bounded high DPI");
            }
        }
        File.WriteAllText(Path.Combine(Program.Home,"work","pad-check.log"),"PASS "+passed+" simulated input, hold, release, mapping and offscreen HUD checks.");
        return 0;
    }
}
