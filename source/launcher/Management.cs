using System.Windows.Automation;
using System.Windows.Controls.Primitives;
using System.Windows.Media.Animation;
using System.Windows.Shapes;
using System.Windows.Threading;
using Path = System.IO.Path;

namespace Limgrave;

public partial class MainWindow
{
    const string Ivory="#F6F0E1",Gold="#EBCD94",Soft="#AFC1BE",Muted="#91A4A4",Danger="#F6AA86";
    readonly Library library;
    List<Mod> mods;
    bool isManaging, inputFocus;
    ScrollViewer? scroll;
    TextBlock? counter;
    Action? onBack;
    Control? restore;
    readonly List<ToggleButton> switches=[];
    readonly List<Button> details=[];
    static readonly Dictionary<string,Brush> cache=new();
    static Brush Ink(string hex)
    {
        if(cache.TryGetValue(hex,out var old))return old;
        var brush=(Brush)new BrushConverter().ConvertFromString(hex)!;brush.Freeze();return cache[hex]=brush;
    }
    static TextBlock Label(string text,double size=15,string color=Ivory,bool strong=false)
        =>new(){Text=text,FontSize=size,Foreground=Ink(color),FontWeight=strong?FontWeights.SemiBold:FontWeights.Normal,
            TextTrimming=TextTrimming.CharacterEllipsis,VerticalAlignment=VerticalAlignment.Center};
    static TextBlock Body(string text,string color=Soft,double size=14)
    {
        var tb=Label(text,size,color);
        tb.TextWrapping=TextWrapping.Wrap;
        tb.TextTrimming=TextTrimming.None;
        tb.LineHeight=Math.Ceiling(size*1.65);
        tb.Margin=new Thickness(0,10,0,0);return tb;
    }
    TextBlock Heading(string text,double size=26)
    {
        var tb=Label(text,size,Ivory,true);
        tb.FontFamily=(FontFamily)FindResource("Serif");return tb;
    }
    static Grid Columns(params double[] sizes)
    {
        var g=new Grid();
        foreach(double s in sizes)g.ColumnDefinitions.Add(new ColumnDefinition { Width=s<0?
            new GridLength(-s,GridUnitType.Star):s==0?GridLength.Auto:new GridLength(s) });
        return g;
    }
    static T Put<T>(Panel parent,T child,int col=0,int row=0) where T:UIElement
    {
        Grid.SetColumn(child,col);Grid.SetRow(child,row);parent.Children.Add(child);return child;
    }
    static void NameOf(FrameworkElement control,string text)
    { AutomationProperties.SetName(control,text); }
    static FrameworkElement Art(string code,double size=22,string color=Gold)
    {
        string geometry=code switch {
            "back"=>"M15 4 L7 12 15 20",
            "down"=>"M5 9 L12 16 19 9",
            "up"=>"M5 15 L12 8 19 15",
            "plus"=>"M4 12 H20 M12 4 V20",
            "open"=>"M10 5 H4 V20 H19 V14 M13 4 H20 V11 M20 4 L10 14",
            "folder"=>"M2 19 V5 H9 L11 8 H22 V19 Z M3 12 H21",
            "map"=>"M3 5 L9 3 15 5 21 3 V19 L15 21 9 19 3 21 Z M9 3 V19 M15 5 V21",
            "chat"=>"M4 4 H20 Q22 4 22 6 V15 Q22 17 20 17 H11 L5 21 V17 H4 Q2 17 2 15 V6 Q2 4 4 4 Z M7 9 H17 M7 12.5 H14",
            "book"=>"M12 6 Q8 3 2 4 V19 Q8 18 12 21 Q16 18 22 19 V4 Q16 3 12 6 V21 M5.5 9 L9 9.7 M5.5 12.5 L9 13.2",
            "compass"=>"M12 3 A9 9 0 1 0 12.01 3 M12 1 V4 M12 20 V23 M1 12 H4 M20 12 H23 M16.7 7.3 L13.8 13.8 7.3 16.7 10.2 10.2 Z M10.3 10.3 L13.7 13.7",
            "pack"=>"M12 1.8 L21 6.4 V17 L12 22 3 17 V6.4 Z M3 6.4 L12 11.2 21 6.4 M12 11.2 V22 M7.5 4 L16.5 8.8",
            "file"=>"M5 2 H14 L19 7 V22 H5 Z M14 2 V7 H19 M12 18 V11 M9 14 L12 11 15 14",
            "reset"=>"M3 10 A9 9 0 1 1 4.8 17 M3 4 V10 H9",
            "extension"=>"M4 4 H10 A3 3 0 1 1 16 4 H21 V10 A3 3 0 1 0 21 16 V21 H15 A3 3 0 1 0 9 21 H4 V15 A3 3 0 1 1 4 9 Z",
            _=>"M4 12 H4.1 M12 12 H12.1 M20 12 H20.1" };
        var grid=new Grid{Width=24,Height=24};
        grid.Children.Add(new System.Windows.Shapes.Path{Data=Geometry.Parse(geometry),Stroke=Ink(color),StrokeThickness=code=="more"?3.1:1.55,
            StrokeLineJoin=PenLineJoin.Round,StrokeEndLineCap=PenLineCap.Round,StrokeStartLineCap=PenLineCap.Round});
        return new Viewbox{Child=grid,Width=size,Height=size,VerticalAlignment=VerticalAlignment.Center};
    }
    static StackPanel Inline(params UIElement[] items)
    {
        var row=new StackPanel { Orientation=Orientation.Horizontal, VerticalAlignment=VerticalAlignment.Center };
        foreach(var i in items)row.Children.Add(i);
        return row;
    }
    Button Btn(string text,Action action,double width=0,string kind="",string? icon=null)
    {
        bool primary=kind=="primary";
        var b=new Button { Style=(Style)FindResource(primary?"Launch":"Base"),Height=42,MinWidth=32,Tag=text,
            HorizontalContentAlignment=HorizontalAlignment.Center,VerticalContentAlignment=VerticalAlignment.Center };
        if(width>0)b.Width=width;
        if(kind=="outline"){ b.BorderBrush=Ink("#496062");b.Background=Ink("#08000000"); }
        if(kind=="danger"){ b.BorderBrush=Ink("#8C5846"); b.Background=Ink("#32AC4525"); }
        string color=primary?"#23251F":kind=="danger"?Danger:kind=="muted"?Soft:kind=="gold"?Gold:Ivory;
        var content=Label(text,15,color,primary);
        if(icon!=null)
        {
            var shape=Art(icon,18,color);
            content.Margin=new Thickness(7,0,0,0); b.Content=Inline(shape,content);
        }
        else b.Content=content;
        NameOf(b,text);
        b.Click+=(_,_)=>action(); return b;
    }
    Button IconButton(string text,string icon,Action click,string tint=Soft,double size=20)
    {
        var b=Btn(text,click,38);
        b.Content=Art(icon,size,tint);b.ToolTip=text;b.Height=38;return b;
    }
    static Border Rule()=>new(){Height=1,Background=Ink("#25455552"),Margin=new Thickness(0,0,0,0)};
    static ScrollViewer ListScroll(FrameworkElement child,double limit=double.PositiveInfinity)=>new(){
        Content=child,VerticalScrollBarVisibility=ScrollBarVisibility.Auto,
        HorizontalScrollBarVisibility=ScrollBarVisibility.Disabled,Focusable=false,
        CanContentScroll=false,MaxHeight=limit,Padding=new Thickness(4,3,4,3)};
    void Fade(FrameworkElement el)
    {
        if(!IsVisible||!SystemParameters.ClientAreaAnimation)return;
        el.BeginAnimation(OpacityProperty,new DoubleAnimation(.2,1,TimeSpan.FromMilliseconds(130)){FillBehavior=FillBehavior.Stop});
    }
    void RestoreFocus(Control? target)
    {
        if(target==null||!IsVisible)return;
        if(inputFocus)
        {
            target.Focus();
            Dispatcher.BeginInvoke(()=>{if(target.IsKeyboardFocused)target.BringIntoView();},DispatcherPriority.Loaded);
        }
        else Keyboard.ClearFocus();
    }
    void Back()
    {
        if(Overlay.Visibility==Visibility.Visible){onBack?.Invoke();return;}
        if(isManaging)ShowHome();
    }
    void ShowHome()
    {
        CloseDialog();
        isManaging=false; Drawer.Visibility=Visibility.Collapsed; Home.Visibility=Visibility.Visible;
        Page.Children.Clear(); scroll=null;counter=null;switches.Clear();details.Clear();
        Refresh();PadMode(padMode);Fade(Home);RestoreFocus(Manage);
    }
    void Refresh()
    {
        int enabled=mods.Count(m=>m.Enabled);
        EnabledCount.Text=$"已启用 {enabled} 个";
        string? issue=library.Issue(mods);
        HomeStatus.Text=issue??library.Warning;
        if(counter!=null)
        {
            counter.Text=issue??(library.Warning!=""?library.Warning:$"已启用 {enabled} / {mods.Count}");
            counter.ToolTip=issue;
            counter.Foreground=Ink(issue==null?Soft:Danger);
        }
    }
    void OpenDrawer(int focus=-1,bool keepPosition=false)
    {
        bool changed=!isManaging;
        double y=keepPosition?(scroll?.VerticalOffset??0):0;
        isManaging=true;Home.Visibility=Visibility.Collapsed;Drawer.Visibility=Visibility.Visible;
        Page.Children.Clear();Page.RowDefinitions.Clear();switches.Clear();details.Clear();
        foreach(double size in new[]{75,-1,57})Page.RowDefinitions.Add(new RowDefinition{Height=size<0?
            new GridLength(1,GridUnitType.Star):new GridLength(size)});
        var header=Put(Page,Columns(38,-1,120));
        header.Margin=new Thickness(0,0,0,18);
        var back=IconButton("返回","back",ShowHome,Gold,23);
        Put(header,back);
        Put(header,Heading("模组管理",29),1).Margin=new Thickness(7,0,0,0);
        var add=Put(header,Btn("导入模组",ChooseImport,116,"primary","plus"),2);
        add.Height=40; add.ToolTip="选择文件或文件夹，也可直接拖入启动器";
        var rows=new StackPanel();
        rows.Children.Add(Rule());
        for(int i=0;i<mods.Count;i++)
        {
            int index=i;var mod=mods[i];
            string? problem=library.Problem(mod);
            string hint=problem??(library.BuiltIn(mod) switch {
                0=>"THT Online · 谏言与幻影",
                1=>"GraceAtlas · 任务与 3D 导航",
                2=>"THT Text · 自定义谏言短语",
                _=>Library.Describe(mod)
            });
            string picture=library.BuiltIn(mod) switch {0=>"chat",1=>"compass",2=>"book",_=>mod.Type==Kind.Native?"extension":"pack"};
            Grid row=Put(rows,Columns(-1,60,42));row.Height=91;
            var info=Put(row,Btn(mod.Name,()=>Edit(index)));
            info.Height=76;info.Focusable=false;info.IsTabStop=false;info.HorizontalContentAlignment=HorizontalAlignment.Stretch;
            var line=Columns(58,-1);info.Content=line;
            var symbol=Put(line,Art(picture,27,mod.Enabled?Gold:Muted));
            symbol.HorizontalAlignment=HorizontalAlignment.Left;symbol.Margin=new Thickness(10,0,0,0);
            var stack=Put(line,new StackPanel{ VerticalAlignment=VerticalAlignment.Center,Margin=new Thickness(0,0,10,0) },1);
            var name=Put(stack,Label(mod.Name,17,mod.Enabled?Ivory:Soft,true));
            name.ToolTip=mod.Location;
            Put(stack,Label(hint,13,problem==null?Soft:Danger)).Margin=new Thickness(0,5,0,0);
            var toggle=Put(row,new ToggleButton {Style=(Style)FindResource("Switch"),IsChecked=mod.Enabled,
                ToolTip=(mod.Enabled?"停用":"启用")+mod.Name},1);
            NameOf(toggle,mod.Name+"开关");
            toggle.Click+=(_,_)=>Toggle(index);switches.Add(toggle);
            var more=Put(row,IconButton(mod.Name+" · 更多","more",()=>Edit(index),Soft,19),2);
            details.Add(more);
            rows.Children.Add(Rule());
        }
        scroll=Put(Page,ListScroll(rows),0,1); scroll.Margin=new Thickness(-4,0,-3,0);
        var foot=Put(Page,Columns(-1,108),0,2);
        foot.Margin=new Thickness(4,14,0,0);
        counter=Put(foot,Label("",14,Soft));
        Put(foot,Btn("恢复默认",ResetPrompt,108,"muted","reset"),1);
        Refresh();
        PadMode(padMode);
        if(changed)Fade(Page);
        if(y>0)scroll.ScrollToVerticalOffset(y);
        if(focus>=0&&focus<switches.Count)
        {
            if(!keepPosition||y>focus*92||focus*92+92>y+395)
                scroll.ScrollToVerticalOffset(Math.Max(0,focus*92-128));
            RestoreFocus(switches[focus]);
        }
        else RestoreFocus(padMode&&switches.Count>0?switches[0]:add);
    }
    void Save(List<Mod> next,int index=-1)
    {
        try
        {
            library.Save(next);mods=next;
            CloseDialog(); OpenDrawer(index,true);
        }
        catch(Exception e){OpenDrawer(index,true);Error("无法保存更改",e);}
    }
    static bool Conflict(Mod a,Mod b) => a.Panel!=null&&b.Panel!=null||a.Regulation&&b.Regulation||
        (a.Type==Kind.Native&&b.Type==a.Type&&Library.CI.Equals(a.Leaf,b.Leaf))||
        a.PackageId!=null&&Library.CI.Equals(a.PackageId,b.PackageId);
    void Toggle(int index)
    {
        var mod=mods[index];switches[index].IsChecked=mod.Enabled;
        if(!mod.Enabled&&library.Problem(mod) is string problem){Message("无法启用",problem+"\n"+mod.Location);return;}
        var next=new List<Mod>(mods);
        next[index]=mod with{Enabled=!mod.Enabled};
        if(!mod.Enabled)
        {
            var other=mods.Where(m=>m.Enabled&&Conflict(m,mod)).ToArray();
            if(other.Length>0)
            {
                for(int i=0;i<next.Count;i++)if(other.Contains(mods[i]))next[i]=next[i] with{ Enabled=false };
                Prompt("切换模组","「"+mod.Name+"」与已启用的「"+string.Join("、",other.Select(m=>m.Name))+"」冲突。切换后将停用冲突项。","切换",()=>Save(next,index));
                return;
            }
        }
        Save(next,index);
    }
    void ResetPrompt()=>Prompt("恢复默认组合","启用谏言联机、赐福行旅和谏言词条。其他模组会保留在清单中并停用。","恢复默认",()=>Save(library.Reset(mods)));
    void OpenDialog(StackPanel content,Action? cancel=null,Control? focus=null)
    {
        if(Overlay.Visibility!=Visibility.Visible)restore=Keyboard.FocusedElement as Control;
        onBack=cancel??CloseDialog;
        Dialog.Child=content;
        Home.IsEnabled=Drawer.IsEnabled=false;
        Overlay.Visibility=Visibility.Visible;
        PadMode(padMode);Fade(Dialog);
        RestoreFocus(focus??FirstControl(content));
    }
    void CloseDialog()
    {
        if(Overlay.Visibility!=Visibility.Visible)return;
        Overlay.Visibility=Visibility.Collapsed;Dialog.Child=null;onBack=null;
        Home.IsEnabled=Drawer.IsEnabled=true;
        PadMode(padMode);RestoreFocus(restore);restore=null;
    }
    StackPanel Sheet(string title,string? desc=null)
    {
        var body=new StackPanel();
        Put(body,Heading(title,24));
        if(desc!=null)Put(body,Body(desc));
        return body;
    }
    Grid Actions(string ok,Action accept,Action? cancel=null,string no="取消",bool destructive=false)
    {
        var row=Columns(-1,-1); row.Margin=new Thickness(0,23,0,0);
        Put(row,Btn(no,cancel??CloseDialog,0,"outline")).Margin=new Thickness(0,0,6,0);
        Put(row,Btn(ok,accept,0,destructive?"danger":"primary"),1).Margin=new Thickness(6,0,0,0);
        return row;
    }
    void Message(string title,string text)
    {
        var content=Sheet(title);Put(content,ListScroll(Body(text),284));
        Put(content,Btn("知道了",CloseDialog,0,"primary")).Margin=new Thickness(0,21,0,0);
        OpenDialog(content);
    }
    void Error(string title,Exception ex)
    {
        string message=ex is UnauthorizedAccessException?"没有权限访问这个位置。请检查文件或文件夹的读写权限。":ex.GetBaseException().Message;
        Message(title,message);
    }
    void Prompt(string title,string body,string ok,Action accept)
    {
        var content=Sheet(title,body);
        Put(content,Actions(ok,accept));OpenDialog(content);
    }
}
