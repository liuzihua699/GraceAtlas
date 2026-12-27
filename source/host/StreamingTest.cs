using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Threading.Tasks;

namespace GraceAtlas;

// Runs in the hidden WebView without opening or polling a game. Use the
// production timer, repeated read-only snapshots and synthetic controller data.
// Two delayed reads expose input starvation even if the file is in the OS cache.
internal sealed partial class MainWindow
{
    readonly bool streaming;
    bool streamActive;
    int streamReads,streamFrame,slowPulses;
    long streamLast,delayedUntil;
    readonly List<int> streamIntervals=new(), regularIntervals=new();

    void StreamStep(long now)
    {
        if(!streaming||!testing||play||live!=null||local==null)throw new InvalidOperationException("stream test mode");
        if(streamLast>0){
            int delta=(int)(now-streamLast);
            streamIntervals.Add(delta);
            if(now<delayedUntil)slowPulses++;
            if(streamLast>=delayedUntil)regularIntervals.Add(delta);
        }
        streamLast=now;
        ++streamFrame;
        PadUpdate(now,streamFrame<158?new PadSample("xbox",LX:11700,RT:231):new PadSample("xbox"));
        if(streamFrame>=158){streamActive=false;return;}
        if(streamFrame is 19 or 53 or 87 or 121){
            bool slow=streamFrame is 53 or 121;
            if(local.Busy)throw new Exception("save refresh did not finish");
            local.Reload();
            if(slow)delayedUntil=now+138;
            RefreshBackground(slow?138:0);
        }
    }

    async Task RunStreamTest()
    {
        if(!streaming||web==null||local==null||!local.Watching||streamReads!=1)throw new Exception("stream test requires a readable standard save");
        Post(new{type="hotkey",action="show",pad=true,device="xbox"});
        Post(new{type="hotkey",action="controller",code="y"});
        await Task.Delay(290);
        string init=await web.ExecuteScriptAsync("""
        (()=>{
          if(!document.body.classList.contains('pad-map'))return false;
          let q=window.__inputStats={moves:0,gaps:[],steps:0,prev:0,widths:[]};
          chrome.webview.addEventListener('message',e=>{
            if(e.data.type!=='pad'||!e.data.rt)return;
            const t=performance.now();q.moves++;if(q.prev)q.gaps.push(t-q.prev);q.prev=t;
            const x=document.querySelector('#keyline .scale');
            if(x&&!q.widths.includes(x.style.cssText)){q.widths.push(x.style.cssText);q.steps++;}
          });
          return true;
        })()
        """);
        if(init!="true")throw new Exception("missing controller map");
        streamActive=true;
        for(int n=0;n<250&&(streamActive||streamReads<5);n++)await Task.Delay(60);
        await Task.Delay(140);
        string stats=await web.ExecuteScriptAsync("""
        (()=>{const q=window.__inputStats;return {moves:q.moves,steps:q.steps,maxMs:Math.round(Math.max(...q.gaps)),over50:q.gaps.filter(v=>v>50).length,inMap:document.body.classList.contains('pad-map')}})()
        """);
        TestLog("web "+stats);
        using var doc=JsonDocument.Parse(stats);
        var m=doc.RootElement;
        if(streamIntervals.Count==0)throw new Exception("missing timer");
        var a=streamIntervals.Order().ToArray();
        TestLog($"host steps={streamFrame} reads={streamReads} medianMs={a[a.Length/2]} p95Ms={a[(int)(a.Length*.95)]} maxMs={a[^1]} over50={a.Count(i=>i>50)} diskMaxMs={regularIntervals.Max()} slowPulses={slowPulses}");
        if(streamActive||streamReads!=5||issues!=0||streamFrame!=158||m.Num("moves")!=157||m.Num("steps")<3||!m.IsTrue("inMap"))throw new Exception("concurrent save and controller test failed");
        if(slowPulses<4)throw new Exception("automatic save paused input");
        TestLog("PASS read-only desktop stream and simultaneous trigger zoom");
        Close();
    }
}
