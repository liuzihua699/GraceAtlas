#include "app.h"
#include "quickjs.h"
#include <nlohmann/json.hpp>
#include <stdexcept>
#include <charconv>

namespace qt {
using Json=nlohmann::json;
namespace {
static const char code[]=
#include "rules.inc"
;
Text file(const Text& root,const Text& name){
    Text s;
    if(!fs::ReadFile(fs::Join(fs::Join(root,"data"),name+".json"),s)||s.empty()||s.size()>24000000)throw std::runtime_error(name+" missing or invalid");
    return s;
}
Point point(const Json& v){
    if(!v.is_array()||v.size()!=3||!v[0].is_number_integer())return {};
    return {v[0].get<int>(),v[1].get<float>(),v[2].get<float>()};
}
Task task(const Json& j){
    Task t;if(!j.is_object())return t;
    t.i=j.value("i",-1);t.id=j.value("id","");t.key=j.value("key","");
    t.stage=j.value("stage",-1);t.mode=j.value("mode",-1);t.revisit=j.value("revisit",-1);
    t.pos=point(j.at("p"));t.blocked=j.value("blocked",false);t.name=j.value("name","");
    t.category=j.value("category","");t.area=j.value("area","");t.body=j.value("body","");
    t.warning=j.value("warning","");t.reason=j.value("reason","");
    return t;
}
}
struct Rules::Context{
    JSRuntime* rt=nullptr;
    JSContext* cx=nullptr;
    JSValue global=JS_UNDEFINED;
    void Check(JSValue v){
        if(!JS_IsException(v))return;
        JSValue ex=JS_GetException(cx);
        const char* str=JS_ToCString(cx,ex);
        Text msg=str?str:"model exception";
        if(str)JS_FreeCString(cx,str);
        JS_FreeValue(cx,ex);
        throw std::runtime_error(msg);
    }
    void Init(){
        rt=JS_NewRuntime();if(!rt)throw std::bad_alloc();
        JS_SetMemoryLimit(rt,164*1024*1024);
        JS_SetMaxStackSize(rt,720*1024);
        cx=JS_NewContext(rt);if(!cx)throw std::bad_alloc();
        global=JS_GetGlobalObject(cx);
        auto result=JS_Eval(cx,code,sizeof(code)-1,"native-rules.js",JS_EVAL_TYPE_GLOBAL);
        Check(result);JS_FreeValue(cx,result);
    }
    Json Call(const char* name,std::initializer_list<Text> inputs){
        JSValue args[4];int n=0;
        try{
            for(auto& src:inputs){
                JSValue v=JS_ParseJSON(cx,src.c_str(),src.size(),"local");
                Check(v);args[n++]=v;
            }
        }catch(...){for(int i=0;i<n;i++)JS_FreeValue(cx,args[i]);throw;}
        JSValue fn=JS_GetPropertyStr(cx,global,name);
        JSValue out=JS_Call(cx,fn,JS_UNDEFINED,n,args);
        for(int i=0;i<n;i++)JS_FreeValue(cx,args[i]);
        JS_FreeValue(cx,fn);Check(out);
        const char* bytes=JS_ToCString(cx,out);
        JS_FreeValue(cx,out);
        if(!bytes)throw std::runtime_error("missing result");
        Text s(bytes);JS_FreeCString(cx,bytes);
        return Json::parse(s);
    }
    ~Context(){if(cx){JS_FreeValue(cx,global);JS_FreeContext(cx);}if(rt)JS_FreeRuntime(rt);}
};
Rules::Rules():ctx(new Context){ctx->Init();}
Rules::~Rules()=default;
size_t Rules::Bytes()const{JSMemoryUsage u;JS_ComputeMemoryUsage(ctx->rt,&u);return u.malloc_size;}
std::shared_ptr<Catalog> Rules::Load(const Text& home){
    auto meta=ctx->Call("setup",{file(home,"book"),file(home,"collection"),file(home,"entrances")});
    auto db=std::make_shared<Catalog>();
    db->home=home;db->base=meta.at("base");db->items=meta.at("items");db->quests=meta.at("routes");
    db->flags=meta.at("flags").get<std::vector<uint32_t>>();
    int count=meta.at("count");
    if(db->base!=5630||count!=23337||db->flags.size()>8192||db->flags.empty()||db->quests!=65)
        throw std::runtime_error("guide revision mismatch");
    for(const auto& [map,p]:meta.at("frames").items())db->frames.emplace(map,point(p));
    auto pyramid=Json::parse(file(home,"guide-tiles"));
    auto folder=pyramid.at("directory").get<Text>();
    if(folder.rfind("guide-",0)!=0||folder.find_first_not_of("0123456789abcdef",6)!=Text::npos)throw std::runtime_error("bad tile directory");
    db->tileRoot=fs::Join(fs::Join(home,"tiles"),folder);
    for(int i=0;i<3;i++){
        auto& sheet=db->sheets[i];
        sheet.frame=meta.at("maps")[i].at("from_world").get<std::array<double,6>>();
        sheet.rect=pyramid.at("rects")[i].get<std::array<float,4>>();
        sheet.levels=pyramid.at("layers").at(std::to_string(i)).get<std::vector<std::array<int,2>>>();
        if(sheet.levels.size()!=6||sheet.rect[2]<=sheet.rect[0]||sheet.rect[3]<=sheet.rect[1])throw std::runtime_error("bad tile pyramid");
    }
    db->pins.reserve(count);
    for(int i=0;i<count;i+=480){
        auto rows=ctx->Call("catalogueChunk",{std::to_string(i)});
        for(const auto& r:rows){
            Pin n;
            n.id=r[0];n.name=r[1];n.area=r[2];n.kind=r[3];n.pos=point(r[4]);
            if(r[5].is_number())n.height=r[5];
            n.spell=r[6];n.category=r[7];n.body=r[8];n.block=r[9];n.extra=r[10];n.warning=r[11];n.blocked=r[12];
            db->pins.emplace_back(std::move(n));
        }
    }
    if(db->pins.size()!=(size_t)count)throw std::runtime_error("pin count");
    float x1=1e9,z1=1e9,x2=-1e9,z2=-1e9;
    for(auto& n:db->pins)if(n.pos.layer==3){
        x1=std::min(x1,n.pos.x);x2=std::max(x2,n.pos.x);z1=std::min(z1,n.pos.z);z2=std::max(z2,n.pos.z);
    }
    if(x2>=x1){double s=820./std::max({1.f,x2-x1,z2-z1});db->sheets[3].frame={s,0,500-s*(x1+x2)/2,0,-s,500+s*(z1+z2)/2};}
    JS_RunGC(ctx->rt);
    return db;
}
std::shared_ptr<Snapshot> Rules::Update(const Observation& v,const Command& c){
    Json flags=Json::object();
    // The flag ID ordering comes from the same sorted book signal table.
    Json s={{"session",v.role},{"source",v.valid?"live":"manual"},{"map",v.map},{"flags",flags}};
    if(v.valid){
        s["xyz"]={v.x,v.y,v.z};
        s["bits"]=v.flags;
        if(!v.extras.empty()){
            auto fields=Json::parse(v.extras,nullptr,false);
            if(fields.is_object())for(auto k:{"geometry","equipment","cycle"})if(fields.contains(k))s[k]=fields[k];
        }
    }
    Json cmd={{"action",c.role==v.role?c.action:""},{"i",c.i},{"stage",c.stage},{"key",c.key},{"journey",c.journey}};
    Json r=ctx->Call("progress",{s.dump(),cmd.dump()});
    auto q=std::make_shared<Snapshot>();
    q->connected=v.valid;q->role=v.role;q->height=v.y;
    q->statuses=r.at("state");q->area=r.value("area","");q->mode=r.value("mode","");q->undo=r.value("undo",false);
    q->player=point(r.at("pos"));q->next=task(r.at("next"));q->active=task(r.at("active"));
    for(auto& a:r.at("sides"))q->sides.emplace_back(task(a));
    if(!r.at("alerts").empty())q->warning=r.at("alerts")[0].get<Text>();
    return q;
}
Point Catalog::Project(const Text& block,float x,float z)const{
    if(block.size()!=12||block[0]!='m')return {};
    if(block.starts_with("m60_")||block.starts_with("m61_")){
        auto part=[&](int k){int n=0;auto t=std::from_chars(block.data()+k,block.data()+k+2,n);return t.ptr==block.data()+k+2?n:-1;};
        int a=part(4),b=part(7),code=part(10)&15;
        if(a<0||b<0||code>2)return {};
        float scale=float(256<<code);
        return {block[2]=='1'?2:0,x+(a+.5f)*scale-128,z+(b+.5f)*scale-128};
    }
    auto it=frames.find(block.substr(0,9)+"_00");if(it==frames.end())return {};
    auto p=it->second;p.x+=x;p.z+=z;return p;
}
ImVec2 Catalog::ScreenUV(Point p)const{
    if(!p.valid())return {-1,-1};
    auto& a=sheets[p.layer].frame;
    return {float(a[0]*p.x+a[1]*p.z+a[2]),float(a[3]*p.x+a[4]*p.z+a[5])};
}
void Exchange::Set(std::shared_ptr<const Snapshot> value){std::lock_guard<std::mutex> guard(lock);state=std::move(value);}
void Exchange::Route(std::shared_ptr<const RouteInfo> value){std::lock_guard<std::mutex> guard(lock);route=std::move(value);}
void Exchange::Push(const Command& c){std::lock_guard<std::mutex> guard(lock);if(commands.size()<10)commands.push_back(c);}
bool Exchange::Pop(Command& c){std::lock_guard<std::mutex> guard(lock);if(commands.empty())return false;c=commands.front();commands.pop_front();return true;}
}
