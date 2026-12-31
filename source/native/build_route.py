"""Build only the headless in-process component used by GraceAtlas.dll."""
from pathlib import Path
import os,subprocess as sp,sys
here=Path(__file__).resolve().parent
host=here.parent/'host'
qa=here.parents[1]/'work/qa-native-panel'
project=qa/'managed'
project.mkdir(exist_ok=True,parents=True)
test=sys.argv[1:]==['test']
def text(name):return (host/(name+'.cs')).read_text('utf-8-sig')
def region(s,a,b):return s[s.index(a):s.index(b,s.index(a)+len(a))]
install=text('Install')
live=text('LiveSession')
study=text('StudyRoutes')
# Share the exact data contracts and session validations with the previous host,
# keeping all game-launching and web UI code out of this library.
shared=region(live,'using System;','internal sealed class LiveSession')
shared+='internal static class LiveSession {\n'+region(live,'    public static bool ValidAttachment','    // Called only while')+'}\n'
shared+='internal static class StudyRoutes {\n'+region(study,'    internal static (string map,float[] p) Global','    internal record Ticket')+'}\n'
shared+='internal static class Install {\n'+region(install,'    public static string Probe','    static IEnumerable<string> GameFiles()')
shared+=install[install.index('    public static string[] Signals'):]
shared='using System.Security.Cryptography;\nusing System.Text.RegularExpressions;\n'+shared
assert all(w not in shared for w in ('Process.Start','WebView','StartGame','Form(','ME3=>'))
assert 'session.IsFalse("online")' in shared and 'session.IsFalse("remote")' in shared
(project/'Data.cs').write_text(shared,encoding='utf8')
(project/'NuGet.Config').write_text('<configuration><packageSources><clear /></packageSources></configuration>',encoding='utf8')
files=[project/'Data.cs',here/'Engine.cs',host/'Navigation.cs',host/'MemoryReserve.cs',host/'TrailPrompts.cs']
if test:files.append(here/'EngineTest.cs')
items=''.join(f'<Compile Include="{p}" />' for p in files)
for item in ('verified-actions.json','shared-frames.json'):
    items+=f'<EmbeddedResource Include="{host/item}" LogicalName="GraceAtlas.{item}" />'
proj=f"""<Project Sdk="Microsoft.NET.Sdk">
<PropertyGroup>
<OutputType>Library</OutputType>
<EnableDefaultItems>false</EnableDefaultItems>
<GenerateRuntimeConfigurationFiles>true</GenerateRuntimeConfigurationFiles>
<UseAppHost>false</UseAppHost>
<TargetFramework>net10.0-windows</TargetFramework>
<PlatformTarget>x64</PlatformTarget>
<AllowUnsafeBlocks>true</AllowUnsafeBlocks>
<ImplicitUsings>disable</ImplicitUsings>
<Nullable>enable</Nullable>
<Optimize>true</Optimize>
<DebugType>none</DebugType>
<NuGetAudit>false</NuGetAudit>
<DefineConstants>{'ISOLATED_TEST' if test else 'GAME_NATIVE'}</DefineConstants>
<AssemblyName>GraceAtlas.RouteCore</AssemblyName>
</PropertyGroup>
<ItemGroup>
<FrameworkReference Include="Microsoft.WindowsDesktop.App" />
{items}
</ItemGroup>
</Project>"""
(project/'Route.csproj').write_text(proj,encoding='utf8')
out=qa/('fixture/engine/WitcherGuide/app/native-bin' if test else 'native-bin')
env={**os.environ,'TMP':str(qa),'TEMP':str(qa),'TMPDIR':str(qa),'DOTNET_CLI_HOME':str(qa/'dotnet'),'DOTNET_CLI_TELEMETRY_OPTOUT':'1','DOTNET_NOLOGO':'1','DOTNET_GENERATE_ASPNET_CERTIFICATE':'false','DOTNET_CLI_WORKLOAD_UPDATE_NOTIFY_DISABLE':'1','NUGET_PACKAGES':str(qa/'nuget'),'NUGET_HTTP_CACHE_PATH':str(qa/'nugethttp')}
sp.run(['dotnet','build',str(project/'Route.csproj'),'-c','Release','-o',str(out),'--disable-build-servers',
        '-p:UseSharedCompilation=false','-m:1','--configfile',str(project/'NuGet.Config'),'--nologo','-v:minimal'],check=True,env=env,creationflags=0x4000)
