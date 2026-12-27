using System;
using System.IO;
using System.Reflection;
using System.Text;
using System.Linq;
using System.Diagnostics;
using System.Threading;
using System.Windows.Forms;

namespace GraceAtlas;
static partial class Program
{
    public static string AppDir => Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, ".."));
    public static string Home => Path.GetFullPath(Path.Combine(AppDir, "..","..",".."));
    static string DescribeEngine()
    {
        var engine = Assembly.LoadFrom(Path.Combine(AppDir, "hud-bin", "GuideTestHud.dll"));
        var lines = new System.Collections.Generic.List<string>();
        foreach (string name in new[]{"WorldMarkerBridge","GuideStep","GuideLibrary","OfflineNavigator","WorldMarkerSettings","NearbyCollectibles","UiI18n"})
        {
            var type = engine.GetType("GuideTestHud."+name,true)!;
            lines.Add(type.FullName!);
            lines.AddRange(type.GetConstructors().Select(c=>c.ToString()!));
            lines.AddRange(type.GetMethods(BindingFlags.Static|BindingFlags.Public|BindingFlags.Instance|BindingFlags.DeclaredOnly)
                .Where(m=>!m.Name.StartsWith("set_")).Select(m=>m.ToString()!));
        }
        return string.Join(Environment.NewLine,lines);
    }
    [STAThread]
    public static int Main(string[] args)
    {
        bool testing=args.Length>0&&(args[0].StartsWith("--test-",StringComparison.Ordinal)||args[0].StartsWith("--check",StringComparison.Ordinal));
        try
        {
            Directory.CreateDirectory(Path.Combine(Home,"work"));
            MemoryReserve.Localize();
            if(args is ["--test-precompute",var cases])return StudyRoutes.Batch(cases).GetAwaiter().GetResult();
            if(args is ["--test-study"])return StudyRoutes.SelfCheck().GetAwaiter().GetResult();
            if (args is ["--test-bridge"])return BridgeTest.Run();
            if (args is ["--test-engine"])
            {
                File.WriteAllText(Path.Combine(Home,"work","api.txt"),DescribeEngine(),Encoding.UTF8);
                return 0;
            }
            if(args is ["--check-guide"]){Install.GuideCheck();return 0;}
            if(args is ["--check"]){
                var checkedBuild=Install.Validate();
                File.WriteAllText(Path.Combine(Home,"work","preflight.txt"),"Offline files and build OK. No game started. "+checkedBuild.Hash+Environment.NewLine);
                return 0;
            }
            if(args.Length>1||args.Length==1&&args[0] is not ("--play" or "--guide" or "--test-web" or "--test-game-ui" or "--test-stream" or "--test-pad"))return 2;
            var mode=args.Length==0?"--guide":args[0];
            Application.SetHighDpiMode(HighDpiMode.PerMonitorV2);
            Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
            if(args is ["--test-pad"])return ControllerTest.Run();
            using var gate=new Mutex(true,@"Local\GraceAtlas-"+(mode=="--play"?"Play":testing?"Test":"Book"),out bool first);
            if(!first){
                if(!testing)MessageBox.Show("该模式已在运行。请查看任务栏，游戏中按 F6 打开。","赐福行旅");
                return 3;
            }
            if(testing)File.WriteAllText(Path.Combine(Home,"work",mode=="--test-game-ui"?"web-game.log":mode=="--test-stream"?"web-stream.log":"web-guide.log"),"");
            using var main=new MainWindow(mode);
            Application.Run(main);return main.Code;
        }
        catch(Exception e)
        {
            Directory.CreateDirectory(Path.Combine(Home,"work"));
            File.WriteAllText(Path.Combine(Home,"work","host-error.log"),e.ToString(),Encoding.UTF8);
            if (!testing) MessageBox.Show("赐福行旅启动遇到问题。\n"+e.GetBaseException().Message,"赐福行旅",MessageBoxButtons.OK,MessageBoxIcon.Error);
            return 1;
        }
    }
}
