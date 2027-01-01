using System.IO.Compression;
using System.Text;
using System.Windows.Media.Imaging;
using System.Windows.Controls.Primitives;
using SharpCompress.Writers.SevenZip;

namespace Limgrave;
static class Checks
{
    internal static int Passed;
    internal static void Ensure(bool ok,string what)
    {
        if(!ok)throw new Exception(what);
        Passed++;
    }
    public static void Capture(MainWindow ui,string name)
    {
        var visual=ui.Scene;
        var sz=new Size(1040,650);
        visual.Measure(sz); visual.Arrange(new Rect(sz)); visual.UpdateLayout();
        var bmp=new RenderTargetBitmap(1040,650,96,96,PixelFormats.Pbgra32);
        bmp.Render(visual);
        var png=new PngBitmapEncoder();
        png.Frames.Add(BitmapFrame.Create(bmp));
        using var file=File.Create(Path.Combine(".work",name+".png"));png.Save(file);
    }
    static void Icon(MainWindow ui)
    {
        int[] dims=[16,24,32,48,64,128,256];
        var images=new List<byte[]>();
        var brush=new VisualBrush(ui.Sigil){Stretch=Stretch.Uniform};
        foreach(int d in dims)
        {
            var visual=new DrawingVisual();
            using(var dc=visual.RenderOpen())
            {
                dc.PushTransform(new ScaleTransform(d/128.0,d/128.0));
                dc.DrawRoundedRectangle(new LinearGradientBrush(Color.FromRgb(30,57,54),Color.FromRgb(4,15,19),60),null,new Rect(2,2,124,124),26,26);
                dc.DrawRoundedRectangle(null,new Pen(new SolidColorBrush(Color.FromRgb(185,154,100)),2),new Rect(7,7,114,114),22,22);
                dc.DrawRectangle(brush,null,new Rect(8,8,112,112));
                dc.Pop();
            }
            var bmp=new RenderTargetBitmap(d,d,96,96,PixelFormats.Pbgra32);
            bmp.Render(visual);
            var png=new PngBitmapEncoder();png.Frames.Add(BitmapFrame.Create(bmp));
            using var m=new MemoryStream();png.Save(m);images.Add(m.ToArray());
        }
        using var icon=new BinaryWriter(File.Create(Path.Combine(".work","Icon.ico")));
        icon.Write((ushort)0);icon.Write((ushort)1);icon.Write((ushort)dims.Length);
        int offset=6+dims.Length*16;
        for(int i=0;i<dims.Length;i++)
        {
            icon.Write((byte)dims[i]);icon.Write((byte)dims[i]);icon.Write((ushort)0);
            icon.Write((ushort)1);icon.Write((ushort)32);icon.Write(images[i].Length);icon.Write(offset);
            offset+=images[i].Length;
        }
        foreach(var img in images)icon.Write(img);
    }
    static string ReadMe3(Library actual,string file)=>Task.Run(()=>actual.ValidateProfile(file)).GetAwaiter().GetResult();
    static void Fixture(string name,string content="test")
    {
        Directory.CreateDirectory(Path.GetDirectoryName(name)!);File.WriteAllText(name,content);
    }
    public static string Zip(string file,params string[] entries)
    {
        using var a=ZipFile.Open(file,ZipArchiveMode.Create);
        foreach(string name in entries)
        {
            var e=a.CreateEntry(name);
            using var stm=e.Open();stm.Write("dummy"u8);
        }
        return file;
    }
    public static ImportSession Drop(Library lib,List<Mod> current,params string[] paths)
    {
        var session=new ImportSession(lib,current);
        try{ session.Inspect(paths,default,_=>{});return session; }
        catch{session.Dispose();throw;}
    }
    static void MustFail(Action test,string what)
    {
        try { test(); }catch(InvalidDataException){Passed++;return;}
        throw new Exception("Expected rejection: "+what);
    }
    static void ExerciseProfiles(Library actual,Library lab)
    {
        var defaults=actual.Load();
        Ensure(actual.Issue(defaults)==null,"installed paths");
        Ensure(actual.Load().SequenceEqual(actual.Defaults),"default three enabled");
        foreach(var d in defaults.Where(m=>m.Type==Kind.Native))ImportSession.NativeHeader(d.Location);
        var file=actual.Prepare(defaults);
        Ensure(file==actual.Original,"uses unmodified Messages-Atlas.me3");
        var regular=ReadMe3(actual,file);
        Ensure(regular.Contains("GraceAtlas.dll")&&regular.Contains("THT_Online.dll")&&regular.Contains("THTText"),"default parsed by installed ME3");
        var cmd=actual.Command(file,false);
        Ensure(!cmd.UseShellExecute&&cmd.CreateNoWindow&&cmd.WorkingDirectory==Path.GetDirectoryName(actual.Loader)&&
            cmd.FileName==actual.Loader&&cmd.ArgumentList.SequenceEqual(new[]{"launch","-g","eldenring","-p",actual.Original}),"direct launch arguments match");
        for(int i=0;i<8;i++)
        {
            var set=actual.Defaults.Select((d,k)=>d with{ Enabled=(i&(1<<k))!=0}).ToList();
            var doc=actual.Compose(set);string tmp=Path.Combine(lab.Root,$"combo{i}.me3");
            Library.Atomic(tmp,doc);
            var show=ReadMe3(actual,tmp);
            Ensure(doc.Contains("start_online = true")==set[0].Enabled&&doc.Contains("disable_arxan = true")==set[0].Enabled,"THT toggles online");
            Ensure(doc.Contains("initializer.delay.ms = 1000")==set[1].Enabled,"GraceAtlas initialization retained");
            foreach(var m in set)Ensure(show.Contains(m.Leaf)==m.Enabled,"ME3 combination "+i+" "+m.Name);
            Ensure(!show.Contains("QuestTracker")&&!show.Contains("GraceGuide"),"no unrequested native");
        }
        Console.WriteLine("PASS installed ME3 default & 8 combinations, DLL headers, delays and arguments");
        foreach(var d in lab.Defaults)
        {
            if(d.Type==Kind.Native)Fixture(d.Location);
            else Fixture(Path.Combine(d.Location,"msg","zhocn","sample.msgbnd.dcx"));
        }
        var basePath=Path.Combine(lab.Root,"GraceAtlas");
        foreach(var f in new[]{@"engine\WitcherGuide\app\native-bin\GraceAtlas.RouteCore.dll",@"engine\WitcherGuide\app\ground-guide\elden_ground_guide.dll",@"data\book.json",@"data\entrances.json",@"data\collection.json"})
            Fixture(Path.Combine(basePath,f));
        Fixture(lab.Loader);Fixture(Path.Combine(Path.GetDirectoryName(lab.Loader)!,"me3_mod_host.dll"));
        Library.Atomic(lab.Original,lab.Compose(lab.Defaults));
        Ensure(lab.Prepare(lab.Load())==lab.Original,"matches locally generated settings");
        File.AppendAllText(lab.Original,"\n[[natives]]\npath = 'unexpected.dll'\n");
        Ensure(lab.Prepare(lab.Load())==lab.Profile&&!File.ReadAllText(lab.Profile).Contains("unexpected"),"preserve custom profile");
        var changed=lab.Defaults.Select(d=>d with{Enabled=false}).ToList();
        lab.Save(changed);Ensure(lab.Load().SequenceEqual(changed),"saved disabled");
        lab.Save(lab.Reset(changed));Ensure(lab.Load().SequenceEqual(lab.Defaults),"reset");
        File.WriteAllText(lab.Settings,"bad");
        Ensure(lab.Load().SequenceEqual(changed)&&!string.IsNullOrEmpty(lab.Warning),"recover last good file");
        lab.Save(lab.Reset(changed));
        File.Delete(lab.Settings);
        Ensure(lab.Load().Count==3,"returns defaults");
        string orig=File.ReadAllText(lab.Original);
        var saved=lab.Prepare(changed);
        Ensure(saved==lab.Profile&&ReadMe3(actual,saved).Contains("EldenRing"),"no mods works");
        Ensure(File.ReadAllText(lab.Original)==orig,"did not overwrite prior profile");
    }
    static void ExerciseImports(Library actual,Library lab)
    {
        string zip=Zip(Path.Combine(lab.Root,"套装.zip"),"A/mod/parts/ax.partsbnd.dcx","B/msg/test.bin","readme.txt");
        var set=lab.Load();
        using(var s=Drop(lab,set,zip))
        {
            Ensure(s.Choices.Count==2&&s.Bytes==15,"zip wrapper detection");
        }
        Ensure(!Directory.EnumerateDirectories(lab.Packages).Any(),"cancelled import cleaned");
        using(var s=Drop(lab,set,zip))
        {
            set=s.Apply(true);
            Ensure(set.Count==5&&set.All(m=>m.Enabled)&&set.All(m=>!m.Missing),"zip installed");
            Ensure(File.Exists(Path.Combine(set[3].Location,"parts","ax.partsbnd.dcx")),"zip contents");
            Ensure(set.SequenceEqual(lab.Load()),"persistent archive state");
        }
        MustFail(()=>Drop(lab,set,zip).Dispose(),"duplicate archive");
        Ensure(Directory.GetDirectories(lab.Packages).Length==1,"no duplicate copy");
        string add=Path.Combine(lab.Root,"二周目.7z");
        using(var writer=SevenZipWriter.OpenWriter(add,new SevenZipWriterOptions()))
        {
            using var bytes=new MemoryStream("test contents"u8.ToArray());
            writer.Write("test/parts/sample.partsbnd.dcx",bytes,null);
            using var more=new MemoryStream("bundle docs"u8.ToArray());
            writer.Write("test/readme.txt",more,null);
        }
        using(var s=Drop(lab,set,add))
        {
            Ensure(s.Choices.Count==1,"7z candidate count");set=s.Apply(false);
            Ensure(!set[^1].Enabled&&File.ReadAllText(Path.Combine(set[^1].Location,"parts","sample.partsbnd.dcx"))=="test contents","7z payload");
        }
        string rar=Path.Combine(lab.Root,"单个资源.rar");
        File.WriteAllBytes(rar,Convert.FromBase64String("UmFyIRoHAM+QcwAADQAAAAAAAAAv4nQAgD4AFQAAABUAAAACJjfzKwA4p1IUMB4AIAAAAExpdGVccGFydHNcdGVzdGVyLnBhcnRzYm5kLmRjeGxpbWdyYXZlLXRlc3QtZml4dHVyZQSwewAABwA="));
        using(var s=Drop(lab,set,rar))
        {
            Ensure(s.Choices.Count==1,"rar candidate count");set=s.Apply(true);
            Ensure(File.ReadAllText(Path.Combine(set[^1].Location,"parts","tester.partsbnd.dcx"))=="limgrave-test-fixture","rar payload");
        }
        string dir=Path.Combine(lab.Root,"崭新套装's 汉化","mod");
        Fixture(Path.Combine(dir,"parts","p.dcx"));
        using(var s=Drop(lab,set,Path.GetDirectoryName(dir)!))
        {set=s.Apply(true);Ensure(set[^1].Location==dir&&set[^1].ManagedRoot==null,"folder reference");}
        string reg=Path.Combine(lab.Root,"regulation.bin");Fixture(reg);
        using(var s=Drop(lab,set,reg))
        {set=s.Apply(true);Ensure(set[^1].Regulation&&set[^1].Location!=lab.Root,"loose regulation.bin mounted in isolation");}
        string body=lab.Compose(set);var custom=lab.Prepare(set);
        Ensure(body.Contains("套装's 汉化")&&ReadMe3(actual,custom).Contains("套装's 汉化"),"apostrophes, unicode, valid ME3");
        var combined=Path.Combine(actual.Root,"Messages-Tracker.me3");
        using(var s=Drop(actual,actual.Load(),combined))
        {
            Ensure(s.Duplicates==2&&s.Choices.Count==1&&s.Choices[0].Mod.Leaf=="QuestTracker.dll"&&s.Choices[0].Mod.Delay==1000,"old profile - only missing tracker");
        }
        using(var s=Drop(lab,set,Path.Combine(actual.Root,"QuestTracker","QuestTracker.dll")))
        {
            Ensure(s.Choices.Count==1&&s.Choices[0].Mod.Delay==1000,"direct tracker DLL with correct delay");
            Ensure(lab.Issue(set.Concat(new[]{s.Choices[0].Mod}))?.Contains("面板")==true,"panel conflict");
        }
        var main=Path.Combine(lab.Root,"NativeDemo");
        var good=Directory.CreateDirectory(Path.Combine(main,"plugins")).FullName;
        string mainDll=Path.Combine(good,"MyMod.dll"),helper=Path.Combine(good,"dinput8.dll");
        File.Copy(actual.Defaults[1].Location,mainDll);File.Copy(actual.Defaults[1].Location,helper);
        using(var s=Drop(lab,set,main))
        {
            Ensure(s.Choices.Count==2&&s.Choices.Count(c=>c.Selected)==1,"dependency not auto-enabled");
            Ensure(s.Choices.Single(c=>c.Selected).Mod.Leaf=="MyMod.dll","primary DLL selected");
        }
        string supplied=Path.Combine(main,"use.me3");
        Fixture(supplied,"profileVersion='v1'\nstart_online=true\n[[supports]]\ngame='eldenring'\n[[natives]]\npath='plugins/MyMod.dll'\ninitializer.delay.ms=1500\n[[packages]]\nid='DemoPack'\npath='mod'\n");
        Fixture(Path.Combine(main,"mod","msg","text.dcx"));
        using(var s=Drop(lab,lab.Defaults.Select(d=>d with{Enabled=false}).ToList(),supplied))
        {
            Ensure(s.Choices.Count==2&&s.Choices[0].Mod.Location==mainDll&&s.Choices[0].Mod.Delay==1500,"relative native path from profile");
            var imported=lab.Compose(s.Choices.Select(c=>c.Mod).ToArray());
            Ensure(imported.Contains("start_online = false")&&imported.Contains("DemoPack")&&imported.Contains("ms = 1500"),"no global settings from imported profiles");
        }
        using(var s=Drop(lab,set,main))
        {Ensure(s.Choices.Count==2&&!s.Choices.Any(c=>c.Mod.Leaf=="dinput8.dll"),"folder follows explicit profile");}
        var kept=Zip(Path.Combine(lab.Root,"cancel.zip"),"C/parts/b.dcx");
        using(var cts=new CancellationTokenSource())
        using(var s=new ImportSession(lab,set))
        {
            try
            {
                s.Inspect([kept],cts.Token,label=>{if(label.StartsWith("正在解压"))cts.Cancel();});
                throw new Exception("Cancellation was not respected");
            }
            catch(OperationCanceledException){Ensure(!Directory.EnumerateDirectories(lab.Packages,".import-*").Any(),"cancel while writing");}
        }
        string fake=Path.Combine(lab.Root,"README.dll");Fixture(fake);
        MustFail(()=>Drop(lab,set,fake),"invalid dll");
        foreach(string bad in new[]{"../outside.txt",@"c:\outside.txt","/escape.txt","parts/a.txt:extra","CON.txt","a./bad.txt","test\\../../escape"})
            MustFail(()=>Bundle.SafePath(lab.Root,bad,false),"unsafe "+bad);
        var corrupt=Zip(Path.Combine(lab.Root,"bad.zip"),"ok/parts/a.dcx","../escape.txt");
        MustFail(()=>Drop(lab,set,corrupt),"invalid archive entry");
        var missing=Zip(Path.Combine(lab.Root,"empty.zip"),"dummy/readme.md");
        MustFail(()=>Drop(lab,set,missing),"no recognizable mod");
        Ensure(!File.Exists(Path.Combine(lab.Packages,"escape.txt"))&&!Directory.EnumerateDirectories(lab.Packages,".import-*").Any(),"no staged leftovers");
        var reset=lab.Reset(set);
        Ensure(reset.Count(m=>m.Enabled)==3&&reset.Count==set.Count,"disabled imports retained on reset");
        foreach(string copied in set.Select(m=>m.ManagedRoot).OfType<string>().Distinct())
            Bundle.RemoveCopy(lab,copied);
        Ensure(new[]{add,zip,rar,reg}.All(File.Exists)&&Directory.Exists(dir),"source files preserved");
        lab.Save(lab.Defaults.ToList());
        Console.WriteLine("PASS ZIP, 7Z, RAR, DLL, folders, ME3, duplicate, hostile path, rollback and clean-up");
    }
    internal static int Run(string[] args)
    {
        string work=Path.GetFullPath(".work");
        if(!File.Exists("Launcher.csproj")||!Directory.Exists(work))return 2;
        var actual=new Library(Path.GetFullPath(Environment.GetEnvironmentVariable("GRACE_INSTALL_ROOT")
            ?? (File.Exists(Path.Combine("..","me3","bin","me3.exe"))?"..":@"..\..\..")));
        var tmp=Directory.CreateTempSubdirectory("limgrave-test-");
        if(!Library.Inside(work,tmp.FullName))throw new Exception("Set TEMP to .work/temp before running checks");
        try
        {
            var lab=new Library(tmp.FullName);
            ExerciseProfiles(actual,lab);
            ExerciseImports(actual,lab);
            var ui=new MainWindow(lab);
            Capture(ui,"Home");
            Icon(ui);
            ui.Manage.RaiseEvent(new RoutedEventArgs(ButtonBase.ClickEvent,ui.Manage));
            Capture(ui,"Mods");
            ui.Simulate(actual);
            Console.WriteLine($"PASS {Passed} checks");
            return 0;
        }
        catch(Exception e){Console.Error.WriteLine(e);return 1;}
        finally
        {
            if(Library.Inside(work,tmp.FullName)&&tmp.Name.StartsWith("limgrave-test-")&&!tmp.Attributes.HasFlag(FileAttributes.ReparsePoint))
                tmp.Delete(true);
        }
    }
}
public partial class MainWindow
{
    internal void Simulate(Library installed)
    {
        Checks.Ensure(isManaging&&switches.Count==3&&switches.All(x=>x.IsChecked==true),"3 active switches");
        Checks.Ensure(Choices().Contains(switches[0]),"keyboard controls reachable");
        void Press(ButtonBase c)=>c.RaiseEvent(new RoutedEventArgs(ButtonBase.ClickEvent,c));
        Checks.Ensure(NextControl(Key.Down,switches[0])==switches[1]&&NextControl(Key.Up,switches[1])==switches[0],"pad vertical navigation");
        Checks.Ensure(NextControl(Key.Right,switches[0])==details[0]&&NextControl(Key.Left,details[0])==switches[0],"pad horizontal navigation");
        Press(switches[0]);
        Checks.Ensure(!mods[0].Enabled&&!library.Messages(library.Load()),"switch persists");
        Press(switches[0]);
        Press(details[1]);Checks.Capture(this,"Edit");
        Press((Button)Choices().First(e=>System.Windows.Automation.AutomationProperties.GetName(e)=="上移"));
        Checks.Ensure(mods[0].Leaf=="GraceAtlas.dll"&&mods[0].Delay==1000,"reorder");
        Press(details[0]);
        Press((Button)Choices().First(e=>System.Windows.Automation.AutomationProperties.GetName(e)=="下移"));
        Checks.Ensure(mods.SequenceEqual(library.Defaults),"reverse reorder");
        review=Checks.Drop(library,mods,Path.Combine(installed.Root,"QuestTracker","QuestTracker.dll"));
        Review(review);Checks.Capture(this,"Switch");
        Press((ButtonBase)Choices().Last());
        Checks.Ensure(mods.Count==4&&!mods[1].Enabled&&mods[3].Enabled&&library.Issue(mods)==null,"new panel replaces old panel");
        Press(switches[1]);
        Checks.Ensure(Overlay.Visibility==Visibility.Visible,"explicit switch dialog");
        Press((ButtonBase)Choices().Last());
        Checks.Ensure(mods[1].Enabled&&!mods[3].Enabled,"switch back to GraceAtlas");
        Remove(3);Press((ButtonBase)Choices().Last());
        Checks.Ensure(mods.SequenceEqual(library.Defaults),"removed tracker");
        var package=Checks.Zip(Path.Combine(library.Root,"another.zip"),"Weather/mod/parts/a.bin");
        review=Checks.Drop(library,mods,package);Review(review);Back();
        Checks.Ensure(review==null&&!Directory.GetDirectories(library.Packages,".import-*").Any(),"cancel import preview");

        ChooseImport();Checks.Capture(this,"Choose");Back();
        var test=Path.Combine(library.Root,"银白骑士套装");
        File.WriteAllText(Directory.CreateDirectory(Path.Combine(test,"parts")).FullName+@"\armor.partsbnd.dcx","test");
        review=Checks.Drop(library,mods,test);
        Review(review);Checks.Capture(this,"Review");
        Press((ButtonBase)Choices().Last());
        Checks.Ensure(mods.Count==4&&isManaging&&Overlay.Visibility!=Visibility.Visible,"confirm");
        Press(details[3]);Checks.Capture(this,"Imported");Back();
        Press(switches[3]);Checks.Ensure(!mods[3].Enabled,"turn imported item off");
        ResetPrompt();Press((ButtonBase)Choices().Last());
        Checks.Ensure(mods.Count==4&&mods.Count(m=>m.Enabled)==3,"UI reset");
        Remove(3);Press((ButtonBase)Choices().Last());
        Checks.Ensure(mods.Count==3&&Directory.Exists(test),"remove without deleting original");
        Back();Checks.Ensure(Home.Visibility==Visibility.Visible&&Choices().SequenceEqual(new Control[]{Play,Manage}),"back home and controls");
        Checks.Ensure(NextControl(Key.Down,null)==Manage&&NextControl(Key.Up,Manage)==Play,"home selection");
        ProcessPad(new PadState{Buttons=0x8000},1000);
        Checks.Ensure(!isManaging,"held button not activated");
        ProcessPad(default,1100);ProcessPad(new PadState{Buttons=0x8000},1200);
        Checks.Ensure(isManaging&&PadBar.Visibility==Visibility.Visible,"gamepad Y");
        ProcessPad(new PadState{Buttons=0x8000},1790);
        Checks.Ensure(Overlay.Visibility!=Visibility.Visible,"held Y does not import");
        ProcessPad(default,1800);ProcessPad(new PadState{Buttons=0x8000},1900);
        Checks.Ensure(Overlay.Visibility==Visibility.Visible,"gamepad Y import");
        ProcessPad(default,2000);ProcessPad(new PadState{Buttons=0x2000},2100);
        Checks.Ensure(isManaging&&Overlay.Visibility!=Visibility.Visible,"gamepad B");
        PadMode(false);
        for(int i=0;i<32;i++)mods.Add(new Mod("演示 · "+(i+1),Path.Combine(test,"Demo"+i),Kind.Package,false));
        OpenDrawer();
        Checks.Capture(this,"Many");
        Checks.Ensure(scroll!.ScrollableHeight>1900&&scroll.ViewportHeight>=360,"long list scrollable");
        scroll.ScrollToEnd();
        Checks.Capture(this,"ManyEnd");
        Checks.Ensure(scroll.VerticalOffset>1900,"scroll to end");
        var last=switches[^1];var top=last.TranslatePoint(default,Scene).Y;
        Checks.Ensure(top>350&&top<570,"last mod reachable");
        Checks.Ensure(NextControl(Key.Up,last)==switches[^2],"controller long list");
        mods=library.Defaults.ToList();OpenDrawer();
        Checks.Capture(this,"FinalMods");
    }
}
