#if ISOLATED_TEST
using System;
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
public static partial class RouteCore
{
    [DllImport("kernel32.dll",SetLastError=true)]
    static extern bool GetNamedPipeServerProcessId(Microsoft.Win32.SafeHandles.SafePipeHandle h,out uint pid);
    [UnmanagedCallersOnly]
    public static unsafe int Check(byte* data,int size,byte* destination,int capacity){
        byte[] result;
        try{result=Test();}
        catch(Exception e){result=JsonSerializer.SerializeToUtf8Bytes(new {ok=false,error=e.GetBaseException().ToString(),context=AppContext.BaseDirectory});}
        if(result.Length>capacity)return -1;
        result.AsSpan().CopyTo(new Span<byte>(destination,capacity));
        return result.Length;
    }
    static byte[] Test(){
        var dir=Program.AppDir;
        if(!File.Exists(Path.Combine(dir,"ATLAS_MOCK_ONLY"))||File.Exists(ground)||Directory.Exists(Path.Combine(dir,"memory-bin"))||
           Process.GetProcessesByName("eldenring").Length!=0||Process.GetProcessesByName("MemoryProbe").Length!=0||
           !string.Equals(Path.GetFileName(Environment.ProcessPath),"bridge.exe",StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("Isolated mock data only");
        if(!MemoryReserve.Ready())throw new InsufficientMemoryException();
        MemoryReserve.Localize();
        Directory.CreateDirectory(Path.Combine(dir,"ground-guide"));
        using var test=new Navigation();
        var watch=Install.Signals(test.WatchIds(),test.Locations);
        var staticWatch=Install.Signals(Array.Empty<string>());
        if(!watch.ToHashSet().SetEquals(staticWatch))throw new InvalidDataException("missing traversal signals: "+string.Join(",",watch.Except(staticWatch).Take(10)));
        using var all=JsonDocument.Parse(File.ReadAllBytes(Path.Combine(dir,"data","guides","world-marker-targets.json")));
        var nodes=all.RootElement.GetProperty("targets").EnumerateArray().ToLookup(e=>e.GetProperty("stepId").GetString()!);
        const string origin="native.grace.71005",uid="native.pickup.10007230";
        var source=nodes[origin].First();
        var start=source.GetProperty("position").Deserialize<float[]>()!;
        var block=source.Str("map");
        if(!test.Supports(uid))throw new InvalidDataException("destination");
        test.Enter(block);
        test.Hide(false);
        var flags=watch.Where(x=>!x.StartsWith("geo|")).ToDictionary(x=>x,x=>false);
        flags[source.Str("flag")]=true;
        JsonElement Sample(bool known=true,bool online=false,bool remote=false,long age=0)=>JsonSerializer.SerializeToElement(
            new{type="sample",at=DateTimeOffset.FromUnixTimeMilliseconds(Now-age),map=block,position=new{x=start[0],y=start[1],z=start[2]},
            flags,geometry=new{},ui=new{known=true,menuOpen=false},presentation=new{known=true,hudHidden=false,bossBarVisible=false},
            saveSlot=0,clearCount=0,session=new{known,online,remote},combat=new{known=true,active=false},hp=900,level=1});
        foreach(bool connected in new[]{false,true}){
            if(!LiveSession.Allowed(Sample(online:connected),Now)||
               LiveSession.Allowed(Sample(online:connected,remote:true),Now)||
               LiveSession.Allowed(Sample(known:false,online:connected),Now)||
               LiveSession.Allowed(Sample(online:connected,age:10000),Now))
                throw new InvalidDataException("local player checks");
        }
        using var pipe=new NamedPipeClientStream(".",Navigation.WireName,PipeDirection.In,PipeOptions.Asynchronous|PipeOptions.CurrentUserOnly);
        pipe.Connect(5000);
        if(!GetNamedPipeServerProcessId(pipe.SafePipeHandle,out var pid)||pid!=Environment.ProcessId)
            throw new InvalidOperationException("unexpected pipe");
        using var reader=new BinaryReader(pipe);
        var clock=Stopwatch.StartNew();
        while(clock.Elapsed.TotalSeconds<78){
            var json=JsonSerializer.Serialize(new{map=block,atMs=Now,state="ready",block=start,routeState="local_route_pending",hp=900,loadedMaps=new[]{block}});
            File.WriteAllText(Install.Status+".tmp",json);
            File.Move(Install.Status+".tmp",Install.Status,true);
            var live=Sample(online:true);
            if(!LiveSession.Allowed(live,Now))throw new InvalidDataException("message session blocked");
            test.Update(uid,live);
            if(test.Error.Length>0)throw new Exception(test.Error);
            var read=Task.Run(()=>{
                int n=reader.ReadInt32();if(n<20||n>262144)throw new InvalidDataException("length");
                return JsonDocument.Parse(reader.ReadBytes(n));
            });
            if(!read.Wait(3500))throw new TimeoutException("No v45 frame");
            using var frame=read.Result;
            var msg=frame.RootElement;
            if(msg.Num("schema")!=45)throw new InvalidDataException("schema");
            if(msg.IsTrue("enabled")&&msg.TryGetProperty("offlineRoute",out var route)&&route.ValueKind==JsonValueKind.Object&&
                route.Str("goalId")==uid&&route.Part("points").GetArrayLength()>=2){
                var pts=route.Part("points");
                if(!pts.EnumerateArray().All(row=>row.GetArrayLength()==3&&row.EnumerateArray().All(c=>float.IsFinite(c.GetSingle()))))
                    throw new InvalidDataException("3D coordinates");
                Capture(test,uid,-1,live);
                if(points.ValueKind!=JsonValueKind.Array||points.GetArrayLength()!=pts.GetArrayLength()||map!=block)
                    throw new InvalidDataException("Map preview route mismatch");
                using var first=JsonDocument.Parse(Reply(-1));
                using var next=JsonDocument.Parse(Reply(revision));
                if(first.RootElement.Part("points").GetArrayLength()<2||next.RootElement.Part("points").ValueKind!=JsonValueKind.Null)
                    throw new InvalidDataException("Map preview updates");
                return JsonSerializer.SerializeToUtf8Bytes(new{ok=true,localOnline=true,sessionGuards=true,schema=45,targets=test.Count,fields=test.FieldCount,watch=watch.Length,
                   goal=uid,map=block,points=pts.GetArrayLength(),ms=clock.ElapsedMilliseconds,context=AppContext.BaseDirectory});
            }
            Thread.Sleep(140);
        }
        throw new TimeoutException(test.Status+" "+test.Hint+" "+test.Error);
    }
}
#endif
