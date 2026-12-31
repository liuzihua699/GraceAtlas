#pragma once
#include <algorithm>
#include <array>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <deque>
#include <memory>
#include <mutex>
#include <string>
#include <unordered_map>
#include <vector>
#include "host.h"
#include "gamepad.h"
#include "../core/fileio.h"
#include "../core/log.h"
#include "../core/util.h"

namespace qt {
using Text=std::string;
constexpr const char* kVersion="3.0-native";
struct Point {
    int layer=-1;
    float x=0,z=0;
    bool valid()const{return layer>=0&&layer<=3&&std::isfinite(x)&&std::isfinite(z);}
};
struct Pin{
    Text id,name,area,kind,spell,category,body,block,warning;
    bool blocked=false;
    Point pos;
    float height=0;
    int extra=-1;
};
struct Task{
    int i=-1,stage=-1,revisit=-1,mode=-1;
    bool blocked=false;
    Point pos;
    Text id,key,name,area,category,body,warning,reason;
    bool ok()const{return i>=0;}
};
struct Sheet{
    std::array<double,6> frame{};
    std::array<float,4> rect{};
    std::vector<std::array<int,2>> levels;
};
struct Catalog{
    Text home,tileRoot;
    std::array<Sheet,4> sheets{};
    std::unordered_map<Text,Point> frames;
    std::vector<Pin> pins;
    std::vector<uint32_t> flags;
    int base=0,items=0,quests=0;
    Point Project(const Text& block,float x,float z)const;
    ImVec2 ScreenUV(Point pos)const;
};
struct Observation {
    uint64_t role=0;
    Text map,extras;
    float x=0,y=0,z=0;
    bool valid=false;
    std::vector<int8_t> flags;
};
struct Snapshot{
    Text statuses,mode,area,warning;
    Point player;
    float height=0;
    bool connected=false,undo=false;
    uint64_t role=0;
    Task next,active;
    std::vector<Task> sides;
};
struct Command{
    Text action;
    int i=-1,stage=-1;
    Text key;
    bool journey=false;
    uint64_t role=0;
};
struct RouteInfo{
    Text id,hint,status,style;
    bool ready=false,inMenu=false,inFight=false;
    std::vector<Point> line;
};
struct Exchange{
    std::shared_ptr<const Catalog> db;
    std::shared_ptr<const Snapshot> state;
    std::shared_ptr<const RouteInfo> route;
    std::deque<Command> commands;
    Text extras;
    uint64_t extraOwner=0;
    std::mutex lock;
    std::atomic<bool> visible{false};
    std::atomic<bool> used{false};
    std::atomic<int> style{0};
    void Push(const Command& c);
    bool Pop(Command& c);
    void Set(std::shared_ptr<const Snapshot> value);
    void Route(std::shared_ptr<const RouteInfo> value);
};
class Rules{
    struct Context;
    std::unique_ptr<Context> ctx;
public:
    Rules();
    ~Rules();
    std::shared_ptr<Catalog> Load(const Text& home);
    std::shared_ptr<Snapshot> Update(const Observation&,const Command& c={});
    size_t Bytes()const;
};
struct Tile {
    Text file;int frame=-1;TextureInfo::State status=TextureInfo::Missing;
};
class App{
    std::vector<ImWchar> glyphs;
    Text fontContent,root;
    int missingGlyphs=0;
    ImFont *bodyFont=nullptr,*accentFont=nullptr;
    Exchange& wire;
    const Catalog& data;
    std::shared_ptr<const Snapshot> state;
    std::shared_ptr<const RouteInfo> nav;
    bool open=false,hud=true,controls=true,padInUse=false,wasConnected=false;
    bool padWait=false,primed=false,captured=false,ps=false,detail=false,confirm=false;
    int lastButtons=0,axis=0,tab=0,prior=0,cursor=0,filter=0,selection=-1,layer=0;
    double down=-1,skipAt=-1,repeat=0,quiet=-1,updated=0,lastFrame=0,toastUntil=0;
    double now=0,lastOpen=0;
    float maxZoom=80;
    Text message,query;
    int searchCursor=0;
    bool searching=false;
    float cx=500,cy=500,zoom=1;
    std::vector<int> rows;
    int frame=0,loadedThisFrame=0;
    std::vector<Tile> tiles;
    Task pending;
    Task Current()const;
    Task Item(int i)const;
    void Filter();
    void Center(Point pos,float scale);
    bool ShowPin(int i)const;
    void Pick(int dir);
    void Submit(const Text& action,Task t);
    void Key(int key);
    void Notify(const Text& text,double seconds=2.2);
    void Map(ImDrawList*,float scale,float x0,float y0,float width,float height,const Task&);
    TextureInfo Texture(const Text& name);
    void Trim(bool all);
    void Screen();
    void Hint();
public:
    explicit App(Exchange&);
    void BuildFonts(float scale);
    int MissingGlyphs()const{return missingGlyphs;}
    void Frame(double t);
    void Draw();
    void PadUpdate(const PadState& p,double t);
    void SetVisible(bool shown);
    void Toggle(){SetVisible(!open);}
    bool Visible()const{return open;}
    bool ShouldDraw()const;
    void CycleHud(){hud=!hud;Notify(hud?"显示游玩提示":"隐藏游玩提示");}
    void QuickStep(bool back);
    int HotkeyVk()const{return 0x75;}
    int HudKeyVk()const{return 0x77;}
    int QuickKeyVk()const{return 0x76;}
    bool HoldToOpen()const{return true;}
    bool PadBlocksGame()const{return open||captured;}
    bool GamepadEnabled()const{return controls;}
    void DisablePad(){controls=false;}
    bool UsingPad()const{return padInUse;}
    friend struct PanelTests;
};
void RouteLoop(Exchange&);
}
