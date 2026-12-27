using System;
using System.IO;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
namespace GraceAtlas;

// Local desktop guide only. Communicates with the offline route planner over
// anonymous stdin/stdout. It never creates a renderer pipe or looks for a game.
internal sealed partial class StudyRoutes:IDisposable
{
    static string ProgramFile=>Path.Combine(Program.AppDir,"python313","python.exe");
    static string RouteFile=>Path.Combine(Program.AppDir,"navigation","route_server.py");
    static JsonElement Table(string name,string key){
        using var doc=JsonDocument.Parse(File.ReadAllBytes(Path.Combine(Program.AppDir,"data","guides",name+".json")));
        return doc.RootElement.GetProperty(key).Clone();
    }
    readonly ILookup<string,JsonElement> targets;
    readonly Dictionary<string,Install.Field> fields;
    readonly Dictionary<string,JsonElement> policies;
    readonly Dictionary<string,JsonElement> stands=new(StringComparer.Ordinal);
    readonly JsonElement ladders,doors,lifts,corridors,moving;
    readonly HashSet<string> watched;
    readonly HashSet<string> graceIds;
    Process? worker;
    CancellationTokenSource? running;
    bool disposed;
    public StudyRoutes()
    {
        if(Install.Hash(ProgramFile)!="D932E5E2F324D57F392E8FD063DCF6D0185BE8A664C57C6D24E7762ED02C28CA"||
           Install.Hash(RouteFile)!="C5B178E86B7B36F5BFCA6BFB72CC690906CF99EC6A5500A2AD28DC1B0FCB00C7")
            throw new InvalidDataException("当前离线算路版本不匹配。");
        fields=Install.ReadFields();
        targets=Table("world-marker-targets","targets").EnumerateArray().ToLookup(x=>x.Str("stepId"));
        policies=Table("visit-plans","policies").EnumerateArray().GroupBy(x=>x.Str("stepId")).ToDictionary(g=>g.Key,g=>g.First());
        corridors=Table("route-corridors","rules");
        ladders=Table("ladder-links","links");
        lifts=Table("lift-links","links");
        doors=Table("door-links","links");
        moving=Table("moving-passages","passages");
        using var book=JsonDocument.Parse(File.ReadAllBytes(Install.Book));
        watched=book.RootElement.Part("signals").EnumerateArray().Select(a=>a.ToString()).ToHashSet();
        var nodes=book.RootElement.Part("nodes");
        // Match the native pickup approach, including neighbouring tile frames.
        // Keep the published goal ID for flags and for completion. Only the
        // end of the walking route moves to a place where the player can stand.
        foreach(var n in nodes.EnumerateArray()){
            var s=n.Part("stand");
            if(s.ValueKind!=JsonValueKind.Object)continue;
            string id=n.Str("id"),m=s.Str("block");
            var (world,stand)=Global(m,Vector(s.Part("xyz")));
            var (origin,actor)=Global(n.Str("block"),Vector(n.Part("xyz")));
            if(!ValidMap(m)||origin!=world||Gap(stand,actor)>44.31||targets[id].Count()!=1)
                throw new InvalidDataException("目标与互动位置不匹配。");
            stands.Add(id,s.Clone());
        }
        graceIds=book.RootElement.Part("graces").EnumerateArray().Select(g=>nodes[g[2].GetInt32()].Str("id")).ToHashSet();
    }
    static float[] Vector(JsonElement j)
    {
        if(j.ValueKind!=JsonValueKind.Array||j.GetArrayLength()!=3)throw new InvalidDataException("坐标格式错误");
        var vec=j.Deserialize<float[]>()!;
        if(!vec.All(v=>float.IsFinite(v)&&Math.Abs(v)<100000))throw new InvalidDataException("坐标范围错误");
        return vec;
    }
    static bool ValidMap(string m)=>Regex.IsMatch(m,@"^m[0-9]{2}_[0-9]{2}_[0-9]{2}_[0-9]{2}$");
    static IEnumerable<string> FlagList(JsonElement list)=>list.ValueKind==JsonValueKind.Array?list.EnumerateArray().Select(t=>t.ToString()):Array.Empty<string>();
    internal static (string map,float[] p) Global(string map,float[] p)
    {
        if(map.StartsWith("m60_")||map.StartsWith("m61_")){
            var words=map.Split('_');int s=1<<(int.Parse(words[3])&15);
            if(s>4)throw new InvalidDataException("位置所在地图不受支持。");
            return (words[0]+"_00_00_00",new[]{p[0]+(int.Parse(words[1])+.5f)*s*256-128,p[1],p[2]+(int.Parse(words[2])+.5f)*s*256-128});
        }
        return (map,p);
    }
    static readonly Lazy<string[][]> Frames = new(()=>{
        using var data=typeof(StudyRoutes).Assembly.GetManifestResourceStream("GraceAtlas.shared-frames.json")!;
        return JsonSerializer.Deserialize<string[][]>(data)!;
    });
    // The two variants of the capital each share the sewer frame, never
    // each other. Check one explicit pair, not a transitive graph.
    internal static bool SameFrame(string a,string b)=>a==b||
        Frames.Value.Any(row=>row.Contains(a)&&row.Contains(b));
    internal record Ticket(int Token,string Start,string Goal,string EndMap,float[] End,string Json);
    internal Ticket Build(JsonElement msg)
    {
        string goal=msg.Str("goal"),source=msg.Str("start");
        int token=msg.Num("token");
        fields.TryGetValue(goal,out var field);
        if(token<0||field==null&&!targets.Contains(goal))throw new InvalidDataException("目标没有三维位置。");
        string map;float[] start;
        if(source=="player"){
            map=msg.Str("map");start=Vector(msg.Part("position"));
            if(!ValidMap(map))throw new InvalidDataException("角色位置未能识别。");
        }else if(graceIds.Contains(source)&&targets.Contains(source)){
            var origin=targets[source].First();
            map=origin.Str("map");start=Vector(origin.Part("position"));
        }else throw new InvalidDataException("请选择一个有坐标的赐福。");
        var input=msg.Part("flags");
        string Id(JsonElement j,string key)=>j.Part(key).ToString();
        var flags=new Dictionary<string,bool>();
        if(input.ValueKind==JsonValueKind.Object)foreach(var part in input.EnumerateObject())
            if(watched.Contains(part.Name)&&part.Value.ValueKind is JsonValueKind.True or JsonValueKind.False)
                flags[part.Name]=part.Value.GetBoolean();
        if(flags.Count==0&&source!="player"){
            // Preview from a named grace with a hypothetical fresh world.
            foreach(var k in watched)flags[k]=false;
            flags[targets[source].First().Str("flag")]=true;
        }
        bool? Flag(string k)=>k!=""&&flags.TryGetValue(k,out bool active)?active:null;
        bool Enabled(string k)=>k=="0"||Flag(k)==false;
        var destination=targets[goal].FirstOrDefault(n=>Flag(n.Str("flag"))!=true);
        if(field!=null)destination=JsonSerializer.SerializeToElement(new{map=field.Map,position=field.Pos,kind="item"});
        else if(destination.ValueKind!=JsonValueKind.Object)destination=targets[goal].First();
        var target=Vector(destination.Part("position"));var targetMap=destination.Str("map");
        var kind=destination.Str("kind");
        if(stands.TryGetValue(goal,out var stand)){
            targetMap=stand.Str("block");target=Vector(stand.Part("xyz"));kind="pickup_approach";
        }
        var (endMap,endpoint)=Global(targetMap,target);
        object? policy=null,bounds=null;
        if(policies.TryGetValue(goal,out var entry))policy=new{
            mode=entry.Str("mode"),allowedTransitions=entry.GetProperty("allowedTransitions"),maxAutomaticDrop=entry.GetProperty("maxAutomaticDrop")};
        foreach(var row in corridors.EnumerateArray())if(FlagList(row.Part("stepIds")).Contains(goal)){bounds=row.GetProperty("bounds");break;}
        var rungs=ladders.EnumerateArray().Where(l=>Enabled(Id(l,"disableTopFlag"))&&Enabled(Id(l,"disableBottomFlag"))
            &&(Id(l,"requiredOpenFlag")==""||Flag(Id(l,"requiredOpenFlag"))==true));
        var gates=doors.EnumerateArray().Select(d=>new{id=d.Str("id"),state=d.IsTrue("staticBarrier")?"closed":
            Flag(Id(d,"openFlag")) switch{true=>"open",false=>"closed",_=>"unknown"}});
        string Dock(JsonElement l){
            var busy=Flag(Id(l,"busyFlag"));var p=Flag(Id(l,"positionFlag"));
            return busy==null||p==null?"unknown":busy.Value?"moving":p.Value?"a":"b";
        }
        var elevators=lifts.EnumerateArray().Select(l=>{
            string dock=Dock(l),unlock=Id(l,"unlockFlag"),from=l.Str("fromMap"),to=l.Str("toMap");
            string state=unlock=="0"||Flag(unlock)==true?dock:Flag(unlock)==false?"locked":"unknown";
            return new{id=l.Str("id"),map=from,from=Vector(l.Part("fromPosition")),to=Vector(l.Part("toPosition")),state,
                stateOnly=from!=to||state=="locked",otherMap=from!=to?to:null,dockState=dock};
        });
        var barriers=moving.EnumerateArray().Where(x=>x.IsTrue("barrierPose")).Select(x=>new{
            id=x.Str("id"),map=x.Str("map"),state=FlagList(x.Part("watchFlags")).Any(k=>Flag(k)==true)?"clear":"unknown"});
        var request=new{
            id=token.ToString(),lang="zh",progress=true,budgetSeconds=195,liveTarget=false,localNavigation=true,
            goalId=goal,targetKind=kind,map,start,targetMap,target,bounds,policy,
            ladders=rungs,lifts=elevators,doors=gates,movingPassages=barriers,loadedMaps=new[]{map},
            openEntranceFlags=flags.Select(p=>(p.Value?"":"!")+p.Key),completedHandoffs=Array.Empty<string>(),transitions=Array.Empty<int>(),
            blocked=Array.Empty<int>(),blockedTransitions=Array.Empty<int>(),suppressedDoorOperations=Array.Empty<string>(),recoveryGraces=Array.Empty<int>()
        };
        return new Ticket(token,source,goal,endMap,endpoint,JsonSerializer.Serialize(request));
    }

    static double GapSquared(float[] a,float[] b)
    {
        double x=a[0]-b[0], y=a[1]-b[1], z=a[2]-b[2];
        return x*x+y*y+z*z;
    }
    static double Gap(float[] a,float[] b)=>Math.Sqrt(GapSquared(a,b));
    internal static object Result(Ticket ticket,JsonElement result)
    {
        string map=result.Str("map"),state=result.Str("state");
        var pts=result.Part("points");
        if(!ValidMap(map)||state!="ready"||pts.ValueKind!=JsonValueKind.Array||pts.GetArrayLength() is <2 or >55000)
            return new{type="studyDone",token=ticket.Token,state=state!=""?state:"unknown",points=Array.Empty<int>()};
        var points=pts.EnumerateArray().Select(Vector).ToArray();
        var actions=new List<object>();
        // Routes can pass the same spot on the way back. Prefer an equally
        // close match in travel order, but keep out-of-order annotations valid.
        int Nearest(JsonElement p,int cursor){
            var coords=Vector(p);int best=0;double distance=double.MaxValue;
            for(int j=cursor;j<points.Length;j++){
                var d=GapSquared(points[j],coords);
                if(d>=distance)continue;
                distance=d;best=j;if(d==0)return j;
            }
            for(int j=0;j<cursor;j++){
                var d=GapSquared(points[j],coords);
                if(d>=distance)continue;
                distance=d;best=j;if(d==0)return j;
            }
            return best;
        }
        int cursor=0;
        var acts=result.Part("actions");
        if(acts.ValueKind==JsonValueKind.Array)
            foreach(var a in acts.EnumerateArray().Take(850)){
                if(a.Part("from").ValueKind!=JsonValueKind.Array||a.Part("to").ValueKind!=JsonValueKind.Array)continue;
                int i=Nearest(a.Part("from"),cursor),j=Nearest(a.Part("to"),i);
                cursor=Math.Max(i,j);
                var start=Math.Min(i,j);var end=Math.Max(i,j);
                string kind=TrailPrompts.DescribeStep(map,a.Str("kind",48),new(points[start]),new(points[end]));
                actions.Add(new object[]{start,end,kind});
            }
        bool partial=result.IsTrue("partialRoute")||!SameFrame(map,ticket.EndMap)||Gap(points[^1],ticket.End)>6.0||Math.Abs(points[^1][1]-ticket.End[1])>2.8;
        var hint=result.Str("hint",250);
        if(!Regex.IsMatch(hint,"[\\u4e00-\\u9fff]")||hint.Contains('\\'))hint="";
        if(partial&&hint=="")hint="路线只到已确认的路段末端。请核对楼层和入口，再从更近的赐福出发。";
        return new{type="studyDone",token=ticket.Token,state="ready",points,actions,map,partial,hint};
    }
    public void Cancel(){
        running?.Cancel();
        try{if(worker!=null&&!worker.HasExited)worker.Kill();}catch(InvalidOperationException){}
    }
    public async Task Execute(JsonElement msg,Action<object> post)
    {
        if(disposed)return;
        Cancel();
        if(MemoryReserve.Playing()){
            post(new{type="studyDone",token=msg.Num("token"),state="in_game"});return;
        }
        if(!MemoryReserve.Ready()){
            post(new{type="studyDone",token=msg.Num("token"),state="low_memory"});return;
        }
        var ticket=Build(msg);
        using var cts=new CancellationTokenSource(TimeSpan.FromSeconds(220));
        running=cts;
        var info=new ProcessStartInfo(ProgramFile){
            WorkingDirectory=Program.AppDir,UseShellExecute=false,CreateNoWindow=true,WindowStyle=ProcessWindowStyle.Hidden,
            StandardInputEncoding=new UTF8Encoding(false),StandardOutputEncoding=Encoding.UTF8,StandardErrorEncoding=Encoding.UTF8,
            RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true
        };
        info.ArgumentList.Add("-B");info.ArgumentList.Add("-X");info.ArgumentList.Add("utf8");info.ArgumentList.Add("-u");
        info.ArgumentList.Add(RouteFile);
        MemoryReserve.Prepare(info);
        int pressure=0;
        using var child=new Process{StartInfo=info};
        try{
            if(!child.Start())throw new InvalidOperationException("无法启动本机寻路组件。");
            worker=child;
            using var meter=new System.Threading.Timer(_=>{
                try{
                    var playing=MemoryReserve.Playing();
                    if(!cts.IsCancellationRequested&&(playing||!MemoryReserve.Ready(child))){
                        Interlocked.Exchange(ref pressure,playing?2:1);
                        cts.Cancel();
                    }
                }catch(ObjectDisposedException){}
            },null,350,450);
            try{child.PriorityClass=ProcessPriorityClass.BelowNormal;}catch(System.ComponentModel.Win32Exception){}
            var stderr=child.StandardError.ReadToEndAsync();
            await child.StandardInput.WriteLineAsync(ticket.Json.AsMemory(),cts.Token);
            await child.StandardInput.FlushAsync(cts.Token);
            while(!cts.IsCancellationRequested){
                var line=await child.StandardOutput.ReadLineAsync(cts.Token);
                if(line==null||line.Length>20000000)throw new InvalidDataException("寻路组件没有正常返回。");
                using var document=JsonDocument.Parse(line);
                var output=document.RootElement;
                if(output.Str("id")!=ticket.Token.ToString())continue;
                if(output.Str("state")=="planning"){
                    if(!disposed&&running==cts)post(new{type="studyProgress",token=ticket.Token,stage=output.Str("stage",80)});
                    continue;
                }
                if(!disposed&&running==cts&&!cts.IsCancellationRequested){
                    var final=Result(ticket,output);
                    post(final);
                }
                return;
            }
            cts.Token.ThrowIfCancellationRequested();
        }
        catch(OperationCanceledException){if(!disposed&&running==cts)post(new{type="studyDone",token=ticket.Token,state=Volatile.Read(ref pressure) switch{1=>"low_memory",2=>"in_game",_=>"cancelled"}});}
        catch(Exception error){
            if(!disposed&&running==cts){
                if(cts.IsCancellationRequested)post(new{type="studyDone",token=ticket.Token,state=Volatile.Read(ref pressure) switch{1=>"low_memory",2=>"in_game",_=>"cancelled"}});
                else post(new{type="studyDone",token=ticket.Token,state="error",problem=error.GetType().Name});
            }
        }
        finally{
            if(running==cts){running=null;worker=null;}
            try{if(!child.HasExited){child.StandardInput.Close();if(!child.WaitForExit(40))child.Kill();}}catch(InvalidOperationException){}
        }
    }
    public void Dispose(){disposed=true;Cancel();}
    public static async Task<int> SelfCheck()
    {
        using var app=new StudyRoutes();
        using var log=new StreamWriter(Path.Combine(Program.Home,"work","study-check.log"),false,Encoding.UTF8){AutoFlush=true};
        using var book=JsonDocument.Parse(File.ReadAllBytes(Install.Book));
        var graces=book.RootElement.Part("graces");
        string Grace(int f){
            int i=graces.EnumerateArray().First(v=>v[1].GetInt32()==f)[2].GetInt32();
            return book.RootElement.Part("nodes")[i].Str("id");
        }
        int ok=0;
        var trials=new (int source,string goal)[]{
            (71005,"native.pickup.10007230"),(76217,"native.grace.76245"),(76100,"native.grace.76111"),
            (71005,"native.pickup.65610"),(73104,"liurnia.stillwater.31047060"),
            (76111,"atlas.g.m60_42_37_00.10099680.9028"),
            (76245,"atlas.g.m60_39_44_00.10099690.9000"),
            (76803,"atlas.g.m61_45_42_00.10463650.9012"),
            (76100,"atlas.merchant.pending.shop.goods9500.row100506")
        };
        int token=0;
        foreach(var row in trials){
            var watch=Stopwatch.StartNew();
            var request=JsonSerializer.SerializeToElement(new{token=++token,start=Grace(row.source),goal=row.goal,flags=new{}});
            await app.Execute(request,payload=>{
                var result=JsonSerializer.SerializeToElement(payload);
                if(result.Str("type")!="studyDone")return;
                int count=result.Part("points").ValueKind==JsonValueKind.Array?result.Part("points").GetArrayLength():0;
                log.WriteLine($"{row.source} {row.goal} {result.Str("state")} {count} points partial={result.IsTrue("partial")} {watch.Elapsed.TotalSeconds:F1}s {result.Str("problem")}");
                if(count>1&&result.Str("state")=="ready"&&!result.IsTrue("partial"))ok++;
            });
        }
        log.WriteLine($"Verified full routes {ok}/{trials.Length}");
        return ok==trials.Length?0:1;
    }
}
