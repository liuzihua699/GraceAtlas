using System.Buffers;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using SharpCompress.Archives;
using SharpCompress.Common;
using SharpCompress.Readers;

namespace Limgrave;

/// <summary>Stage only inside the launcher's managed folder. Never extract over a mod or into Game.</summary>
internal sealed class Bundle : IDisposable
{
    readonly Library library;
    public string Folder { get; }
    public string Destination { get; }
    public string Label { get; }
    public long Length {get;private set;}
    public bool Existing => Folder == Destination;
    private bool moved,accepted;
    private const int MaxFiles=100000;
    private const long Budget=32L<<30;
    private static readonly Regex Reserved = new(@"^(?:CON|PRN|AUX|NUL|COM[0-9¹²³]|LPT[0-9¹²³]|CONIN\$|CONOUT\$)(?:\.|$)",
        RegexOptions.IgnoreCase|RegexOptions.CultureInvariant);
    private Bundle(Library library,string path,string key)
    {
        this.library=library;
        Label=Path.GetFileNameWithoutExtension(path);
        Destination=Path.Combine(library.Packages,"mod-"+key);
        Folder=Directory.Exists(Destination)?Destination:Path.Combine(library.Packages,".import-"+Guid.NewGuid().ToString("N"));
    }
    static string Digest(FileStream input, CancellationToken token)
    {
        using var hash=IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
        byte[] buffer = ArrayPool<byte>.Shared.Rent(256*1024);
        try
        {
            int n;
            while((n=input.Read(buffer))>0){token.ThrowIfCancellationRequested();hash.AppendData(buffer,0,n);}
            input.Position=0;
            return Convert.ToHexString(hash.GetHashAndReset())[..20].ToLowerInvariant();
        }
        finally {ArrayPool<byte>.Shared.Return(buffer);}
    }
    public static Bundle Open(Library library,string path,CancellationToken token,Action<string> progress)
    {
        token.ThrowIfCancellationRequested();
        progress("正在检查 "+Path.GetFileName(path));
        using var input=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.Read,65536);
        if(input.Length==0)throw new InvalidDataException("文件为空，无法导入。");
        var bundle=new Bundle(library,path,Digest(input,token));
        Directory.CreateDirectory(library.Packages);
        NoLink(library.Packages);
        if(bundle.Existing){NoLink(bundle.Folder);return bundle;}
        Directory.CreateDirectory(bundle.Folder);
        try
        {
            NoLink(bundle.Folder);
            if(Path.GetFileName(path).Equals("regulation.bin",StringComparison.OrdinalIgnoreCase))
            {
                Space(bundle.Folder,input.Length);
                bundle.Length=input.Length;
                Write(input,Path.Combine(bundle.Folder,"regulation.bin"),input.Length,token);
            }
            else bundle.Unpack(input,token,progress);
            return bundle;
        }
        catch {bundle.Dispose();throw;}
    }
    static void NoLink(string path)
    {
        if((File.GetAttributes(path)&FileAttributes.ReparsePoint)!=0)
            throw new InvalidDataException("无法使用包含符号链接的模组目录。");
    }
    public static string SafePath(string folder,string? name,bool directory)
    {
        string relative=(name??"").Replace('/','\\');
        while(relative.StartsWith(@".\",StringComparison.Ordinal))relative=relative[2..];
        if(directory)relative=relative.TrimEnd('\\');
        if(relative.Length==0||relative.Length>1600||Path.IsPathRooted(relative)||
           relative.Split('\\').Any(x=>x is "" or "." or ".."||x.EndsWith(' ')||x.EndsWith('.')||
             x.IndexOfAny(Path.GetInvalidFileNameChars())>=0||Reserved.IsMatch(x)||x.Length>255))
            throw new InvalidDataException("压缩包包含不安全或无效的路径，已停止导入。");
        string dest=Path.GetFullPath(relative,folder);
        if(!Library.Inside(folder,dest))throw new InvalidDataException("压缩包路径超出模组目录。");
        return dest;
    }
    private static bool IgnoredRoot(IEntry item) => item.IsDirectory && item.Key is "." or "./" or ".\\";
    private static void Check(IEntry item)
    {
        if(item.IsEncrypted)throw new InvalidDataException("压缩包已加密，请解压后导入文件夹。");
        int attr=item.Attrib??0;
        if(item.LinkTarget!=null||(attr&(int)FileAttributes.ReparsePoint)!=0||((attr>>16)&0xf000)==0xa000)
            throw new InvalidDataException("压缩包包含链接，请检查后再导入。");
        if(item.Size<0||item.Size>Budget)throw new InvalidDataException("文件过大，请解压后直接导入文件夹。");
    }
    private static void Space(string where,long bytes)
    {
        if(bytes>Budget||new DriveInfo(Path.GetPathRoot(where)!).AvailableFreeSpace<bytes+(1L<<30))
            throw new InvalidDataException("解压空间不足或体积超过 32 GB，可直接导入已解压的文件夹。");
    }
    private static void Write(Stream source,string dest,long expected,CancellationToken token)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(dest)!);
        using var file=new FileStream(dest,FileMode.CreateNew,FileAccess.Write,FileShare.None,65536);
        var buf=ArrayPool<byte>.Shared.Rent(131072);
        try
        {
            long n=0;
            while(true)
            {
                token.ThrowIfCancellationRequested();
                int read=source.Read(buf);
                if(read==0)break;
                n+=read;
                if(n>expected)throw new InvalidDataException("解压大小超出了文件清单。");
                file.Write(buf,0,read);
            }
            if(n!=expected)throw new InvalidDataException("文件不完整，请检查压缩包。");
        }
        finally{ ArrayPool<byte>.Shared.Return(buf); }
    }
    void Unpack(Stream input,CancellationToken token,Action<string> progress)
    {
        using var archive=ArchiveFactory.OpenArchive(input,new ReaderOptions{
            CheckCrc=true, LookForHeader=false, EnableParallelism=false, MaxSevenZipEntries=MaxFiles,
            MaxSevenZipDecodedMetadataBytes=64*1024*1024
        });
        if(archive.Type is not (ArchiveType.Zip or ArchiveType.SevenZip or ArchiveType.Rar))
            throw new InvalidDataException("请选择 ZIP、7Z 或 RAR 压缩包。");
        var names=new Dictionary<string,long>(Library.CI);
        int entries=0;
        foreach(var entry in archive.Entries)
        {
            token.ThrowIfCancellationRequested();
            if(++entries>MaxFiles) throw new InvalidDataException("压缩包条目太多，请改为导入文件夹。");
            if(IgnoredRoot(entry))continue;
            Check(entry);
            string path=SafePath(Folder,entry.Key,entry.IsDirectory);
            if(entry.IsDirectory)continue;
            if(!names.TryAdd(path,entry.Size))throw new InvalidDataException("压缩包内有重复的同名文件。");
            Length=checked(Length+entry.Size);
        }
        Space(Folder,Length);
        if(names.Count==0)throw new InvalidDataException("压缩包里没有文件。");
        int count=names.Count;
        long tick=-1000;
        void Extract(IEntry item,Func<Stream> open)
        {
            token.ThrowIfCancellationRequested();
            if(IgnoredRoot(item))return;
            Check(item);
            var path=SafePath(Folder,item.Key,item.IsDirectory);
            if(item.IsDirectory){Directory.CreateDirectory(path);return;}
            if(!names.Remove(path,out long length)||length!=item.Size)throw new InvalidDataException("压缩包内容和清单不一致。");
            if(Environment.TickCount64-tick>120)
            {
                progress($"正在解压  {count-names.Count} / {count}");
                tick=Environment.TickCount64;
            }
            using var body=open();
            Write(body,path,length,token);
        }
        if(archive.IsSolid||archive.Type==ArchiveType.SevenZip)
        {
            using var reader=archive.ExtractAllEntries();
            while(reader.MoveToNextEntry())Extract(reader.Entry,reader.OpenEntryStream);
        }
        else foreach(var item in archive.Entries)Extract(item,item.OpenEntryStream);
        if(names.Count!=0)throw new InvalidDataException("压缩包缺少文件，请重新下载。");
    }
    public string Map(string src)
    {
        if(!Library.CI.Equals(src,Folder)&&!Library.Inside(Folder,src))throw new InvalidDataException("文件不属于本次导入。");
        return Path.GetFullPath(Path.GetRelativePath(Folder,src),Destination);
    }
    private bool SafeStage(string dir) => Library.CI.Equals(Path.GetDirectoryName(dir),library.Packages)
        &&Regex.IsMatch(Path.GetFileName(dir),@"^\.import-[0-9a-f]{32}$");
    public void Install()
    {
        if(Existing||moved)return;
        NoLink(library.Packages);NoLink(Folder);
        if(!SafeStage(Folder)||!library.ManagedTop(Destination))throw new InvalidOperationException("无效的安装目录。");
        Directory.Move(Folder,Destination); moved=true;
    }
    public void Keep()=>accepted=true;
    public static void RemoveCopy(Library library,string dir)
    {
        if(!library.ManagedTop(dir))throw new InvalidOperationException("只能清理启动器解压的副本。");
        RemoveTree(library,dir);
    }
    private static void RemoveTree(Library library,string dir)
    {
        if(!Directory.Exists(dir))return;
        NoLink(library.Packages);
        var todo=new Stack<string>();todo.Push(dir);
        while(todo.TryPop(out var current))
        {
            NoLink(current);
            foreach(var child in Directory.EnumerateFileSystemEntries(current))
            {
                NoLink(child);
                if(Directory.Exists(child))todo.Push(child);
            }
        }
        Directory.Delete(dir,true);
    }
    public void Dispose()
    {
        if(Existing||accepted)return;
        if(moved)RemoveCopy(library,Destination);
        else if(SafeStage(Folder))RemoveTree(library,Folder);
    }
}
