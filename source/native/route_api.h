#pragma once
#include "app.h"
namespace qt{
using ExchangeFn=int(__stdcall*)(const char*,int,char*,int);
ExchangeFn LoadRouteCore(const Text& home,const wchar_t* operation);
}
