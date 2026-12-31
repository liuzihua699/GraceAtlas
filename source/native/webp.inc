bool IsWebp(const std::string& bytes){
    return bytes.size()>12&&!memcmp(bytes.data(),"RIFF",4)&&!memcmp(bytes.data()+8,"WEBP",4);
}
bool DecodeWebp(const std::string& data,dds::Image& out,std::string& err){
    if(data.size()>16000000){err="invalid tile";return false;}
    HRESULT init=CoInitializeEx(nullptr,COINIT_MULTITHREADED);
    IWICImagingFactory* factory=nullptr;
    IWICStream* stream=nullptr;
    IWICBitmapDecoder* decoder=nullptr;
    IWICBitmapFrameDecode* frame=nullptr;
    IWICFormatConverter* decode=nullptr;
    UINT w=0,h=0;
    bool ok=SUCCEEDED(CoCreateInstance(CLSID_WICImagingFactory,nullptr,CLSCTX_INPROC_SERVER,IID_PPV_ARGS(&factory)))&&
        SUCCEEDED(factory->CreateStream(&stream))&&
        SUCCEEDED(stream->InitializeFromMemory((BYTE*)data.data(),(DWORD)data.size()))&&
        SUCCEEDED(factory->CreateDecoderFromStream(stream,nullptr,WICDecodeMetadataCacheOnDemand,&decoder))&&
        SUCCEEDED(decoder->GetFrame(0,&frame))&&SUCCEEDED(frame->GetSize(&w,&h))&&w&&h&&w<2048&&h<2048&&
        SUCCEEDED(factory->CreateFormatConverter(&decode))&&
        SUCCEEDED(decode->Initialize(frame,GUID_WICPixelFormat32bppRGBA,WICBitmapDitherTypeNone,nullptr,0,WICBitmapPaletteTypeCustom));
    if(ok){
        out={};out.width=w;out.height=h;out.format=dds::Format::RGBA8;
        out.data.resize(w*h*4);
        ok=SUCCEEDED(decode->CopyPixels(nullptr,w*4,w*h*4,out.data.data()));
        out.levels.push_back({(int)w,(int)h,0,w*4u,(int)h});
    }
    if(decode)decode->Release();
    if(frame)frame->Release();
    if(decoder)decoder->Release();
    if(stream)stream->Release();
    if(factory)factory->Release();
    if(SUCCEEDED(init))CoUninitialize();
    if(!ok)err="WIC WebP decode unavailable";
    return ok;
}
