using System;
using System.Threading.Tasks;

namespace GraceAtlas;

// UI-thread only. Automatic ticks coalesce. File selection, reset and reload
// already advance SaveWatch.Generation, so the last deliberate choice wins
// and no second snapshot is kept while the first is being abandoned.
internal sealed class SnapshotQueue
{
    internal bool Busy{get;private set;}
    bool requested;
    internal async Task Run(bool user, Func<bool,Task> load)
    {
        if(Busy){requested|=user;return;}
        Busy=true;
        try{
            do{
                requested=false;
                await load(user);
                user=true;
            }while(requested);
        }finally{Busy=false;requested=false;}
    }
}

// No paths leave this process. Only the page can confirm a snapshot after
// checking the character table and individual slot checksums. A failed file
// selection must not silently redirect or disable the last working monitor.
internal sealed class SaveWatch
{
    internal sealed record Choice(string? Path,bool Auto,long Stamp);
    internal Choice Active {get;private set;}=new(null,false,-1);
    internal int Generation {get;private set;}
    internal bool Force {get;private set;}
    internal bool Awaiting=>receipt!=0;
    internal bool Switching=>previous!=null;
    internal bool Pending(long now)=>Awaiting&&now-sentAt<30000;
    Choice? previous,failed;
    int next,receipt,retries;
    long stamp,sentAt;
    internal void Select(string? path,bool auto)
    {
        if(path==null)previous=null;
        else if(Active.Stamp>0&&previous==null)previous=Active;
        Active=new(path,auto,-1);
        Generation++;Force=path!=null;receipt=retries=0;
        failed=null;
    }
    internal void Refresh(){Force=true;failed=null;retries=0;receipt=0;Generation++;}
    internal bool Rejected(string path,long time)=>failed!=null&&time==failed.Stamp&&
        string.Equals(path,failed.Path,StringComparison.OrdinalIgnoreCase);
    internal bool ShouldRead(string path,long time,long now)=>
        Force||Active.Stamp!=time&&!Rejected(path,time)&&now-time>=950*TimeSpan.TicksPerMillisecond;
    internal int Sent(long time,long now)
    {
        if(stamp!=time)retries=0;
        stamp=time;sentAt=now;Force=false;
        return receipt=++next;
    }
    internal bool Confirm(int id,bool ok)
    {
        if(id<=0||id!=receipt)return false;
        receipt=0;
        if(ok){
            Active=Active with{Stamp=stamp};previous=failed=null;retries=0;
        }else if(previous!=null){
            failed=Active with{Stamp=stamp};
            Restore();
        }else if(retries++<3)Force=true;
        else failed=Active with{Stamp=stamp};
        return true;
    }
    internal void Restore()
    {
        if(previous==null)return;
        Active=previous;previous=null;
        Generation++;Force=false;receipt=retries=0;
    }
}
