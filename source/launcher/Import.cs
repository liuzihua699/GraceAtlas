using System.Collections;
using System.Reflection.PortableExecutable;
using System.Text.RegularExpressions;
using Tomlyn;
using Tomlyn.Model;

namespace Limgrave;

internal sealed class Pick(Mod mod,bool selected,string hint)
{
    public Mod Mod { get; }=mod;
    public bool Selected {get;set;}=selected;
    public string Hint {get;}=hint;
}

/// <summary>Inspects file names and PE headers. No plugin or mod-supplied program is executed here.</summary>
internal sealed class ImportSession(Library library,List<Mod> installed) : IDisposable
{
    private static readonly HashSet<string> Assets=new(StringComparer.OrdinalIgnoreCase)
        {"action","asset","chr","cutscene","drawparam","event","facegen","font","map","material",
        "menu","movie","msg","mtd","obj","param","parts","script","sfx","shader","sound","sd","talk","timeact","vfx"};
    private static readonly HashSet<string> Helpers=new(StringComparer.OrdinalIgnoreCase)
        {"dinput8","dxgi","d3d11","d3d12","d3d9","winmm","version","dsound","xinput1_3","xinput9_1_0",
        "xinput1_4","steam_api64","modengine2","me3_mod_host","oo2core_6_win64","nvngx_dlss",
        "msvcp140","vcruntime140","vcruntime140_1","concrt140","winhttp","libgcc_s_seh-1","libstdc++-6","libwinpthread-1"};
    public const string FileFilter = "模组文件|*.dll;*.zip;*.7z;*.rar;*.me3;regulation.bin|压缩包|*.zip;*.7z;*.rar|原生插件|*.dll|ME3 配置|*.me3|资源文件|regulation.bin";
    private readonly List<Bundle> bundles=[];
    private readonly HashSet<string> seen = new(installed.Select(m=>m.Key),Library.CI);
    public List<Pick> Choices {get;}=[];
    public List<string> Notes {get;}=[];
    public bool HasProfile {get;private set;}
    public int Duplicates { get; private set; }
    public long Bytes=>bundles.Sum(x=>x.Length);
    public bool HasCopies=>bundles.Count>0;
    public static bool Supported(string p) => Directory.Exists(p)||
        Path.GetFileName(p).Equals("regulation.bin",StringComparison.OrdinalIgnoreCase)||
        Path.GetExtension(p).ToLowerInvariant() is ".dll" or ".me3" or ".zip" or ".7z" or ".rar";
    public static void NativeHeader(string file)
    {
        try
        {
            using var s=File.Open(file,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete);
            using var pe=new PEReader(s);
            var hdr=pe.PEHeaders;
            if(!hdr.IsDll||hdr.CoffHeader.Machine!=Machine.Amd64||hdr.PEHeader is null||
               hdr.CorHeader?.Flags.HasFlag(CorFlags.ILOnly)==true)
                throw new BadImageFormatException();
        }
        catch(Exception e) when (e is BadImageFormatException or InvalidOperationException or EndOfStreamException)
        {
            throw new InvalidDataException("「"+Path.GetFileName(file)+"」不是可由 ME3 直接加载的 64 位原生 DLL。");
        }
    }
    static bool Helper(string path)
    {
        var stem=Path.GetFileNameWithoutExtension(path);
        return Helpers.Contains(stem)||stem.StartsWith("api-ms-",StringComparison.OrdinalIgnoreCase)
          ||stem.StartsWith("lib",StringComparison.OrdinalIgnoreCase)||stem.StartsWith("vcruntime",StringComparison.OrdinalIgnoreCase);
    }
    static string Limit(string s) => s.Length<=90?s:s[..90];
    void Add(string path,Kind type,Bundle? bundle,string? label=null,bool selected=true,int? delay=null,string? id=null)
    {
        string stored=bundle?.Map(path)??path;
        string leaf=type==Kind.Native ? Path.GetFileNameWithoutExtension(path) :
            (bundle?.Folder==path?bundle.Label:Path.GetFileName(path));
        string name=Limit((string.IsNullOrWhiteSpace(label)?leaf:label).Trim());
        if(!Library.ValidName(name))throw new InvalidDataException("模组名无效，请检查文件名。");
        var mod=new Mod(name,stored,type,true,delay,
            type==Kind.Package?id??Library.PackageKey(stored):null,bundle?.Destination);
        if(!seen.Add(mod.Key)){Duplicates++;return;}
        if(mod.Panel!=null&&mod.Delay==null)mod=mod with { Delay=1000 };
        if(Choices.Count>=256)throw new InvalidDataException("一次最多识别 256 个模组，请选择更具体的目录。");
        var hint=bundle==null?stored:Path.GetRelativePath(bundle.Folder,path);
        if(hint==".")hint=bundle!.Label;
        if(type==Kind.Native&&Helper(path)) {selected=false; hint="可能为依赖或代理库 · "+hint;}
        Choices.Add(new Pick(mod,selected,hint));
    }
    public void Inspect(IEnumerable<string> paths,CancellationToken token,Action<string> progress)
    {
        foreach(string raw in paths.Distinct(Library.CI))
        {
            token.ThrowIfCancellationRequested();
            var path=Path.TrimEndingDirectorySeparator(Path.GetFullPath(raw));
            if(!Supported(path))throw new InvalidDataException("可导入 DLL、资源文件夹、ME3、regulation.bin 和 ZIP / 7Z / RAR。");
            if(Directory.Exists(path))
            {
                if(Library.CI.Equals(path,library.Root)||Library.CI.Equals(path,library.Packages)||Path.GetDirectoryName(path)==null
                    ||File.Exists(Path.Combine(path,"eldenring.exe")))
                    throw new InvalidDataException("请选择单个模组的目录，避免导入整个游戏或插件库。");
                Scan(path,null,token,progress);
            }
            else if(!File.Exists(path)) throw new FileNotFoundException("找不到选中的文件。",path);
            else if(Path.GetExtension(path).Equals(".dll",StringComparison.OrdinalIgnoreCase))
            {
                NativeHeader(path); Add(path,Kind.Native,null);
            }
            else if(Path.GetExtension(path).Equals(".me3",StringComparison.OrdinalIgnoreCase))ReadProfile(path,null,token);
            else
            {
                var b=Bundle.Open(library,path,token,progress);bundles.Add(b);
                if(bundles.Any(x=>x!=b&&Library.CI.Equals(x.Destination,b.Destination))) {Duplicates++;continue;}
                Scan(b.Folder,b,token,progress);
            }
        }
        if(Choices.Count==0)
            throw new InvalidDataException(Duplicates>0?"这些模组已经在清单里了，可在模组管理中开启。":
                Notes.FirstOrDefault()??"未识别到 ME3 模组。请选择 64 位 DLL，或包含 parts、msg、regulation.bin 等资源的目录。");
    }
    void Scan(string root,Bundle? bundle,CancellationToken token,Action<string> progress)
    {
        progress("正在识别模组");
        var folders=new Queue<(string dir,int depth)>();folders.Enqueue((root,0));
        var packages=new List<string>();var native=new List<string>();var profiles=new List<string>();
        int visited=0;
        while(folders.TryDequeue(out var item))
        {
            token.ThrowIfCancellationRequested();
            if(++visited>6000)throw new InvalidDataException("文件夹层级较多，请选择具体的模组文件夹。");
            var sub=new List<string>();bool isPackage=false;
            foreach(string child in Directory.EnumerateFileSystemEntries(item.dir))
            {
                token.ThrowIfCancellationRequested();
                var attributes=File.GetAttributes(child);
                if((attributes&FileAttributes.ReparsePoint)!=0)continue;
                var leaf=Path.GetFileName(child);
                if(leaf.StartsWith('.')||leaf.Equals("__MACOSX",StringComparison.OrdinalIgnoreCase))continue;
                if((attributes&FileAttributes.Directory)!=0)
                {
                    if(Assets.Contains(leaf))isPackage=true;
                    else sub.Add(child);
                }
                else if(leaf.Equals("regulation.bin",StringComparison.OrdinalIgnoreCase))isPackage=true;
                else if(leaf.EndsWith(".me3",StringComparison.OrdinalIgnoreCase))profiles.Add(child);
                else if(leaf.EndsWith(".dll",StringComparison.OrdinalIgnoreCase))
                {
                    try{ NativeHeader(child);native.Add(child); }
                    catch(InvalidDataException){ /* A bundle may also contain managed dependencies. */ }
                }
            }
            if(isPackage)packages.Add(item.dir);
            // Once the root mod files have been found, keep subtrees intact as dependencies.
            bool hasDll=native.Any(p=>Library.CI.Equals(Path.GetDirectoryName(p),item.dir)&&!Helper(p));
            if(item.depth<7)
            foreach(var dir in sub)
            {
                var name=Path.GetFileName(dir).ToLowerInvariant();
                if(name is "engine" or "source" or "node_modules" or "runtimes" or "locales" or "redist" or "logs")continue;
                if((hasDll||isPackage)&&name is not ("mod" or "mods" or "plugins" or "dll" or "game"))continue;
                folders.Enqueue((dir,item.depth+1));
            }
        }
        if(profiles.Count==1)
        {
            int prior=Choices.Count, oldDup=Duplicates;
            try
            {
                ReadProfile(profiles[0],bundle,token);
                if(Choices.Count>prior||Duplicates>oldDup)return;
            }
            catch(InvalidDataException) when(native.Count+packages.Count>0)
            { Notes.Add("内附配置不适用，已改为识别目录中的模组。"); }
        }
        foreach(var path in packages.Order(Library.CI))
        {
            string stem=Path.GetFileName(path);
            var caption=stem.ToLowerInvariant() is "mod" or "mods" or "game"
              ? (path==root?bundle?.Label??stem:Library.CI.Equals(Path.GetDirectoryName(path),bundle?.Folder)?bundle!.Label:
                 Path.GetFileName(Path.GetDirectoryName(path))) : null;
            Add(path,Kind.Package,bundle,caption);
        }
        var counts=native.Where(x=>!Helper(x)).GroupBy(Path.GetDirectoryName,Library.CI)
            .ToDictionary(g=>g.Key!,g=>g.Count(),Library.CI);
        foreach(var path in native.Order(Library.CI))
        {
            string parent=Path.GetDirectoryName(path)!;
            bool main=counts.GetValueOrDefault(parent)==1||Path.GetFileNameWithoutExtension(path).Equals(Path.GetFileName(parent),StringComparison.OrdinalIgnoreCase);
            Add(path,Kind.Native,bundle,selected:main);
        }
        if(native.Count==0&&packages.Count==0&&profiles.Count==0)
        {
            if(Assets.Contains(Path.GetFileName(root)))
                Notes.Add("请选择包含 "+Path.GetFileName(root)+" 的上一级模组目录。");
            else Notes.Add("没找到可加载的 DLL 或游戏资源，请检查模组结构。");
        }
    }
    static string Get(TomlTable obj,string key) => obj.TryGetValue(key,out var raw)?raw as string??"":"";
    static IEnumerable<TomlTable> Tables(TomlTable obj,string key)
    {
        if(obj.TryGetValue(key,out object? value)&&value is IEnumerable list)
            foreach(var row in list.OfType<TomlTable>()) yield return row;
    }
    static int? Delay(TomlTable table)
    {
        if(table.TryGetValue("initializer",out var a)&&a is TomlTable init&&
            init.TryGetValue("delay",out var b)&&b is TomlTable delay&&
            delay.TryGetValue("ms",out var d)&&d is long ms&&ms>=0&&ms<=600000)return (int)ms;
        return null;
    }
    void ReadProfile(string file,Bundle? bundle,CancellationToken token)
    {
        if(new FileInfo(file).Length>2097152)throw new InvalidDataException("ME3 配置文件过大。");
        TomlTable data;
        try{data=TomlSerializer.Deserialize<TomlTable>(File.ReadAllText(file))??throw new InvalidDataException();}
        catch(Exception e)when(e is not IOException){throw new InvalidDataException("无法读取 ME3 配置，请检查文件格式。");}
        if(Tables(data,"supports").Any()&&!Tables(data,"supports").Any(x=>Get(x,"game").Equals("eldenring",StringComparison.OrdinalIgnoreCase)))
            throw new InvalidDataException("此配置不支持艾尔登法环。");
        HasProfile=true;
        foreach(Kind type in new[]{Kind.Native,Kind.Package})
        foreach(var row in Tables(data,type==Kind.Native?"natives":"packages"))
        {
            token.ThrowIfCancellationRequested();
            var src=Get(row,"path");
            if(string.IsNullOrWhiteSpace(src)||src.StartsWith(@"\\")||src.StartsWith("//"))
            { Notes.Add("已跳过无效或网络路径。");continue; }
            if(bundle!=null&&Path.IsPathRooted(src)){Notes.Add("已忽略压缩包内的外部路径。");continue;}
            var full=Path.TrimEndingDirectorySeparator(Path.GetFullPath(src,Path.GetDirectoryName(file)!));
            if(bundle!=null&&!Library.CI.Equals(bundle.Folder,full)&&!Library.Inside(bundle.Folder,full))
            { Notes.Add("已忽略压缩包外的文件。");continue; }
            string label=Get(row,"id");
            var selected=!row.TryGetValue("enabled",out var value)||value is not false;
            if(type==Kind.Native&&File.Exists(full)&&full.EndsWith(".dll",StringComparison.OrdinalIgnoreCase))
            {
                try{NativeHeader(full);}catch(InvalidDataException e){Notes.Add(e.Message);continue;}
                Add(full,type,bundle,selected:selected,delay:Delay(row));
            }
            else if(type==Kind.Package&&Directory.Exists(full))
            {
                var id=Regex.IsMatch(label,"^[a-zA-Z0-9_.-]{1,96}$")?label:null;
                Add(full,type,bundle,id,selected,id:id);
            }
            else Notes.Add("找不到 "+Path.GetFileName(full)+"，已跳过。");
        }
    }
    public List<Mod> Apply(bool enable, IReadOnlyList<Mod>? switchOff=null)
    {
        var add=Choices.Where(c=>c.Selected).Select(c=>c.Mod with {Enabled=enable}).ToList();
        if(add.Count==0)throw new InvalidOperationException("请至少选择一个模组。");
        var result=installed.Select(m=>enable&&switchOff?.Contains(m)==true?m with { Enabled=false }:m).Concat(add).ToList();
        var used=bundles.Where(b=>add.Any(m=>Library.CI.Equals(m.ManagedRoot,b.Destination)))
                         .DistinctBy(b=>b.Destination,Library.CI).ToList();
        foreach(var b in used)b.Install();
        library.Save(result);
        foreach(var b in used)b.Keep();
        return result;
    }
    public void Dispose()
    {
        Exception? first=null;
        foreach(var b in bundles)
        {
            try {b.Dispose();}
            catch(Exception e){first??=e;}
        }
        if(first!=null)throw new IOException("清理本次导入的临时文件失败。"+first.Message,first);
    }
}
