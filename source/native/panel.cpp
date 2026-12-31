#include "app.h"
#include "../win/textures_dx12.h"
#include <tuple>
#include <cstring>
namespace qt{
namespace {
const Text alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const Text kinds[]={"全部","赐福","主线支线","首领","武器装备","强化与圣杯","魔法祷告","机关通路","素材","商人","地图碎片"};
bool include(const Pin& n,int f){
    switch(f){
    case 0:return true;
    case 4:return n.kind.find("武器")!=Text::npos||n.kind=="盾牌"||n.kind=="护符"||n.kind=="防具"||n.kind=="战灰"||n.kind=="骨灰";
    case 5:return n.kind.find("强化")!=Text::npos||n.kind=="幽影庇佑";
    case 6:return n.kind=="魔法"||n.kind=="祷告";
    case 7:return n.kind==kinds[f]||n.extra>=5;
    case 8:return n.extra==0||n.extra==1||n.kind=="消耗品与材料";
    case 9:return n.kind=="商人"||n.extra==2;
    default:return n.kind==kinds[f];
    }
}
float dist(Point a,Point b){
    if(!a.valid()||!b.valid()||a.layer!=b.layer)return 100000;
    return std::hypot(a.x-b.x,a.z-b.z);
}
}
App::App(Exchange& shared):wire(shared),data(*shared.db){
    root=fs::Join(data.home,"data");fontContent=
#include "glyphs.inc"
    ;
    std::lock_guard<std::mutex> guard(wire.lock);
    state=wire.state;nav=wire.route;
}
Task App::Item(int i)const{
    Task t;if(i<0||i>=(int)data.pins.size())return t;
    auto& n=data.pins[i];t.i=i;t.pos=n.pos;t.name=n.name;t.id=n.id;
    t.category=n.kind;t.body=n.body;t.area=n.area;t.warning=n.warning;t.blocked=n.blocked;
    if(state&&i<(int)state->statuses.size()){
        char s=state->statuses[i];
        if(s=='x'||s=='?'){t.blocked=true;t.warning="需要核对支线选择或周目条件";}
    }
    return t;
}
Task App::Current()const{
    if(confirm)return pending;
    if(!state)return {};
    if(tab==0)return state->active.ok()?state->active:state->next;
    if(tab==1)return cursor>=0&&cursor<(int)state->sides.size()?state->sides[cursor]:Task{};
    if(tab==2)return cursor>=0&&cursor<(int)rows.size()?Item(rows[cursor]):Task{};
    if(tab==3){
        // A map opened from a recommendation must keep its story / NPC
        // context, including warnings, even if it shares a generic grace pin.
        if(selection>=0&&selection==state->active.i)return state->active;
        if(prior==0&&selection>=0&&selection==state->next.i)return state->next;
        if(prior==1&&cursor>=0&&cursor<int(state->sides.size())&&state->sides[cursor].i==selection)return state->sides[cursor];
        return Item(selection);
    }
    return state->active.ok()?state->active:state->next;
}
void App::Notify(const Text& text,double seconds){message=text;toastUntil=now+seconds;}
void App::SetVisible(bool yes){
    if(open==yes)return;
    open=yes;wire.visible.store(yes);captured=true;quiet=-1;padWait=true;down=-1;skipAt=-1;axis=0;
    if(yes){
        wire.used.store(true);
        tab=prior=cursor=filter=0;
        detail=confirm=searching=false;query.clear();message="";toastUntil=0;
        selection=-1;rows.clear();
    }
}
void App::Frame(double t){
    now=t;frame++;loadedThisFrame=0;
    std::shared_ptr<const Snapshot> fresh;
    {std::lock_guard<std::mutex> guard(wire.lock);fresh=wire.state;nav=wire.route;}
    if(fresh&&state!=fresh){
        bool changed=state&&state->role!=fresh->role;
        bool moved=state&&state->active.i!=fresh->active.i;
        state=std::move(fresh);
        if(changed){confirm=detail=searching=false;tab=cursor=0;selection=-1;query.clear();rows.clear();}
        if((tab==1||(tab==3&&prior==1))&&!state->sides.empty())cursor=std::min(cursor,(int)state->sides.size()-1);
        if(moved&&!open&&state->active.ok())Notify("下一步 · "+state->active.name);
        if(open&&tab==2&&updated+3<t)Filter();
    }
    if(open)lastOpen=t;
    else if(!tiles.empty()&&lastOpen+2<t)Trim(true);
}
bool App::ShouldDraw()const{
    if(open)return true;
    if(!state||!state->connected||(nav&&state->active.ok()&&nav->id==state->active.id&&(nav->inMenu||nav->inFight)))return false;
    return toastUntil>now||(hud&&state->active.ok());
}
void App::Center(Point p,float scale){
    if(p.valid()){layer=p.layer;auto uv=data.ScreenUV(p);cx=uv.x;cy=uv.y;}
    else{layer=0;cx=cy=500;}
    zoom=scale;
}
void App::Filter(){
    if(!state)return;
    int prev=tab==2&&cursor<(int)rows.size()?rows[cursor]:-1;
    rows.clear();
    std::vector<std::pair<float,int>> order;
    order.reserve(1024);
    Point origin=state->player.valid()?state->player:state->next.pos;
    for(int i=0;i<(int)data.pins.size();i++){
        auto& n=data.pins[i];if(!include(n,filter)||!n.pos.valid())continue;
        if(!query.empty()&&n.spell.find(query)==Text::npos&&n.name.find(query)==Text::npos&&n.area.find(query)==Text::npos)continue;
        char st=i<(int)state->statuses.size()?state->statuses[i]:'.';
        bool passed=st=='s'||st=='r'||st=='m'||st=='x';
        if(passed&&query.empty()&&tab==2&&filter!=1)continue;
        float rank=dist(origin,n.pos);
        if(!origin.valid())rank=i;
        if(i>=data.base&&filter==0&&query.empty())rank+=1100;
        if(passed)rank+=200000;
        if(!query.empty()&&n.spell.starts_with(query))rank-=50;
        order.emplace_back(rank,i);
    }
    std::sort(order.begin(),order.end());
    for(auto [rank,i]:order)rows.push_back(i);
    auto keep=std::find(rows.begin(),rows.end(),prev);
    cursor=keep!=rows.end()?int(keep-rows.begin()):0;updated=now;
}
bool App::ShowPin(int i)const{
    auto& n=data.pins[i];
    if(n.pos.layer!=layer)return false;
    if(i==selection||filter||!query.empty()||layer==3)return true;
    if(zoom<2.8f)return n.kind=="赐福"||n.kind=="地图碎片";
    if(zoom<12.f&&n.extra>=0)return false;
    return true;
}
void App::Pick(int dir){
    if(tab!=3)return;
    Point from=selection>=0?data.pins[selection].pos:Point{};
    auto origin=from.valid()?data.ScreenUV(from):ImVec2(cx,cy);
    float best=1.e30f;int nearest=-1;
    for(int i:rows){
        const auto& n=data.pins[i];if(!ShowPin(i))continue;
        auto p=data.ScreenUV(n.pos);
        float dx=p.x-(dir?origin.x:cx),dy=p.y-(dir?origin.y:cy);
        float score=dx*dx+dy*dy;
        if(dir){
            if(i==selection)continue;
            float step=dir==1?-dy:dir==2?dy:dir==3?-dx:dx;
            if(step<=0.0001f)continue;
            float lateral=dir<=2?dx:dy;
            score+=lateral*lateral*3.5f;
        }
        if(score<best){nearest=i;best=score;}
    }
    if(dir&&nearest<0)return;
    selection=nearest;
    if(dir&&selection>=0)Center(data.pins[selection].pos,zoom);
}
void App::Submit(const Text& action,Task t){
    if(!state)return;
    if(!state->connected&&action!="mode"){Notify("等待读取本次角色进度");return;}
    if(action=="start"){
        if(!t.ok()){Notify("这里没有可选目标");return;}
        if(t.blocked){detail=true;Notify("请先核对目标条件");return;}
        if(t.i==state->active.i&&t.id==state->active.id&&t.key==state->active.key){
            confirm=detail=false;SetVisible(false);return;
        }
        if(!confirm&&!t.warning.empty()){pending=t;confirm=true;padWait=true;return;}
    }
    wire.Push({action,t.i,t.stage,t.key,t.mode>=0,state->role});
    if(action=="start"){
        confirm=detail=false;SetVisible(false);Notify("前往 · "+t.name);
    }else{
        confirm=detail=searching=false;cursor=tab=0;query.clear();filter=0;
        if(action=="skip")Notify("已跳过 · 可在菜单撤回");
        else if(action=="stop")Notify("已停止引导");
        else if(action=="undo")Notify("已撤回上次标记");
        else if(action=="done")Notify("已记入本次引导");
    }
}
void App::QuickStep(bool back){
    if(!state)return;
    if(back&&state->undo)Submit("undo",{});
    else if(state->active.ok())Submit("skip",state->active);
}
void App::Key(int key){
    using namespace pad;
    if(!state||!open)return;
    if(key==kView){SetVisible(false);return;}
    if(searching){
        if(key==kB){searching=false;return;}
        if(key==kLeft||key==kRight||key==kUp||key==kDown){
            int dx=key==kLeft?-1:key==kRight?1:key==kUp?-9:9;
            searchCursor=(searchCursor+dx+27)%27;
        }
        if(key==kX&&!query.empty())query.pop_back();
        if(key==kY||(key==kA&&searchCursor==26)){searching=false;cursor=0;Filter();return;}
        if(key==kA&&query.size()<16)query+=char(alphabet[searchCursor]+32);
        if(key==kA||key==kX){cursor=0;Filter();}
        return;
    }
    if(confirm){if(key==kA)Submit("start",pending);else if(key==kB)confirm=false;return;}
    if(detail){
        if(key==kB||key==kX){detail=false;return;}
        if(key==kA){Submit("start",Current());return;}
        if(key==kMenu){if(Current().ok())Submit("done",Current());return;}
        if(key!=kY)return;
    }
    if(key==kB){
        if(tab==3){tab=prior;if(tab==2)Filter();return;}
        if(tab!=0){tab=cursor=0;query.clear();filter=0;return;}
        SetVisible(false);return;
    }
    if(key==kMenu){tab=tab==4?0:4;cursor=0;return;}
    if(tab==4){
        if(key==kUp||key==kDown)cursor=(cursor+(key==kUp?5:1))%6;
        if(key==kA||key==kRight||key==kLeft){
            if(cursor==0)Submit("mode",{});
            else if(cursor==1)wire.style=(wire.style.load()+(key==kLeft?4:1))%5;
            else if(cursor==2)ps=!ps;
            else if(cursor==3)hud=!hud;
            else if(cursor==4){if(state->undo)Submit("undo",{});else Notify("暂无手动记录");}
            else if(state->active.ok())Submit("stop",{});else Notify("当前没有引导");
        }
        return;
    }
    if(key==kY){
        if(tab==3){tab=prior;if(tab==2)Filter();return;}
        auto t=Current();prior=tab;int previousCursor=cursor;tab=3;detail=false;
        Center(t.pos.valid()?t.pos:state->player,8);Filter();cursor=previousCursor;
        selection=t.i;if(selection<0)Pick(0);return;
    }
    if(key==kX){if(Current().ok())detail=!detail;return;}
    if(key==kA){Submit("start",Current());return;}
    if(tab==3){
        if(key==kLB||key==kRB){layer=(layer+(key==kLB?3:1))%4;cx=cy=500;zoom=1;selection=-1;Pick(0);}
        if(key==kLS){Center(state->player.valid()?state->player:state->next.pos,std::max(zoom,8.f));Pick(0);}
        if(key==kRS){cx=cy=500;zoom=1;Pick(0);}
        if(key==kUp||key==kDown||key==kLeft||key==kRight)Pick(key==kUp?1:key==kDown?2:key==kLeft?3:4);
        return;
    }
    if(key==kRS){tab=2;query.clear();searching=true;cursor=searchCursor=filter=0;Filter();return;}
    if(key==kLB||key==kRB){
        tab=(tab+(key==kLB?2:1))%3;cursor=0;query.clear();filter=0;rows.clear();
        if(tab==2)Filter();
        return;
    }
    if(tab==2&&(key==kLeft||key==kRight)){
        filter=(filter+(key==kLeft?int(std::size(kinds))-1:1))%int(std::size(kinds));cursor=0;rows.clear();Filter();
    }
    int n=tab==1?int(state->sides.size()):tab==2?int(rows.size()):0;
    if(n&&(key==kDown||key==kUp))cursor=(cursor+(key==kUp?n-1:1))%n;
}
void App::PadUpdate(const PadState& p,double t){
    using namespace pad;
    if(!controls)return;
    double dt=lastFrame>0?std::clamp(t-lastFrame,0.,.055):0;
    now=lastFrame=t;
    if(!p.connected){
        if(wasConnected&&padInUse&&open)SetVisible(false);
        primed=wasConnected=padWait=padInUse=captured=false;lastButtons=axis=0;down=skipAt=quiet=-1;return;
    }
    wasConnected=true;
    int b=p.buttons,pressed=b&~lastButtons,release=lastButtons&~b;lastButtons=b;
    bool neutral=!b&&std::abs(p.lx)<.33f&&std::abs(p.ly)<.33f&&std::abs(p.rx)<.33f&&std::abs(p.ry)<.33f&&p.lt<.19f&&p.rt<.19f;
    if(!neutral)padInUse=true;
    if(!primed){primed=neutral;return;}
    if(!open&&captured){
        if(!neutral)quiet=-1;
        else if(quiet<0)quiet=t;
        else if(t-quiet>=.10){captured=false;padWait=false;}
        return;
    }
    if(padWait){if(neutral)padWait=false;return;}
    if(!open){
        if((b&kOpenChord)==kOpenChord){SetVisible(true);return;}
        if(b==kView){if(down<0)down=t;if(t-down>=.50)SetVisible(true);}else down=-1;
        return;
    }
    if(tab==3&&!detail&&!confirm){
        float x=std::abs(p.lx)>.22f?p.lx:0,y=std::abs(p.ly)>.22f?p.ly:0;
        zoom=std::clamp(float(zoom*std::exp((p.rt-p.lt)*dt*1.8)),1.f,maxZoom);
        if(x||y){
            cx=std::clamp(cx+float(x*dt*620/zoom),0.f,1000.f);
            cy=std::clamp(cy-float(y*dt*620/zoom),0.f,1000.f);Pick(0);
        }
    }
    if(pressed&kX)skipAt=t;
    if((b&kX)&&skipAt>=0&&t-skipAt>=.7&&!searching&&!confirm&&tab!=4){
        const auto task=Current();if(task.ok())Submit("skip",task);
        skipAt=-1;padWait=true;return;
    }
    if((release&kX)&&skipAt>=0){skipAt=-1;Key(kX);return;}
    for(int k:{kView,kB,kMenu,kA,kY,kLB,kRB,kLS,kRS})if(pressed&k){Key(k);return;}
    int dir=b&15;
    if(!dir&&(tab!=3||searching)){
        if(std::abs(p.ly)>.55)dir=p.ly>0?kUp:kDown;
        else if(std::abs(p.lx)>.55)dir=p.lx<0?kLeft:kRight;
    }
    if(dir&&(dir!=axis||t>=repeat)){
        repeat=t+(dir!=axis?.32:.116);
        for(int k:{kUp,kDown,kLeft,kRight})if(dir&k){Key(k);break;}
    }
    axis=dir;
}
const Text& FilterName(int i){return kinds[std::clamp(i,0,int(std::size(kinds))-1)];}
}
