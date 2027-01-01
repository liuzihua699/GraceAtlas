global using System.IO;
global using System.Windows;
global using System.Windows.Controls;
global using System.Windows.Input;
global using System.Windows.Media;
using System.ComponentModel;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Windows.Controls.Primitives;
using System.Windows.Interop;
using System.Windows.Threading;

[assembly: System.Windows.ThemeInfo(ResourceDictionaryLocation.None, ResourceDictionaryLocation.SourceAssembly)]
namespace Limgrave;
internal static class Program
{
    [STAThread]
    static int Main(string[] args)
    {
        System.Text.Encoding.RegisterProvider(System.Text.CodePagesEncodingProvider.Instance);
        var app=new Application {ShutdownMode=ShutdownMode.OnLastWindowClose};
#if QUALITY_CHECK
        return Checks.Run(args);
#else
        var library=new Library(AppContext.BaseDirectory);
        if(args is ["--check"])
        {
            // Headless verification only. No window, no game command and no activation of a mod.
            try
            {
                var ui=new MainWindow(library);
                var mods=library.Load();
                if(library.Warning!=""||library.Issue(mods)!=null)return 2;
                foreach(var item in mods.Where(m=>m.Enabled&&m.Type==Kind.Native))ImportSession.NativeHeader(item.Location);
                string file=library.Prepare(mods);
                Task.Run(()=>library.ValidateProfile(file)).GetAwaiter().GetResult();
                ui.Scene.Measure(new Size(1040,650));
                ui.Scene.Arrange(new Rect(0,0,1040,650));
                ui.Scene.UpdateLayout();
                return ui.Backdrop.Source?.Width>0 && ui.EnabledCount.Text.Contains(mods.Count(m=>m.Enabled).ToString()) ? 0 : 3;
            }
            catch {return 1;}
        }
        const string instance=@"Local\GraceAtlas.Launcher.C2CE9E52";
        using var mutex=new Mutex(true,instance,out bool owner);
        using var wake=new EventWaitHandle(false,EventResetMode.AutoReset,instance+".Show");
        if(!owner){wake.Set();return 0;}
        try
        {
            var ui=new MainWindow(library);
            var listener=ThreadPool.RegisterWaitForSingleObject(wake,(_,_)=>app.Dispatcher.BeginInvoke(()=>
            {
                if(ui.WindowState==WindowState.Minimized)ui.WindowState=WindowState.Normal;
                ui.Activate();
            }),null,-1,false);
            try{return app.Run(ui);}
            finally{listener.Unregister(null);}
        }
        catch(Exception e)
        {
            MessageBox.Show("启动器无法打开。\n"+e.GetBaseException().Message,"艾尔登法环启动器",MessageBoxButton.OK,MessageBoxImage.Warning);
            return 1;
        }
        finally{mutex.ReleaseMutex();}
#endif
    }
}

public partial class MainWindow : Window
{
    bool launching,closed;
    [DllImport("dwmapi.dll")]
    static extern int DwmSetWindowAttribute(nint hwnd,int attribute,ref int value,int size);
    internal MainWindow(Library library)
    {
        this.library=library;mods=library.Load();
        InitializeComponent();
        var area=SystemParameters.WorkArea;
        double scale=Math.Min(1.0,Math.Min((area.Width-32)/1040,(area.Height-32)/650));
        if(scale<1&&scale>.1){Width=1040*scale;Height=650*scale;}
        SourceInitialized+=(_ ,_)=>{
            int rounded=2;
            _=DwmSetWindowAttribute(new WindowInteropHelper(this).Handle,33,ref rounded,sizeof(int));
        };
        Exit.Click+=(_,_)=>Close();
        Min.Click+=(_,_)=>WindowState=WindowState.Minimized;
        Play.Click+=async(_,_)=>await Start();
        Manage.Click+=(_,_)=>OpenDrawer();
        PreviewMouseDown+=(_,_)=>{inputFocus=false;PadMode(false);};
        MouseLeftButtonDown+=(_,e)=>
        {
            if(e.ButtonState!=MouseButtonState.Pressed)return;
            if(Overlay.Visibility==Visibility.Visible)
            {
                if(e.OriginalSource==Overlay)Back();
                return;
            }
            var p=e.GetPosition(Scene);
            if(isManaging&&p.X>600&&p.Y>60){ShowHome();return;}
            if(!isManaging||p.Y<54)
            {
                try{DragMove();}catch(InvalidOperationException){ }
            }
        };
        ConnectInput();ConnectDrop();Refresh();
        Closing+=ClosingWindow;
        Closed+=(_,_)=>{closed=true;StopPad();};
    }
    void ClosingWindow(object? sender,CancelEventArgs e)
    {
        if(importing!=null)
        {
            e.Cancel=true;exitAfterImport=true;importing.Cancel();return;
        }
        if(review!=null)CancelReview();
    }
    static bool GameExists()
    {
        var games=Process.GetProcessesByName("eldenring");
        try{return games.Length!=0;}
        finally{foreach(var p in games)p.Dispose();}
    }
    void Busy(bool value)
    {
        launching=value;
        Play.IsEnabled=Manage.IsEnabled=!value;
        PlayTitle.Text=value?"正在启动…":"启动游戏";
        PlayIcon.Visibility=value?Visibility.Collapsed:Visibility.Visible;
    }
    async Task Start()
    {
        if(launching||isManaging||Overlay.Visibility==Visibility.Visible||closed)return;
        if(GameExists()){Message("游戏正在运行","请先退出当前游戏，再应用新的模组组合。");return;}
        if(library.Issue(mods) is string issue)
        {
            Prompt("请检查模组",issue,"模组管理",()=>{CloseDialog();OpenDrawer();});
            return;
        }
        Busy(true);
        try
        {
            var list=mods.ToArray();
            string file=await Task.Run(()=>
            {
                foreach(var m in list.Where(m=>m.Enabled&&m.Type==Kind.Native))ImportSession.NativeHeader(m.Location);
                return library.Prepare(list);
            });
            if(closed)return;
            await library.ValidateProfile(file);
            if(closed)return;
            var cmd=library.Command(file,false);
#if QUALITY_CHECK
            throw new InvalidOperationException("Game launch is not compiled into offline checks");
#else
            if(GameExists()){Message("游戏正在运行","已取消重复启动。");return;}
            using var process=Process.Start(cmd)??throw new InvalidOperationException("无法启动 ME3。");
            var clock=Stopwatch.StartNew();
            while(!closed&&clock.Elapsed.TotalSeconds<75)
            {
                if(GameExists()){Close();return;}
                if(process.HasExited&&process.ExitCode!=0)
                    throw new InvalidOperationException($"ME3 退出代码 {process.ExitCode}。请检查 Steam 与游戏路径，或在模组管理里停用最近导入的模组。");
                await Task.Delay(650);
            }
            if(!closed)Message("尚未检测到游戏","请检查 Steam 是否已启动、游戏是否已安装。如果游戏仍在加载，请等待完成，避免重复启动。");
#endif
        }
        catch(Exception e){if(!closed)Error("启动失败",e);}
        finally{if(!closed)Busy(false);}
    }
}
