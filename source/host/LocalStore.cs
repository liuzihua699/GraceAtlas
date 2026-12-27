using System;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
namespace GraceAtlas;

internal sealed class LocalStore
{
    readonly CoreWebView2 web;
    readonly Action<object> send;
    public const int SaveBytes=0x1ba03d0;
    readonly SnapshotQueue pump=new();
    public bool Busy=>pump.Busy;
    public bool Watching=>watch.Active.Path!=null;
    public static string Folder=>Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),"EldenRing");
    readonly SaveWatch watch=new();
    long lastError;
    public LocalStore(CoreWebView2 web,Action<object> post){this.web=web;send=post;}
    public static string? Standard()
    {
        if(!Directory.Exists(Folder))return null;
        try{
            var opts=new EnumerationOptions(){IgnoreInaccessible=true,AttributesToSkip=FileAttributes.ReparsePoint};
            return new DirectoryInfo(Folder).EnumerateDirectories("*",opts)
                .Where(dir=>Regex.IsMatch(dir.Name,@"^\d{8,24}$"))
                .Select(dir=>new FileInfo(Path.Combine(dir.FullName,"ER0000.sl2")))
                .Where(f=>f.Exists&&!f.Attributes.HasFlag(FileAttributes.ReparsePoint)&&f.Length==SaveBytes)
                .OrderByDescending(f=>f.LastWriteTimeUtc).FirstOrDefault()?.FullName;
        }catch(Exception e)when(e is IOException or UnauthorizedAccessException){return null;}
    }
    public void Default()=>watch.Select(Standard(),true);
    // A missing or partially-written file must never make an older account look newer.
    internal static bool ShouldFollow(bool auto,string? previous,long lastStamp,string? candidate,long newer,long now)=>
        auto&&candidate!=null&&!string.Equals(previous,candidate,StringComparison.OrdinalIgnoreCase)
        &&newer>lastStamp&&now-newer>=TimeSpan.TicksPerMillisecond*950;
    void CheckStandard()
    {
        var (current,automatic,stamp)=watch.Active;
        if(!automatic||watch.Switching)return;
        try{
            var path=Standard();
            if(path==null||string.Equals(path,current,StringComparison.OrdinalIgnoreCase))return;
            var modified=File.GetLastWriteTimeUtc(path).Ticks;
            if(!watch.Rejected(path,modified)&&ShouldFollow(automatic,current,stamp,path,modified,DateTime.UtcNow.Ticks))watch.Select(path,true);
        }catch(Exception e)when(e is IOException or UnauthorizedAccessException){ }
    }
    public bool SelectFile(IWin32Window owner)
    {
        using var picker=new OpenFileDialog{
            CheckFileExists=true,CheckPathExists=true,ShowReadOnly=false,Multiselect=false,RestoreDirectory=true,
            InitialDirectory=Directory.Exists(Folder)?Folder:"",Title="选择 PC 版艾尔登法环存档（只读）",
            Filter="艾尔登法环存档 (*.sl2, *.co2 和备份)|*.sl2;*.co2;*.bak"};
        if(picker.ShowDialog(owner)!=DialogResult.OK)return false;
        var f=new FileInfo(picker.FileName);
        if(!Regex.IsMatch(f.Name,@"\.(sl2|co2|bak)$",RegexOptions.IgnoreCase)||f.Length!=SaveBytes){
            send(new{type="error",message="不是完整的 PC 存档，保留原来的读取来源。"});return false;
        }
        watch.Select(f.FullName,false);return true;
    }
    public void Reset()=>watch.Select(null,false);
    public void Receipt(int id,bool ok)=>watch.Confirm(id,ok);
    public void Reload(){if(!Watching)Default();watch.Refresh();}
    // Keep the WebView2 object and its writable stream on the UI thread.
    // Chunking bounds UI work and avoids a second full-size managed snapshot.
    // Do not present a partial or raced buffer to the page.
    internal static async Task CopySnapshot(string path,long expected,Stream destination,Func<bool> current)
    {
        const int chunk=524288;
        using var file=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete,
                                        1,FileOptions.Asynchronous|FileOptions.SequentialScan);
        if(file.Length!=SaveBytes)throw new IOException("size");
        byte[] block=GC.AllocateUninitializedArray<byte>(chunk);
        try{
            long budget=Environment.TickCount64+4;
            for(int offset=0;offset<SaveBytes;offset+=chunk){
                int count=Math.Min(chunk,SaveBytes-offset);
                await file.ReadExactlyAsync(block.AsMemory(0,count));
                if(!current())return;
                destination.Write(block,0,count);
                if(Environment.TickCount64>=budget&&offset+count<SaveBytes){
                    await Task.Delay(1);
                    if(!current())return;
                    budget=Environment.TickCount64+4;
                }
            }
            if(file.Length!=SaveBytes||File.GetLastWriteTimeUtc(path).Ticks!=expected)throw new IOException("changed");
        }finally{Array.Clear(block);}
    }
    public void Share(byte[] bytes,object context)
    {
        using var buf=web.Environment.CreateSharedBuffer((ulong)bytes.Length);
        using(var stream=buf.OpenStream())stream.Write(bytes);
        web.PostSharedBufferToScript(buf,CoreWebView2SharedBufferAccess.ReadOnly,JsonSerializer.Serialize(context));
    }
    public Task Update(bool user=false)=>pump.Run(user,Load);
    async Task Load(bool user)
    {
        if(!user&&watch.Pending(Environment.TickCount64))return;
        if(!user)CheckStandard();
        var (file,automatic,stamp)=watch.Active;
        if(file==null)return;
        int version=watch.Generation;
        try{
            var info=new FileInfo(file);
            if(!info.Exists||info.Length!=SaveBytes)throw new IOException("invalid size");
            long t=info.LastWriteTimeUtc.Ticks;
            if(!watch.ShouldRead(file,t,DateTime.UtcNow.Ticks))return;
            bool again=stamp>0&&!user;
            using var buffer=web.Environment.CreateSharedBuffer((ulong)SaveBytes);
            using(var stream=buffer.OpenStream())
                await CopySnapshot(file,t,stream,()=>version==watch.Generation);
            if(version!=watch.Generation)return;
            var receipt=watch.Sent(t,Environment.TickCount64);
            var context=new{type="save",receipt,name=info.Name,changed=new DateTimeOffset(info.LastWriteTimeUtc).ToUnixTimeMilliseconds(),
                            refresh=again,watch=true,auto=automatic};
            web.PostSharedBufferToScript(buffer,CoreWebView2SharedBufferAccess.ReadOnly,JsonSerializer.Serialize(context));
        }catch(Exception e)when(e is IOException or UnauthorizedAccessException){
            if(version!=watch.Generation)return;
            watch.Restore();
            if(user||Environment.TickCount64-lastError>15000){
                lastError=Environment.TickCount64;
                send(new{type="error",message="存档可能正在写入或暂时不可用，保留上次进度，稍后再试。"});
            }
        }
    }
    public async Task Map(int layer)
    {
        if(layer!=0&&layer!=2)return;
        var file=Path.Combine(Install.Root,"QuestTracker","QuestTracker","maps",layer==0?"surface.dds":"shadow.dds");
        if(!File.Exists(file)||new FileInfo(file).Length>60000000)return;
        try{var bytes=await File.ReadAllBytesAsync(file);Share(bytes,new{type="map",layer});}
        catch(IOException){}
        catch(UnauthorizedAccessException){}
    }
    public static void Export(IWin32Window owner,string content)
    {
        if(content.Length>2300000)return;
        using var doc=JsonDocument.Parse(content);
        if(doc.RootElement.Str("format")!="grace-atlas-record")return;
        using var picker=new SaveFileDialog{RestoreDirectory=true,AddExtension=true,DefaultExt="json",OverwritePrompt=true,
            Filter="行旅手动记录|*.json",Title="导出勾选、收藏及路线偏好",FileName="赐福行旅-手动记录.json"};
        if(picker.ShowDialog(owner)==DialogResult.OK&&Path.GetExtension(picker.FileName).Equals(".json",StringComparison.OrdinalIgnoreCase))
            File.WriteAllText(picker.FileName,content);
    }
}
