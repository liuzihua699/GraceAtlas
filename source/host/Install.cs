using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Win32;
namespace GraceAtlas;

internal static class Install
{
    public static string Root=>Path.GetFullPath(Path.Combine(Program.Home,".."));
    public static string GamePage=>Path.Combine(Program.Home,"data","game-panel.html");
    public static string Page=>Path.Combine(Root,"艾尔登法环·赐福行旅.html");
    public static string ME3=>Path.Combine(Root,"me3","bin","me3.exe");
    public static string Profile=>Path.Combine(Root,"GraceAtlas.me3");
    public static string Probe=>Path.Combine(Program.AppDir,"memory-bin","MemoryProbe.exe");
    public static string Status=>Path.Combine(Program.AppDir,"ground-guide","native-status.json");
    public static string Watch=>Path.Combine(Program.AppDir,"data","grace-atlas-watch.json");
    public static string Book=>Path.Combine(Program.Home,"data","book.json");
    public static string Collection=>Path.Combine(Program.Home,"data","collection.json");
    public record Field(string Id,string Map,float[] Pos,string Name,string? Limited=null);
    public static IEnumerable<JsonElement> Destinations(JsonElement root)
    {
        foreach(var row in root.GetProperty("rows").EnumerateArray())yield return row;
        if(root.TryGetProperty("stops",out var stops))
            foreach(var row in stops.EnumerateArray())if(!row.IsTrue("previewOnly"))yield return row;
    }
    public static Dictionary<string,Field> ReadFields()
    {
        using var j=JsonDocument.Parse(File.ReadAllBytes(Collection));
        var root=j.RootElement;
        if(root.Num("base")!=5630)throw new InvalidDataException("图鉴数据与地图版本不同。");
        var names=root.Part("rows").EnumerateArray().ToDictionary(e=>e.Str("id"),e=>e.Str("name"));
        var result=new Dictionary<string,Field>(StringComparer.Ordinal);
        var checkId=new Regex(@"^[A-Za-z0-9_.\-]{2,125}$",RegexOptions.CultureInvariant);
        var checkMap=new Regex(@"^m\d\d_\d\d_\d\d_\d\d$",RegexOptions.CultureInvariant);
        foreach(var a in root.Part("fields").EnumerateArray()){
            var id="atlas."+a[0].GetString()!.Replace(':','.');
            var map=a[1].GetString()!;var pos=a[2].Deserialize<float[]>()!;
            var name=names.GetValueOrDefault(a[5].GetString()!)??a[6].GetString()!;
            if(!checkId.IsMatch(id)||!checkMap.IsMatch(map)||pos.Length!=3||
               !pos.All(v=>float.IsFinite(v)&&Math.Abs(v)<100000)||name.Length is <1 or >120)
                throw new InvalidDataException("图鉴点位格式错误。");
            var code=a[0].GetString()!;
            string? limited=a[7].GetInt32()==1&&code.StartsWith("g."+map+":",StringComparison.Ordinal)?code.Substring(2):null;
            result.Add(id,new Field(id,map,pos,name,limited));
        }
        var entryFile=Path.Combine(Program.Home,"data","entrances.json");
        if(File.Exists(entryFile)){
            using var data=JsonDocument.Parse(File.ReadAllBytes(entryFile));
            foreach(var e in Destinations(data.RootElement)){
                string id="atlas.entry."+e.Str("id"),map=e.Str("map"),name=e.Str("name");
                var xyz=e.GetProperty("xyz").Deserialize<float[]>()!;
                if(!checkId.IsMatch(id)||!checkMap.IsMatch(map)||xyz.Length!=3||
                   !xyz.All(x=>float.IsFinite(x)&&Math.Abs(x)<100000)||name.Length is <1 or >120)
                    throw new InvalidDataException("地图入口格式错误。");
                if(id.StartsWith("atlas.entry.near-",StringComparison.Ordinal)){
                    if(!result.TryGetValue(e.Str("objective"),out var marker)||!marker.Id.StartsWith("atlas.g.",StringComparison.Ordinal))
                        throw new InvalidDataException("采集点不匹配。");
                    var (a,p)=StudyRoutes.Global(map,xyz);
                    var (b,q)=StudyRoutes.Global(marker.Map,marker.Pos);
                    double dy=q[1]-p[1],distance=Math.Sqrt(p.Zip(q,(u,v)=>(u-v)*(u-v)).Sum());
                    double range=id is "atlas.entry.near-9527" or "atlas.entry.near-20671" or "atlas.entry.near-21553" or "atlas.entry.near-21554"?13.24:10.44;
                    if(a!=b||distance<.26||distance>range||Math.Abs(dy)>6.16||
                        Math.Abs(distance-e.GetProperty("gap").GetDouble())>.015||Math.Abs(dy-e.GetProperty("dy").GetDouble())>.015)
                        throw new InvalidDataException("采集点与停步位置的距离不一致。");
                }
                result.Add(id,new Field(id,map,xyz,name));
            }
        }
        return result;
    }
    public static string Hash(string filename)
    {
        using var f=File.OpenRead(filename);
        return Convert.ToHexString(SHA256.HashData(f));
    }
    public static readonly string[] Builds={
        "F9118FEA2CFD8FA3901E8060BFADB1552CB2471771DED8A5B662C4E298FFB328",
        "1A3547101327F65D0C76DA2F9190AC0AA66871EA42BAE2AECC61E11A8B597891"
    };
    static IEnumerable<string> GameFiles()
    {
        var reg=Registry.CurrentUser.OpenSubKey(@"SOFTWARE\Valve\Steam",false);
        var steam=reg?.GetValue("SteamPath") as string;
        reg?.Dispose();
        var libraries=new List<string>();
        if(!String.IsNullOrEmpty(steam))
        {
            var list=Path.Combine(steam,"steamapps","libraryfolders.vdf");
            if(File.Exists(list))
            {
                foreach(var l in File.ReadLines(list))
                {
                    var m=Regex.Match(l,"^\\s*\"path\"\\s*\"(?<path>[^\"]+)\"");
                    if(m.Success)libraries.Add(m.Groups["path"].Value.Replace(@"\\",@"\"));
                }
            }
            libraries.Add(steam);
        }
        libraries.Add(Path.Combine(Path.GetPathRoot(Root)!,"SteamLibrary"));
        return libraries.Distinct(StringComparer.OrdinalIgnoreCase)
            .Select(lib=>Path.GetFullPath(Path.Combine(lib,"steamapps","common","ELDEN RING","Game","eldenring.exe")))
            .Where(File.Exists);
    }
    public record Game(string Path,string Hash);
    static void Require(string name)
    {
        if(!File.Exists(name))throw new FileNotFoundException("缺少文件 "+Path.GetFileName(name)+"。请保留完整的赐福行旅目录。");
    }
    static JsonElement manifest;
    static readonly Dictionary<string,int> Minimum=new(){
        ["steps"]=5600,["items"]=2700,["extra"]=17600,["videos"]=146,["examples"]=14
    };
    internal static bool Matches(JsonElement expected,JsonElement received)
        =>expected.Num("schema")==2&&Minimum.All(e=>expected.Num(e.Key)>=e.Value&&expected.Num(e.Key)==received.Num(e.Key));
    internal static bool Ready(JsonElement msg)=>Matches(manifest,msg);
    public static void GuideCheck(bool inGame=false)
    {
        string filePath=inGame?GamePage:Page;
        var engineManifest=Path.Combine(Program.AppDir,"data","guides","content-release.json");
        Require(engineManifest);
        if(Hash(engineManifest)!="0445912560588EC6386B924DE03575EDF3D678827CB5058661664941FEDDCAC5")
            throw new InvalidDataException("导航清单与本版赐福行旅不匹配。请保留同一版本的本地导航文件。");
        Require(filePath);
        if(!File.ReadLines(filePath,Encoding.UTF8).Take(5).Any(x=>x.Contains("GraceAtlas-v2")))throw new InvalidDataException("攻略文件版本不匹配。");
        Require(Book);Require(Collection);
        var indexFile=Path.Combine(Program.Home,"data",inGame?"game-manifest.json":"page-manifest.json");
        Require(indexFile);
        using var input=JsonDocument.Parse(File.ReadAllBytes(indexFile));
        var page=input.RootElement;
        if(!Matches(page,page)||Hash(filePath)!=page.Str("html"))
            throw new InvalidDataException("HTML 与当前安装包不匹配，请保留同一版页面与 GraceAtlas 文件夹。");
        foreach(var file in new[]{"book","collection","entrances","videos","samples"}){
            var name=Path.Combine(Program.Home,"data",file+".json");
            Require(name);
            if(Hash(name)!=page.Str(file+"SHA"))throw new InvalidDataException("攻略数据版本不同，请确认 "+file+".json 与当前页面对应。");
        }
        manifest=page.Clone();
        _=Microsoft.Web.WebView2.Core.CoreWebView2Environment.GetAvailableBrowserVersionString();
    }
    public static Game Validate()
    {
        GuideCheck(true);_ = ReadFields();Require(Profile);Require(ME3);
        Require(Path.Combine(Root,"me3","bin","me3_mod_host.dll"));
        const string preset="""
profileVersion = "v1"
start_online = false

[[supports]]
game = "eldenring"

[[natives]]
path = 'GraceAtlas\engine\WitcherGuide\app\ground-guide\elden_ground_guide.dll'
""";
        if(File.ReadAllText(Profile).ReplaceLineEndings("\n").Trim()!=preset.ReplaceLineEndings("\n").Trim())
            throw new InvalidDataException("离线配置已改变。请使用随附的 GraceAtlas.me3 文件。");
        var components=new Dictionary<string,string>{
            ["ground-guide/elden_ground_guide.dll"]="A8BE92B7A26FCD35B75CF6013E882B8C93A3A211DA3DF09BC2CD9726740F0D45",
            ["hud-bin/GuideTestHud.dll"]="6EB42913E4D72C4352CEC37FB73E8E625570B3C6D3D3D861E3074623E1ECB1B4",
            ["memory-bin/MemoryProbe.exe"]="B2618B16972C01E97B4BC3D70C3F5DC9591CC07B38E3C11FFBF7125891D5AB77",
            ["memory-bin/MemoryProbe.dll"]="8DF2FF801762FA00AD4D5098F72B3B88BFFA10C8807C6307821DFAF5B9A5DC43"
        };
        foreach(var (path,expected) in components)
        {
            var file=Path.Combine(Program.AppDir,path);Require(file);
            if(Hash(file)!=expected)throw new InvalidDataException("不兼容的导航组件 "+path);
        }
        foreach(var file in new[]{"python313/python.exe","navigation/route_server.py","data/guides/world-marker-targets.json",
            "data/guides/library.json","data/navmesh/m10_00_00_00.nvmb"})Require(Path.Combine(Program.AppDir,file));
        var game=GameFiles().FirstOrDefault()??throw new FileNotFoundException("找不到 Steam 库中的艾尔登法环。请先检查本机安装路径。");
        var hash=Hash(game);
        if(!Builds.Contains(hash))throw new InvalidDataException("游戏版本不在导航组件支持的版本中。本次不启动游戏。局外 HTML 仍可用。");
        return new Game(game,hash);
    }
    public static Process StartGame()
    {
        var ps=Process.GetProcessesByName("eldenring");
        foreach(var p in ps)p.Dispose();
        if(ps.Length>0)throw new InvalidOperationException("游戏正在运行。本次没有加载模组。请在退出游戏后再启动离线 3D 版。");
        var proc=new ProcessStartInfo(ME3){WorkingDirectory=Root,UseShellExecute=false,CreateNoWindow=true,WindowStyle=ProcessWindowStyle.Hidden};
        MemoryReserve.ParentEnvironment(proc);
        foreach(var a in new[]{"launch","-g","eldenring","-p",Profile})proc.ArgumentList.Add(a);
        return Process.Start(proc)??throw new Exception("ME3 未能启动。");
    }
    public static string[] Signals(string[] nav,IEnumerable<Field>? fields=null)
    {
        using var doc=JsonDocument.Parse(File.ReadAllBytes(Book));
        var root=doc.RootElement;
        // The probe rejects an entire near-field sample if it contains even one
        // unrecognised geometry identity. Request only its own catalogued nodes.
        using var geometry=JsonDocument.Parse(File.ReadAllBytes(Path.Combine(Program.AppDir,"data","guides","geometry-nodes.json")));
        var known=geometry.RootElement.EnumerateArray().Select(x=>x.GetProperty("id").GetString()!).ToHashSet(StringComparer.Ordinal);
        var limited=(fields??ReadFields().Values).Where(x=>x.Limited!=null&&known.Contains(x.Limited)).Select(x=>"geo|"+x.Limited);
        var all=nav.Concat(limited).Concat(root.GetProperty("signals").EnumerateArray().Select(k=>k.ToString()))
            .Concat(JsonSerializer.Deserialize<string[]>(File.ReadAllBytes(Path.Combine(Program.AppDir,"data","live-flag-ids.json")))!)
            .Concat(root.GetProperty("nodes").EnumerateArray().Select(n=>n.GetProperty("test"))
                .Where(r=>r[0].GetString()=="geo").Select(r=>"geo|"+r[1].GetString()))
            .Concat(root.GetProperty("nodes").EnumerateArray().SelectMany(n=>n.TryGetProperty("places",out var places)?
                places.EnumerateArray().Select(a=>a[0].ToString()):Array.Empty<string>()))
            .Concat(new[]{"11108548","1035429211","11108549","50","6001","60110","60120","60830"})
            .Distinct().ToArray();
        if(all.Any(x=>x.StartsWith("geo|",StringComparison.Ordinal)&&!known.Contains(x[4..])))
            throw new InvalidDataException("本地采集目录与攻略版本不一致。");
        if(all.Length>8180||all.Any(x=>!uint.TryParse(x,out _)&&!Regex.IsMatch(x,@"^geo\|m\d\d_\d\d_\d\d_\d\d:\d+:\d+$")))
            throw new InvalidDataException("进度表超出可读取范围。");
        return all;
    }
}
