#include "route_api.h"
#include "../win/win_common.h"
#include "hostfxr.h"
#include "coreclr_delegates.h"
#include <nlohmann/json.hpp>
#include <shlobj.h>
#include <filesystem>
#include <cstdio>
#include <stdexcept>

namespace qt {
using Json=nlohmann::json;
namespace path=std::filesystem;

static path::path Runtime(){
    PWSTR raw=nullptr;
    if(FAILED(SHGetKnownFolderPath(FOLDERID_ProgramFiles,0,nullptr,&raw)))throw std::runtime_error("No system runtime folder");
    auto root=path::path(raw)/L"dotnet"/L"host"/L"fxr";CoTaskMemFree(raw);
    path::path selected;std::array<int,3> best{};
    for(auto& dir:path::directory_iterator(root)){
        int major,minor,patch;wchar_t extra;
        if(swscanf(dir.path().filename().c_str(),L"%d.%d.%d%c",&major,&minor,&patch,&extra)!=3||major!=10)continue;
        auto file=dir.path()/L"hostfxr.dll";
        auto current=std::array<int,3>{major,minor,patch};
        if(current>best&&path::is_regular_file(file)){selected=file;best=current;}
    }
    if(selected.empty())throw std::runtime_error("No compatible .NET 10 runtime");
    return selected;
}
ExchangeFn LoadRouteCore(const Text& home,const wchar_t* operation){
    path::path dir=path::absolute(win::Widen(home))/L"engine"/L"WitcherGuide"/L"app"/L"native-bin";
    auto file=dir/L"GraceAtlas.RouteCore.dll",config=dir/L"GraceAtlas.RouteCore.runtimeconfig.json";
    if(!path::is_regular_file(file)||!path::is_regular_file(config))throw std::runtime_error("Navigation library missing");
    static const HMODULE dll=LoadLibraryExW(Runtime().c_str(),nullptr,LOAD_LIBRARY_SEARCH_DLL_LOAD_DIR|LOAD_LIBRARY_SEARCH_SYSTEM32);
    if(!dll)throw std::runtime_error("Host runtime unavailable");
    auto init=reinterpret_cast<hostfxr_initialize_for_runtime_config_fn>(GetProcAddress(dll,"hostfxr_initialize_for_runtime_config"));
    auto get=reinterpret_cast<hostfxr_get_runtime_delegate_fn>(GetProcAddress(dll,"hostfxr_get_runtime_delegate"));
    auto close=reinterpret_cast<hostfxr_close_fn>(GetProcAddress(dll,"hostfxr_close"));
    if(!init||!get||!close)throw std::runtime_error("No hosting interface");
    hostfxr_handle context=nullptr;
    auto code=init(config.c_str(),nullptr,&context);
    if(code<0||!context)throw std::runtime_error(Format("Runtime initialization failed 0x%08x",unsigned(code)));
    // The portable routing library resolves its data folder one level above
    // the component directory. A native host has no implicit AppContext base.
    // Configure a new runtime only, never rewrite another plugin's runtime.
    if(code==0){
        auto set=reinterpret_cast<hostfxr_set_runtime_property_value_fn>(GetProcAddress(dll,"hostfxr_set_runtime_property_value"));
        auto directory=dir.wstring()+L"\\";
        if(!set||set(context,L"APP_CONTEXT_BASE_DIRECTORY",directory.c_str())!=0){
            close(context);throw std::runtime_error("Cannot resolve route library base");
        }
    }
    void* address=nullptr;
    code=get(context,hdt_load_assembly_and_get_function_pointer,&address);
    close(context);
    if(code||!address)throw std::runtime_error("No assembly loader");
    auto load=reinterpret_cast<load_assembly_and_get_function_pointer_fn>(address);
    void* function=nullptr;
    code=load(file.c_str(),L"GraceAtlas.RouteCore, GraceAtlas.RouteCore",operation,UNMANAGEDCALLERSONLY_METHOD,nullptr,&function);
    if(code||!function)throw std::runtime_error(Format("Navigation binding failed 0x%08x",unsigned(code)));
    return reinterpret_cast<ExchangeFn>(function);
}
void RouteLoop(Exchange& io){
    try{
        auto call=LoadRouteCore(io.db->home,L"Exchange");
        std::vector<char> buffer(524288);
        int version=-1;
        bool running=false;
        auto last=std::make_shared<RouteInfo>();
        for(;;){
            std::shared_ptr<const Snapshot> state;
            {std::lock_guard<std::mutex> g(io.lock);state=io.state;}
            bool on=state&&state->connected&&state->active.ok()&&!state->active.blocked&&!state->active.id.empty()&&io.style!=4;
            if(!on&&!running){Sleep(400);continue;}
            Text goal=on?state->active.id:"";
            auto request=Json{{"id",goal},{"role",state?state->role:0},{"visit",on?state->active.revisit:-1},
                {"style",io.style.load()},{"panel",io.visible.load()},{"seen",version}}.dump();
            int n=call(request.data(),(int)request.size(),buffer.data(),(int)buffer.size());
            if(n<=0||n>=(int)buffer.size())throw std::runtime_error("Navigation message was not accepted");
            auto row=Json::parse(buffer.data(),buffer.data()+n);
            if(on&&row.contains("changes")&&row["changes"].is_string()){
                Text extra=row["changes"];
                if(extra.size()<196608){
                    std::lock_guard<std::mutex> g(io.lock);
                    if(io.state&&io.state->connected&&io.state->role==state->role){
                        io.extras=std::move(extra);io.extraOwner=state->role;
                    }
                }
            }
            int revision=row.value("revision",0);
            bool ready=on&&row.value("ready",false)&&goal==row.value("target","");
            auto hint=row.value("hint",""),status=row.value("status","");
            bool inMenu=row.value("inMenu",false),inFight=row.value("inFight",false);
            if(last->id!=goal||version!=revision||last->hint!=hint||last->status!=status||last->inMenu!=inMenu||
                last->inFight!=inFight||last->ready!=ready){
                auto reply=std::make_shared<RouteInfo>();
                reply->id=goal;reply->hint=hint;reply->status=status;
                reply->ready=ready;reply->inMenu=inMenu;reply->inFight=inFight;
                if(ready&&revision==version&&last->id==goal)reply->line=last->line;
                else if(ready&&row["points"].is_array()){
                    auto block=row.value("map","");
                    for(auto& p:row["points"])if(p.is_array()&&p.size()==3){
                        auto point=io.db->Project(block,p[0].get<float>(),p[2].get<float>());
                        if(point.valid())reply->line.push_back(point);
                    }
                }
                version=revision;last=reply;io.Route(reply);
            }
            running=on;
            Sleep(on?150:400);
        }
    }catch(const std::exception& e){
        Log("Route library unavailable: %s",e.what());
        auto reply=std::make_shared<RouteInfo>();
        {std::lock_guard<std::mutex> g(io.lock);if(io.state)reply->id=io.state->active.id;}
        reply->status="地面寻路组件未就绪";io.Route(reply);
    }
}
}
