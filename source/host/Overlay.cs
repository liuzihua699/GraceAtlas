using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Runtime.InteropServices;
using System.Linq;
using System.Windows.Forms;
namespace GraceAtlas;
internal static class WindowsApi
{
    [DllImport("user32.dll")]public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr hwnd,out uint id);
    [DllImport("user32.dll")]public static extern bool SetForegroundWindow(IntPtr hwnd);
    [DllImport("user32.dll")]public static extern short GetAsyncKeyState(int vk);
    [DllImport("user32.dll")]public static extern bool GetClientRect(IntPtr hwnd,out Rectangle rect);
    [DllImport("user32.dll")]public static extern bool ClientToScreen(IntPtr hwnd,ref Point pt);
    public static bool Pressed(Keys key)=>(GetAsyncKeyState((int)key)&0x8000)!=0;
    public static uint ForegroundPid(){GetWindowThreadProcessId(GetForegroundWindow(),out uint pid);return pid;}
    public static Rectangle Bounds(IntPtr window)
    {
        Point p=new();
        if(window==IntPtr.Zero||!GetClientRect(window,out var rect)||!ClientToScreen(window,ref p)||rect.Width<390)return Rectangle.Empty;
        return new Rectangle(p,rect.Size);
    }
}
internal readonly record struct HudLine(string Name,string Suffix,string Note="",bool Caution=false)
{
    static readonly System.Text.RegularExpressions.Regex Distance=new(
        @"(?:距目的地|距离|直线|距目标)\s*([\d,，]+(?:\.\d+)?)\s*(千米|公里|米|km|m)\b",
        System.Text.RegularExpressions.RegexOptions.CultureInvariant|System.Text.RegularExpressions.RegexOptions.IgnoreCase);
    static readonly System.Text.RegularExpressions.Regex Ahead=new(@"^前方约 (\d+) 米 · ");
    internal static string ShortName(string title)
    {
        var parts=title.ReplaceLineEndings(" ").Trim().Split('｜',StringSplitOptions.TrimEntries|StringSplitOptions.RemoveEmptyEntries);
        var name=parts.LastOrDefault()??"";
        if(name.Contains(" · ")){
            var segments=name.Split(" · ",StringSplitOptions.TrimEntries|StringSplitOptions.RemoveEmptyEntries);
            if(segments.Length>1){
                if(segments[^1] is "只到石沿" or "只到附近")return segments[^2]+" · 附近";
                if(segments[0].StartsWith("先到"))return "先到"+segments[^1];
                if(!segments[0].Contains("核对"))name=segments[^1];
            }
        }
        return name;
    }
    internal static string Range(string status)
    {
        var distance=Distance.Match(status);
        return distance.Success?distance.Groups[1].Value+" "+(distance.Groups[2].Value is "km" or "千米" or "公里"?"千米":"米"):"";
    }
    internal static string Step(string s)
    {
        s=Ahead.Replace(s,"$1 米后  ").Replace("眼前 · ","").Replace("沿线约 ","").Replace("沿引导线","");
        return s.Replace("    [","  [").Replace("留意头顶尖刺，及时离开升降地板","头顶有刺，尽快离开地板")
            .Replace("站在升降梯顶上随梯上升，停稳再跳到墙边","乘梯顶上升，停稳再跳向墙边")
            .Replace("大落差，先停下核对机关，勿跳","落差大，停下看机关，勿跳")
            .Replace("等水车平台到位，留意出口高度","等水车到位，看清出口");
    }
    internal static HudLine Compose(string name,string status,string cue,string danger,string risk,bool active,string opener,string arrival="")
    {
        string title=ShortName(name),info=Range(status);
        if(!active){
            if(status.Contains("不折返"))return new(title,"","先离开升降地板",true);
            if(status.Contains("上层有尖刺"))return new(title,"","在下层找出口",true);
            if(status.Contains("坍塌")||status.Contains("崖边"))return new(title,"","崖边会坍塌，勿靠近",true);
            if(status.Contains("已暂停"))return new("出发前核对",opener,"有可能错过的支线",true);
            if(status.Contains("位置待核对"))return new(title,"位置待核对");
            if(status.Contains("通路准备"))return new(title,"先确认通路");
            if(status.Contains("无需靠近"))return new("使用米凯拉的针","无需靠近龙王");
            return new(title,opener);
        }
        if(status.Contains("暂缓")||status.Contains("余量"))return new(title,"寻路暂停");
        if(status.Contains("未连通")||status.Contains("找不到")||status.Contains("失败"))return new(title,"暂无路线");
        if(info==""){
            if(status.Contains("已到")||status.Contains("抵达"))info="已到附近";
            else if(status.Contains("计算")||status.Contains("定位")||status.Contains("预热")||status.Contains("初始化"))info="寻路中";
            else if(status.Contains("等待"))info="等待定位";
        }
        var line=Step(cue);
        if(!string.IsNullOrWhiteSpace(danger)){
            if(line.Contains("勿跳")||line.Contains("切勿")||line.Contains("尖刺"))return new(title,info,line,true);
            return new(title,info,"前方有落差，先确认落脚点",true);
        }
        if(line!="")return new(title,info,line,line.Contains("尖刺")||line.Contains("勿")||line.Contains("铡刀"));
        if(!string.IsNullOrWhiteSpace(risk)){
            string brief=risk.Split('。','！','\n')[0].Trim();
            if(brief.Length>18)brief="继续前请核对目标详情";
            return new(title,info,brief,true);
        }
        if(!string.IsNullOrWhiteSpace(arrival)){
            var caution=arrival.Contains("地板")||arrival.Contains("停步");
            return new(title,"",arrival,caution);
        }
        return new(title,info);
    }
}
internal sealed class GuideHud:Form
{
    [StructLayout(LayoutKind.Sequential,Pack=1)]
    struct Blend { public byte Operation,Flags,Alpha,Format; }
    [DllImport("user32.dll",SetLastError=true)]
    static extern bool UpdateLayeredWindow(IntPtr handle,IntPtr dc,ref Point at,ref Size size,IntPtr source,ref Point start,int key,ref Blend blend,int flags);
    [DllImport("gdi32.dll")]static extern IntPtr CreateCompatibleDC(IntPtr dc);
    [DllImport("gdi32.dll")]static extern bool DeleteDC(IntPtr dc);
    [DllImport("gdi32.dll")]static extern IntPtr SelectObject(IntPtr dc,IntPtr obj);
    [DllImport("gdi32.dll")]static extern bool DeleteObject(IntPtr obj);
    protected override bool ShowWithoutActivation=>true;
    protected override CreateParams CreateParams{
        get{var p=base.CreateParams;p.ExStyle|=0x08000000|0x00000080|0x00000020|0x00080000;return p;}
    }
    public GuideHud()
    {
        ShowInTaskbar=false;TopMost=true;FormBorderStyle=FormBorderStyle.None;
        StartPosition=FormStartPosition.Manual;AutoScaleMode=AutoScaleMode.None;
        Text="赐福行旅 · 地面引导";
    }
    HudLine last;
    Rectangle placed;
    string welcome="",lastId="",lastRisk="",lastArrival="";
    int role=-1,cycle=-1;
    long hintUntil,riskUntil,arrivalUntil;
    bool failed;
    // Only active routes have a persistent HUD. A new suggestion is shown once.
    public void RefreshData(Rectangle area,LiveSession live,string opener,string action)
    {
        if(failed||area.IsEmpty||!live.Valid||live.InMenu||live.InFight||string.IsNullOrWhiteSpace(live.Title)){Hide();return;}
        var now=Environment.TickCount64;
        if(role!=live.Slot||cycle!=live.Cycle){role=live.Slot;cycle=live.Cycle;welcome=lastId=lastRisk=lastArrival="";}
        bool active=live.Target!="";
        if(!active){
            if(welcome!=live.Title){welcome=live.Title;hintUntil=now+4600;}
            if(now>=hintUntil){Hide();return;}
        }else welcome="";
        if(lastId!=live.Target||lastArrival!=live.Arrival){lastArrival=live.Arrival;arrivalUntil=now+5800;}
        if(lastId!=live.Target||lastRisk!=live.Risk){lastId=live.Target;lastRisk=live.Risk;riskUntil=now+6000;}
        var line=HudLine.Compose(live.Title,live.Status,action,live.Hazard,now<riskUntil?live.Risk:"",active,opener,now<arrivalUntil?lastArrival:"");
        if(line==last&&Visible&&area==placed)return;
        last=line;placed=area;
        float k=Math.Clamp(Math.Min(area.Height/1080f,area.Width/1570f),.79f,3.3f);
        using var bitmap=Render(line,k);
        var pos=new Point(area.Right-bitmap.Width-(int)(21*k),area.Top+(int)(100*k));
        var origin=Point.Empty;var size=bitmap.Size;
        var blend=new Blend{Alpha=255,Format=1};
        // Premultiplied alpha keeps the edges transparent over the game. Reuse
        // the composed window until the cue, distance or viewport changes.
        var dc=CreateCompatibleDC(IntPtr.Zero);
        if(dc==IntPtr.Zero){Hide();return;}
        IntPtr hb=IntPtr.Zero,old=IntPtr.Zero;
        try{
            hb=bitmap.GetHbitmap(Color.FromArgb(0));
            old=SelectObject(dc,hb);
            if(!UpdateLayeredWindow(Handle,IntPtr.Zero,ref pos,ref size,dc,ref origin,0,ref blend,2)){
                failed=true;Hide();return;
            }
            if(!Visible)Show();
        }finally{
            if(old!=IntPtr.Zero)SelectObject(dc,old);
            if(hb!=IntPtr.Zero)DeleteObject(hb);
            DeleteDC(dc);
        }
    }
    internal static Bitmap Render(HudLine line,float k)
    {
        using var nameFont=new Font("Microsoft YaHei UI",19*k,FontStyle.Regular,GraphicsUnit.Pixel);
        using var badgeFont=new Font("Microsoft YaHei UI",16*k,FontStyle.Regular,GraphicsUnit.Pixel);
        using var cueFont=new Font("Microsoft YaHei UI",16*k,FontStyle.Regular,GraphicsUnit.Pixel);
        using var format=new StringFormat(StringFormat.GenericTypographic){FormatFlags=StringFormatFlags.NoWrap,Trimming=StringTrimming.EllipsisCharacter,LineAlignment=StringAlignment.Center};
        using var test=new Bitmap(1,1);
        using var measure=Graphics.FromImage(test);
        float span(string s,Font f)=>string.IsNullOrEmpty(s)?0:MathF.Ceiling(measure.MeasureString(s,f,10000,format).Width/k)+3;
        float tail=span(line.Suffix,badgeFont);
        float name=Math.Min(304-tail,span(line.Name,nameFont));
        float top=22+name+(tail>0?16+tail:0);
        bool second=!string.IsNullOrWhiteSpace(line.Note);
        float note=second?Math.Min(344,span(line.Note,cueFont)):0;
        int w=(int)MathF.Ceiling((Math.Max(top,note)+84)*k),h=(int)MathF.Ceiling((second?87:58)*k);
        var bitmap=new Bitmap(w,h,System.Drawing.Imaging.PixelFormat.Format32bppPArgb);
        var pixels=new int[w*h];
        for(int y=0;y<h;y++){
            float v=Math.Clamp(Math.Min(y,h-1-y)/(21*k),0,1);
            v*=v*(3-2*v);
            for(int x=0;x<w;x++){
                float u=Math.Clamp(Math.Min(x*.63f,w-1-x)/(29*k),0,1);
                int a=(int)(188*u*u*(3-2*u)*v);
                pixels[y*w+x]=(a<<24)|((a*15/255)<<16)|((a*17/255)<<8)|(a*16/255);
            }
        }
        var bits=bitmap.LockBits(new Rectangle(0,0,w,h),System.Drawing.Imaging.ImageLockMode.WriteOnly,bitmap.PixelFormat);
        try{Marshal.Copy(pixels,0,bits.Scan0,pixels.Length);}finally{bitmap.UnlockBits(bits);}
        using var g=Graphics.FromImage(bitmap);
        g.SmoothingMode=SmoothingMode.AntiAlias;
        g.TextRenderingHint=System.Drawing.Text.TextRenderingHint.AntiAliasGridFit;
        void Label(string text,Font font,float x,float y,float width,Color color){
            if(string.IsNullOrWhiteSpace(text))return;
            using var ink=new SolidBrush(color);
            using var shade=new SolidBrush(Color.FromArgb(228,3,6,5));
            RectangleF box=new(x*k,(y-14)*k,width*k,28*k);
            box.Offset(1*k,1.4f*k);g.DrawString(text,font,shade,box,format);
            box.Offset(-1*k,-1.4f*k);g.DrawString(text,font,ink,box,format);
        }
        float right=w/k-33,x0=right-top,cy=second?29:28;
        var gold=Color.FromArgb(240,213,150);
        using var pen=new Pen(gold,1.12f*k);
        using var gem=new SolidBrush(gold);
        PointF Pt(float a,float b)=>new((x0+5+a)*k,(cy+b)*k);
        g.FillPolygon(gem,new[]{Pt(0,-8),Pt(2,-2),Pt(6,0),Pt(2,2),Pt(0,8),Pt(-2,2),Pt(-6,0),Pt(-2,-2)});
        g.DrawArc(pen,(x0-4)*k,(cy-9)*k,18*k,18*k,128,104);
        g.DrawArc(pen,(x0-4)*k,(cy-9)*k,18*k,18*k,-52,104);
        Label(line.Name,nameFont,x0+22,cy,name,Color.FromArgb(255,250,234));
        Label(line.Suffix,badgeFont,right-tail,cy+.7f,tail,gold);
        Label(line.Note,cueFont,right-note,cy+28,note,line.Caution?Color.FromArgb(255,190,130):Color.FromArgb(248,239,212));
        return bitmap;
    }
}
