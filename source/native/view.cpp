#include "app.h"
#include "brush.h"
namespace qt{
using namespace art;
const Text& FilterName(int);
static const char* layers[]={"交界地","地下世界","幽影之地","圆桌厅堂"};
static const char* styles[]={"星光","赐福","金色粒子","青色箭头","关闭"};
static Text Clean(const Text& s){
    auto k=s.rfind("｜");return k==Text::npos?s:s.substr(k+3);
}
static Text Range(Point p,Point a){
    if(!p.valid()||!a.valid()||p.layer!=a.layer)return "";
    float x=a.x-p.x,y=a.z-p.z,d=std::hypot(x,y);
    if(d<3)return "附近";
    int sector=(int(std::round(std::atan2(x,y)*4/pi))+8)%8;
    const char* names[]={"北","东北","东","东南","南","西南","西","西北"};
    return Text(names[sector])+" · 直线 "+(d>=1000?Format("%.1f 千米",d/1000):Format("%.0f 米",d));
}
void App::Draw(){
    if(!state)return;
    if(open){
        using namespace pad;
        auto& io=ImGui::GetIO();
        if(std::abs(io.MouseDelta.x)>2||std::abs(io.MouseDelta.y)>2||io.MouseWheel||ImGui::IsMouseClicked(0))padInUse=false;
        static const std::pair<ImGuiKey,int> keys[]={
            {ImGuiKey_Escape,kB},{ImGuiKey_Enter,kA},{ImGuiKey_Space,kA},
            {ImGuiKey_UpArrow,kUp},{ImGuiKey_DownArrow,kDown},{ImGuiKey_LeftArrow,kLeft},{ImGuiKey_RightArrow,kRight},
            {ImGuiKey_Tab,kMenu},{ImGuiKey_Q,kLB},{ImGuiKey_E,kRB},{ImGuiKey_X,kX},{ImGuiKey_Y,kY},{ImGuiKey_Slash,kRS}};
        if(searching){
            bool dirty=false;
            for(auto c:io.InputQueueCharacters)if(c<128&&((c>='a'&&c<='z')||(c>='A'&&c<='Z'))&&query.size()<16){
               query+=char(c>='a'?c:c+32);dirty=true;
            }
            if(ImGui::IsKeyPressed(ImGuiKey_Backspace)&&!query.empty()){query.pop_back();dirty=true;}
            if(dirty)Filter();
            if(ImGui::IsKeyPressed(ImGuiKey_Enter)||ImGui::IsKeyPressed(ImGuiKey_Escape))searching=false;
        }else for(auto [k,b]:keys)if(ImGui::IsKeyPressed(k,b<=8)){padInUse=false;Key(b);break;}
        if(ImGui::IsMouseClicked(ImGuiMouseButton_Right))Key(kB);
        if(tab==3&&!detail&&!confirm){
            auto sz=io.DisplaySize;
            const auto pan=ImGui::IsMouseDragging(0);
            const auto rate=sz.y/1000.f;
            if(pan){cx=Clamp(cx-io.MouseDelta.x/(rate*zoom),0.f,1000.f);cy=Clamp(cy-io.MouseDelta.y/(rate*zoom),0.f,1000.f);Pick(0);}
            if(io.MouseWheel){
                const float z=Clamp(zoom*std::pow(1.23f,io.MouseWheel),1.f,maxZoom);
                cx=Clamp(cx+(io.MousePos.x-sz.x*.5f)*(1/zoom-1/z)/rate,0.f,1000.f);
                cy=Clamp(cy+(io.MousePos.y-sz.y*.49f)*(1/zoom-1/z)/rate,0.f,1000.f);
                zoom=z;Pick(0);
            }
            if(ImGui::IsMouseReleased(0)&&io.MouseDragMaxDistanceSqr[0]<25&&io.MousePos.y>=.11f*sz.y&&io.MousePos.y<.85f*sz.y){
                float x=cx+(io.MousePos.x-sz.x*.5f)/(rate*zoom),y=cy+(io.MousePos.y-sz.y*.49f)/(rate*zoom);
                float best=23*23;
                for(auto i:rows)if(ShowPin(i)){
                    auto uv=data.ScreenUV(data.pins[i].pos);float dx=(uv.x-x)*zoom*rate,dy=(uv.y-y)*zoom*rate;
                    if(dx*dx+dy*dy<best){best=dx*dx+dy*dy;selection=i;}
                }
                if(best<23*23)Key(kA);
            }
        }else if(io.MouseWheel)Key(io.MouseWheel>0?kUp:kDown);
    }
    if(open){
        Screen();
        if(!padInUse&&ImGui::IsMousePosValid()){
            auto p=ImGui::GetIO().MousePos;
            auto* d=ImGui::GetForegroundDrawList();
            d->AddCircleFilled(p,5,col(18,21,16,237),16);
            d->AddCircle(p,6,honey,20,1.4f);
            d->AddCircleFilled(p,1.8f,ivory,12);
        }
    }else Hint();
}
void App::Screen(){
    auto dl=ImGui::GetForegroundDrawList();
    auto sz=ImGui::GetIO().DisplaySize;
    float k=std::min(sz.x/1440.f,sz.y/810.f),w=sz.x/k,h=sz.y/k;
    Brush b{dl,bodyFont,accentFont,{0,0},k};
    auto task=Current();const bool free=tab==3&&!detail&&!confirm;
    Map(dl,k,0,0,sz.x,sz.y,task);
    const auto ground=col(11,16,15);
    b.gradient(0,0,w,137,alpha(ground,229),alpha(ground,0),true);
    b.gradient(0,h-165,w,165,alpha(ground,0),alpha(ground,248),true);
    const float left=68;
    if(!free){
        b.fill(0,0,488,h,alpha(ground,238));
        b.gradient(488,0,std::min(315.f,w-488),h,alpha(ground,238),alpha(ground,0));
    }
    auto key=[&](int button)->Text{
        using namespace pad;
        if(!padInUse){switch(button){
          case kA:return "回车";case kB:return "Esc";case kX:return "X";case kY:return "Y";case kRS:return "/";
          case kLB:return "Q";case kRB:return "E";case kMenu:return "Tab";default:return "F6";
        }}
        switch(button){
          case kA:return ps?"×":"A";case kB:return ps?"○":"B";case kX:return ps?"□":"X";case kY:return ps?"△":"Y";
          case kLB:return ps?"L1":"LB";case kRB:return ps?"R1":"RB";case kRS:return "R3";case kMenu:return ps?"Options":"Menu";
          default:return ps?"触摸板":"View";
        }
    };
    auto prompt=[&](float x,float y,int button,const Text& label,bool enabled=true){
        float wid=b.keycap(x,y,key(button),enabled?ivory:muted,col(46,52,46,235),27);
        float length=wid+12+b.measure(label,18);
        b.text(x+wid+11,y+4,label,18,enabled?ivory:muted);
        if(enabled&&b.clicked(x,y-7,length,42))Key(button);
        return x+length+35;
    };
    using namespace pad;
    auto range=Range(state->player,task.pos);
    const bool active=state->active.ok()&&task.i==state->active.i;
    if(free){
        Text title=layers[layer];
        b.keycap(left,44,key(kLB),honey);b.text(left+62,43,title,29,ivory,true,195);
        b.keycap(left+240,44,key(kRB),honey);
        b.text(w-68,48,padInUse?(ps?"左摇杆移动     L2 / R2 缩放     方向键选点":"左摇杆移动     LT / RT 缩放     十字键选点"):"拖动地图     滚轮缩放     方向键选点",19,ivory,false,630,2);
        if(task.ok()){
            Text str=Clean(task.name);
            float mw=std::max(320.f,std::min(w-200,b.measure(str,26,true)+96));
            b.fill((w-mw)/2,h-176,mw,85,col(16,21,18,214),3);
            b.text(w/2,h-162,str,26,ivory,true,mw-32,1);
            b.text(w/2,h-126,task.area+(range.empty()?"":"   ·   "+range),18,honey,false,mw-32,1);
        }
    }else{
        float x=left;
        if(tab<3&&!detail&&!confirm){
            x+=b.keycap(x,56,key(kLB),muted,col(41,48,43))+24;
            for(int j=0;j<3;j++,x+=105){
                b.text(x,56,Text(j==0?"目标":j==1?"支线":"收集"),25,j==tab?honey:muted,j==tab);
                if(j==tab)b.rule(x-1,95,x+52,95,honey,2);
                if(b.clicked(x-4,48,70,48)&&j!=tab)Key((j-tab+3)%3==1?kRB:kLB);
            }
            b.keycap(x-31,56,key(kRB),muted,col(41,48,43));
        }else b.text(left,57,confirm?"出发前核对":detail?"目标详情":"行旅设置",28,honey,true);
        if(!state->connected)b.text(w-65,56,"等待角色载入",19,honey,false,370,2);
        else if(!state->area.empty())b.text(w-65,56,state->area,19,ivory,false,320,2);
        if(searching){
            b.text(left,154,query.empty()?"输入拼音首字母":query,30,ivory,true,436);
            b.text(left,207,std::to_string(rows.size())+" 个结果",18,honey);
            for(int i=0;i<27;i++){
                float x=left+i%9*52.f,y=270+i/9*60.f;
                if(searchCursor==i)b.fill(x-4,y-10,46,47,col(111,94,56),5);
                b.text(x+19,y,i==26?"好":Text(1,char(65+i)),24,ivory,true,44,1);
                if(b.clicked(x-3,y-7,44,44)){searchCursor=i;Key(kA);}
            }
            for(int j=0;j<std::min(4,(int)rows.size());j++)b.text(left,484+j*40.f,Clean(data.pins[rows[j]].name),21,muted,false,460);
        }else if(detail||confirm||tab==0){
            const float y=detail||confirm?145.f:192.f;
            Text label=!state->connected?"浏览攻略":active?"正在引导":task.category.empty()?state->mode:task.category;
            b.text(left,y,label,21,honey,false,455);
            auto pen=b.paragraph(left,y+43,463,task.ok()?Clean(task.name):"已完成这段旅程",39,ivory,2,1.3f,true);
            Text zone=task.area;
            if(!range.empty())zone+=(zone.empty()?"":"   ·   ")+range;
            b.text(left,pen+15,zone,19,muted,false,466);
            b.rule(left,pen+59,left+450,pen+59,line);
            Text copy=task.body;
            if(!task.ok())copy="切换到支线或收集，查看还有哪些地方可以探索。";
            pen=b.paragraph(left,pen+84,452,copy,22,ivory,detail?6:4,1.55f);
            Text caution=task.warning.empty()?state->warning:task.warning;
            if(!caution.empty())b.paragraph(left,pen+17,455,caution,19,coral,3,1.43f);
            else if(detail&&!task.reason.empty()&&pen<h-260)b.paragraph(left,pen+17,455,task.reason,19,muted,3,1.45f);
            if(!detail&&!confirm&&active&&nav&&nav->id==task.id)
                b.text(left,h-209,nav->status,18,honey,false,455);
            if(task.ok()){
                float by=h-167;
                b.gradient(left-5,by-9,348,58,col(117,90,38,126),col(90,74,36,0));
                b.rule(left-5,by-9,left-5,by+49,honey,2);
                auto cap=b.keycap(left+15,by+4,key(kA),ground,honey,31);
                b.text(left+32+cap,by+5,confirm?"确认出发":task.blocked?"核对条件":active?"继续引导":"开始引导",23,ivory,true);
                if(b.clicked(left,by-8,290,55))Key(kA);
            }
        }else{
            const bool settings=tab==4,side=tab==1;
            int count=settings?6:side?(int)state->sides.size():(int)rows.size();
            int first=cursor/6*6;
            Text label=settings?"手柄与引导":side?"人物与地区":query.empty()?"‹   "+FilterName(filter)+"   ›":"搜索  "+query;
            b.text(left,139,label,23,honey,true,315);
            if(!settings)b.text(510,143,count?Format("%d / %d",cursor+1,count):"0",18,muted,false,147,2);
            if(!count)b.text(left,222,"没有符合条件的目标",22,muted);
            for(int i=first;i<first+6&&i<count;i++){
                float y=200+(i-first)*82.f;
                const bool on=cursor==i; Text top,sub;
                if(settings){
                    static const char* labels[]={"旅程","地面路线","按键图标","游玩提示","撤回标记","停止引导"};
                    top=labels[i];sub=i==0?state->mode:i==1?styles[wire.style.load()]:i==2?(ps?"PlayStation":"Xbox"):
                       i==3?(hud?"显示":"隐藏"):i==4?(state->undo?"上次操作":"暂无标记"):state->active.ok()?state->active.name:"尚未开始";
                }else if(side){auto& r=state->sides[i];top=r.category;sub=r.name;}
                else{auto& n=data.pins[rows[i]];top=Clean(n.name);sub=n.area;auto d=Range(state->player,n.pos);if(!d.empty())sub+="  ·  "+d;}
                if(on){
                    b.gradient(left-12,y-11,487,72,col(107,89,49,150),col(100,76,30,0));
                    b.rule(left-12,y-10,left-12,y+60,honey,2.4f);
                }
                b.text(left+9,y,top,23,on?honey:ivory,on,435);
                b.text(left+10,y+33,sub,17.8f,on?ivory:muted,false,432);
                if(b.clicked(left-12,y-10,465,68)){cursor=i;Key(kA);}
            }
        }
    }
    float x=left,y=h-65;
    if(searching){x=prompt(x,y,kA,"输入");x=prompt(x,y,kX,"删除");x=prompt(x,y,kY,"查看结果");}
    else if(detail&&!confirm){x=prompt(x,y,kMenu,"手动完成");x=prompt(x,y,kY,"地图");}
    else if(!confirm){
        if(tab!=0)x=prompt(x,y,kA,tab==4?"调整":"引导");
        if(tab!=4){
            x=prompt(x,y,kX,"详情");
            x=prompt(x,y,kY,free?"收起地图":"地图");
            if(!free)x=prompt(x,y,kRS,"搜索");
            x=prompt(x,y,kMenu,"更多");
        }
    }
    prompt(x,y,kB,tab==0&&!detail&&!confirm?"回游戏":"返回");
    if(toastUntil>now&&!message.empty())b.text(w-67,h-61,message,19,honey,false,435,2);
    else if(tab!=4&&!confirm&&!searching&&padInUse)b.text(w-67,h-61,"长按 "+key(kX)+" 跳过",18,muted,false,260,2);
}
void App::Hint(){
    const auto sz=ImGui::GetIO().DisplaySize;
    float k=std::min(sz.x/1440.f,sz.y/810.f);
    Brush b{ImGui::GetForegroundDrawList(),bodyFont,accentFont,{sz.x-417*k,82*k},k};
    auto& t=state->active;
    Text title=Clean(t.name),hint=Range(state->player,t.pos);
    if(toastUntil>now&&!message.empty()){title=message;hint="";}
    else if(nav&&nav->id==t.id){
        if(!nav->hint.empty())hint=nav->hint;
        else if(!nav->ready&&hint.empty()&&!nav->status.empty())hint=nav->status;
    }
    if(title.empty())return;
    float width=std::min(380.f,74.f+std::max(b.measure(title,20,true),b.measure(hint,17)));
    float x=395-width;
    b.gradient(x-50,0,52,hint.empty()?44:70,col(17,19,15,0),col(17,19,15,172));
    b.fill(x+2,0,width-2,hint.empty()?44:70,col(17,19,15,172));
    b.mark(x+10,22,10,honey);
    b.text(376,11,title,20,ivory,true,width-51,2);
    if(!hint.empty())b.text(376,40,hint,17,honey,false,width-48,2);
}
}
