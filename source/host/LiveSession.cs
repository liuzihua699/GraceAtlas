using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;

namespace GraceAtlas;
internal static class JsonFields
{
    public static JsonElement Part(this JsonElement root,string key)=>
        root.ValueKind==JsonValueKind.Object&&root.TryGetProperty(key,out var v)?v:default;
    public static string Str(this JsonElement e,string key,int limit=200)
    {
        var v=e.Part(key);
        var s=v.ValueKind==JsonValueKind.String?v.GetString()??"":"";
        return s.Length<=limit?s:s[..limit];
    }
    public static int Num(this JsonElement e,string key,int fallback=-1)
    {
        var v=e.Part(key);return v.ValueKind==JsonValueKind.Number&&v.TryGetInt32(out var n)?n:fallback;
    }
    public static bool IsTrue(this JsonElement e,string key)=>e.Part(key).ValueKind==JsonValueKind.True;
    public static bool IsFalse(this JsonElement e,string key)=>e.Part(key).ValueKind==JsonValueKind.False;
}
internal sealed class LiveSession:IDisposable
{
    readonly Navigation nav;
    readonly Install.Game build;
    readonly Action<object> post;
    readonly Process launcher;
    readonly long started=DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
    readonly string[] ids;
    volatile string? error;
    Process? game,probe;
    string? unread;
    public bool Finished {get;private set;}
    public bool Loaded=>game!=null&&probe!=null&&error==null;
    public int GamePid=>game?.Id??0;
    public IntPtr GameWindow=>game?.MainWindowHandle??IntPtr.Zero;
    public bool InMenu{get;private set;}=true;
    public bool InFight{get;private set;}
    public bool PanelOpen {get;set;}
    public int Slot{get;private set;}=-1;
    public int Cycle{get;private set;}=-1;
    public string Target {get;private set;}="";
    public string Title {get;private set;}="";
    public string Advice {get;private set;}="";
    public string Arrival {get;private set;}="";
    public string Status {get;private set;}="等候离线游戏启动";
    public string Risk {get;private set;}="";
    public string Hazard {get;private set;}="";
    public string EngineHint {get;private set;}="";
    public TrailCue Cue {get;private set;}
    TrailPrompts? preview;
    public bool Valid{get;private set;}
    public bool FollowPickups=>Valid&&nav.IsLimited(Target);
    public bool NavigationEnabled=>Target.Length>0&&Valid;
    int revisit=-1;
    long nextCheck,lastGood,lastPost,lastProbeAttempt;
    int? hp;
    bool stale=true;
    volatile bool everAttached;
    string suggestion="",storyRisk="";
    string lastSignal="";
    object? lastRoute;
    JsonElement renderer;
    public LiveSession(Install.Game build,Action<object> send)
    {
        this.build=build;post=send;
        var existing=Process.GetProcessesByName("eldenring");
        foreach(var item in existing)item.Dispose();
        if(existing.Length>0)throw new InvalidOperationException("游戏已经打开。本次没有加载模组，请在退出后再使用 3D 启动器。");
        if(!MemoryReserve.Ready())throw new InvalidOperationException("内存或磁盘余量偏低，尚未启动游戏。可先使用局外地图，待空间恢复后再启动 3D 引导。");
        nav=new Navigation();
        try{
            ids=Install.Signals(nav.WatchIds(),nav.Locations);
            File.WriteAllBytes(Install.Watch,JsonSerializer.SerializeToUtf8Bytes(ids));
            launcher=Install.StartGame();
        }catch{nav.Dispose();throw;}
    }
    public static bool ValidAttachment(JsonElement q,int pid,string hash,int count)=>
        q.Str("type")=="attachment"&&q.Num("processId")==pid&&q.Str("mask").Equals("0x0410",StringComparison.OrdinalIgnoreCase)
        &&q.IsFalse("persistentWrites")&&q.Str("exeHash").Equals(hash,StringComparison.OrdinalIgnoreCase)
        &&q.Num("flagCapacity",8192)>=count;
    public static bool Allowed(JsonElement q,long now)
    {
        // A message server can set online=true in the player's own world.
        // The remote flag identifies use of another player's world.
        var session=q.Part("session");var pos=q.Part("position");
        if(q.Str("type")!="sample"||q.Num("saveSlot") is <0 or >9||q.Num("clearCount")<0||
           !session.IsTrue("known")||!session.IsFalse("remote")
           ||q.Part("flags").ValueKind!=JsonValueKind.Object||q.Str("map").Length!=12||q.Num("level")<1)return false;
        if(!q.Part("flags").EnumerateObject().Any(p=>p.Value.ValueKind is JsonValueKind.True or JsonValueKind.False)||q.Str("flagReadError").Length>0||
           !System.Text.RegularExpressions.Regex.IsMatch(q.Str("map"),@"^m\d\d_\d\d_\d\d_\d\d$"))return false;
        foreach(var k in new[]{"x","y","z"}){
            var v=pos.Part(k);
            if(v.ValueKind!=JsonValueKind.Number||!v.TryGetDouble(out var c)||!double.IsFinite(c)||Math.Abs(c)>100000)return false;
        }
        return DateTimeOffset.TryParse(q.Str("at"),CultureInfo.InvariantCulture,DateTimeStyles.AssumeUniversal,out var t)
          &&Math.Abs(now-t.ToUnixTimeMilliseconds())<4000;
    }
    // Called only while the user-started offline profile is present and its renderer
    // has actually emitted a fresh status file. Never attach to an existing play session.
    void StartProbe(long now)
    {
        var info=new ProcessStartInfo(Install.Probe){WorkingDirectory=Program.AppDir,
            UseShellExecute=false,CreateNoWindow=true,WindowStyle=ProcessWindowStyle.Hidden,
            RedirectStandardOutput=true,RedirectStandardError=true,StandardOutputEncoding=Encoding.UTF8,
            StandardErrorEncoding=Encoding.UTF8};
        foreach(var part in new[]{"--read-only","--watch","--flags-file",Install.Watch,"--interval-ms","350"})info.ArgumentList.Add(part);
        lastProbeAttempt=now;
        probe=Process.Start(info)??throw new Exception("无法打开只读进度组件。");
        _=Listen(probe,game!.Id);
    }
    async Task Listen(Process child,int gamePid)
    {
        try{
            bool verified=false;
            var drain=child.StandardError.ReadToEndAsync();
            while(await child.StandardOutput.ReadLineAsync().ConfigureAwait(false) is string line)
            {
                if(line.Length>4000000){error="读取结果超出预期，已停止引导";break;}
                if(!verified){
                    using var doc=JsonDocument.Parse(line);
                    if(!ValidAttachment(doc.RootElement,gamePid,build.Hash,ids.Length))
                    {error="连接验证失败，已停止引导";break;}
                    verified=true;everAttached=true;continue;
                }
                Interlocked.Exchange(ref unread,line);
            }
            if(error!=null){StopProbe();return;}
            string why=await drain.ConfigureAwait(false);
            if(why.Contains("EAC is running",StringComparison.OrdinalIgnoreCase))error="检测到反作弊服务，未读取游戏进度。";
            else if(!verified)error="未连接本次离线游戏。请确认版本及启动配置。";
            else error="只读进度连接已关闭";
        }catch(Exception)when(Finished){ }
        catch{error="只读进度组件停止响应";}
    }
    public void Message(JsonElement msg)
    {
        switch(msg.Str("type")){
            case "style":
                string style=msg.Str("style");
                if(Navigation.Styles.Contains(style))nav.StyleTo(style);
                break;
            case "clear":
                Clear();break;
            case "suggestion":
                if(!Valid||msg.Num("slot")!=Slot||msg.Num("cycle")!=Cycle)return;
                if(Target!="")Clear();
                suggestion=msg.Str("label",100);Title=msg.Str("title",90);Advice=msg.Str("advice",255);
                Risk="";Status=suggestion;break;
            case "target":
                if(!Valid||msg.Num("slot")!=Slot||msg.Num("cycle")!=Cycle)return;
                var id=msg.Str("id",144);if(id!=""&&!nav.Supports(id)){Clear();return;}
                var visit=id.StartsWith("atlas.",StringComparison.Ordinal)?0:Math.Clamp(msg.Num("revisit"),-1,23);
                if(id!=Target||revisit!=visit)Clear();
                suggestion="";Arrival=msg.Str("arrival",44);Title=msg.Str("title",80);Advice=msg.Str("advice",210);
                Target=id;revisit=visit;storyRisk=msg.Str("warning",180);break;
        }
    }
    void Clear()
    {
        if(Target!="")nav.Clear();
        Target=Title=Advice=Arrival=Risk=Hazard=EngineHint=suggestion=storyRisk=Status="";revisit=-1;preview=null;Cue=default;lastRoute=null;lastSignal="";
        post(new{type="path",points=Array.Empty<int>()});
    }
    void Hold(string message)
    {
        if(!stale){Clear();stale=true;}
        Valid=false;InMenu=true;InFight=false;Status=message;
        nav.Hide(true);
    }
    bool RendererFresh(long now)
    {
        try{
            var status=new FileInfo(Install.Status);
            if(!status.Exists||status.Length is <10 or >3000000||new DateTimeOffset(status.LastWriteTimeUtc).ToUnixTimeMilliseconds()<started)return false;
            using var doc=JsonDocument.Parse(File.ReadAllBytes(status.FullName));
            var t=doc.RootElement.Part("atMs");
            if(t.ValueKind!=JsonValueKind.Number||!t.TryGetInt64(out var at)||at<started||Math.Abs(now-at)>6500)return false;
            renderer=doc.RootElement.Clone();
            return true;
        }catch(Exception e)when(e is IOException or JsonException or UnauthorizedAccessException){return false;}
    }
    bool CheckProcess(long now)
    {
        if(game==null){
            var matches=Process.GetProcessesByName("eldenring");
            try{
                if(matches.Length==1){
                    var p=matches[0];
                    if(new DateTimeOffset(p.StartTime).ToUnixTimeMilliseconds()>=started-1500
                       &&string.Equals(p.MainModule?.FileName,build.Path,StringComparison.OrdinalIgnoreCase))game=p;
                }
            }catch(System.ComponentModel.Win32Exception){ }
            finally{foreach(var p in matches)if(p!=game)p.Dispose();}
            if(game==null){
                if(launcher.HasExited&&launcher.ExitCode!=0)throw new InvalidOperationException("ME3 启动未完成，请确认 Steam 已登录。错误码 "+launcher.ExitCode);
                if(now-started>180000)throw new TimeoutException("未找到本次启动的离线游戏。请确认 Steam 已登录。");
                return false;
            }
        }
        if(game.HasExited){Finished=true;return false;}
        game.Refresh();
        if(!RendererFresh(now)){
            renderer=default;
            Hold(now-started>65000?"暂未收到地面标记，请确认离线配置":"等待地面导航组件就绪");
            return false;
        }
        if(probe==null&&now-lastProbeAttempt>4000)StartProbe(now);
        return true;
    }
    static readonly Lazy<HashSet<string>> Materials=new(()=>{
        using var doc=JsonDocument.Parse(File.ReadAllBytes(Install.Collection));
        var ids=new HashSet<string>(StringComparer.Ordinal);
        foreach(var item in doc.RootElement.GetProperty("rows").EnumerateArray()){
            if(item.Str("cat") is "upgrade" or "material")ids.Add(item.Str("id"));
            if(item.Part("recipe").ValueKind==JsonValueKind.Array)
                foreach(var m in item.Part("recipe").EnumerateArray())ids.Add(m[0].GetString()!);
        }
        return ids;
    });
    // Only report carried ingredients and upgrade materials from a stable,
    // explicitly known inventory. Neither history nor gear is a stock count.
    internal static Dictionary<string,int>? MaterialsOnHand(JsonElement preparation)
    {
        var items=preparation.Part("inventory");
        if(!preparation.IsTrue("known")||items.ValueKind!=JsonValueKind.Array||items.GetArrayLength() is <1 or >4096)return null;
        var result=new Dictionary<string,int>(StringComparer.Ordinal);
        bool goods=false;
        foreach(var entry in items.EnumerateArray()){
            var raw=entry.Part("id");int count=entry.Num("quantity");
            if(count is <1 or >9999||raw.ValueKind!=JsonValueKind.Number||!raw.TryGetUInt32(out uint id))return null;
            if((id>>28)!=4)continue;
            goods=true;
            var key="g:"+(id&0x0fffffff).ToString(CultureInfo.InvariantCulture);
            if(!Materials.Value.Contains(key))continue;
            int sum=result.GetValueOrDefault(key)+count;
            if(sum>9999)return null;
            result[key]=sum;
        }
        return goods?result:null;
    }
    public static object ToPage(JsonElement sample)
    {
        var pos=sample.Part("position");
        var prep=sample.Part("preparation");var equipment=prep.Part("equipmentIds");
        var stock=MaterialsOnHand(prep);
        var runes=stock!=null?prep.Num("runes"):-1;
        return new{type="live",slot=sample.Num("saveSlot"),cycle=sample.Num("clearCount"),level=sample.Num("level"),
            map=sample.Str("map"),xyz=new[]{pos.GetProperty("x").GetSingle(),pos.GetProperty("y").GetSingle(),pos.GetProperty("z").GetSingle()},
            flags=sample.GetProperty("flags"),stock,runes,
            geometry=sample.Part("geometry").ValueKind==JsonValueKind.Object?(object)sample.Part("geometry"):new{},
            equipment=equipment.ValueKind==JsonValueKind.Array?(object)equipment:Array.Empty<int>()};
    }
    void Sync(JsonElement s,long now)
    {
        if(!Allowed(s,now)){Hold("等待本世界的角色读数");return;}
        int slot=s.Num("saveSlot"),cycle=s.Num("clearCount");
        var ui=s.Part("ui");var show=s.Part("presentation");var combat=s.Part("combat");
        var life=s.Num("hp",1);
        if(hp>0&&life<=0)nav.Death();
        hp=life;
        if(life<=0){Hold("等待重新出发");return;}
        if(Slot!=slot||Cycle!=cycle){Clear();Slot=slot;Cycle=cycle;lastPost=0;}
        lastGood=now;stale=false;Valid=true;
        InMenu=!ui.IsTrue("known")||ui.IsTrue("menuOpen")||show.IsTrue("hudHidden")||show.IsTrue("cutscene");
        InFight=combat.IsTrue("active")||show.IsTrue("bossBarVisible");
        if(nav.Enter(s.Str("map"))){
            preview=null;lastRoute=null;Cue=default;
            post(new{type="path",points=Array.Empty<int>(),target=Target});
        }
        nav.Hide(PanelOpen||InMenu);
        if(Target.Length>0)nav.Update(Target,s,revisit);
        if(now-lastPost>680){post(ToPage(s));lastPost=now;}
        Status=Target==""?(suggestion.Length>0?suggestion:"打开行旅选择目标"):nav.Suspended?"内存或磁盘余量偏低，暂缓寻路，空间恢复后自动继续":!nav.Connected?"等待连接地面标记":nav.Status;
        if(Target!=""&&Status.Length<2)Status="正在定位目标";
        Risk=Hazard=Target!=""?nav.Risk:"";
        if(string.IsNullOrWhiteSpace(Risk))Risk=storyRisk;
        EngineHint=Target!=""?nav.Hint:"";
        if(EngineHint.Contains('\\')||!EngineHint.Any(x=>x>=0x4e00&&x<=0x9fff))EngineHint="";
        if(EngineHint.Length>190)EngineHint=EngineHint[..190];
        if(nav.Route is {} route&&!ReferenceEquals(route,lastRoute)&&Target!=""){
            preview=null;
            lastRoute=route;
            var el=JsonSerializer.SerializeToElement(route);
            if(el.Part("points").ValueKind==JsonValueKind.Array&&el.Str("goalId")==((revisit>=0?"visit.return:":"")+Target)){
                preview=TrailPrompts.From(el);
                post(new{type="path",map=el.Str("map"),points=el.Part("points"),target=Target,actions=preview?.MapActions});
            }
        }else if(nav.Route==null&&lastRoute!=null){
            lastRoute=null;preview=null;
            post(new{type="path",points=Array.Empty<int>(),target=Target});
        }
        Cue=Valid&&Target!=""&&nav.Connected&&preview!=null?preview.Read(s,renderer.IsTrue("mounted")):default;
    }
    public void Tick()
    {
        long now=DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
        if(Finished)return;
        nav.CheckReserve(now);
        if(now>=nextCheck){
            nextCheck=now+550;
            if(!CheckProcess(now)){Interlocked.Exchange(ref unread,null);SendSignal();return;}
        }
        if(error!=null)Hold(error);
        else if(Interlocked.Exchange(ref unread,null) is string raw&&probe!=null&&renderer.ValueKind==JsonValueKind.Object){
            using var doc=JsonDocument.Parse(raw);
            Sync(doc.RootElement,now);
        }else if(probe!=null&&now-lastGood>3800)Hold(everAttached?"等待角色载入":"正在连接只读进度");
        SendSignal();
    }
    void SendSignal()
    {
        var key=$"{Status} {Target} {Risk} {EngineHint} {Cue.Message} {Valid} {nav.Connected} {nav.Style}";
        if(key==lastSignal)return;
        lastSignal=key;
        post(new{type="signal",ready=Valid,connected=nav.Connected,status=Status,risk=Risk,target=Target,hint=EngineHint,action=Cue.Message,
            style=nav.Style,active=Loaded,failed=error!=null, mounted=renderer.IsTrue("mounted")});
    }
    void StopProbe()
    {
        try{if(probe!=null&&!probe.HasExited)probe.Kill();}catch(Exception){}
    }
    public void Dispose()
    {
        Finished=true;StopProbe();probe?.Dispose();
        try{nav.Hide(true);nav.Clear();}finally{nav.Dispose();}
        game?.Dispose();launcher.Dispose();
    }
}
