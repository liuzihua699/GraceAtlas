// Linked only into a temporary, console-only QA program.
#include "route_api.h"
#include "../win/win_common.h"
#include <nlohmann/json.hpp>
#include <cstdio>
int main(int argc,char** argv){
    using namespace qt;
    if(argc!=2)return 2;
    bool fixture=Text(argv[1])=="--fixture";
    try{
        auto fn=LoadRouteCore(fixture?"work/qa-native-panel/fixture":".",fixture?L"Check":L"Exchange");
        auto query=Text(R"({"id":"","seen":-1})");
        std::vector<char> out(32768);
        auto n=fn(query.data(),int(query.size()),out.data(),int(out.size()));
        if(n<2||n>=int(out.size()))throw std::runtime_error("no reply: "+std::to_string(n));
        auto data=nlohmann::json::parse(out.data(),out.data()+n);
        std::puts(data.dump().c_str());
        if(fixture)return data.value("ok",false)?0:1;
        return data["ready"]==false&&data["target"]==""?0:1;
    }catch(const std::exception& e){std::fprintf(stderr,"ERR %s\n",e.what());return 1;}
}
