using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;

namespace GraceAtlas;

internal static class Program
{
    public static string AppDir {get;}=Path.GetFullPath(Path.Combine(Path.GetDirectoryName(typeof(Program).Assembly.Location)!,".."));
    public static string Home {get;}=Path.GetFullPath(Path.Combine(AppDir,"..","..",".."));
}

// Runs on the native DLL's navigation thread. There is no application Main,
// WebView, message loop, game launcher or top-level window in this assembly.
public static partial class RouteCore
{
    const string GroundHash="A8BE92B7A26FCD35B75CF6013E882B8C93A3A211DA3DF09BC2CD9726740F0D45";
    static readonly string ground=Path.Combine(Program.AppDir,"ground-guide","elden_ground_guide.dll");
    static IntPtr renderer;
    static string? supportedHash;
    static string[]? cachedIds;
    static string extra="",lastExtra="";
    static long firstSeen;
    static Navigation? nav;
    static Process? probe;
    static int epoch;
    static string? packet;
    static volatile string? issue;
    static string target="",style="";
    static int visit=-1,slot=-1,cycle=-1,revision=0;
    static long last,loadedAt,retryAt;
    static ulong role;
    static bool hasDeath,inMenu=true,inFight,active;
    static object? previous;
    static JsonElement points;
    static string map="",action="",status="";
    static TrailPrompts? trail;
    static long Now=>DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

    static void Verify()
    {
        string exe=Environment.ProcessPath??"";
        if(!string.Equals(Path.GetFileName(exe),"eldenring.exe",StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("Only supported inside this game's ME3 plugin.");
        if(supportedHash!=null)return;
        string expected=Path.Combine(Program.AppDir,"native-bin");
        if(string.IsNullOrEmpty(AppContext.BaseDirectory)||
            !string.Equals(Path.TrimEndingDirectorySeparator(Path.GetFullPath(AppContext.BaseDirectory)),expected,StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("Another runtime has already claimed the application base.");
        string hash=Install.Hash(exe);
        if(!Install.Builds.Contains(hash)||Install.Hash(ground)!=GroundHash||
            Install.Hash(Path.Combine(Program.AppDir,"hud-bin","GuideTestHud.dll"))!="6EB42913E4D72C4352CEC37FB73E8E625570B3C6D3D3D861E3074623E1ECB1B4"||
            Install.Hash(Install.Probe)!="B2618B16972C01E97B4BC3D70C3F5DC9591CC07B38E3C11FFBF7125891D5AB77"||
            Install.Hash(Path.ChangeExtension(Install.Probe,"dll"))!="8DF2FF801762FA00AD4D5098F72B3B88BFFA10C8807C6307821DFAF5B9A5DC43"||
            Install.Hash(Path.Combine(Program.AppDir,"data","guides","content-release.json"))!="0445912560588EC6386B924DE03575EDF3D678827CB5058661664941FEDDCAC5")
            throw new InvalidDataException("Unsupported component or game version");
        supportedHash=hash;
    }
    static void Open()
    {
        Verify();
        if(!MemoryReserve.Ready())throw new InsufficientMemoryException();
        // book.signals already includes all 1,464 traversal flags. Read just
        // the watch list here. Defer ERNav until the first valid local character sample.
        var ids=cachedIds??=Install.Signals(Array.Empty<string>());
        var payload=JsonSerializer.SerializeToUtf8Bytes(ids);
        if(!File.Exists(Install.Watch)||!File.ReadAllBytes(Install.Watch).AsSpan().SequenceEqual(payload))
            File.WriteAllBytes(Install.Watch,payload);
        firstSeen=Now;
        var p=new ProcessStartInfo(Install.Probe){
            WorkingDirectory=Program.AppDir,UseShellExecute=false,CreateNoWindow=true,
            WindowStyle=ProcessWindowStyle.Hidden,RedirectStandardOutput=true,RedirectStandardError=true,
            StandardOutputEncoding=Encoding.UTF8,StandardErrorEncoding=Encoding.UTF8
        };
        foreach(var a in new[]{"--read-only","--watch","--flags-file",Install.Watch,"--interval-ms","350"})p.ArgumentList.Add(a);
        MemoryReserve.Prepare(p);
        issue=null;packet=null;
        probe=Process.Start(p)??throw new InvalidOperationException("read-only provider");
        _=Read(probe,ids.Length,Interlocked.Increment(ref epoch));
        status="正在核对角色位置";
    }
    static async Task Read(Process child,int capacity,int generation)
    {
        try{
            var error=child.StandardError.ReadToEndAsync();
            bool attached=false;
            while(await child.StandardOutput.ReadLineAsync().ConfigureAwait(false) is string line){
                if(generation!=Volatile.Read(ref epoch))return;
                if(line.Length>4000000)throw new InvalidDataException();
                if(!attached){
                    using var row=JsonDocument.Parse(line);
                    if(!LiveSession.ValidAttachment(row.RootElement,Environment.ProcessId,supportedHash!,capacity))throw new InvalidDataException();
                    attached=true;continue;
                }
                Interlocked.Exchange(ref packet,line);
            }
            string reason=await error.ConfigureAwait(false);
            if(generation==Volatile.Read(ref epoch))issue=reason.Contains("EAC is running",StringComparison.OrdinalIgnoreCase)?
                "检测到反作弊服务，地面引导已停用":"未连接当前角色";
        }catch{if(generation==Volatile.Read(ref epoch))issue="进度校验未通过，地面引导已停用";}
    }
    static void ClearLine(){
        if(previous!=null)revision++;
        previous=null;points=default;trail=null;action=map="";
    }
    static void Hold(string message){
        if(active||target.Length>0){nav?.Hide(true);nav?.Clear();ClearLine();}
        target="";active=false;status=message;inFight=inMenu=false;
    }
    static void Release(){
        Interlocked.Increment(ref epoch);
        try{if(probe!=null&&!probe.HasExited)probe.Kill();}catch{}
        probe?.Dispose();probe=null;issue=null;packet=null;
        try{Hold("");}catch{}
        try{nav?.Dispose();}catch{}
        nav=null;slot=cycle=-1;last=firstSeen=0;hasDeath=false;style=extra=lastExtra="";
    }
    static bool Fresh(long now){
        try{
            var fi=new FileInfo(Install.Status);
            if(!fi.Exists||fi.Length is <10 or >3000000||new DateTimeOffset(fi.LastWriteTimeUtc).ToUnixTimeMilliseconds()<loadedAt)return false;
            using var doc=JsonDocument.Parse(File.ReadAllBytes(fi.FullName));
            return doc.RootElement.Part("atMs").TryGetInt64(out var time)&&time>=loadedAt&&Math.Abs(now-time)<6500;
        }catch{return false;}
    }
    static void Update(JsonElement request){
        string id=request.Str("id",144);
        if(id==""){if(nav!=null||probe!=null)Release();return;}
        long now=Now;
        if(now<retryAt)return;
        if(probe==null)Open();
        if(issue!=null){
            string label=issue;Release();status=label;retryAt=Now+30000;return;
        }
        if(nav!=null){
            nav.CheckReserve(now);
            if(nav.Suspended){Hold("资源不足，暂缓寻路");return;}
        }
        int revisit=request.Num("visit");
        ulong owner=request.GetProperty("role").GetUInt64();
        if(role!=owner||target!=id||visit!=revisit){
            if(target!="")Hold("等待新目标");
            if(role!=owner){extra=lastExtra="";Interlocked.Exchange(ref packet,null);}
            role=owner;visit=revisit;
        }
        if(request.IsTrue("panel"))nav?.Hide(true);
        var raw=Interlocked.Exchange(ref packet,null);
        if(raw==null){
            if(last>0&&now-last>3800)Hold("等待角色载入");
            if(now-Math.Max(last,firstSeen)>20000){Release();status="等待角色读数";retryAt=Now+30000;}
            return;
        }
        using var result=JsonDocument.Parse(raw);
        var q=result.RootElement;
        last=now;
        if(!LiveSession.Allowed(q,now)){
            Hold(q.Part("session").IsTrue("remote")?"身处其他玩家的世界 · 返回后恢复":"等待读取本世界的角色位置");
            if(nav!=null){nav.Dispose();nav=null;style="";}
            extra=lastExtra="";
            return;
        }
        int person=q.Num("saveSlot"),round=q.Num("clearCount");
        if(slot!=person||cycle!=round){Hold("正在核对角色");slot=person;cycle=round;hasDeath=false;}
        var geometry=q.Part("geometry");var equipped=q.Part("preparation").Part("equipmentIds");
        extra=JsonSerializer.Serialize(new{cycle=round,
            geometry=geometry.ValueKind==JsonValueKind.Object?(object)geometry:new{},
            equipment=equipped.ValueKind==JsonValueKind.Array?(object)equipped:Array.Empty<int>()});
        if(q.Num("hp",1)<=0){
            if(!hasDeath)nav?.Death();
            hasDeath=true;Hold("等待重新出发");return;
        }
        hasDeath=false;
        if(nav==null){
            if(!MemoryReserve.Ready()){Hold("资源不足，暂缓寻路");return;}
            nav=new Navigation();nav.Hide(true);
        }
        var engine=nav;
        if(!engine.Supports(id)){Hold("请查看入口或位置提示");return;}
        // The ME3 plugin itself owns this local renderer dependency. Never
        // start it for an invalid sample or while visiting another world.
        if(renderer==IntPtr.Zero){
            if(Install.Hash(ground)!=GroundHash)throw new InvalidDataException();
            loadedAt=Now;
            renderer=NativeLibrary.Load(ground);
        }
        if(!Fresh(Now)){Hold("等待游戏内地面标记");return;}
        if(engine.Enter(q.Str("map"))){ClearLine();style="";}
        string desired=Navigation.Styles[Math.Clamp(request.Num("style",0),0,4)];
        if(desired!=style){engine.StyleTo(desired);style=desired;}
        var ui=q.Part("ui");var display=q.Part("presentation");
        inMenu=!ui.IsTrue("known")||ui.IsTrue("menuOpen")||display.IsTrue("cutscene")||display.IsTrue("hudHidden");
        inFight=q.Part("combat").IsTrue("active")||display.IsTrue("bossBarVisible");
        target=id;active=true;engine.Hide(inMenu||request.IsTrue("panel"));
        engine.Update(id,q,revisit);
        status=engine.Connected?engine.Status:"等待地面导航连接";
        Capture(engine,id,revisit,q);
    }
    static void Capture(Navigation engine,string id,int revisit,JsonElement q){
        if(engine.Route is {} path&&!ReferenceEquals(previous,path)){
            ClearLine();
            var el=JsonSerializer.SerializeToElement(path);
            if(el.Str("goalId")==((revisit>=0||id.StartsWith("atlas.",StringComparison.Ordinal)?"visit.return:":"")+id)&&
               el.Part("points").ValueKind==JsonValueKind.Array){
                previous=path;trail=TrailPrompts.From(el);revision++;
                map=el.Str("map");points=el.Part("points").Clone();
            }
        }else if(engine.Route==null&&previous!=null)ClearLine();
        action=trail?.Read(q).Message??"";
    }
    static byte[] Reply(int seen){
        object? list=null;
        if(seen!=revision&&points.ValueKind==JsonValueKind.Array){
            // The renderer keeps the complete route. Bound only its 2D map preview.
            int len=points.GetArrayLength();
            int stride=Math.Max(1,(len+2998)/2999);
            list=points.EnumerateArray().Where((p,i)=>i%stride==0||i==len-1).ToArray();
        }
        string? changes=lastExtra!=extra?extra:null;lastExtra=extra;
        return JsonSerializer.SerializeToUtf8Bytes(new{target,status,hint=action,ready=active&&nav?.Connected==true,inMenu,inFight,revision,map,points=list,changes});
    }
    [UnmanagedCallersOnly]
    public static unsafe int Exchange(byte* data,int size,byte* destination,int capacity)
    {
        if(data==null||destination==null||size<2||size>4096||capacity<128)return -1;
        try{
            using var doc=JsonDocument.Parse(new ReadOnlySpan<byte>(data,size).ToArray());
            var request=doc.RootElement;
            try{Update(request);}
            catch(Exception e){
                Release();retryAt=Now+30000;
                status=e is InsufficientMemoryException?"空间不足，暂缓寻路":e is InvalidDataException?"请核对导航组件和游戏版本":"地面线暂不可用，请查看地图";
                try{File.WriteAllText(Path.Combine(Program.Home,"state","route-error.log"),e.GetType().Name+": "+e.GetBaseException().Message);}catch{}
            }
            var reply=Reply(request.Num("seen"));
            if(reply.Length>capacity)return -2;
            reply.AsSpan().CopyTo(new Span<byte>(destination,capacity));return reply.Length;
        }catch{return -3;}
    }
}
