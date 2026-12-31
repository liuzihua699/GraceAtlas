using System;
using System.IO;
using System.Threading.Tasks;
using System.Text.Json;
using System.Linq;
namespace GraceAtlas;
internal sealed partial class MainWindow
{
    bool webMap,webMapSent;
    int slotsRead,issues;
    string simulatedTarget="";
    string LogFile=>Path.Combine(Program.Home,"work",mock?"web-game.log":streaming?"web-stream.log":"web-guide.log");
    void TestLog(string s){Directory.CreateDirectory(Path.GetDirectoryName(LogFile)!);File.AppendAllText(LogFile,s+Environment.NewLine);}
    bool TestMessage(JsonElement msg)
    {
        switch(msg.Str("type")){
        case "readResult":if(streaming)streamReads++;slotsRead=msg.Num("slots");issues=msg.Num("issues");return false;
        case "mapResult":webMapSent=true;webMap=msg.IsTrue("ok");return true;
        case "target":simulatedTarget=msg.Str("id",144);TestLog("selected "+simulatedTarget);return true;
        case "return":
            if(mock&&(!msg.IsTrue("depart")||!RouteAccepted(msg,true,9,17,simulatedTarget)))throw new InvalidDataException("unmatched navigation request");
            TestLog("return requested pad="+msg.IsTrue("pad"));return true;
        case "clear":simulatedTarget="";TestLog("target cleared");return true;
        case "retry":TestLog("read rejected");return false;
        default:return false;
        }
    }
    async Task RunWebTest()
    {
        if(!testing||play||live!=null||web==null||local==null)throw new InvalidOperationException("test mode");
        TestLog("page ready. offline mock="+mock);
        await Task.Delay(350);
        if(local.Watching){
            for(int n=0;n<60&&slotsRead==0;n++)await Task.Delay(80);
            if(slotsRead<=0||issues!=0)throw new Exception("shared save was not decoded");
            TestLog("read-only active profiles="+slotsRead);
        }
        if(streaming){await RunStreamTest();return;}
        await local.Map(0);
        for(int n=0;n<40&&!webMapSent;n++)await Task.Delay(80);
        TestLog("map shared="+webMapSent+" native BC7="+webMap);
        string check=await web.ExecuteScriptAsync(mock?
            "document.documentElement.dataset.loaded==='true'&&document.querySelectorAll('#journeyTabs button').length===3":
            "document.documentElement.dataset.loaded==='true'&&document.querySelectorAll('#tabs button').length===5");
        if(check!="true")throw new Exception("page inactive");
        if(mock){
            var now=DateTimeOffset.UtcNow;
            var s=JsonSerializer.SerializeToElement(new{type="sample",at=now,level=23,saveSlot=9,clearCount=17,
                session=new{known=true,online=false,remote=false},hp=101,
                flags=new{test=false},position=new{x=141.61,y=110.65,z=-17.79},map="m60_10_09_02"});
            if(!LiveSession.Allowed(s,now.ToUnixTimeMilliseconds()))throw new Exception("mock rejected");
            if(LiveSession.Allowed(s,now.ToUnixTimeMilliseconds()+6000))throw new Exception("stale accepted");
            var messages=JsonSerializer.Deserialize<JsonElement>(s.GetRawText().Replace("\"online\":false","\"online\":true"));
            if(!LiveSession.Allowed(messages,now.ToUnixTimeMilliseconds()))throw new Exception("local message session rejected");
            foreach(var sample in new[]{s,messages}){
                var foreign=JsonSerializer.Deserialize<JsonElement>(sample.GetRawText().Replace("\"remote\":false","\"remote\":true"));
                if(LiveSession.Allowed(foreign,now.ToUnixTimeMilliseconds()))throw new Exception("foreign world accepted");
            }
            foreach(var text in new[]{s.GetRawText().Replace("{\"test\":false}","{}"),s.GetRawText().Replace("\"flags\":","\"flagReadError\":\"incomplete\",\"flags\":"),s.GetRawText().Replace("m60_10_09_02","invalid-form")}){
                if(LiveSession.Allowed(JsonSerializer.Deserialize<JsonElement>(text),now.ToUnixTimeMilliseconds()))throw new Exception("invalid sample accepted");
            }
            Post(new{type="signal",ready=true,connected=true,status="模拟",target=""});
            Post(LiveSession.ToPage(s));
            await Task.Delay(500);
            async Task RequireUi(string expression,string message){
                for(int j=0;j<16;j++){
                    if(await web.ExecuteScriptAsync("!!("+expression+")")=="true")return;
                    await Task.Delay(80);
                }
                var state=await web.ExecuteScriptAsync("JSON.stringify([document.body.dataset.screen,document.activeElement?.dataset?.key,document.getElementById('scrim').hidden])");
                throw new Exception("Controller step "+message+" "+state);
            }
            long t=50;
            async Task Tap(int bits,string pad="xbox"){
                Post(new PadSample(pad,bits).ToPage(t+=50));Post(new PadSample(pad).ToPage(t+=50));await Task.Delay(56);
            }
            const string area="document.body.dataset.screen";
            void Open(string pad="xbox")=>Post(new{type="hotkey",action="show",pad=true,device=pad});
            Open();
            await RequireUi(area+"==='goal'&&document.activeElement?.dataset.key==='go'","home focus");
            await RequireUi("document.querySelectorAll('#journeyTabs button').length===3&&getComputedStyle(document.querySelector('.header')).display==='none'","single menu");
            await Tap(512);await RequireUi(area+"==='side'&&document.querySelectorAll('.gp-row').length<=5","quest tab");
            await Tap(512);await RequireUi(area+"==='loot'&&document.querySelectorAll('.gp-row').length<=5","collection tab");
            await Tap(8192);await Tap(32768);
            await RequireUi(area+"==='map'&&document.body.classList.contains('pad-map')","map");
            await Tap(512);
            await RequireUi("document.querySelector('#journeyTabs .here')?.textContent.includes('地下')","underground");
            await Tap(256);await Tap(32768);await Tap(16);
            await RequireUi(area+"==='menu'&&document.querySelectorAll('.gp-row').length<=6&&!document.getElementById('quickGrid')","short menu");
            await Tap(8192);await Tap(128);
            await RequireUi("!!document.getElementById('padGrid')","keyboard");
            foreach(int bit in new[]{2,8,4096,1,8,4096,32768})await Tap(bit);
            await RequireUi(area+"==='results'&&document.activeElement.textContent.includes('壶村')","pinyin keyboard HC");
            await Tap(4096);await Task.Delay(310);
            var log=File.ReadAllText(LogFile);
            int sent=log.LastIndexOf("selected native.grace.76245",StringComparison.Ordinal);
            if(sent<0||log.LastIndexOf("return requested pad=True",StringComparison.Ordinal)<sent)throw new Exception("destination before return");
            Post(new{type="hotkey",action="suspend"});Open("ps");
            await RequireUi(area+"==='goal'&&document.querySelector('h1')?.textContent.includes('壶村')&&document.querySelector('#actKey')?.textContent.includes('×')","PS active route");
            await Tap(16384,"ps");
            await RequireUi(area+"==='note'","short square opens details");
            await Tap(8192,"ps");
            for(int i=0;i<19;i++)Post(new PadSample("ps",16384).ToPage(t+=45));
            Post(new PadSample("ps").ToPage(t+=45));
            await RequireUi(area+"==='goal'&&!document.querySelector('h1')?.textContent.includes('壶村')","hold square skips");
            await Task.Delay(180);
            if(!File.ReadAllText(LogFile).Contains("target cleared"))throw new Exception("clear request not observed");
            TestLog("PASS WebView2 synthetic controller home, quests, collections, layers, compact menu, HC, route delivery, return and PS skip");
        }
        if(!mock){
            if(slotsRead>0)await web.ExecuteScriptAsync("document.querySelector('#sourceButton').click();document.querySelector('[data-action=manual]').click()");
            await web.ExecuteScriptAsync("document.querySelector('#query').value='hc';document.querySelector('#query').dispatchEvent(new Event('input'));document.querySelector('#railBody [data-action=inspect]').click();document.querySelector('#detail [data-action=ground-view]').click()");
            for(int j=0;j<80;j++){
                await Task.Delay(120);
                check=await web.ExecuteScriptAsync("document.querySelector('#keyline').textContent.includes('地形参考')");
                if(check=="true")break;
            }
            if(check!="true")throw new Exception("close terrain in local webview");
            TestLog("PASS vector terrain in WebView2");
            await web.ExecuteScriptAsync("document.querySelector('#detail [data-action=study]').click()");
            check=await web.ExecuteScriptAsync("[...document.querySelectorAll('#studyStart option')].some(i=>i.value==='native.grace.76217')");
            if(check!="true")throw new Exception("study start");
            await web.ExecuteScriptAsync("document.querySelector('#studyStart').value='native.grace.76217';document.querySelector('#dialog [data-action=study-go]').click()");
            await Task.Delay(420);
            await web.ExecuteScriptAsync("document.querySelector('#dialog [data-action=close-modal]').click()");
            await Task.Delay(300);
            check=await web.ExecuteScriptAsync("document.querySelector('#scrim').hidden");
            if(check!="true")throw new Exception("cancel study");
            await web.ExecuteScriptAsync("document.querySelector('#detail [data-action=study]').click();document.querySelector('#studyStart').value='native.grace.76217';document.querySelector('#dialog [data-action=study-go]').click()");
            for(int j=0;j<240;j++){
                await Task.Delay(240);
                check=await web.ExecuteScriptAsync("!!document.getElementById('projection')&&document.getElementById('dialog').textContent.includes('本机路线预览')");
                if(check=="true")break;
            }
            if(check!="true")throw new Exception("study projection");
            await web.ExecuteScriptAsync("document.querySelector('#dialog [data-action=act-next]').click();document.querySelector('#dialog [data-action=preview-map]').click()");
            await Task.Delay(250);
            check=await web.ExecuteScriptAsync("document.querySelector('#guidebar').textContent.includes('壶村')&&document.querySelector('#guidebar').textContent.includes('本机估算')");
            if(check!="true")throw new Exception("study in map");
            TestLog("PASS web route request, cancellation, independent recompute and map rendering");
        }
        TestLog("PASS local web host");
        Close();
    }
}
