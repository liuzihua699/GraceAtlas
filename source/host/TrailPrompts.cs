using System;
using System.Collections.Generic;
using System.Text.Json;
using System.Numerics;
using System.Linq;
namespace GraceAtlas;

// Supplement the rendered ground line with a short look-ahead measured along the
// active 3D path. No camera assumptions. An adjacent floor is not a route match.
internal readonly record struct TrailCue(string Message,string? Button=null)
{
    public string Label(bool withButtons,bool sony)
    {
        if(string.IsNullOrEmpty(Message))return "";
        if(!withButtons||Button==null)return Message;
        string key=sony?(Button=="jump"?"×":"△"):(Button=="jump"?"A":"Y");
        return $"{Message}    [{key}]";
    }
}
internal sealed class TrailPrompts
{
    readonly record struct Change(float At,float End,string Kind,float Rise,bool Danger);
    readonly string map;
    readonly Vector3[] line;
    readonly float[] meters;
    readonly List<Change> events=new();
    readonly record struct Bend(float At,float Angle);
    readonly List<Bend> bends=new();
    internal List<object[]> MapActions {get;}=new();
    float? previous;
    static bool Vec(JsonElement el,out Vector3 p)
    {
        p=default;
        if(el.ValueKind!=JsonValueKind.Array||el.GetArrayLength()!=3)return false;
        static float F(JsonElement x)=>x.ValueKind==JsonValueKind.Number&&x.TryGetSingle(out var v)&&Math.Abs(v)<100000?v:float.NaN;
        p=new(F(el[0]),F(el[1]),F(el[2]));
        return float.IsFinite(p.LengthSquared());
    }
    // Generated from named, directional movement records by source/content/ledge.py.
    readonly record struct Link(Vector3 Start,Vector3 End,string Name,string Source);
    static class Steps
    {
        internal static readonly Dictionary<string,List<Link>> ByMap=new();
        internal static readonly HashSet<string> Known=new();
        static Steps()
        {
            using var stream=typeof(TrailPrompts).Assembly.GetManifestResourceStream("GraceAtlas.verified-actions.json")!;
            using var doc=JsonDocument.Parse(stream);
            foreach(var row in doc.RootElement.EnumerateArray()){
                string world=row[0].GetString()!;
                if(!Vec(row[1],out var a)||!Vec(row[2],out var b))throw new FormatException("Invalid waypoint.");
                var link=new Link(a,b,row[3].GetString()!,row[4].GetString()!);
                if(!ByMap.TryGetValue(world,out var list))ByMap[world]=list=new();
                list.Add(link);Known.Add(link.Name);
            }
        }
    }
    internal static string DescribeStep(string map,string kind,Vector3 a,Vector3 b)
    {
        bool ride=kind is "lift" or "lift_a" or "lift_b";
        bool fall=kind is "drop" or "drop_move" or "ledge_check" or "collapse";
        bool mount=kind is "mount_jump" or "torrent_jump";
        bool coded=Steps.Known.Contains(kind);
        if(!ride&&!fall&&!coded&&!mount&&kind!="jump"&&kind!="walk_gap")return kind=="step_jump"&&a.Y-b.Y>13?"ledge_check":kind;
        static bool Near(Vector3 p,Vector3 q)=>Vector3.DistanceSquared(p,q)<.0256f;
        if(Steps.ByMap.TryGetValue(map,out var list)){
            foreach(var link in list){
                if((kind==link.Name||link.Source=="roof"&&kind=="walk_gap"||link.Source is not ("ride" or "roof")&&fall||(link.Source is "ride" or "cage")&&ride||link.Source=="run"&&kind=="jump"||link.Source=="wind"&&mount)
                    &&Near(a,link.Start)&&Near(b,link.End))return link.Name;
            }
        }
        return coded||(fall||mount||kind=="jump")&&a.Y-b.Y>13?"ledge_check":kind;
    }
    public static TrailPrompts? From(JsonElement record)
    {
        var points=record.Part("points");var steps=record.Part("actions");
        var world=record.Str("map");
        if(world.Length!=12||points.ValueKind!=JsonValueKind.Array||points.GetArrayLength() is <2 or >55000||
           steps.ValueKind is not (JsonValueKind.Array or JsonValueKind.Undefined or JsonValueKind.Null))return null;
        var line=new Vector3[points.GetArrayLength()];
        int i=0;foreach(var p in points.EnumerateArray())if(!Vec(p,out line[i++]))return null;
        var r=new TrailPrompts(world,line);
        int cursor=0;
        if(steps.ValueKind==JsonValueKind.Array)foreach(var a in steps.EnumerateArray().Take(850))
        {
            // Numeric indices are stored only in the synthetic sample library.
            int j,k;string kind;
            if(a.ValueKind==JsonValueKind.Array&&a.GetArrayLength()==3&&
               a[0].ValueKind==JsonValueKind.Number&&a[1].ValueKind==JsonValueKind.Number&&a[2].ValueKind==JsonValueKind.String&&
               a[0].TryGetInt32(out j)&&a[1].TryGetInt32(out k))
                kind=a[2].GetString()!;
            else{
                kind=a.Str("kind",58);
                if(kind==""||!Vec(a.Part("from"),out var x)||!Vec(a.Part("to"),out var y))continue;
                j=r.Match(x,cursor);if(j<0)continue;
                k=r.Match(y,j);if(k<0)continue;
            }
            if(j<0||k<j||k>=line.Length||kind=="recorded_walk")continue;
            kind=DescribeStep(world,kind,line[j],line[k]);
            if(kind=="walk_gap")continue;
            r.MapActions.Add(new object[]{j,k,kind});
            r.events.Add(new(r.meters[j],r.meters[k],kind,line[k].Y-line[j].Y,a.IsTrue("damageExpected")));
            cursor=j;
        }
        r.FindBends();
        r.events.Sort((a,b)=>a.At.CompareTo(b.At));
        return r;
    }
    TrailPrompts(string world,Vector3[] pts)
    {
        map=world;line=pts;meters=new float[line.Length];
        for(int i=1;i<line.Length;i++)meters[i]=meters[i-1]+Vector3.Distance(line[i-1],line[i]);
    }
    Vector3 Along(float at)
    {
        if(at<=0)return line[0];
        if(at>=meters[^1])return line[^1];
        int j=Array.BinarySearch(meters,at);
        if(j>=0)return line[j];
        j=~j;
        return Vector3.Lerp(line[j-1],line[j],(at-meters[j-1])/Math.Max(.0001f,meters[j]-meters[j-1]));
    }
    // Use a short length either side of the corner. Consecutive raw vertices are
    // often only centimetres apart on stairs or the edge of a navigable polygon.
    void FindBends()
    {
        bool outdoors=map.StartsWith("m60_")||map.StartsWith("m61_");
        float span=outdoors?7:4;
        for(int k=1;k+1<line.Length;k++){
            float at=meters[k];
            if(at<span*.7f||meters[^1]-at<span*.7f)continue;
            var u=line[k]-Along(at-span);var v=Along(at+span)-line[k];
            if(Math.Abs(u.Y)>span*.54f||Math.Abs(v.Y)>span*.54f)continue;
            u.Y=v.Y=0;
            if(Math.Min(u.Length(),v.Length())<.62f*span)continue;
            float angle=MathF.Atan2(u.Z*v.X-u.X*v.Z,Vector3.Dot(u,v))*180/MathF.PI;
            if(Math.Abs(angle)<(outdoors?53:48))continue;
            if(bends.Count>0&&at-bends[^1].At<span*.95f){
                if(Math.Abs(angle)>Math.Abs(bends[^1].Angle))bends[^1]=new(at,angle);
            }else bends.Add(new(at,angle));
        }
    }
    int Match(Vector3 p,int start)
    {
        int best=-1;float score=2.25f;
        for(int i=start;i<line.Length;i++){
            float d=Vector3.DistanceSquared(p,line[i]);
            if(d<score){score=d;best=i;if(d<.0025f)break;}
        }
        return best;
    }
    public TrailCue Read(JsonElement s,bool mounted=false)
    {
        var loc=s.Part("position");var current=s.Str("map");
        var p=new Vector3(loc.GetProperty("x").GetSingle(),loc.GetProperty("y").GetSingle(),loc.GetProperty("z").GetSingle());
        if(current.StartsWith("m60_")||current.StartsWith("m61_")){
            if(current.Length!=12||!int.TryParse(current.AsSpan(10),out var code)||(code&15)>2)return default;
            var (world,pt)=StudyRoutes.Global(current,[p.X,p.Y,p.Z]);
            current=world;p=new(pt[0],pt[1],pt[2]);
        }
        return Check(current,p,mounted);
    }
    internal TrailCue Check(string current,Vector3 p,bool mounted=false)
    {
        if(!StudyRoutes.SameFrame(map,current)||!float.IsFinite(p.LengthSquared())){previous=null;return default;}
        float best=19,where=-1,conflict=float.PositiveInfinity;
        for(int i=1;i<line.Length;i++)
        {
            var edge=line[i]-line[i-1];float len=edge.LengthSquared();if(len<.00001f)continue;
            float t=Math.Clamp(Vector3.Dot(p-line[i-1],edge)/len,0,1);
            var off=line[i-1]+t*edge-p;
            if(Math.Abs(off.Y)>2.3f)continue;
            float raw=off.LengthSquared()+off.Y*off.Y;
            if(raw>18)continue;
            float at=meters[i-1]+(meters[i]-meters[i-1])*t;
            float score=raw+(previous is float prev?Math.Min(1.6f,Math.Abs(at-prev)*.04f):0);
            if(score<best){
                if(where>=0&&Math.Abs(at-where)>10)conflict=Math.Min(conflict,best);
                best=score;where=at;
            }else if(Math.Abs(at-where)>10)conflict=Math.Min(conflict,score);
        }
        if(where<0){previous=null;return default;}
        previous=where;
        foreach(var act in events){
            if(where>act.End+.15f||act.End>act.At+.6f&&where>act.At+(act.End-act.At)*.65f)continue;
            float gap=act.At-where;if(gap>25)break;
            var text=gap<1.8f?"眼前":$"前方约 {MathF.Round(gap)} 米";
            var up=act.Rise>0;
            if(!up&&act.Rise< -13&&act.Kind is "spring" or "spiritspring" or "torrent_spring_drop" or "spring_landing")
                return new($"{text} · 先确认下方气流，骑灵马对准中心");
            if(act.Danger)return new($"{text} · 可能受伤，先核对落点和血量");
            TrailCue result=act.Kind switch{
                "jump"=>new($"{text} · 跳过缺口","jump"),
                "step_jump"=>new($"{text} · 越过台阶","jump"),
                "mount_jump" or "torrent_jump"=>new($"{text} · 骑马跳跃","jump"),
                "spiritspring" or "spring"=>new($"{text} · 骑马使用灵魂气流","jump"),
                "ladder"=>new($"{text} · {(up?"上":"下")}梯子","use"),
                "door"=>new($"{text} · 检查门或机关","use"),
                "lift" or "lift_a" or "lift_b"=>new($"{text} · 确认升降机已到位"),
                "collapse"=>new($"{text} · 等脚下地板塌落，切勿跳下"),
                "spring_landing"=>new($"{text} · 骑灵马对准下方气流，勿徒步跃下"),
                "sill"=>new($"{text} · 对准双柱间的窗台，助跑起跳"),
                "guillotine"=>new($"{text} · 等铡刀落稳，从侧面站上刀背"),
                "rising_floor"=>new($"{text} · 留意头顶尖刺，及时离开升降地板"),
                "wheel"=>new($"{text} · 等水车平台到位，留意出口高度"),
                "spike_board"=>new($"{text} · 等钉板停稳，认准无刺的顶面"),
                "cage_roof"=>new($"{text} · 等吊碗靠近，先认准下方铁笼顶"),
                "jar_floor"=>new($"{text} · 从铁笼顶确认下方壶房落点"),
                "jar_board"=>new($"{text} · 等吊壶到位，看准大壶内的落点"),
                "lift_roof"=>new($"{text} · 站在升降梯顶上随梯上升，停稳再跳到墙边"),
                "jar_lift"=>new($"{text} · 站稳在大壶内，等升到顶再离开"),
                "bowl_pillar"=>new($"{text} · 等吊碗靠近，看准断柱石台"),
                "column_floor"=>new($"{text} · 从断柱角落看准下方暗道"),
                "bowls"=>new($"{text} · 等吊碗靠近，逐层确认落脚处"),
                "beam"=>new($"{text} · 走到横梁机关处等它塌落，勿跳"),
                "dragon_pit"=>new($"{text} · 认准龙洞留言与火盆，勿在别处跳"),
                "horn_pit"=>new($"{text} · 认准牛头双角之间的紫雾入口"),
                "hall_wind"=>new($"{text} · 确认洞口的白色风柱后再骑马下行"),
                "ledge_check"=>new($"{text} · 大落差，先停下核对机关，勿跳"),
                "drop_move" or "drop" or "torrent_spring_drop"=>new($"{text} · 下落前先看清落脚点"),
                "teleport" or "waygate"=>new($"{text} · 确认传送目的地","use"),
                _=>default
            };
            if(!string.IsNullOrEmpty(result.Message))return result;
        }
        // The player's camera can point anywhere. Describe the bend in travel
        // order, suppressing ambiguous crossings and neighbouring ledges.
        if(conflict<best+.85f||best>7.5f)return default;
        foreach(var bend in bends){
            float gap=bend.At-where;
            if(gap<-.4f)continue;
            if(gap>(mounted?32:16))break;
            if(events.Any(e=>e.At<=bend.At+2&&e.End>=where-.8f))continue;
            string turn=Math.Abs(bend.Angle)>144?"折返":bend.Angle<0?"左转":"右转";
            return new(gap<=1.6f?$"沿引导线{turn}":$"沿线约 {MathF.Round(gap)} 米后{turn}");
        }
        return default;
    }
}
