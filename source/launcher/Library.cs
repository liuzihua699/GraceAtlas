using System.Diagnostics;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Tomlyn;
using Tomlyn.Model;

namespace Limgrave;

internal enum Kind { Native, Package }

internal sealed record Mod(string Name, string Location, Kind Type, bool Enabled = true,
    int? Delay = null, string? PackageId = null, string? ManagedRoot = null)
{
    public string Leaf => Path.GetFileName(Path.TrimEndingDirectorySeparator(Location));
    public bool Missing => Type == Kind.Native ? !File.Exists(Location) : !Directory.Exists(Location);
    public string Key => $"{Type}|{Path.TrimEndingDirectorySeparator(Location)}";
    public string? Panel => Type == Kind.Native && new[]{"GraceAtlas.dll","GraceGuide.dll","QuestTracker.dll"}
        .Contains(Leaf, StringComparer.OrdinalIgnoreCase) ? Leaf : null;
    public bool Regulation => Type == Kind.Package && File.Exists(Path.Combine(Location, "regulation.bin"));
}

internal sealed class Library
{
    public string Root { get; }
    public string Data => Path.Combine(Root, "Launcher", "State");
    public string Packages => Path.Combine(Root, "Launcher", "Mods");
    public string Loader => Path.Combine(Root, "me3", "bin", "me3.exe");
    public string Original => Path.Combine(Root, "Messages-Atlas.me3");
    public string Profile => Path.Combine(Data, "Active.me3");
    public string Settings => Path.Combine(Data, "Mods.json");
    public Mod[] Defaults { get; }
    public string Warning { get; private set; } = "";
    public static readonly StringComparer CI = StringComparer.OrdinalIgnoreCase;
    private static readonly Encoding Utf8 = new UTF8Encoding(false, true);
    private static readonly JsonSerializerOptions Json = new() { WriteIndented=true,
        Encoder=System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping };
    private sealed record Entry(string Name, string Path, Kind Type, bool Enabled, int? Delay, string? PackageId, string? ManagedRoot);
    private sealed record Snapshot(int Version, List<Entry> Mods);
    public Library(string root)
    {
        Root = Path.TrimEndingDirectorySeparator(Path.GetFullPath(root));
        Defaults = [
            new("谏言联机", Path.Combine(Root, @"THTOnline\THT_Online.dll"), Kind.Native),
            new("赐福行旅", Path.Combine(Root, @"GraceAtlas\GraceAtlas.dll"), Kind.Native,true,1000),
            new("谏言词条", Path.Combine(Root, "THTText"), Kind.Package,true,null,"THTText")
        ];
    }
    private string Relative(string path) => Inside(Root, path) ? Path.GetRelativePath(Root, path) : path;
    public static bool Inside(string parent, string path) => Path.GetFullPath(path).StartsWith(
        Path.TrimEndingDirectorySeparator(Path.GetFullPath(parent)) + Path.DirectorySeparatorChar,
        StringComparison.OrdinalIgnoreCase);
    public int BuiltIn(Mod mod) => Array.FindIndex(Defaults, d => CI.Equals(d.Key, mod.Key));
    public static string Describe(Mod mod) => mod.Type==Kind.Native ? "DLL · "+mod.Leaf :
        CI.Equals(mod.ManagedRoot,mod.Location)?"资源包 · 本地解压副本":"资源包 · "+mod.Leaf;
    public string? Problem(Mod mod)
    {
        if (mod.Missing) return mod.Type==Kind.Native ? "找不到 DLL 文件" : "找不到资源文件夹";
        switch (BuiltIn(mod))
        {
            case 1:
                var dir = Path.GetDirectoryName(mod.Location)!;
                foreach (var file in new[]{@"engine\WitcherGuide\app\native-bin\GraceAtlas.RouteCore.dll",
                    @"engine\WitcherGuide\app\ground-guide\elden_ground_guide.dll", @"data\book.json", @"data\collection.json", @"data\entrances.json"})
                    if (!File.Exists(Path.Combine(dir,file))) return "缺少 "+Path.GetFileName(file);
                break;
            case 2:
                if(!Directory.Exists(Path.Combine(mod.Location,"msg"))) return "缺少 msg 词条目录";
                break;
        }
        return null;
    }
    public string? Issue(IEnumerable<Mod> mods)
    {
        if(!File.Exists(Loader)) return "未找到 me3\\bin\\me3.exe，请检查启动器所在位置";
        if(!File.Exists(Path.Combine(Path.GetDirectoryName(Loader)!,"me3_mod_host.dll")))return "ME3 缺少 me3_mod_host.dll";
        var enabled=mods.Where(m=>m.Enabled).ToList();
        foreach(var mod in enabled)
            if(Problem(mod) is string error) return $"{mod.Name} · {error}";
        if(enabled.Count(m=>m.Panel!=null)>1) return "同时开启了多个任务面板，请只保留一个";
        if(enabled.Count(m=>m.Regulation)>1) return "多个资源包都替换 regulation.bin，请只开启一个";
        var dup = enabled.Where(m=>m.Type==Kind.Native).GroupBy(m=>m.Leaf,CI).FirstOrDefault(g=>g.Count()>1);
        if(dup!=null) return "重复加载了 "+dup.Key+"，请只开启一个版本";
        var id = enabled.Where(m=>m.PackageId!=null).GroupBy(m=>m.PackageId!,CI).FirstOrDefault(g=>g.Count()>1);
        if(id!=null) return "资源包标识重复 · "+id.Key;
        return null;
    }
    public List<Mod> Reset(IEnumerable<Mod> previous) => Defaults.Concat(
        previous.Where(m=>BuiltIn(m)<0).Select(m=>m with { Enabled=false })).ToList();

    private List<Mod> ReadState(string path)
    {
        if (new FileInfo(path).Length>4*1024*1024) throw new InvalidDataException();
        var state=JsonSerializer.Deserialize<Snapshot>(File.ReadAllBytes(path),Json);
        if(state?.Version!=1||state.Mods==null) throw new InvalidDataException();
        var list=new List<Mod>();
        foreach(var e in state.Mods)
        {
            if(!Enum.IsDefined(e.Type)||!ValidName(e.Name)||string.IsNullOrWhiteSpace(e.Path)||e.Delay is <0 or >600000)
                throw new InvalidDataException();
            string location=Path.GetFullPath(e.Path,Root);
            if(e.Type==Kind.Native&&!location.EndsWith(".dll",StringComparison.OrdinalIgnoreCase))
                throw new InvalidDataException();
            string? group=e.ManagedRoot==null ? null : Path.GetFullPath(e.ManagedRoot,Root);
            if(group!=null&&(!ManagedTop(group)||!(Inside(group,location)||CI.Equals(group,location))))throw new InvalidDataException();
            var m=new Mod(e.Name,location,e.Type,e.Enabled,e.Delay,e.PackageId,group);
            if(BuiltIn(m) is int i && i>=0) m=Defaults[i] with { Enabled=m.Enabled };
            list.Add(m);
        }
        if(list.Select(m=>m.Key).Distinct(CI).Count()!=list.Count||
            Defaults.Any(d=>!list.Any(m=>CI.Equals(d.Key,m.Key))))throw new InvalidDataException();
        return list;
    }
    public bool ManagedTop(string dir) => CI.Equals(Path.GetDirectoryName(dir),Packages)&&
        Regex.IsMatch(Path.GetFileName(dir),@"^mod-[a-f0-9]{20}$");
    public List<Mod> Load()
    {
        Warning="";
        if(File.Exists(Settings))
        {
            try { return ReadState(Settings); }
            catch
            {
                try { var previous=ReadState(Settings+".bak"); Warning="当前清单无法读取，已加载上次保存的版本";return previous; }
                catch { Warning="模组清单无法读取，已暂时载入默认组合"; }
            }
        }
        return Defaults.ToList();
    }
    public static bool ValidName(string name) => !string.IsNullOrWhiteSpace(name) && name.Length<=100 && !name.Any(char.IsControl);
    public static void Atomic(string path, string text, bool backup=false)
    {
        var folder=Path.GetDirectoryName(path)!;
        Directory.CreateDirectory(folder);
        var file=Path.Combine(folder,Guid.NewGuid().ToString("N")+".tmp");
        try
        {
            using(var fs=new FileStream(file,FileMode.CreateNew,FileAccess.Write,FileShare.None))
            { fs.Write(Utf8.GetBytes(text));fs.Flush(true); }
            if(backup && File.Exists(path))File.Replace(file,path,path+".bak",true);
            else File.Move(file,path,true);
        }
        finally { if(File.Exists(file)) File.Delete(file); }
    }
    public void Save(List<Mod> mods)
    {
        if(mods.Select(m=>m.Key).Distinct(CI).Count()!=mods.Count||mods.Any(m=>!ValidName(m.Name)))
            throw new InvalidDataException("有重复的模组或无效的名称。");
        var state=new Snapshot(1,mods.Select(m=>new Entry(m.Name,Relative(m.Location),m.Type,m.Enabled,m.Delay,
            m.PackageId,m.ManagedRoot==null?null:Relative(m.ManagedRoot))).ToList());
        Atomic(Settings,JsonSerializer.Serialize(state,Json),Warning=="");
        Warning="";
    }
    // Only the pre-existing, exact THT installation can opt into the user's message profile.
    public bool Messages(IEnumerable<Mod> mods) => mods.Any(m=>m.Enabled && BuiltIn(m)==0);
    private static string Quoted(string s)
    {
        if(s.Any(char.IsControl)) throw new InvalidDataException("路径含有不可用字符。");
        return s.Contains('\'') ? "\""+s.Replace("\\","\\\\").Replace("\"","\\\"")+"\"" : "'"+s+"'";
    }
    public static string PackageKey(string path)
    {
        string stem=Regex.Replace(Path.GetFileName(path),@"[^a-zA-Z0-9_-]","").Trim('-','_');
        if(stem.Length==0)stem="assets";
        string hash=Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(path.ToUpperInvariant())))[..8].ToLowerInvariant();
        return "mod-"+stem[..Math.Min(stem.Length,28)]+"-"+hash;
    }
    public string Compose(IReadOnlyList<Mod> mods)
    {
        bool messages=Messages(mods);
        var text=new StringBuilder().AppendLine("profileVersion = \"v1\"").AppendLine(messages?"start_online = true":"start_online = false");
        if(messages) text.AppendLine("disable_arxan = true");
        text.AppendLine().AppendLine("[[supports]]").AppendLine("game = \"eldenring\"");
        foreach(var kind in new[]{Kind.Native,Kind.Package})
        foreach(var mod in mods.Where(m=>m.Enabled && m.Type==kind))
        {
            text.AppendLine().AppendLine(kind==Kind.Native?"[[natives]]":"[[packages]]");
            if(kind==Kind.Package) text.AppendLine("id = "+Quoted(mod.PackageId??PackageKey(mod.Location)));
            text.AppendLine("path = "+Quoted(mod.Location));
            if(kind==Kind.Native && mod.Delay.HasValue) text.AppendLine($"initializer.delay.ms = {mod.Delay.Value}");
        }
        return text.ToString();
    }
    // Use the previous profile verbatim only when its entire effective TOML still matches.
    public string Prepare(IReadOnlyList<Mod> mods)
    {
        if(Issue(mods) is string issue) throw new InvalidOperationException(issue);
        string text=Compose(mods);
        if(mods.Where(m=>m.Enabled).SequenceEqual(Defaults)&&File.Exists(Original))
        {
            try
            {
                var doc=TomlSerializer.Deserialize<TomlTable>(File.ReadAllText(Original,Utf8));
                var plain=TomlSerializer.Deserialize<TomlTable>(text);
                if(doc!=null && plain!=null && TomlSerializer.Serialize(doc)==TomlSerializer.Serialize(plain))
                    return Original;
            }
            catch { /* Keep a locally edited profile intact, including unsupported options. */ }
        }
        Atomic(Profile,text);
        return Profile;
    }
    public ProcessStartInfo Command(string path,bool validate)
    {
        var info=new ProcessStartInfo(Loader) { WorkingDirectory=Path.GetDirectoryName(Loader)!,
            UseShellExecute=false,CreateNoWindow=true,RedirectStandardOutput=validate,RedirectStandardError=validate };
        if(validate){info.StandardOutputEncoding=Encoding.UTF8;info.StandardErrorEncoding=Encoding.UTF8;}
        foreach(var a in (validate?new[]{"profile","show","--file",path}:new[]{"launch","-g","eldenring","-p",path}))
            info.ArgumentList.Add(a);
        return info;
    }
    public async Task<string> ValidateProfile(string path)
    {
        using var proc=Process.Start(Command(path,true))??throw new InvalidOperationException("ME3 无法检查配置。");
        var output=proc.StandardOutput.ReadToEndAsync();
        var error=proc.StandardError.ReadToEndAsync();
        using var cancel=new CancellationTokenSource(TimeSpan.FromSeconds(10));
        try {await proc.WaitForExitAsync(cancel.Token);}
        catch(OperationCanceledException)
        {
            if(!proc.HasExited)proc.Kill();
            throw new InvalidOperationException("ME3 检查超时，请稍后重试。");
        }
        string result=(await output)+"\n"+(await error);
        if(proc.ExitCode!=0) throw new InvalidOperationException("ME3 无法读取模组配置。\n"+result.Trim()[..Math.Min(320,result.Trim().Length)]);
        return result;
    }
}
