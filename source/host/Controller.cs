using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;

namespace GraceAtlas;

// Native and web use the XInput layout. Negative Y goes up in both interfaces.
// No force feedback, remapping, key emulation or input injection.
internal readonly record struct PadSample(string Device="",int Buttons=0,int LX=0,int LY=0,int RX=0,int RY=0,int LT=0,int RT=0)
{
    public bool Present=>!string.IsNullOrEmpty(Device);
    public bool Active=>Above(7900);
    public bool Above(int threshold)=>Buttons!=0||LT>38||RT>38||Math.Abs(LX)>threshold||Math.Abs(LY)>threshold||Math.Abs(RX)>threshold||Math.Abs(RY)>threshold;
    public object ToPage(long now,bool reset=false)=>new{
        type="pad",device=Device??"",buttons=Buttons,lx=LX/32768.0,ly=LY/32768.0,
        rx=RX/32768.0,ry=RY/32768.0,lt=LT/255.0,rt=RT/255.0,t=now,reset};
}

internal sealed class PadShortcut
{
    public string Mode{get;private set;}="view";
    public string Symbol{get;private set;}="auto";
    public bool ShowHud{get;private set;}=true;
    long started=-1;
    bool neutral;
    public void Configure(string mode,string symbol,bool show)
    {
        var choice=mode is "sticks" or "menu" or "chord" or "off"?mode:"view";
        if(Mode!=choice){Mode=choice;Reset();}
        Symbol=symbol is "xbox" or "ps"?symbol:"auto";
        ShowHud=show;
    }
    public void ToggleHud()=>ShowHud=!ShowHud;
    public bool Sony(PadSample pad)=>Symbol=="ps"||Symbol=="auto"&&pad.Device=="ps";
    public string Hint(PadSample pad)
    {
        bool ps=Sony(pad);
        var view=ps?"触摸板":"View";
        return Mode switch{
            "sticks"=>"按住 L3 + R3",
            "menu"=>ps?"按住 Options":"按住 Menu",
            "chord"=>view+(ps?" + △":" + Y"),
            "off"=>"F6",
            _=>"按住 "+view
        };
    }
    public void Reset(){started=-1;neutral=false;}
    public bool Update(PadSample sample,long now)
    {
        if(!sample.Present||Mode=="off"){Reset();return false;}
        int chord=Mode switch{"sticks"=>0xc0,"menu"=>0x10,"chord"=>0x8020,_=>0x20};
        bool pressed=(sample.Buttons&chord)==chord;
        if(!pressed){neutral=(sample.Buttons&chord)==0||neutral;started=-1;return false;}
        if(!neutral)return false;
        if(started<0)started=now;
        if(now-started<(Mode=="chord"?100:480))return false;
        Reset();return true;
    }
}

internal sealed class Controllers
{
    [DllImport("xinput1_4.dll",EntryPoint="XInputGetState")]static extern uint XRead(uint index,out XState data);
    [StructLayout(LayoutKind.Sequential)]struct XState
    {
        public uint packet;
        public ushort buttons; public byte left,right;
        public short lx,ly,rx,ry;
    }
    [StructLayout(LayoutKind.Sequential)]struct RawRegistration
    {
        public ushort page,usage;
        public uint flags;
        public IntPtr target;
    }
    [DllImport("user32.dll")]static extern bool RegisterRawInputDevices([In] RawRegistration[] devices,uint count,uint size);
    [DllImport("user32.dll")]static extern uint GetRawInputData(IntPtr input,uint cmd,[Out] byte[] data,ref uint size,uint header);
    [DllImport("user32.dll",EntryPoint="GetRawInputDeviceInfoW")]static extern uint GetDevice(IntPtr h,uint cmd,[In,Out]uint[] data,ref uint bytes);
    readonly long[] retry=new long[4];
    readonly byte[] readBuffer=new byte[2048];
    readonly Dictionary<IntPtr,int> types=new();
    readonly Dictionary<IntPtr,(PadSample sample,long time)> raw=new();
    int selected=-1;
    long sonyUntil;
    bool noX;
    public void Listen(IntPtr hwnd){
        RegisterRawInputDevices(new[]{new RawRegistration{page=1,usage=5,flags=0x100|0x2000,target=hwnd}},1,(uint)Marshal.SizeOf<RawRegistration>());
    }
    public void Unplug(IntPtr handle){types.Remove(handle);raw.Remove(handle);}
    public void Receive(IntPtr message,long now)
    {
        const int header=24; // RAWINPUTHEADER on the win-x64 target
        uint size=(uint)readBuffer.Length;
        var count=GetRawInputData(message,0x10000003,readBuffer,ref size,header);
        if(count<header+9||count>readBuffer.Length||BitConverter.ToUInt32(readBuffer)!=2)return;
        var handle=(IntPtr)BitConverter.ToInt64(readBuffer,8);
        if(!types.TryGetValue(handle,out int pid)){
            var info=new uint[8];uint bytes=info[0]=32;
            pid=GetDevice(handle,0x2000000b,info,ref bytes)!=uint.MaxValue&&info[1]==2&&info[2]==0x54c?(int)info[3]:0;
            types[handle]=pid;
        }
        if(pid==0)return;
        uint stride=BitConverter.ToUInt32(readBuffer,header),n=BitConverter.ToUInt32(readBuffer,header+4);
        if(stride<10||stride>512||n<1||(long)stride*n>count-header-8)return;
        int offset=(int)(header+8+stride*(n-1));
        var v=ParseSony(pid,readBuffer.AsSpan(offset,(int)stride));
        if(v.Present)raw[handle]=(v,now);
    }
    // Sony pad input only. Full USB, full Bluetooth and the short Bluetooth report.
    public static PadSample ParseSony(int pid,ReadOnlySpan<byte> report)
    {
        bool ds5=pid is 0xce6 or 0xdf2;
        if(!ds5&&pid is not (0x5c4 or 0x9cc or 0xba0))return default;
        if(report.Length<10)return default;
        var id=report[0];
        bool basic=id==1&&report.Length<64;
        int start=id switch{1=>1,0x31 when ds5=>2,0x11 when !ds5=>3,_=>-1};
        if(start<0||report.Length<start+9||!basic&&report.Length<start+11)return default;
        var r=report[start..];
        bool modern=ds5&&!basic;
        int at=modern?7:4;
        int a=r[at],b=r[at+1],c=r[at+2],hat=a&15;
        if(hat>8)return default;
        int keys=hat switch{0=>1,1=>9,2=>8,3=>10,4=>2,5=>6,6=>4,7=>5,_=>0};
        if((a&0x10)!=0)keys|=0x4000;
        if((a&0x20)!=0)keys|=0x1000;
        if((a&0x40)!=0)keys|=0x2000;
        if((a&0x80)!=0)keys|=0x8000;
        keys|=(b&3)<<8|b&0xc0;
        if((b&32)!=0)keys|=16;
        if((c&2)!=0||(b&16)!=0)keys|=32;
        return new PadSample("ps",keys,(r[0]-128)*256,(r[1]-128)*256,(r[2]-128)*256,(r[3]-128)*256,r[modern?4:7],r[modern?5:8]);
    }
    public PadSample Read(long now)
    {
        PadSample sony=default,other=default;
        foreach(var (pad,time) in raw.Values){
            if(now-time>450)continue;
            sony=pad;
            if(pad.Active){sonyUntil=now+230;return pad;}
        }
        if(!noX&&now>=sonyUntil)try{
            for(int j=0;j<4;j++){
                int i=(j+Math.Max(selected,0))%4;
                if(now<retry[i])continue;
                if(XRead((uint)i,out var p)!=0){retry[i]=now+1250;continue;}
                other=new PadSample("xbox",p.buttons,p.lx,-p.ly,p.rx,-p.ry,p.left,p.right);
                if(other.Active){selected=i;return other;}
            }
        }catch(DllNotFoundException){noX=true;}
        return sony.Present?sony:other;
    }
}
