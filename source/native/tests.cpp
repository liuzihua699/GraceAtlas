#include "app.h"
#include <stdexcept>
#include <cstdio>
#include <chrono>
using namespace qt;
#define CHECK(x) do { if(!(x))throw std::runtime_error("check failed: " #x); }while(false)
namespace qt {
struct PanelTests{
    static void Run(Exchange& shared){
        App app(shared);
        double now=1;
        app.Frame(now);
        using namespace pad;
        auto padInput=[&](int key=0,double dt=.03,float stick=0,float trigger=0){
            PadState p;p.connected=true;p.buttons=key;p.lx=stick;p.rt=trigger;
            app.PadUpdate(p,now+=dt);
        };
        auto tap=[&](int k){padInput(k);padInput();};
        padInput();tap(kView);CHECK(!app.Visible()&&!app.PadBlocksGame());
        padInput(kView);padInput(kView,.44);CHECK(!app.Visible());
        padInput(kView,.08);CHECK(app.Visible()&&app.PadBlocksGame());padInput();
        tap(kY);CHECK(app.tab==3&&app.Current().mode==0);tap(kY);
        tap(kRB);CHECK(app.tab==1);tap(kDown);CHECK(app.cursor==1);
        auto npc=app.Current();tap(kY);CHECK(app.tab==3&&app.Current().key==npc.key&&!npc.key.empty());tap(kB);CHECK(app.tab==1&&app.cursor==1);
        tap(kX);CHECK(app.detail);tap(kB);CHECK(!app.detail);
        tap(kRB);CHECK(app.tab==2&&!app.rows.empty());
        tap(kRight);CHECK(app.filter==1);tap(kY);CHECK(app.tab==3);
        auto cx=app.cx,z=app.zoom;padInput(0,.03f,.9f,1.f);CHECK(app.cx>cx&&app.zoom>z);padInput();
        tap(kRB);tap(kLB);tap(kLS);CHECK(app.layer==0);tap(kB);CHECK(app.tab==2);
        tap(kRS);CHECK(app.searching);tap(kA);CHECK(app.query=="a"&&!app.rows.empty());tap(kX);CHECK(app.query.empty());
        tap(kY);CHECK(!app.searching);tap(kB);tap(kMenu);CHECK(app.tab==4);
        tap(kDown);tap(kRight);CHECK(shared.style==1);tap(kDown);tap(kA);CHECK(app.ps);
        tap(kB);CHECK(app.tab==0);
        padInput(kX);padInput(kX,.72);padInput();Command cmd;
        CHECK(shared.Pop(cmd)&&cmd.action=="skip"&&cmd.i==15);
        tap(kA);CHECK(!app.Visible()&&app.PadBlocksGame());
        CHECK(shared.Pop(cmd)&&cmd.action=="start"&&cmd.i==15&&cmd.journey&&cmd.role==3);
        padInput(0,.2);CHECK(!app.PadBlocksGame());
        tap(kView|kY);CHECK(app.Visible());app.PadUpdate({},now+=.01);
        CHECK(!app.Visible()&&!app.PadBlocksGame());
        CHECK(!shared.Pop(cmd));
        std::puts("[ok] short View, hold, XInput, tabs, map pan and zoom, layers, search, PS prompts, skip, confirm, disconnect");
    }
};
}
int main(){
try{
    const auto start=std::chrono::steady_clock::now();
    Rules js;
    auto db=js.Load(".");
    printf("Native book: %zu pins, %d routes, %d items, %zu flags, %.1f MiB JS, startup %.2fs\n",
        db->pins.size(),db->quests,db->items,db->flags.size(),js.Bytes()/1048576.,
        std::chrono::duration<double>(std::chrono::steady_clock::now()-start).count());
    auto first=js.Update({});
    CHECK(first->next.ok());CHECK(first->sides.size()==65);
    Observation v;v.flags.resize(db->flags.size(),0);v.valid=true;v.role=3;v.map="m60_42_36_00";
    v.x=-15;v.z=-42;v.y=95;
    auto flag=[&](uint32_t id,int value=1){
        auto it=std::find(db->flags.begin(),db->flags.end(),id);CHECK(it!=db->flags.end());v.flags[it-db->flags.begin()]=value;
    };
    flag(76101);
    auto s=js.Update(v);
    CHECK(s->next.i==15);
    Exchange shared;shared.db=db;shared.Set(s);
    PanelTests::Run(shared);
    CHECK(s->statuses.size()==23337);
    CHECK(s->player.layer==0);
    CHECK(std::abs(db->Project(v.map,v.x,v.z).x-s->player.x)<.01f);
    s=js.Update(v,{"start",15,-1,"",true,3});
    CHECK(s->active.i==15&&s->active.id=="native.grace.76100");
    flag(76100);s=js.Update(v);CHECK(s->active.i!=15);
    CHECK(s->active.id=="native.grace.76111");
    auto npc=s->sides.front();
    s=js.Update(v,{"start",npc.i,npc.stage,npc.key,false,3});
    CHECK(s->active.key==npc.key);
    s=js.Update(v,{"skip",npc.i,npc.stage,npc.key,false,3});
    CHECK(s->active.stage!=npc.stage);
    s=js.Update(v,{"undo",-1,-1,"",false,3});CHECK(s->active.stage==npc.stage);
    v.role=4;s=js.Update(v,{"start",15,-1,"",false,3});CHECK(!s->active.ok()&&!s->undo);
    printf("[ok] menu, player, next objective, main goal advance, NPC, skip, undo, cross-character guard\n");
    return 0;
}catch(const std::exception& e){fprintf(stderr,"ERROR %s\n",e.what());return 1;}
}
