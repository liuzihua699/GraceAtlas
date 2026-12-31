// ME3 is the only entry. The render pass and controller live in the game.
// No launcher, windowed UI, browser runtime or process attachment command.
#include "app.h"
#include "../win/win_common.h"
#include "../win/dx12_hook.h"
#include "../win/gamepad_win.h"
#include "../win/input_hooks.h"
#include "../win/game_memory.h"
#include "MinHook.h"
#include <cstdio>
#include <exception>
#include <cmath>

namespace {
using namespace qt;
HMODULE module=nullptr;
FILE* stream=nullptr;
int logLines=0;
SRWLOCK lock=SRWLOCK_INIT;
void note(const char* text){
    AcquireSRWLockExclusive(&lock);
    if(stream&&logLines++<500){
        SYSTEMTIME t;GetLocalTime(&t);std::fprintf(stream,"[%02d:%02d:%02d] %.480s\n",t.wHour,t.wMinute,t.wSecond,text);
        std::fflush(stream);
    }
    ReleaseSRWLockExclusive(&lock);
}
BOOL CALLBACK ownWindow(HWND h,LPARAM result){
    DWORD pid=0;GetWindowThreadProcessId(h,&pid);
    RECT r{};
    if(pid!=GetCurrentProcessId()||!IsWindowVisible(h)||GetWindow(h,GW_OWNER)||!GetClientRect(h,&r)||r.right<320||r.bottom<240)return TRUE;
    *reinterpret_cast<HWND*>(result)=h;return FALSE;
}
DWORD WINAPI drive(void* raw){
    try{RouteLoop(*static_cast<Exchange*>(raw));}
    catch(...){Log("Navigation service unavailable; the in-game map remains available.");}
    return 0;
}
Text name(int32_t block){
    auto a=uint32_t(block);
    unsigned m=a>>24,b=(a>>16)&255,c=(a>>8)&255,d=a&255;
    if(m>99||b>99||c>99||d>99)return {};
    return Format("m%02u_%02u_%02u_%02u",m,b,c,d);
}
void Update(Rules& rules,Exchange& ex){
    const auto& ids=ex.db->flags;
    Observation last;
    uint64_t generation=0,store=0,retryAt=GetTickCount64()+5000,readAt=0,missingSince=0;
    int retries=0;
    bool triedRouteThread=false;
    for(;;){
        Sleep(50);
        auto ms=GetTickCount64();
        if(ms>=retryAt){
            bool more=game::RetryMissing(++retries==120);
            retryAt=more?ms+(retries<120?5000:60000):UINT64_MAX;
        }
        Command queued;bool has=ex.Pop(queued);
        if(!has&&ms<readAt)continue;
        auto key=game::EventSession();
        auto p=game::ReadPlayer();
        Text map=p.ok?name(p.blockId):"";
        bool valid=key&&p.ok&&!map.empty()&&std::isfinite(p.x)&&std::isfinite(p.y)&&std::isfinite(p.z);
        readAt=ms+(ex.visible?450:last.valid&&ex.state->active.ok()?650:1250);
        Observation v;
        if(valid){
            v.flags.resize(ids.size(),-1);
            game::ReadFlagsNow(ids.data(),ids.size(),v.flags.data());
            const bool stable=game::EventSession()==key;
            valid=stable&&std::any_of(v.flags.begin(),v.flags.end(),[](int8_t f){return f>=0;});
        }
        if(!valid){
            if(last.valid){
                if(!missingSince)missingSince=ms;
                auto paused=std::make_shared<Snapshot>(*ex.state);
                paused->connected=false;paused->player={};
                ex.Set(paused);
                last.valid=false;
            }
            if(missingSince&&ms-missingSince>15000&&store){
                store=0;last={};ex.Set(rules.Update(last));missingSince=0;
            }
            if(has&&queued.action=="mode"&&!store)ex.Set(rules.Update(last,queued));
            continue;
        }
        missingSince=0;
        if(key!=store){store=key;++generation;Log("Active character changed; clearing stale guide state.");}
        v.role=generation;v.valid=true;v.map=map;v.x=p.x;v.y=p.y;v.z=p.z;
        {std::lock_guard<std::mutex> guard(ex.lock);if(ex.extraOwner==generation)v.extras=ex.extras;}
        if(has&&queued.role!=generation)has=false;
        float dx=v.x-last.x,dy=v.y-last.y,dz=v.z-last.z;
        if(!has&&(triedRouteThread||!ex.state->active.ok()||ex.style==4)&&last.valid&&last.role==v.role&&v.map==last.map&&dx*dx+dy*dy+dz*dz<(ex.visible?1.f:9.f)&&v.flags==last.flags&&v.extras==last.extras)continue;
        auto current=rules.Update(v,has?queued:Command{});
        ex.Set(current);last=std::move(v);
        if(!triedRouteThread&&current->active.ok()&&!current->active.id.empty()&&ex.style!=4){
            HANDLE th=CreateThread(nullptr,0,drive,&ex,0,nullptr);
            if(th){CloseHandle(th);triedRouteThread=true;}
        }
    }
}
DWORD WINAPI initialize(void*){
    try{
        wchar_t path[4096]={};
        auto n=GetModuleFileNameW(module,path,4096);
        if(!n||n>=4096)return 0;
        std::wstring full(path,n);
        auto home=win::Narrow(full.substr(0,full.find_last_of(L"\\/")));
        auto statePath=fs::Join(home,"state");fs::MakeDirs(statePath);
        stream=_wfopen(win::Widen(fs::Join(statePath,"native.log")).c_str(),L"wb");
        SetLogSink(note);Log("GraceAtlas native DX12 plugin");
        HWND hwnd=nullptr;
        for(int i=0;i<720&&!hwnd;i++){EnumWindows(ownWindow,(LPARAM)&hwnd);if(!hwnd)Sleep(250);}
        if(!hwnd){Log("Game window not found");return 0;}
        if(GetModuleHandleW(L"QuestTracker.dll")||GetModuleHandleW(L"GraceGuide.dll")){
            Log("Another quest UI is active. Do not load two controllers.");return 0;
        }
        auto* ex=new Exchange();
        Rules model;
        ex->db=model.Load(home);ex->Set(model.Update({}));
        auto* app=new App(*ex);
        auto status=MH_Initialize();if(status!=MH_OK&&status!=MH_ERROR_ALREADY_INITIALIZED){Log("Platform unavailable");return 0;}
        input::Install();
        if(!gamepad::Install())app->DisablePad();
        dx12::SetGuessWithFrameGeneration(false);
        if(!dx12::Install(app)){Log("DX12 unavailable");return 0;}
        game::Config cfg;cfg.fallbackPattern=game::kDefaultFlagManagerPattern;cfg.worldChrManPattern=game::kDefaultWorldChrManPattern;
        game::Initialize(cfg);
        Log("Native panel ready, game progress reads enabled");
        Update(model,*ex);
    }catch(const std::exception& e){Log("Guide unavailable: %s",e.what());}
    catch(...){Log("Native panel initialization stopped");}
    return 0;
}
}
extern "C" BOOL WINAPI DllMain(HINSTANCE instance,DWORD reason,LPVOID){
    if(reason!=DLL_PROCESS_ATTACH)return TRUE;
    wchar_t exe[2048]={};DWORD n=GetModuleFileNameW(nullptr,exe,2048);
    if(!n||n>=2048)return TRUE;
    auto file=wcsrchr(exe,L'\\');
    if(_wcsicmp(file?file+1:exe,L"eldenring.exe")!=0)return TRUE;
    module=instance;
    auto th=CreateThread(nullptr,3*1024*1024,initialize,nullptr,STACK_SIZE_PARAM_IS_A_RESERVATION,nullptr);
    if(th)CloseHandle(th);
    return TRUE;
}
