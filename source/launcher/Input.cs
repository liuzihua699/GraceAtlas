using System.Windows.Controls.Primitives;
using System.Windows.Threading;
using System.Runtime.InteropServices;

namespace Limgrave;

public partial class MainWindow
{
    [StructLayout(LayoutKind.Sequential)]
    struct PadState
    {
        public uint Packet;
        public ushort Buttons;
        public byte LT,RT;
        public short LX,LY,RX,RY;
    }
    [DllImport("xinput1_4.dll",ExactSpelling=true)]
    static extern uint XInputGetState(uint index,out PadState state);
    readonly DispatcherTimer pad=new(DispatcherPriority.Background);
    int previous=-1;
    uint padSlot;
    long nextRepeat;
    static bool Actionable(Control c)=>c.IsEnabled&&c.Focusable&&c.Visibility==Visibility.Visible&&
        (c is Button or ToggleButton or TextBox);
    static IEnumerable<Control> Controls(DependencyObject parent)
    {
        if(parent is FrameworkElement element&&(element.Visibility!=Visibility.Visible||!element.IsEnabled))yield break;
        if(parent is Control c&&Actionable(c)){yield return c;yield break;}
        foreach(var obj in LogicalTreeHelper.GetChildren(parent))
            if(obj is DependencyObject child)
                foreach(var control in Controls(child))yield return control;
    }
    static Control? FirstControl(DependencyObject parent)=>Controls(parent).FirstOrDefault();
    Control[] Choices()=>Controls(Overlay.Visibility==Visibility.Visible ? Dialog : isManaging?Page:Home).ToArray();
    bool padMode;
    void PadMode(bool active)
    {
        padMode=active;
        PadBar.Visibility=active && Overlay.Visibility!=Visibility.Visible ? Visibility.Visible:Visibility.Collapsed;
        PadText.Text=isManaging?"A 切换    X 详情    Y 导入    B 返回":"A 确认    Y 模组管理";
    }
    void Navigate(Key key)
    {
        var target=NextControl(key,Keyboard.FocusedElement as Control);
        if(target!=null){target.Focus();target.BringIntoView();}
    }
    Control? NextControl(Key key,Control? focus)
    {
        var list=Choices();
        if(list.Length==0)return null;
        int i=Array.IndexOf(list,focus);
        if(i<0)
        {
            if(!isManaging&&Overlay.Visibility!=Visibility.Visible)return Manage;
            return list[0];
        }
        if(isManaging&&Overlay.Visibility!=Visibility.Visible)
        {
            int a=switches.FindIndex(x=>x==focus);
            int b=details.FindIndex(x=>x==focus);
            if(a>=0&&key==Key.Right)return details[a];
            if(b>=0&&key==Key.Left)return switches[b];
            if((a>=0||b>=0)&&key is Key.Up or Key.Down)
            {
                int k=Math.Max(a,b)+(key==Key.Down?1:-1);
                if(k>=0&&k<switches.Count)
                {
                    return a>=0?switches[k]:details[k];
                }
                return k<0?list[1]:list[^1];
            }
            if(i==1&&key==Key.Down&&switches.Count>0)return switches[0];
            if(i==list.Length-1&&key==Key.Up&&switches.Count>0)return switches[^1];
        }
        int delta=key is Key.Left or Key.Up?-1:1;
        return list[(i+delta+list.Length)%list.Length];
    }
    void ClickFocused()
    {
        var list=Choices();
        if(list.Length==0)return;
        if(Keyboard.FocusedElement is not ButtonBase b||!list.Contains(b))
        {
            if(!isManaging&&Overlay.Visibility!=Visibility.Visible&&Play.IsEnabled)b=Play;
            else{list[0].Focus();return;}
        }
        if(!b.IsEnabled)return;
        if(b is ToggleButton toggle)toggle.IsChecked=toggle.IsChecked!=true;
        b.RaiseEvent(new RoutedEventArgs(ButtonBase.ClickEvent,b));
    }
    void ConnectInput()
    {
        PreviewKeyDown+=(_,e)=>
        {
            inputFocus=true;PadMode(false);
            if(e.Key==Key.Escape){e.Handled=true;if(!e.IsRepeat)Back();return;}
            if(launching)return;
            if(e.Key==Key.O&&Keyboard.Modifiers.HasFlag(ModifierKeys.Control)&&Overlay.Visibility!=Visibility.Visible)
            {e.Handled=true;if(!e.IsRepeat)PickFiles(Keyboard.Modifiers.HasFlag(ModifierKeys.Shift));return;}
            if(Keyboard.FocusedElement is TextBox)return;
            if(e.Key is Key.Up or Key.Down or Key.Left or Key.Right)
            { Navigate(e.Key);e.Handled=true;}
            else if(e.Key==Key.Return){if(!e.IsRepeat)ClickFocused();e.Handled=true;}
        };
        pad.Interval=TimeSpan.FromMilliseconds(70);
        pad.Tick+=(_,_)=>ReadPad();
        Activated+=(_,_)=>{previous=-1;pad.Start();};
        Deactivated+=(_,_)=>StopPad();
    }
    void StopPad(){pad.Stop();previous=-1;}
    void ReadPad()
    {
        if(!IsActive||WindowState!=WindowState.Normal||launching){previous=-1;return;}
        try
        {
            bool found=false; PadState state=default;
            for(uint i=0;i<4;i++)
            {
                uint slot=(padSlot+i)%4;
                if(XInputGetState(slot,out state)==0){found=true;padSlot=slot;break;}
            }
            if(!found){if(padMode)PadMode(false);previous=-1;pad.Interval=TimeSpan.FromMilliseconds(850);return;}
            pad.Interval=TimeSpan.FromMilliseconds(46);
            ProcessPad(state,Environment.TickCount64);
        }
        catch(DllNotFoundException){StopPad();}
        catch(EntryPointNotFoundException){StopPad();}
    }
    void ProcessPad(PadState state,long now)
    {
            int bits=state.Buttons;
            if(Math.Abs((int)state.LY)>18000&&Math.Abs((int)state.LY)>=Math.Abs((int)state.LX))bits|=state.LY>0?1:2;
            else if(Math.Abs((int)state.LX)>18000)bits|=state.LX<0?4:8;
            int old=previous;
            previous=bits;
            if(old<0)return; // An already-held button must not trigger Play on activation.
            int edge=bits&~old;
            if((edge&15)!=0)nextRepeat=now+415;
            else if((bits&15)!=0&&now>=nextRepeat){edge|=bits&15;nextRepeat=now+123;}
            if((edge&0xF00F)==0)return;
            inputFocus=true;PadMode(true);
            if((edge&0x2000)!=0){Back();return;}
            if((edge&0x1000)!=0){ClickFocused();return;}
            if((edge&0x8000)!=0&&Overlay.Visibility!=Visibility.Visible)
            {if(isManaging)ChooseImport();else OpenDrawer();return;}
            if((edge&0x4000)!=0&&isManaging&&Overlay.Visibility!=Visibility.Visible)
            {
                int i=switches.FindIndex(t=>t==Keyboard.FocusedElement);if(i>=0)Edit(i);
                return;
            }
            if((edge&15)!=0)Navigate((edge&1)!=0?Key.Up:(edge&2)!=0?Key.Down:(edge&4)!=0?Key.Left:Key.Right);
    }
}
