using System;
using System.IO;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Drawing;
using System.Diagnostics;
using System.Linq;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace GraceAtlas;
internal sealed partial class MainWindow:Form
{
    readonly WebView2 view=new(){Dock=DockStyle.Fill,DefaultBackgroundColor=Color.FromArgb(17,28,28)};
    readonly System.Windows.Forms.Timer tick=new(){Interval=70};
    readonly bool play,testing,mock;
    readonly GuideHud? hud;
    readonly Stopwatch life=Stopwatch.StartNew();
    LocalStore? local;
    LiveSession? live;
    StudyRoutes? study;
    CoreWebView2? web;
    long watchAt,nextNav,debounce;
    readonly Controllers controllers=new();
    readonly PadShortcut shortcut=new();
    bool requireRelease;
    string uiSize="auto";
    int stickThreshold=8192;
    bool padScope,gameGlyphs=true,dialogOpen;
    // A modal common dialog must run after WebMessageReceived returns.
    async Task ShowFileDialog(Action show)
    {
        if(dialogOpen||disposed)return;
        dialogOpen=true;
        try{
            await Task.Yield();
            if(!disposed&&Visible)show();
        }finally{dialogOpen=false;requireRelease=true;}
    }
    readonly ReleaseWait pendingClose=new();
    PadSample previousPad;
    long lastPadTime;
    bool initialized,disposed,ready,panelShown,tickBusy,hadFocus;
    int previous;
    public int Code{get;private set;}
    public MainWindow(string mode)
    {
        streaming=mode=="--test-stream";testing=mode.StartsWith("--test-");play=mode=="--play";mock=mode=="--test-game-ui";
        if(play){hud=new GuideHud();Opacity=0;ShowInTaskbar=false;}
        Text=play?"赐福行旅 · 正在准备离线引导":"赐福行旅 · 艾尔登法环中文地图";
        MinimumSize=new Size(780,560);
        BackColor=Color.FromArgb(17,28,28);
        AutoScaleMode=AutoScaleMode.Dpi;
        var r=Screen.PrimaryScreen!.WorkingArea;
        Size=new Size(Math.Min(1540,(int)(r.Width*.90)),Math.Min(1030,(int)(r.Height*.90)));
        StartPosition=FormStartPosition.CenterScreen;
        if(testing){
            Opacity=0;ShowInTaskbar=false;StartPosition=FormStartPosition.Manual;
            Bounds=new Rectangle(-16000,-16000,1392,882);
        }
        var ico=Path.Combine(Program.Home,"data","guide.ico");
        if(File.Exists(ico))Icon=new Icon(ico);
        Controls.Add(view);tick.Tick+=OnTick;
        Shown+=InitializeView;
    }
    protected override bool ShowWithoutActivation=>testing||play&&!panelShown;
    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        if(!testing)controllers.Listen(Handle);
    }
    protected override void WndProc(ref Message m)
    {
        if(!testing&&m.Msg==0x00ff)controllers.Receive(m.LParam,life.ElapsedMilliseconds);
        if(!testing&&m.Msg==0x00fe&&m.WParam==(IntPtr)2)controllers.Unplug(m.LParam);
        base.WndProc(ref m);
    }
    // A one-press route selection and return uses the same slot, cycle and
    // destination. Stale samples or an unsupported destination keep the view open.
    internal static bool RouteAccepted(JsonElement msg,bool valid,int slot,int cycle,string target)
    {
        if(!msg.IsTrue("depart"))return true;
        return valid&&slot>=0&&cycle>=0&&target.Length>0&&msg.Num("slot")==slot&&
            msg.Num("cycle")==cycle&&string.Equals(msg.Str("target",144),target,StringComparison.Ordinal);
    }
    internal sealed class ReleaseWait
    {
        public enum Result { Waiting, Return, Changed, Held }
        long until,quiet;
        JsonElement? route;
        public bool Pending=>until>0;
        public void Reset(){until=quiet=0;route=null;}
        public void Start(JsonElement message,long now){
            route=message.IsTrue("depart")?message.Clone():null;
            until=now+2400;quiet=-1;
        }
        public Result Update(long now,bool pressed,bool valid,int slot,int cycle,string target){
            if(!Pending)return Result.Waiting;
            if(route is JsonElement r&&!RouteAccepted(r,valid,slot,cycle,target)){Reset();return Result.Changed;}
            if(now>until){Reset();return Result.Held;}
            if(pressed)quiet=-1;else if(quiet<0)quiet=now;
            if(quiet<0||now-quiet<90)return Result.Waiting;
            Reset();return Result.Return;
        }
    }
    string CurrentPage=>play||mock?Install.GamePage:Install.Page;
    bool LocalPage(string uri)=>Uri.TryCreate(uri,UriKind.Absolute,out var u)&&u.IsFile&&
        string.Equals(Path.GetFullPath(u.LocalPath),CurrentPage,StringComparison.OrdinalIgnoreCase);
    static bool ExternalLink(string uri)
    {
        if(!Uri.TryCreate(uri,UriKind.Absolute,out var u)||u.Scheme!="https"||!u.IsDefaultPort||u.UserInfo.Length>0)return false;
        return (u.Host=="www.bilibili.com"&&Regex.IsMatch(u.PathAndQuery,@"^/(video/BV[a-zA-Z0-9]+/\?p=\d+(&t=\d+)?|opus/\d+)$"))||
            (u.Host=="github.com"&&u.AbsolutePath.StartsWith("/jnnpsubm/WitcherGuide-EldenRing-Dev/",StringComparison.Ordinal));
    }
    async void InitializeView(object? sender,EventArgs ev)
    {
        try{
            Install.GuideCheck(play||mock);
            var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(Program.Home,testing?"work/test-browser":"state/browser"),
                new CoreWebView2EnvironmentOptions("--disable-background-networking --no-first-run --disable-component-update"));
            if(disposed)return;
            await view.EnsureCoreWebView2Async(env);
            web=view.CoreWebView2;
            var st=web.Settings;
            st.AreDevToolsEnabled=false;st.IsWebMessageEnabled=true;st.AreHostObjectsAllowed=false;
            st.AreDefaultContextMenusEnabled=false;st.IsStatusBarEnabled=false;st.IsPasswordAutosaveEnabled=false;st.IsGeneralAutofillEnabled=false;
            st.IsZoomControlEnabled=false;st.IsSwipeNavigationEnabled=false;
            st.AreBrowserAcceleratorKeysEnabled=false;
            web.NavigationStarting+=(_,e)=>{if(!LocalPage(e.Uri)||ready)e.Cancel=true;};
            web.NewWindowRequested+=(_,e)=>{
                e.Handled=true;
                if(testing||!e.IsUserInitiated||!ExternalLink(e.Uri))return;
                try{Process.Start(new ProcessStartInfo(e.Uri){UseShellExecute=true});}catch{Post(new{type="error",message="系统浏览器未能打开原片。"});}
            };
            web.PermissionRequested+=(_,e)=>{e.State=CoreWebView2PermissionState.Deny;};
            web.NavigationCompleted+=(_,e)=>{if(!e.IsSuccess&&e.WebErrorStatus!=CoreWebView2WebErrorStatus.OperationCanceled)Fail("本地页面未能打开。");};
            web.ProcessFailed+=(_,e)=>{if(!disposed&&e.ProcessFailedKind==CoreWebView2ProcessFailedKind.RenderProcessExited)Fail("页面渲染进程退出，请重新打开攻略。");};
            web.WebMessageReceived+=Receive;
            local=new LocalStore(web,Post);
            initialized=true;tick.Interval=15;tick.Start();
            if(play||mock)await web.AddScriptToExecuteOnDocumentCreatedAsync("window.atlasNightStart=true");
            if(!disposed)web.Navigate(new Uri(CurrentPage).AbsoluteUri);
        }catch(Exception e){Fail(e.GetBaseException().Message);}
    }
    void Post(object payload)
    {
        if(!disposed&&ready&&web!=null&&LocalPage(web.Source))
            web.PostWebMessageAsJson(JsonSerializer.Serialize(payload));
    }
    async void Receive(object? sender,CoreWebView2WebMessageReceivedEventArgs e)
    {
        if(!LocalPage(e.Source)||disposed||local==null)return;
        try{
            var text=e.WebMessageAsJson;
            if(text.Length>2600000)return;
            using var doc=JsonDocument.Parse(text);var msg=doc.RootElement;
            var type=msg.Str("type");
            if(!ready&&type!="ready")return;
            if(testing&&TestMessage(msg))return;
            switch(type){
            case "ready":
                if(ready)return;
                if(!Install.Ready(msg))throw new InvalidDataException("HTML 点位或攻略数据与安装版本不一致。");
                ready=true;Post(new{type="mode",game=play||mock,testing});
                if(!mock)local.Default();
                if(local.Watching)await local.Update(true);
                if(disposed)return;
                if(play){
                    var validated=await Task.Run(Install.Validate);
                    if(disposed)return;
                    live=new LiveSession(validated,Post);tick.Interval=36;
                    panelShown=false;Text="赐福行旅 · F6 显示地图";
                    Hide();
                }
                if(testing)await RunWebTest();
                break;
            case "map":await local.Map(msg.Num("layer"));break;
            case "chooseSave":
                if(!play&&!testing){
                    bool selected=false;
                    await ShowFileDialog(()=>selected=local.SelectFile(this));
                    if(selected&&!disposed)await local.Update(true);
                }
                break;
            case "defaultSave":
                if(!play&&!testing){
                    local.Default();
                    if(local.Watching)await local.Update(true);
                    else Post(new{type="info",message="等候标准存档出现，发现后会自动读取。"});
                }
                break;
            case "refresh":if(!play&&!testing){local.Reload();await local.Update(true);}break;
            case "readResult":local.Receipt(msg.Num("receipt"),true);break;
            case "retry":local.Receipt(msg.Num("receipt"),false);break;
            case "stopSave":if(!play)local.Reset();break;
            case "export":
                if(!testing&&Visible)await ShowFileDialog(()=>LocalStore.Export(this,msg.Str("content",2300000)));
                break;
            case "study":
                if(!play&&!mock){
                    try{study??=new StudyRoutes();await study.Execute(msg,Post);}
                    catch{Post(new{type="studyDone",token=msg.Num("token"),state="error"});}
                }
                break;
            case "cancelStudy":study?.Cancel();break;
            case "padScope":padScope=msg.IsTrue("on");break;
            case "padPrefs":
                stickThreshold=Math.Clamp(msg.Num("dead",25),18,42)*32768/100;
                shortcut.Configure(msg.Str("opener"),msg.Str("symbol"),!msg.IsFalse("hud"));
                gameGlyphs=!msg.IsFalse("gameGlyphs");uiSize=msg.Str("size");LayoutForPlay();break;
            case "return":
                if(play){
                    if(msg.IsTrue("depart")&&(live==null||!RouteAccepted(msg,live.Valid,live.Slot,live.Cycle,live.Target))){
                        Post(new{type="stay",message="角色或目标有变化，请重新确认。"});
                        break;
                    }
                    if(msg.IsTrue("pad"))pendingClose.Start(msg,life.ElapsedMilliseconds);
                    else SwitchPanel(false);
                }
                break;
            default:live?.Message(msg);break;
            }
        }catch(Exception ex){
            if(disposed)return;
            if(!ready||play&&live==null||testing)Fail(ex.GetBaseException().Message);
            else Post(new{type="error",message=ex.GetBaseException().Message});
        }
    }
    void LayoutForPlay()
    {
        if((!play&&!mock)||web==null||!Visible||ClientSize.Width<1)return;
        double units=uiSize switch{"large"=>1230,"small"=>1760,_=>1450};
        double zoom=96.0/Math.Max(96,DeviceDpi)*Math.Min(ClientSize.Width/units,ClientSize.Height/(units*.545));
        // Leave smaller windows at a comfortable minimum and scale 4K panels for sofa distances.
        double fit=Math.Round(Math.Clamp(zoom,.80,3.25),2);
        if(Math.Abs(view.ZoomFactor-fit)>.01)view.ZoomFactor=fit;
    }
    void SwitchPanel(bool open,bool byPad=false)
    {
        if(live==null||!play)return;
        if(open){
            var area=WindowsApi.Bounds(live.GameWindow);
            if(area.IsEmpty)return;
            panelShown=live.PanelOpen=true;watchAt=0;tick.Interval=15;
            hud!.Hide();
            FormBorderStyle=FormBorderStyle.None;WindowState=FormWindowState.Normal;StartPosition=FormStartPosition.Manual;
            TopMost=true;Bounds=area;Opacity=1;Show();Activate();view.Focus();LayoutForPlay();
            WindowsApi.SetForegroundWindow(Handle);
            Post(new{type="hotkey",action="show",pad=byPad,device=previousPad.Device??""});
        }else{
            Post(new{type="hotkey",action="suspend"});
            panelShown=live.PanelOpen=false;tick.Interval=36;
            TopMost=false;Hide();
            if(live.GameWindow!=IntPtr.Zero)WindowsApi.SetForegroundWindow(live.GameWindow);
        }
        pendingClose.Reset();
        shortcut.Reset();requireRelease=true;previousPad=default;
        debounce=life.ElapsedMilliseconds+220;
    }
    void PadUpdate(long now,PadSample pad)
    {
        bool reset=false;
        if(requireRelease){
            if(pad.Above(stickThreshold))return;
            requireRelease=false;reset=true;
        }
        if(reset||pad.Above(stickThreshold)||pad.Present!=previousPad.Present||previousPad.Above(stickThreshold)||now-lastPadTime>(padScope?42:1500)){
            Post(pad.ToPage(now,reset));lastPadTime=now;
        }
        previousPad=pad;
    }
    void HandleDisplay(long now)
    {
        if(live==null){
            if(!play){
                if(ContainsFocus||WindowsApi.ForegroundPid()==Environment.ProcessId)PadUpdate(now,controllers.Read(now));
                else if(!requireRelease){requireRelease=true;Post(new{type="hotkey",action="suspend"});}
            }
            return;
        }
        if(live.GamePid==0)return;
        uint fg=WindowsApi.ForegroundPid();
        bool panelActive=panelShown&&(ContainsFocus||fg==Environment.ProcessId);
        bool gameActive=fg==live.GamePid;
        if(!gameActive&&!panelActive){
            hud!.Hide();previous=0;hadFocus=false;shortcut.Reset();requireRelease=true;pendingClose.Reset();
            if(panelShown&&now>debounce+150){
                TopMost=false;Hide();panelShown=live.PanelOpen=false;tick.Interval=36;Post(new{type="hotkey",action="suspend"});
            }
            return;
        }
        var pad=controllers.Read(now);
        int bits=0;
        if(WindowsApi.Pressed(Keys.F6))bits|=1;
        if(WindowsApi.Pressed(Keys.F7))bits|=2;
        if(WindowsApi.Pressed(Keys.F8))bits|=4;
        int edge=hadFocus?bits&~previous:0;
        previous=bits;hadFocus=true;
        if(now>=debounce){
            if((edge&1)!=0){SwitchPanel(!panelShown);return;}
            if(panelActive&&pendingClose.Pending){
                switch(pendingClose.Update(now,pad.Above(stickThreshold),live.Valid,live.Slot,live.Cycle,live.Target)){
                    case ReleaseWait.Result.Return:SwitchPanel(false);break;
                    case ReleaseWait.Result.Changed:
                        requireRelease=true;
                        Post(new{type="stay",message="角色或目标有变化，请重新确认。"});break;
                    case ReleaseWait.Result.Held:
                        requireRelease=true;
                        Post(new{type="stay",message="请先松开手柄按键，再返回游戏。"});break;
                }
                return;
            }
            if(gameActive&&!panelShown){
                previousPad=pad;
                if(shortcut.Update(pad,now)){SwitchPanel(true,true);return;}
            }
            if((edge&2)!=0&&live.Valid)Post(new{type="hotkey",action="skip"});
            if((edge&4)!=0){shortcut.ToggleHud();Post(new{type="hotkey",action="hud",visible=shortcut.ShowHud});}
            if(panelActive)PadUpdate(now,pad);
        }
        if(gameActive&&!panelShown&&shortcut.ShowHud&&(!live.Valid||!live.InMenu&&!live.InFight)){
            var opener=pad.Present?shortcut.Hint(pad):"F6";
            hud!.RefreshData(WindowsApi.Bounds(live.GameWindow),live,opener,live.Cue.Label(gameGlyphs&&pad.Present,shortcut.Sony(pad)));
        }else hud!.Hide();
    }
    // Leave the WinForms timer available while a shared snapshot is being read.
    // LocalStore serializes reads and remembers newer explicit choices.
    async void RefreshBackground(int testDelay=0)
    {
        try{
            if(streaming&&testDelay>0)await Task.Delay(testDelay);
            if(!disposed&&local!=null)await local.Update();
        }catch(Exception ex){if(!disposed)Fail(ex.GetBaseException().Message);}
    }
    void OnTick(object? sender,EventArgs e)
    {
        if(tickBusy||disposed||!initialized||dialogOpen)return;
        tickBusy=true;
        try{
            long now=life.ElapsedMilliseconds;
            if(!ready&&now>42000){Fail("加载超时，请检查 WebView2 运行时和本地 HTML。");return;}
            if(testing){
                if(now>95000){Fail("test timeout");return;}
                if(streamActive)StreamStep(now);
                return;
            }
            if(!ready||local==null)return;
            if(live!=null){
                if(now>=nextNav){nextNav=now+100;live.Tick();}
                if(live.Finished){Close();return;}
            }
            HandleDisplay(now);
            if((!play||panelShown||live?.FollowPickups==true)&&now>=watchAt){watchAt=now+(play?10000:3800);RefreshBackground();}
        }catch(Exception ex){if(!disposed)Fail(ex.GetBaseException().Message);}
        finally{tickBusy=false;}
    }
    void Fail(string message)
    {
        if(disposed)return;
        tick.Stop();Code=1;
        if(testing)TestLog("FAIL "+message);
        else MessageBox.Show(this,message,"赐福行旅",MessageBoxButtons.OK,MessageBoxIcon.Warning);
        Close();
    }
    protected override void OnFormClosed(FormClosedEventArgs e)
    {
        disposed=true;tick.Stop();tick.Dispose();local?.Reset();
        study?.Dispose();live?.Dispose();hud?.Close();hud?.Dispose();
        view.Dispose();base.OnFormClosed(e);
    }
}
