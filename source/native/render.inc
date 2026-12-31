
    void tap(int key){
        PadState p;p.connected=true;
        app.PadUpdate(p,time+=.02);p.buttons=key;app.PadUpdate(p,time+=.025);p.buttons=0;app.PadUpdate(p,time+=.02);
    }
    void settle(int n=13){for(int j=0;j<n;++j){frame();Sleep(10);}}
    void run(){
        start();tap(0);tap(pad::kRB);tap(pad::kLB);settle();frame("guide");
        tap(pad::kRB);frame("side");
        tap(pad::kRB);frame("items");
        tap(pad::kY);settle(10);frame("map");
        PadState zoom;zoom.connected=true;zoom.rt=1;
        for(int i=0;i<28;++i){app.PadUpdate(zoom,time+=.055);frame();}
        settle(15);frame("zoomed");
        zoom.rt=0;zoom.lx=.98f;
        for(int i=0;i<31;++i){app.PadUpdate(zoom,time+=.055);frame();}
        settle(12);frame("pan");
        tap(pad::kRB);settle(10);frame("underground");
        resize(1600,900,DXGI_FORMAT_R8G8B8A8_UNORM);tap(pad::kRB);settle(10);frame("shadow");
        resize(1366,768,DXGI_FORMAT_B8G8R8A8_UNORM);
        tap(pad::kB);tap(pad::kB);tap(pad::kMenu);frame("settings");
        tap(pad::kB);tap(pad::kRS);frame("search");
        tap(pad::kB);tap(pad::kB);tap(pad::kB);
        PROVE(!app.Visible()&&!app.ShouldDraw());
        auto active=std::make_shared<Snapshot>(*wire.state);active->active=active->next;wire.Set(active);
        app.Frame(time+=.02);time+=3.;settle(20);frame("hud");
        auto paused=std::make_shared<RouteInfo>();paused->id=active->active.id;paused->inFight=true;
        wire.Route(paused);app.Frame(time+=.04);PROVE(!app.ShouldDraw());wire.Route({});
        tap(0);time+=.2;tap(0);
        PROVE(!g_failed&&WaitOverlayIdle(10.));dx12tex::Update();PROVE(dx12tex::RetiredCount()==0);
        std::puts("[ok] close panel and release map tiles after GPU completes");
        tap(pad::kOpenChord);PROVE(app.Visible());
        gamepad::SetCapture(true,true);
        PauseOverlay("test pause"); PROVE(!app.Visible()&&!input::Capturing());
        XINPUT_STATE state{};PROVE(!gamepad::Hook(samplePad,0,&state)&&state.Gamepad.wButtons!=0);
        ImGui_ImplDX12_Shutdown();ImGui_ImplWin32_Shutdown();ImGui::DestroyContext();
        DestroyWindow(window);g_app=nullptr;
        std::puts("[ok] isolated DX12 render, two sizes, format change and input release");
    }
};
}
int main(){
    std::setvbuf(stdout,nullptr,_IONBF,0);
    SetLogSink([](const char* line){std::puts(line);});
    try{
        exerciseFilter();
        Rules rules;Exchange s;s.db=rules.Load(".");
        Observation o;o.role=1;o.valid=true;o.map="m60_42_36_00";o.x=-16;o.y=87;o.z=-45;
        o.flags.resize(s.db->flags.size(),0);
        auto it=std::find(s.db->flags.begin(),s.db->flags.end(),76101);PROVE(it!=s.db->flags.end());o.flags[it-s.db->flags.begin()]=1;
        s.Set(rules.Update(o));dx12::Run probe(s);probe.run();return 0;
    }catch(const std::exception& e){std::fprintf(stderr,"FAIL %s\n",e.what());return 2;}
}
