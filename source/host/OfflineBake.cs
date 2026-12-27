// Dev only. Reuse one isolated local planner for a series of hypothetical grace starts.
// There is no bridge, game reference, event reader, user save, or public endpoint here.
using System;
using System.IO;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;

namespace GraceAtlas;

internal sealed partial class StudyRoutes
{
    static Process OpenPlanner(bool classic,bool measure=false)
    {
        var pi=new ProcessStartInfo(ProgramFile){
            WorkingDirectory=Program.AppDir,UseShellExecute=false,CreateNoWindow=true,WindowStyle=ProcessWindowStyle.Hidden,
            StandardInputEncoding=new UTF8Encoding(false),StandardOutputEncoding=Encoding.UTF8,StandardErrorEncoding=Encoding.UTF8,
            RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true
        };
        foreach(var arg in new[]{"-B","-X","utf8","-u"})pi.ArgumentList.Add(arg);
        if(measure){
            // Offline-only probes import the sampler from the developer
            // folder, leaving the runtime and its manifest byte-identical.
            string sampler=Path.GetFullPath(Path.Combine(Program.Home,"..","..","source","tests","route_memory.py"));
            if(!File.Exists(sampler)||!File.Exists(Path.Combine(Program.AppDir,"ATLAS_MOCK_ONLY")))
                throw new InvalidOperationException("缺少独立测量目录");
            pi.ArgumentList.Add(sampler);
        }
        pi.ArgumentList.Add(RouteFile);
        MemoryReserve.Prepare(pi);
        if(classic)pi.Environment["ERNAV_MODE"]="off";
        var ps=Process.Start(pi)??throw new IOException("no planner");
        ps.BeginErrorReadLine();
        try{ps.PriorityClass=ProcessPriorityClass.BelowNormal;}catch(System.ComponentModel.Win32Exception){}
        return ps;
    }
    static async Task<JsonElement> Response(Process child,Ticket task)
    {
        using var cts=new CancellationTokenSource(TimeSpan.FromSeconds(207));
        var c=cts.Token;
        await child.StandardInput.WriteLineAsync(task.Json.AsMemory(),c);
        await child.StandardInput.FlushAsync(c);
        while(true){
            var line=await child.StandardOutput.ReadLineAsync(c);
            if(line==null||line.Length>20000000)throw new InvalidDataException("No reply");
            using var document=JsonDocument.Parse(line);
            var result=document.RootElement;
            if(result.Str("id")!=task.Token.ToString()||result.Str("state")=="planning")continue;
            // Synthetic, offline fixtures only. Keep short upstream failures so a
            // broken route graph can be distinguished from a missing connection.
            if(result.Str("state")=="error"){
                var why=result.Str("error").Replace("\n"," ").Replace("\r"," ");
                return JsonSerializer.SerializeToElement(new{state="error",issue=why[..Math.Min(480,why.Length)]});
            }
            return JsonSerializer.SerializeToElement(Result(task,result));
        }
    }
    static async Task<JsonElement> Bounded(Process child,Ticket task,int seconds,long workerMiB=3400)
    {
        var work=Response(child,task);
        var t=Stopwatch.StartNew();
        while(await Task.WhenAny(work,Task.Delay(workerMiB<1000?90:280))!=work){
            child.Refresh();
            if(!child.HasExited && (child.PrivateMemorySize64>workerMiB*1024*1024 || t.Elapsed.TotalSeconds>seconds)){
                bool memory=child.PrivateMemorySize64>workerMiB*1024*1024;
                child.Kill();
                try{await work;}catch(Exception){}
                return JsonSerializer.SerializeToElement(new{state=memory?"budget_memory":"budget_seconds"});
            }
        }
        return await work;
    }
    public static async Task<int> Batch(string tag)
    {
        if(!File.Exists(Path.Combine(Program.AppDir,"ATLAS_MOCK_ONLY"))||
           Directory.Exists(Path.Combine(Program.AppDir,"memory-bin"))||
           File.Exists(Path.Combine(Program.AppDir,"ground-guide","elden_ground_guide.dll"))||
           !Regex.IsMatch(tag,"^[a-z0-9-]{3,40}$"))return 2;
        using var local=new StudyRoutes();
        var dir=Path.Combine(Program.Home,"work","paths");
        using var single=new FileStream(Path.Combine(dir,"offline.lock"),FileMode.OpenOrCreate,FileAccess.ReadWrite,FileShare.None);
        var classic=tag.StartsWith("classic-",StringComparison.Ordinal);
        bool passage=tag.StartsWith("doors-",StringComparison.Ordinal);
        bool battleDoor=tag.StartsWith("via-fog-",StringComparison.Ordinal);
        bool exitDoor=tag.StartsWith("via-exit-",StringComparison.Ordinal);
        bool crater=tag.StartsWith("via-crater",StringComparison.Ordinal);
        bool conditioned=passage||battleDoor||exitDoor||crater;
        bool stance=tag.StartsWith("stand-",StringComparison.Ordinal);
        bool fields=tag.StartsWith("stages-field-")||tag.StartsWith("stand-field-")||tag.StartsWith("via-fog-field")||tag.StartsWith("gaps-")||tag.StartsWith("via-local")||tag.StartsWith("doors-field")||tag.StartsWith("profile-field")||tag.StartsWith("stages-riding-");
        bool recovery=tag.StartsWith("stages-field-")||tag.StartsWith("stand-field-")||tag.StartsWith("gaps-repaired")||tag.StartsWith("gaps-long");
        bool landmark=tag.StartsWith("stages-",StringComparison.Ordinal);
        bool rivers=tag.StartsWith("river-")||tag.StartsWith("abyss-")||landmark;
        bool foyer=landmark||tag is "small-foyer" or "large-foyer" or "large-foyer-retry" or "large-foyer-compact";
        var path=Path.Combine(stance?Path.Combine(dir,"stances"):passage?Path.Combine(dir,"passages"):foyer?Path.Combine(dir,"foyer"):classic?Path.Combine(dir,"classic"):
            tag.StartsWith("via-",StringComparison.Ordinal)?Path.Combine(dir,"approach"):dir,tag);
        string stop=Path.Combine(dir,"pause");
        using var filelock=new FileStream(path+".lock",FileMode.OpenOrCreate,FileAccess.ReadWrite,FileShare.None);
        var seen=new HashSet<int>();
        if(File.Exists(path+".results")){
            foreach(var prev in File.ReadLines(path+".results")){
                try{
                    using var row=JsonDocument.Parse(prev);
                    seen.Add(row.RootElement.Num("i"));
                }catch(JsonException){}
            }
        }
        var tests=File.ReadAllLines(path+".trials");
        using var writer=new StreamWriter(path+".results",true,new UTF8Encoding(false)){AutoFlush=true};
        using var log=new StreamWriter(path+".log",true,Encoding.UTF8){AutoFlush=true};
        writer.WriteLine();
        var elapsed=Stopwatch.StartNew();
        int successes=0,total=0,failures=0,offset=seen.Count;
        var info=new Dictionary<string,int>();
        Process? child=null;
        void End(){
            if(child==null)return;
            try{if(!child.HasExited){child.StandardInput.Close();if(!child.WaitForExit(200))child.Kill();}}catch(InvalidOperationException){}
            child.Dispose();child=null;
        }
        void Status(string text){
            log.WriteLine($"{DateTime.UtcNow:HH:mm:ss} {tag} {offset+total}/{tests.Length}, run={total}, ready={successes}, time={elapsed.Elapsed.TotalSeconds:0.0}s {text}");
        }
        Status("begin");
        try{
            foreach(var raw in tests){
                using var item=JsonDocument.Parse(raw);var t=item.RootElement;
                int i=t[0].GetInt32();if(seen.Contains(i))continue;
                int j=t[1].GetInt32();
                string start=t[2].GetString()!,goal=t[3].GetString()!;
                if(File.Exists(stop)||File.Exists(path+".pause")){Status("paused");return 0;}
                // A paired interior landing is a fixed synthetic character
                // position. No game or save process is contacted by Batch.
                // Developer-only previews after a specific obstacle is open.
                // The input is a list of explicit hypothetical conditions.
                // Write these traces into a separate tree, never into the
                // baseline collection and never into the user's own profile.
                string[] conditions=conditioned?t[5].EnumerateArray().Select(x=>x.ToString()).ToArray():Array.Empty<string>();
                if(landmark&&t[4].Part("conditions").ValueKind==JsonValueKind.Array){
                    conditions=t[4].Part("conditions").EnumerateArray().Select(x=>x.ToString()).ToArray();
                    if(!tag.StartsWith("stages-doors-",StringComparison.Ordinal)||conditions.Length is <1 or >4
                       ||conditions.Distinct().Count()!=conditions.Length||conditions.Any(k=>!local.watched.Contains(k)))
                        throw new InvalidDataException("unknown stage conditions");
                }
                if(conditioned&&(conditions.Length>(passage?4:3)||(passage&&conditions.Length==0)||
                    conditions.Any(k=>!local.watched.Contains(k))||!local.graceIds.Contains(start)||
                    (crater? !((goal is "atlas.entry.crater" or "atlas.entry.crater-high")&&local.fields.ContainsKey(goal)&&start=="native.grace.76105"&&conditions.SequenceEqual(new[]{"1252380800"})):
                     exitDoor&&goal=="atlas.entry.crystal-roof"? !(tag=="via-exit-roof"&&local.fields.ContainsKey(goal)&&start=="liurnia.academy-cave.73106"&&conditions.SequenceEqual(new[]{"31060540","31060800"})):
                     battleDoor||exitDoor? !(goal.StartsWith(exitDoor?"atlas.entry.exit-":"atlas.entry.fog-",StringComparison.Ordinal)&&local.fields.ContainsKey(goal)):
                      !local.targets.Contains(goal)&&!(passage&&goal.StartsWith("atlas.g.",StringComparison.Ordinal)&&local.fields.ContainsKey(goal)))))throw new InvalidDataException("unrecognised passage");
                var req=conditioned?JsonSerializer.SerializeToElement(new {token=++total,start,goal,
                    flags=local.watched.ToDictionary(k=>k,k=>conditions.Contains(k)||k==local.targets[start].First().Str("flag"))}):
                    foyer?JsonSerializer.SerializeToElement(new {token=++total,start="player",goal,
                    map=t[4].Str("map"),position=t[4].Part("position"),
                    flags=local.watched.ToDictionary(k=>k,k=>conditions.Contains(k))}):
                    JsonSerializer.SerializeToElement(new{token=++total,start,goal,flags=new{}});
                if(foyer&&(start!="inside."+t[4].Str("door")||i!=j||
                    (landmark&&local.fields.TryGetValue(goal,out var extra)?extra.Map:local.targets[goal].First().Str("map"))!=t[4].Str("map")))throw new InvalidDataException("entry coordinate mismatch");
                if(stance&&(!local.stands.ContainsKey(goal)||!local.graceIds.Contains(start)))throw new InvalidDataException("unrecognised interaction point");
                var ticket=local.Build(req);
                if(fields){
                    // First pass in the isolated bake only. Let the engine
                    // expand to one neighbouring tile on each side, and try
                    // other graces before spending resources on long detours.
                    var query=System.Text.Json.Nodes.JsonNode.Parse(ticket.Json)!.AsObject();
                    query["regionalMargin"]=1;query["budgetSeconds"]=recovery?56:25;
                    ticket=ticket with {Json=query.ToJsonString()};
                }
                var tick=Stopwatch.StartNew();
                string state="none";JsonElement result=default;
                try{
                    bool cold=child==null;
                    child??=OpenPlanner(classic,tag.StartsWith("profile-",StringComparison.Ordinal)||tag.StartsWith("stand-field-profile-",StringComparison.Ordinal));
                    int seconds=tag.StartsWith("vault-",StringComparison.Ordinal)||tag.StartsWith("stages-vault-",StringComparison.Ordinal)?190:classic?(cold?22:10):recovery?62:fields?(cold?37:27):cold?82:tag.StartsWith("field-")?25:44;
                    result=await Bounded(child,ticket,seconds,classic?652:3400);
                    state=result.Str("state");
                    if(state=="ready"){
                        if(result.Part("points").GetArrayLength()<2)state="empty";
                        else if(result.IsTrue("partial"))state="partial";
                        else{
                            var origin=foyer?t[4]:local.targets[ticket.Start].First();
                            var (from,originPos)=Global(origin.Str("map"),Vector(origin.Part("position")));
                            var points=result.Part("points");var head=Vector(points[0]);var last=Vector(points[points.GetArrayLength()-1]);
                            if(from!=result.Str("map")||Gap(head,originPos)>8||Math.Abs(head[1]-originPos[1])>3.5)state="wrong_start";
                            if(Gap(last,ticket.End)>5||Math.Abs(last[1]-ticket.End[1])>2.8)state="wrong_end";
                        }
                    }
                    if(state=="ready")successes++;
                    failures=0;
                    child.Refresh();
                    // A wide underground map uses file-backed terrain arrays.
                    // Keep the same private-commit ceiling and the whole-job
                    // cap, but don't reload those arrays on each next target.
                    long privateMiB=child.HasExited?0:child.PrivateMemorySize64>>20;
                    long residentMiB=child.HasExited?0:child.WorkingSet64>>20;
                    if(rivers&&(total<=3||total%20==0))Status($"headroom private={privateMiB} mapped+private={residentMiB} cold={cold}");
                    // A failed broad tile search can pin a large cache even
                    // after the planner drops its request. Start fresh before
                    // the next offline field target in that case.
                    bool recycleFailed=fields&&privateMiB>900&&(state=="planner_timeout"||state=="budget_seconds");
                    if(recycleFailed||tag.StartsWith("large-foyer")||child.HasExited||privateMiB>(classic?538L:tag.StartsWith("small-")?1070L:2340L)||
                        residentMiB>(rivers?5400:2475))End();
                }catch(Exception ex)when(ex is IOException or JsonException or OperationCanceledException or InvalidOperationException or InvalidDataException){
                    End();state="failed_"+ex.GetType().Name;
                    if(++failures>=3)throw;
                }
                var dt=Math.Round(tick.Elapsed.TotalSeconds,3);
                var meta=new{i,j,start,goal,state,dt,conditions,issue=state=="error"?result.Str("issue"):null,route=state=="ready"?result:(JsonElement?)null,
                    segment=state=="partial"&&SameFrame(result.Str("map"),ticket.EndMap)?result:(JsonElement?)null};
                writer.WriteLine(JsonSerializer.Serialize(meta));
                if(state=="error")Status($"problem i={i} from={j} {meta.issue}");
                info[state]=info.GetValueOrDefault(state)+1;
                if(total<=6||total%25==0||dt>8)Status($"{i} {j} {state} {dt}s");
            }
            Status("completed "+JsonSerializer.Serialize(info));
        }finally{End();}
        return 0;
    }
}
