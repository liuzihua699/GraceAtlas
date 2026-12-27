using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Text;
using System.Text.Json;

namespace GraceAtlas;

/// <summary>
/// The portable WitcherGuide release contains an offline ERNav client and the matching
/// v45 renderer protocol in the GuideTestHud assembly. We load that assembly as a library.
/// Never invoke its Main, an installer, a launcher or a save utility. Bind to a pinned
/// release and check each interface so an incompatible update fails explicitly.
/// </summary>
internal sealed class Navigation:IDisposable
{
    readonly Assembly engine;
    object? bridge;
    string? desiredStyle;
    string area="";
    long nextReserveCheck,goodSince;
    bool suspended;
    public bool Suspended=>suspended;
    readonly Type bridgeType,stepType,anchorType;
    readonly Dictionary<string,Install.Field> fields;
    readonly Dictionary<string,object> steps=new(StringComparer.Ordinal);
    readonly Dictionary<string,object[]> anchors=new(StringComparer.Ordinal);
    readonly Dictionary<string,MethodInfo> api=new(StringComparer.Ordinal);
    readonly FieldInfo lastRoute;
    public const string WireName="EldenGuideWorldMarkers-v45";
    public int Count=>steps.Count;
    public int FieldCount=>fields.Count;
    public IEnumerable<Install.Field> Locations=>fields.Values;
    public bool IsLimited(string id)=>fields.TryGetValue(id,out var x)&&x.Limited!=null;
    static readonly string[] styles={"starry_grace","grace_guidance","grace_particles","cyan_arrows","off"};
    public static string[] Styles=>styles;
    public bool Supports(string id)=>steps.ContainsKey(id)||fields.ContainsKey(id);
    static string Dir=>Program.AppDir;
    static string Data(string file)=>Path.Combine(Dir,"data","guides",file);
    Type Resolve(string name)=>engine.GetType("GuideTestHud."+name,true)!;
    public Navigation()
    {
        var config=Path.Combine(Dir,"world-markers-settings.json");
        if (!File.Exists(config))
        {
            var defaults=new {enabled=true,mode="targets",routeStyle="starry_grace",
                arrowScale=0.55,arrowCount=80,localNavigation=true,nearbyItems=false,
                pathDots=true,complexTerrainOnly=false};
            File.WriteAllText(config,JsonSerializer.Serialize(defaults));
        }
        engine=Assembly.LoadFrom(Path.Combine(Dir,"hud-bin","GuideTestHud.dll"));
        bridgeType=Resolve("WorldMarkerBridge");stepType=Resolve("GuideStep");
        if (bridgeType.GetMethod("EnsureBackend")!=null)
            throw new InvalidDataException("导航依赖需要离线便携版本。");
        foreach(var name in new[]{"SetTargets","SetReturnTarget","SetExternalHidden","TraversalWatchIds","ClearTargets","SetRouteDisplayMode","NotifyPlayerDeath"})
            api.Add(name,bridgeType.GetMethod(name)??throw new MissingMethodException(name));
        lastRoute=bridgeType.GetField("LastRoute")??throw new MissingFieldException("LastRoute");
        Resolve("UiI18n").GetMethod("SetManualLanguage")!.Invoke(null,[false,Dir,null]);
        using var library=JsonDocument.Parse(File.ReadAllBytes(Data("library.json")));
        using var coords=JsonDocument.Parse(File.ReadAllBytes(Data("world-marker-targets.json")));
        var valid=coords.RootElement.GetProperty("targets").EnumerateArray()
            .ToLookup(t=>t.GetProperty("stepId").GetString()!,StringComparer.Ordinal);
        anchorType=Resolve("VisitAnchor");
        fields=Install.ReadFields();
        foreach(var module in library.RootElement.GetProperty("modules").EnumerateArray())
        foreach(var s in module.GetProperty("steps").EnumerateArray())
        {
            if (s.GetProperty("status").GetString()!="ready")continue;
            var id=s.GetProperty("id").GetString()!;
            if(!valid.Contains(id))continue;
            steps.Add(id,s.Deserialize(stepType)!);
            anchors.Add(id,valid[id].Select(t=>Activator.CreateInstance(anchorType,
                id,s.GetProperty("title").GetString(),t.GetProperty("map").GetString(),
                t.GetProperty("position").Deserialize<float[]>())!).ToArray());
        }
        if(Count<5000)throw new InvalidDataException("三维点位库不完整。");
        bridge=Activator.CreateInstance(bridgeType)!;
    }
    object? Call(string name,params object?[] args)=>bridge==null?null:api[name].Invoke(bridge,args);
    string Text(string property)=>bridge==null?"":bridgeType.GetProperty(property)?.GetValue(bridge)?.ToString()??"";
    public bool Connected=>Text("Connected")=="True";
    public string Status=>Text("NavigationStatus");
    public string Hint=>Text("RouteHint");
    public string Risk=>Text("DamageExpectedWarning");
    public string Style=>bridge==null?(desiredStyle??styles[0]):Text("RouteDisplayMode");
    public string Error=>Text("LastError");
    public string[] WatchIds()=>(string[])Call("TraversalWatchIds")!;
    public void Clear()=>Call("ClearTargets");
    public void StyleTo(string style)
    {
        if(!styles.Contains(style))throw new ArgumentException("未知引导线样式");
        desiredStyle=style;
        if(style!=Style)Call("SetRouteDisplayMode",style);
    }
    public void Hide(bool hidden)=>Call("SetExternalHidden",hidden);
    public void Death()=>Call("NotifyPlayerDeath");
    public void Update(string id,JsonElement sample,int revisit=-1)
    {
        if(bridge==null)return;
        if(fields.TryGetValue(id,out var dest)){
            if(!anchors.TryGetValue(id,out var cached))
                anchors[id]=cached=[Activator.CreateInstance(anchorType,id,dest.Name,dest.Map,dest.Pos)!];
            Call("SetReturnTarget",cached[0],sample);
            return;
        }
        if(id==""||!steps.TryGetValue(id,out var step)){Clear();return;}
        if(revisit>=0&&revisit<anchors[id].Length)
        {
            Call("SetReturnTarget",anchors[id][revisit],sample);
            return;
        }
        var targets=Array.CreateInstance(stepType,1);
        targets.SetValue(step,0);
        Call("SetTargets",targets,sample,null);
    }
    public object? Route=>bridge==null?null:lastRoute.GetValue(null);
    // Retain the target, guide, controller and read-only progress during a
    // resource shortage. Dispose only our renderer connection and its planner.
    // Wait for 30 seconds of stable headroom before warming a replacement.
    // Outdoor tile changes share one frame. Entering an interior or a
    // different world needs a fresh planner. Retain the active route in
    // LiveSession, including a manually selected return point and style.
    internal static string Frame(string map)
    {
        if(map.Length!=12||map[0]!='m')return "";
        if(map.StartsWith("m60_")||map.StartsWith("m61_"))return map[..3];
        return map[..9];
    }
    void RestoreBridge()
    {
        bridge=Activator.CreateInstance(bridgeType)!;
        Hide(true);suspended=false;
        if(desiredStyle!=null&&styles.Contains(desiredStyle))StyleTo(desiredStyle);
    }
    public bool Enter(string map)
    {
        var next=Frame(map);
        if(next==""||next==area)return false;
        bool replacing=area.Length>0&&bridge!=null&&!suspended;
        area=next;
        if(!replacing)return false;
        desiredStyle=Style;
        Hide(true);Clear();Dispose();RestoreBridge();
        return true;
    }
    public void CheckReserve(long now)
    {
        if(now<nextReserveCheck)return;
        nextReserveCheck=now+700;
        Reserve(now,MemoryReserve.Ready(live:!suspended));
    }
    internal void Reserve(long now,bool safe)
    {
        if(!safe){
            goodSince=0;
            if(suspended)return;
            desiredStyle=Style;
            Hide(true);Clear();suspended=true;
            Dispose();
            return;
        }
        if(!suspended)return;
        if(goodSince==0)goodSince=now;
        if(now-goodSince<30000)return;
        RestoreBridge();
    }
    public void Dispose(){
        var old=bridge;bridge=null;
        if(old!=null)((IDisposable)old).Dispose();
    }
}
