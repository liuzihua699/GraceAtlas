using Microsoft.Win32;
using System.Windows.Threading;

namespace Limgrave;
public partial class MainWindow
{
    ImportSession? review;
    CancellationTokenSource? importing;
    bool exitAfterImport;
    void ChooseImport()
    {
        var body=Sheet("导入模组","支持 ZIP、7Z、RAR、DLL、ME3 和 regulation.bin。");
        var file=Put(body,Btn("选择文件",()=>PickFiles(false),0,"primary","file"));file.Margin=new Thickness(0,23,0,12);
        Put(body,Btn("选择文件夹",()=>PickFiles(true),0,"outline","folder"));
        var hint=Put(body,Body("也可以把模组直接拖到启动器窗口。",Soft,13));hint.TextAlignment=TextAlignment.Center;
        Put(body,Btn("取消",CloseDialog,0,"muted")).Margin=new Thickness(0,10,0,-7);
        OpenDialog(body);
    }
    void PickFiles(bool folders)
    {
        if(importing!=null||launching)return;
        CloseDialog();
        try
        {
            string[] sources;
            if(folders)
            {
                var dialog=new OpenFolderDialog {Title="选择模组文件夹",Multiselect=true};
                if(dialog.ShowDialog(this)!=true)return;
                sources=dialog.FolderNames;
            }
            else
            {
                var dialog=new OpenFileDialog{Title="导入模组",Filter=ImportSession.FileFilter,
                    Multiselect=true,CheckFileExists=true,RestoreDirectory=true};
                if(dialog.ShowDialog(this)!=true)return;
                sources=dialog.FileNames;
            }
            _=Inspect(sources);
        }
        catch(Exception e){Error("无法选择模组",e);}
    }
    void ConnectDrop()
    {
        int dragRevision=0;
        void Hover(object sender,DragEventArgs e)
        {
            ++dragRevision;
            bool allow=Overlay.Visibility!=Visibility.Visible&&!launching&&importing==null&&
                e.Data.GetDataPresent(DataFormats.FileDrop)&&(e.AllowedEffects&DragDropEffects.Copy)!=0;
            DropTarget.Visibility=allow?Visibility.Visible:Visibility.Collapsed;
            e.Effects=allow?DragDropEffects.Copy:DragDropEffects.None;
            e.Handled=true;
        }
        PreviewDragEnter+=Hover;PreviewDragOver+=Hover;
        PreviewDragLeave+=(_,e)=>
        {
            int last=dragRevision;
            Dispatcher.BeginInvoke(()=>
            {
                if(last==dragRevision)DropTarget.Visibility=Visibility.Collapsed;
            },DispatcherPriority.Background);
        };
        PreviewDrop+=(_,e)=>
        {
            DropTarget.Visibility=Visibility.Collapsed;
            if(Overlay.Visibility==Visibility.Visible||launching||importing!=null)return;
            if(e.Data.GetData(DataFormats.FileDrop) is string[] items&&items.Length!=0)
            { e.Effects=DragDropEffects.Copy; e.Handled=true;_=Inspect(items); }
        };
    }
    async Task Inspect(string[] sources)
    {
        if(launching||importing!=null||review!=null||sources.Length==0)return;
        using var cancellation=new CancellationTokenSource();
        importing=cancellation;
        var body=Sheet("读取模组");
        var progress=Put(body,Label("正在读取文件…",14,Soft));progress.Margin=new Thickness(0,15,0,0);
        void Stop(){progress.Text="正在清理临时文件…";cancellation.Cancel();}
        Put(body,Btn("取消",Stop,0,"outline")).Margin=new Thickness(0,23,0,0);
        OpenDialog(body,Stop);
        var send=new Progress<string>(text=>{if(!cancellation.IsCancellationRequested)progress.Text=text;});
        var session=new ImportSession(library,mods);
        try
        {
            await Task.Run(()=>session.Inspect(sources,cancellation.Token,((IProgress<string>)send).Report));
            cancellation.Token.ThrowIfCancellationRequested();
            review=session;
            Review(session);
        }
        catch(Exception e)
        {
            review=null;
            try {await Task.Run(session.Dispose);}
            catch(Exception cleanup){Error("检查解压目录",cleanup);return;}
            if(e is OperationCanceledException) CloseDialog();
            else if(e is InvalidDataException or IOException or UnauthorizedAccessException) Error("未能导入",e);
            else Message("无法读取压缩包","文件可能已损坏、被加密，或使用了不支持的格式。也可以解压后直接导入文件夹。");
        }
        finally
        {
            importing=null;
            if(exitAfterImport)Close();
        }
    }
    void CancelReview()
    {
        var session=review;
        review=null;
        CloseDialog();
        try {session?.Dispose();}catch(Exception e){Error("未能清理解压目录",e);}
    }
    void Review(ImportSession session)
    {
        var body=Sheet("确认导入");
        string desc=session.HasCopies?"解压副本保存在启动器目录，原文件会保留。":"直接使用原位置，导入后请保留源文件。";
        if(session.HasProfile)desc+=" 只读取模组项，保留本机启动参数。";
        if(session.Duplicates>0)desc+=$" 已跳过 {session.Duplicates} 个重复项。";
        if(session.Notes.Count>0)desc+=" "+session.Notes[0];
        var tip=Put(body,Body(desc));tip.MaxHeight=70;tip.ToolTip=desc;
        var rows=new StackPanel();
        var holder=Put(body,ListScroll(rows,199));holder.Margin=new Thickness(-7,12,-7,12);
        var checks=new List<CheckBox>();
        foreach(var entry in session.Choices)
        {
            var pick=Check(entry.Mod.Name,entry.Selected);
            checks.Add(pick);
            var content=new StackPanel();
            Put(content,Label(entry.Mod.Name,15,Ivory,true)).ToolTip=entry.Mod.Name;
            var text=Put(content,Label((entry.Mod.Type==Kind.Native?"DLL":"资源包")+"  ·  "+entry.Hint,12,Soft));
            text.ToolTip=entry.Hint;
            text.Margin=new Thickness(0,3,0,0);
            pick.Content=content;
            pick.Tag=entry;
            rows.Children.Add(pick);
        }
        Put(body,Rule());
        var activate=Put(body,Check("导入后立即启用",true));activate.Margin=new Thickness(-7,9,0,0);
        var warning=Put(body,Body("",Gold,13));warning.Margin=new Thickness(0,4,0,0);warning.MaxHeight=46;
        var replacements=new List<Mod>();
        void Confirm()
        {
            if(!session.Choices.Any(x=>x.Selected))return;
            int first=mods.Count;
            review=null;
            try
            {
                mods=session.Apply(activate.IsChecked==true,replacements);
                CloseDialog();OpenDrawer(first,true);
            }
            catch(Exception e){Error("未能保存模组",e);}
            finally
            {
                try{session.Dispose();}
                catch(Exception e){Error("未能清理临时目录",e);}
            }
        }
        var buttons=Put(body,Actions("导入",Confirm,CancelReview));
        var ok=(Button)buttons.Children[1];
        void Update()
        {
            var chosen=session.Choices.Where(c=>c.Selected).Select(c=>c.Mod).ToList();
            ok.Content=Label(chosen.Count>0?$"导入 {chosen.Count} 项":"导入",15,"#201F17",true);
            string? conflict=null;
            replacements.Clear();
            if(activate.IsChecked==true)
            {
                for(int i=0;i<chosen.Count;i++)
                {
                    if(chosen.Take(i).Any(x=>Conflict(x,chosen[i])))
                    {
                        conflict="选中的模组存在冲突。请保留一个，或取消立即启用。";
                        break;
                    }
                }
                if(conflict==null)
                    replacements.AddRange(mods.Where(m=>m.Enabled&&chosen.Any(other=>Conflict(m,other))));
            }
            ok.IsEnabled=chosen.Count>0&&conflict==null;
            NameOf(ok,replacements.Count>0?"导入并切换":"导入");
            bool dlls=chosen.Any(x=>x.Type==Kind.Native);
            string replace=replacements.Count==1?"「"+replacements[0].Name+"」":replacements.Count+" 个冲突模组";
            if(replacements.Count>0)ok.Content=Label("导入并切换",15,"#201F17",true);
            warning.Text=conflict??(chosen.Count==0?"请选择要加载的模组。":replacements.Count>0?"切换后将停用"+replace+"，原文件保留。":
                dlls?"仅启用你信任的 DLL。依赖库通常无需勾选。":"");
            warning.ToolTip=warning.Text;
            warning.Visibility=warning.Text==""?Visibility.Collapsed:Visibility.Visible;
            warning.Foreground=Ink(conflict==null?Gold:Danger);
        }
        foreach(var pick in checks)
            pick.Click+=(_,_)=>{((Pick)pick.Tag).Selected=pick.IsChecked==true;Update();};
        activate.Click+=(_,_)=>Update();
        Update(); OpenDialog(body,CancelReview,checks.First());
    }
}
