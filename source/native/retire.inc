// No queue waits while scrolling. Each retired SRV keeps its own earlier
// submission fences and descriptor alive until the GPU has finished it.
namespace {
struct DeferredTile {
    ID3D12Resource* resource;
    int slot;
    struct Ticket {ID3D12Fence* fence; UINT64 value;};
    std::vector<Ticket> tickets;
};
FenceSnapshot captureFences=nullptr;
std::vector<DeferredTile> retiring;
static void CollectRetired(){
    for(auto it=retiring.begin();it!=retiring.end();){
        bool ready=true;
        for(auto ticket:it->tickets)if(ticket.fence->GetCompletedValue()<ticket.value){ready=false;break;}
        if(!ready){++it;continue;}
        for(auto ticket:it->tickets)ticket.fence->Release();
        it->resource->Release();
        FreeSlot(it->slot);
        it=retiring.erase(it);
    }
}
}
void SetFenceSnapshot(FenceSnapshot read){captureFences=read;}
unsigned RetiredCount(){return unsigned(retiring.size());}
bool TryRelease(const std::string& path){
    for(auto it=g_entries.begin();it!=g_entries.end();++it){
        auto& e=**it;
        if(e.path!=path)continue;
        if(e.thread)return false;
        if(!e.tex){FreeSlot(e.slot);g_entries.erase(it);return true;}
        if(!captureFences||retiring.size()>=10)return false;
        retiring.push_back({e.tex,e.slot,{}});
        captureFences([](ID3D12Fence* f,UINT64 value){
            if(!f||f->GetCompletedValue()>=value)return;
            auto& tickets=retiring.back().tickets;
            for(auto& t:tickets)if(t.fence==f){if(value>t.value)t.value=value;return;}
            tickets.push_back({f,value});f->AddRef();
        });
        e.tex=nullptr;
        g_entries.erase(it);
        CollectRetired();
        return true;
    }
    return true;
}
