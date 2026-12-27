using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

namespace GraceAtlas;

// Both modes use the same local planner budget. Only the caller's own
// route engine may be paused. Never change the game or paging settings.
internal static class MemoryReserve
{
    [StructLayout(LayoutKind.Sequential)]
    struct Snapshot
    {
        public uint Size,Load;
        public ulong Physical,Available,Commit,Spare,Virtual,FreeVirtual,Extended;
    }
    [DllImport("kernel32.dll",SetLastError=true)]
    [return:MarshalAs(UnmanagedType.Bool)]
    static extern bool GlobalMemoryStatusEx(ref Snapshot value);
    // The page file is shared with unrelated apps. GlobalMemoryStatusEx may
    // report limits of a process or a Job, so also check SYSTEM commit pressure.
    [StructLayout(LayoutKind.Sequential)]
    struct Performance
    {
        public uint Size;
        public nuint Used,Limit,Peak,Physical,Free,Cache,Kernel,Paged,Nonpaged,Page;
        public uint Handles,Processes,Threads;
    }
    [DllImport("psapi.dll",SetLastError=true)]
    [return:MarshalAs(UnmanagedType.Bool)]
    static extern bool GetPerformanceInfo(out Performance value,uint size);
    const ulong MiB=1024UL*1024;
    internal static bool CommitFits(ulong used,ulong limit,bool starting)
        =>limit>0&&(double)used/limit < (starting?.835:.878);
    internal static bool SystemMargin(bool starting)
        =>GetPerformanceInfo(out var p,(uint)Marshal.SizeOf<Performance>())&&CommitFits(p.Used,p.Limit,starting);

    internal static bool Safe(ulong freeMb,ulong headroomMb,long workerMb,bool starting)
        =>freeMb>(starting?2304UL:1152UL)&&headroomMb>(starting?3584UL:2304UL)&&workerMb<5380;
    internal static bool Playing()
    {
        if(!Mutex.TryOpenExisting(@"Local\GraceAtlas-Play",out var marker))return false;
        marker?.Dispose();return true;
    }
    internal static bool Room(long systemMb,long homeMb,bool starting)=>
        systemMb>(starting?1536L:1024L)&&homeMb>(starting?2048L:960L);
    internal static bool StorageOk(bool starting)
    {
        try{
            long Free(string path)=>new DriveInfo(Path.GetPathRoot(path)!).AvailableFreeSpace>>20;
            return Room(Free(Environment.SystemDirectory),Free(Program.Home),starting);
        }catch(Exception e)when(e is IOException or UnauthorizedAccessException){return false;}
    }
    internal static bool Ready(Process? child=null,bool live=false)
    {
        var starting=child==null&&!live;
        if(!StorageOk(starting)||!SystemMargin(starting))return false;
        var q=new Snapshot{Size=(uint)Marshal.SizeOf<Snapshot>()};
        if(!GlobalMemoryStatusEx(ref q))return false;
        long own=0;
        if(child!=null){
            try{child.Refresh();if(child.HasExited)return true;own=child.PrivateMemorySize64>>20;}
            catch(InvalidOperationException){return true;}
            catch(System.ComponentModel.Win32Exception){return true;}
        }
        return Safe(q.Available/MiB,q.Spare/MiB,own,starting);
    }
    static readonly System.Collections.Generic.Dictionary<string,string?> inherited=new(StringComparer.OrdinalIgnoreCase);
    internal static string Temporary=>Path.Combine(Program.Home,"work","temp");
    // Apply to the WebView and any workers launched by the embedded planner.
    // No registry edits, machine/user environment changes or global path hooks.
    internal static void Localize()
    {
        Directory.CreateDirectory(Temporary);
        void Apply(string key,string value)
        {
            if(inherited.TryAdd(key,Environment.GetEnvironmentVariable(key)))
                Environment.SetEnvironmentVariable(key,value,EnvironmentVariableTarget.Process);
        }
        foreach(var name in new[]{"TMP","TEMP","TMPDIR"})Apply(name,Temporary);
        foreach(var name in new[]{"OMP_NUM_THREADS","OPENBLAS_NUM_THREADS","MKL_NUM_THREADS","NUMEXPR_NUM_THREADS"})Apply(name,"1");
        Apply("PYTHONDONTWRITEBYTECODE","1");
        Apply("ERNAV_OW_SHARD_CACHE","8");
        Apply("ROUTE_SERVER_STRICT_MANIFEST","1");
    }
    internal static void ParentEnvironment(ProcessStartInfo info)
    {
        // ME3 and its game should inherit exactly the launcher's original values.
        foreach(var (key,value) in inherited)
            if(value==null)info.Environment.Remove(key);else info.Environment[key]=value;
    }
    internal static void Prepare(ProcessStartInfo info)
    {
        var dir=Temporary;
        System.IO.Directory.CreateDirectory(dir);
        foreach(var name in new[]{"TMP","TEMP","TMPDIR"})info.Environment[name]=dir;
        foreach(var name in new[]{"OMP_NUM_THREADS","OPENBLAS_NUM_THREADS","MKL_NUM_THREADS","NUMEXPR_NUM_THREADS"})info.Environment[name]="1";
        info.Environment["PYTHONDONTWRITEBYTECODE"]="1";
    }
}
