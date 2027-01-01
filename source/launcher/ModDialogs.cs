using System.Diagnostics;
using System.Windows.Controls.Primitives;

namespace Limgrave;
public partial class MainWindow
{
    TextBox Field(string value,int length,string name)
    {
        var box=new TextBox { Text=value, Style=(Style)FindResource("Field"), MaxLength=length };
        NameOf(box,name);
        return box;
    }
    CheckBox Check(string label,bool value)
    {
        var b=new CheckBox{Style=(Style)FindResource("Select"),IsChecked=value,Content=Label(label,14)};
        NameOf(b,label);return b;
    }
    void Reveal(Mod mod)
    {
        try
        {
            var folder=mod.Type==Kind.Native?Path.GetDirectoryName(mod.Location)!:mod.Location;
            if(!Directory.Exists(folder)){Message("找不到目录",folder);return;}
            var info=new ProcessStartInfo(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows),"explorer.exe"))
                {UseShellExecute=false};
            info.ArgumentList.Add(folder);
            Process.Start(info)?.Dispose();
        }
        catch(Exception e){Error("无法打开文件夹",e);}
    }
    void Edit(int index)
    {
        var mod=mods[index];
        bool builtin=library.BuiltIn(mod)>=0;
        var body=Sheet(builtin?mod.Name:"模组详情");
        TextBox? title=null,delay=null;
        if(!builtin)
        {
            title=Field(mod.Name,90,"模组名称");
            Put(body,title).Margin=new Thickness(0,15,0,0);
        }
        var loc=Put(body,Columns(-1,43));
        loc.Margin=new Thickness(0,7,0,12);
        var path=Put(loc,Label(mod.Location,13,Soft));
        path.TextWrapping=TextWrapping.Wrap;path.MaxHeight=57;path.ToolTip=mod.Location;
        Put(loc,IconButton("打开所在文件夹","folder",()=>Reveal(mod),Gold),1);
        Put(body,Rule());
        if(mod.Type==Kind.Native&&!builtin)
        {
            var line=Put(body,Columns(-1,105));line.Height=59;
            Put(line,Label("加载延迟（毫秒）",14));
            delay=Put(line,Field(mod.Delay?.ToString()??"",6,"加载延迟，空白为默认值"),1);
            delay.ToolTip="留空使用 ME3 默认值，范围 0 至 600000 毫秒";
            delay.PreviewTextInput+=(_,e)=>e.Handled=e.Text.Any(c=>!char.IsAsciiDigit(c));
        }
        else
        {
            string desc=library.BuiltIn(mod) switch
            {
                0=>"启用后沿用原谏言服配置，停用后改为离线启动。",
                1=>"进入游戏后长按手柄 View 键或按 F6。加载延迟为 1000 毫秒。",
                2=>"为谏言增加自定义短语，可与谏言联机搭配使用。",
                _=>"资源包 · "+(mod.PackageId??Library.PackageKey(mod.Location))
            };
            Put(body,Body(desc));
        }
        var same=mods.Select((m,i)=>(m,i)).Where(p=>p.m.Type==mod.Type).Select(p=>p.i).ToArray();
        int pos=Array.IndexOf(same,index);
        void Shift(int by)
        {
            int to=same[pos+by];
            var next=new List<Mod>(mods);
            (next[index],next[to])=(next[to],next[index]);
            Save(next,to);
        }
        var order=Put(body,Columns(-1,45,42));
        order.Margin=new Thickness(0,10,0,4);
        Put(order,Label((mod.Type==Kind.Native?"DLL 顺序":"资源包顺序")+"    "+(pos+1)+" / "+same.Length,14));
        var up=Put(order,IconButton("上移","up",()=>Shift(-1),Gold),1);
        var down=Put(order,IconButton("下移","down",()=>Shift(1),Gold),2);
        up.IsEnabled=pos>0;down.IsEnabled=pos+1<same.Length;
        if(!builtin)
        {
            var problem=Put(body,Label("",13,Danger));problem.Visibility=Visibility.Collapsed;
            var actions=Put(body,Columns(80,-1,100,110));
            actions.Margin=new Thickness(0,14,0,0);
            Put(actions,Btn("移除",()=>Remove(index),75,"danger"));
            Put(actions,Btn("取消",CloseDialog,93,"muted"),2);
            Put(actions,Btn("保存",()=>
            {
                string name=title!.Text.Trim();
                int? ms=null;
                string raw=delay?.Text.Trim()??"";
                string? issue=null;
                if(!Library.ValidName(name))issue="请输入模组名称。";
                if(raw.Length>0)
                {
                    if(int.TryParse(raw,out int n)&&n>=0&&n<=600000)ms=n;
                    else issue="延迟应为 0 到 600000 毫秒，也可留空。";
                }
                if(issue!=null){problem.Text=issue;problem.Visibility=Visibility.Visible;return;}
                var next=new List<Mod>(mods);
                next[index]=mod with {Name=name,Delay=ms};
                Save(next,index);
            },110,"primary"),3);
            void Changed()
            {
                bool clean=title!.Text.Trim()==mod.Name&&(delay?.Text.Trim()??"")== (mod.Delay?.ToString()??"");
                up.IsEnabled=clean&&pos>0;down.IsEnabled=clean&&pos+1<same.Length;
            }
            title!.TextChanged+=(_,_)=>Changed();
            if(delay!=null)delay.TextChanged+=(_,_)=>Changed();
        }
        else Put(body,Btn("返回",CloseDialog,0,"outline")).Margin=new Thickness(0,17,0,0);
        OpenDialog(body);
    }
    void Remove(int index)
    {
        Mod mod=mods[index];
        if(library.BuiltIn(mod)>=0)return;
        var remaining=mods.Where((_,i)=>i!=index).ToList();
        var body=Sheet("移除模组","从清单中移除「"+mod.Name+"」？原始文件会保留。");
        CheckBox? clear=null;
        if(mod.ManagedRoot is string dir&&library.ManagedTop(dir)&&
           !remaining.Any(x=>Library.CI.Equals(dir,x.Location)||Library.Inside(dir,x.Location)))
        {
            clear=Put(body,Check("同时删除解压副本和其中的修改",false));
            clear.ToolTip=dir;
            clear.Margin=new Thickness(-4,12,0,0);
        }
        Put(body,Actions("确认移除",()=>
        {
            try
            {
                library.Save(remaining);mods=remaining;
                CloseDialog();OpenDrawer(Math.Min(index,mods.Count-1),true);
            }
            catch(Exception e){Error("无法移除模组",e);return;}
            if(clear?.IsChecked==true)
            {
                try{Bundle.RemoveCopy(library,mod.ManagedRoot!);}
                catch(Exception e){Error("已移出清单，解压副本仍在",e);}
            }
        },destructive:true));
        OpenDialog(body);
    }
}
