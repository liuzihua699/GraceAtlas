#include "app.h"
#include "brush.h"
#include "../win/textures_dx12.h"
#include <set>

namespace qt{
using namespace art;
// The same locally registered base map stays underneath streaming detail tiles.
// A single cache covers all pages and layers; two concurrent reads at the most.
TextureInfo App::Texture(const Text& name){
    auto found=std::find_if(tiles.begin(),tiles.end(),[&](auto& t){return t.file==name;});
    if(found==tiles.end()){
        int busy=0;for(auto& t:tiles)busy+=t.status==TextureInfo::Loading;
        if(loadedThisFrame>=2||busy>=2||tiles.size()>=25)return {};
        ++loadedThisFrame;
        tiles.push_back({name,frame});
        found=tiles.end()-1;
    }
    found->frame=frame;
    auto tex=dx12tex::Get(name);
    found->status=tex.state;
    return tex;
}
void App::Trim(bool all){
    int releases=0;
    for(auto& t:tiles)if(t.status==TextureInfo::Loading)t.status=dx12tex::Get(t.file).state;
    while(!tiles.empty()&&releases<2){
        auto best=tiles.end();
        for(auto i=tiles.begin();i!=tiles.end();i++){
            if(i->status==TextureInfo::Loading||i->frame>=frame-1)continue;
            if(!all&&tiles.size()<=20&&i->frame>frame-120)continue;
            if(best==tiles.end()||i->frame<best->frame)best=i;
        }
        if(best==tiles.end())break;
        if(!dx12tex::TryRelease(best->file))break;
        tiles.erase(best);++releases;
    }
}
void App::Map(ImDrawList* dl,float k,float left,float top,float w,float h,const Task& task){
    const bool free=tab==3;
    const Point aim=task.pos.valid()?task.pos:(state->player.valid()?state->player:state->next.pos);
    const int l=free?layer:aim.valid()?aim.layer:0;
    if(l<0||l>3)return;
    const auto& sheet=data.sheets[l];
    auto a=aim.valid()?data.ScreenUV(aim):ImVec2(500,500);
    float centerX=free?cx:a.x,centerY=free?cy:a.y;
    if(free){
        maxZoom=l==3?6.f:std::clamp(sheet.levels[0][0]*780.f/(h*(sheet.rect[2]-sheet.rect[0])),1.f,80.f);
        zoom=std::min(zoom,maxZoom);
    }
    float z=free?zoom:(l==3?1.05f:8.5f);
    if(!free&&state->player.valid()&&state->player.layer==l&&l!=3){
        auto p=data.ScreenUV(state->player);
        float wide=std::abs(a.x-p.x),high=std::abs(a.y-p.y);
        if(wide+high<420){
            z=std::clamp(465.f/std::max({wide,high,50.f}),1.5f,10.f);
            centerX=(a.x+p.x)*.5f;centerY=(a.y+p.y)*.5f;
        }
    }
    float factor=h/1000.f*z;
    float midX=left+w*(free?.5f:.68f),midY=top+h*.49f;
    auto At=[&](float x,float y){return ImVec2(midX+(x-centerX)*factor,midY+(y-centerY)*factor);};
    auto Pos=[&](Point p){auto uv=data.ScreenUV(p);return At(uv.x,uv.y);};
    dl->PushClipRect({left,top},{left+w,top+h},true);
    dl->AddRectFilled({left,top},{left+w,top+h},col(19,23,21));
    bool ready=false;
    if(l<3){
        Text dir=fs::Join(data.tileRoot,std::to_string(l));
        auto bg=Texture(fs::Join(dir,"overview.webp"));
        auto& r=sheet.rect;
        auto start=At(r[0],r[1]),end=At(r[2],r[3]);
        const float spanX=end.x-start.x,spanY=end.y-start.y;
        if(bg.state==TextureInfo::Ready){
            ready=true;
            dl->AddImage(bg.id,start,end);
            int level=5;
            while(level>0&&sheet.levels[level][0]<spanX*.91f)--level;
            auto visible=[&](int depth){
                auto wh=sheet.levels[depth];
                auto px=[&](float x){return std::clamp(int(std::floor((x-start.x)*wh[0]/spanX/768)),0,(wh[0]-1)/768);};
                auto py=[&](float y){return std::clamp(int(std::floor((y-start.y)*wh[1]/spanY/768)),0,(wh[1]-1)/768);};
                return std::array<int,4>{px(left),py(top),px(left+w),py(top+h)};
            };
            auto bounds=visible(level);
            while(level<5&&(bounds[2]-bounds[0]+1)*(bounds[3]-bounds[1]+1)>20)bounds=visible(++level);
            if(level<5&&end.x>=left&&start.x<=left+w&&end.y>=top&&start.y<=top+h){
                auto wh=sheet.levels[level];
                float sx=spanX/wh[0],sy=spanY/wh[1];
                Text zoomDir=fs::Join(dir,std::to_string(level));
                for(int j=bounds[1];j<=bounds[3];++j)for(int i=bounds[0];i<=bounds[2];++i){
                    int x=i*768,y=j*768,u=std::min(768,wh[0]-x),v=std::min(768,wh[1]-y);
                    auto t=Texture(fs::Join(zoomDir,Format("%d-%d.webp",i,j)));
                    if(t.state!=TextureInfo::Ready||!t.width||!t.height)continue;
                    float gx=i?8.f:0,gy=j?8.f:0;
                    dl->AddImage(t.id,{start.x+x*sx,start.y+y*sy},{start.x+(x+u)*sx,start.y+(y+v)*sy},
                        {gx/t.width,gy/t.height},{(gx+u)/t.width,(gy+v)/t.height});
                }
            }
        }else if(bg.state==TextureInfo::Failed||bg.state==TextureInfo::Missing){
            static const char* const names[]={"surface.dds","underground.png","shadow.dds"};
            static constexpr float box[3][4]={{2.549f,39.722f,972.952f,961.211f},{0,29.94f,1000,970.06f},{102.698f,258.429f,896.821f,983.619f}};
            auto f=Texture(fs::Join(fs::Join(data.home,"..\\QuestTracker\\QuestTracker\\maps"),names[l]));
            if(f.state==TextureInfo::Ready){ready=true;dl->AddImage(f.id,At(box[l][0],box[l][1]),At(box[l][2],box[l][3]));}
        }
    }
    dl->AddRectFilled({left,top},{left+w,top+h},col(14,20,17,free?51:82));
    Brush b{dl,bodyFont,accentFont,{left,top},k};
    if(!ready&&l!=3)b.text(w*.65f/k,h*.24f/k,"正在读取地图",18,muted,false,250,1);
    if(free||l==3){
        // Density limit in screen space. All underlying pins remain selectable.
        int grid=std::max(18,int((l==3?32:z<4?77:z<12?58:z<24?40:29)*k)),cols=int(w/grid)+1;
        std::vector<unsigned char> used((int(h/grid)+1)*cols);
        if(free)for(int idx:rows){
            auto& n=data.pins[idx];if(idx==selection||!ShowPin(idx))continue;
            auto q=Pos(n.pos);
            if(q.x<left||q.x>=left+w||q.y<top||q.y>=top+h)continue;
            int cell=int((q.y-top)/grid)*cols+int((q.x-left)/grid);
            if(cell<0||cell>=int(used.size())||used[cell])continue;
            used[cell]=1;
            auto c=n.kind=="赐福"?honey:n.kind=="首领"?coral:n.extra>=0?mint:ivory;
            dl->AddCircleFilled(q,5.2f*k,col(21,24,19,228),12);
            dl->AddCircleFilled(q,2.5f*k,c,10);
            if(n.kind=="赐福")dl->AddCircle(q,5.f*k,honey,16,k);
        }
    }
    if(nav&&state->active.ok()&&nav->id==state->active.id&&nav->ready){
        ImVec2 before{};bool linked=false;
        for(auto p:nav->line){
            if(p.layer!=l){linked=false;continue;}
            auto q=Pos(p);
            if(linked){dl->AddLine(before,q,col(30,24,10,212),5*k);dl->AddLine(before,q,honey,2.4f*k);}
            linked=true;before=q;
        }
    }
    if(state->player.layer==l){
        auto q=Pos(state->player);
        dl->AddCircleFilled(q,8*k,col(18,52,42),24);dl->AddCircleFilled(q,4.2f*k,mint,16);
        dl->AddCircle(q,11*k,mint,24,1.45f*k);
    }
    if(aim.valid()&&aim.layer==l){
        auto p=Pos(aim);float x=(p.x-left)/k,y=(p.y-top)/k;
        b.dot(x,y,18,col(24,26,19,223));b.orbit(x,y,19,honey,1.3f);b.mark(x,y,13,honey);
        if(!free&&task.ok()){
            float width=std::min(340.f,b.measure(task.name,19)+36.f);
            b.fill(x-width/2,y+29,width,36,col(19,23,18,215),3);
            b.text(x,y+37,task.name,19,ivory,false,width-14,1);
        }
    }
    if(free){
        b.orbit(w*.5f/k,h*.49f/k,7,alpha(ivory,175),1);
        for(int sign:{-1,1}){
            b.rule(w*.5f/k+10*sign,h*.49f/k,w*.5f/k+15*sign,h*.49f/k,ivory);
            b.rule(w*.5f/k,h*.49f/k+10*sign,w*.5f/k,h*.49f/k+15*sign,ivory);
        }
    }
    dl->PopClipRect();Trim(false);
}
}
