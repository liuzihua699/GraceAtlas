"""Local Windows build. Produces no launcher and never starts the game."""
from pathlib import Path
import concurrent.futures as cf, subprocess as sp, hashlib, os, sys, json, shutil, tarfile, urllib.request, io
base=Path(__file__).resolve().parent
root=base.parents[1]
stage=root/'work/qa-native-panel'
stage.mkdir(exist_ok=True,parents=True)
env=dict(os.environ,TEMP=str(stage),TMP=str(stage),TMPDIR=str(stage),PYTHONDONTWRITEBYTECODE="1")
def compiler():
    if os.environ.get('GRACE_TOOLCHAIN'):return Path(os.environ['GRACE_TOOLCHAIN'])
    candidates=sorted((Path(root.anchor)/'toolchains').glob('llvm-mingw-*-ucrt-x86_64/bin'),reverse=True)
    if candidates:return candidates[0]
    found=shutil.which('clang++.exe')
    if found:return Path(found).parent
    raise SystemExit('Set GRACE_TOOLCHAIN to an x64 LLVM-MinGW bin directory')
tc=compiler()
vendors=Path(os.environ['GRACE_THIRD_PARTY']) if 'GRACE_THIRD_PARTY' in os.environ else next(
    (d for d in (root.parent/'source').glob('*/*/*/source/third_party') if (d/'imgui/imgui.cpp').exists()),None)
if not vendors:raise SystemExit('Set GRACE_THIRD_PARTY to the local platform third_party directory')
platform=Path(os.environ.get('GRACE_PLATFORM',root/'source/src'))
if not (platform/'win/dx12_hook.cpp').exists():platform=root.parent/'GraceGuide/source/src'
if not (platform/'win/dx12_hook.cpp').exists():raise SystemExit('Missing local platform sources')
third=stage/'js-src'
qver='2026-06-04'
if not (third/'quickjs.c').exists():
    blob=urllib.request.urlopen('https://bellard.org/quickjs/quickjs-'+qver+'.tar.xz',timeout=25).read(2000000)
    if hashlib.sha256(blob).hexdigest()!='b376e839b322978313d929fd20663b11ba58b75df5a46c126dd19ea2fa70ad2a':raise SystemExit('Unexpected QuickJS archive')
    third.mkdir(exist_ok=True)
    with tarfile.open(fileobj=io.BytesIO(blob),mode='r:xz') as t:
        for f in t.getmembers():
            p=Path(f.name)
            if f.isfile() and len(p.parts)==2 and (p.suffix in ('.c','.h') or p.name in ('LICENSE','VERSION')):
                (third/p.name).write_bytes(t.extractfile(f).read())
assert (third/'VERSION').read_text().strip()==qver
def write(p,b):
    if isinstance(b,str):b=b.encode('utf8')
    if p.exists() and p.read_bytes()==b:return
    p.parent.mkdir(exist_ok=True,parents=True)
    p.write_bytes(b)
gen=stage/'src'
# Use only the resident DX12 platform, game input abstraction and font loader.
# Originals can be hard links to the other guide. Do not edit them.
for sub in ['core','win','app']:
    for f in (platform/sub).glob('*'):
        if f.suffix not in ('.cpp','.h') or f.name in ('dllmain.cpp','app.h'):continue
        if sub=='app' and f.name not in ('font.cpp','gamepad.h','host.h','brush.h'):continue
        txt=f.read_text('utf8')
        if f.name=='brush.h':
            txt=txt.replace('if(dx+adv>w&&i>start){','if(dx+adv>w&&i>start&&std::string("。，、！？」）…").find(t.substr(i,n))==std::string::npos){')
        if f.name=='dx12_hook.cpp':
            txt=txt.replace('constexpr UINT kSrvSlots = 16;', 'constexpr UINT kSrvSlots = 38;')
            txt=txt.replace('GraceGuide.ini','GraceAtlas.ini').replace('QuestTrackerProbeWindow','GraceAtlasDX12Probe')
            # ReleaseFontInputs also frees ImGui's software cursor rectangles.
            # Keep the low memory footprint and draw a small native cursor ourselves.
            txt=txt.replace('io.MouseDrawCursor = visible && !(g_app && g_app->UsingPad());','io.MouseDrawCursor = false;')
            txt=txt.replace('    dx12tex::Init(g_device,','    dx12tex::SetFenceSnapshot([](dx12tex::FenceVisit visit){for(auto& slot:g_slots)visit(slot.fence,slot.value);});\n    dx12tex::Init(g_device,')
            assert 'dx12tex::SetFenceSnapshot(' in txt
        if f.name=='textures_dx12.h':
            txt=txt.replace('using WaitIdleFn',"""using FenceVisit=void(*)(ID3D12Fence*,UINT64);
using FenceSnapshot=void(*)(FenceVisit);
void SetFenceSnapshot(FenceSnapshot read);
bool TryRelease(const std::string& path);
unsigned RetiredCount();
using WaitIdleFn""")
        if f.name=='textures_dx12.cpp' and (base/'webp.inc').exists():
            txt=txt.replace('void Update() {',(base/'retire.inc').read_text('utf8')+'\nvoid Update() {\n    CollectRetired();')
            assert 'CollectRetired();' in txt
            txt=txt.replace('#include "textures_dx12.h"','#include "textures_dx12.h"\n#include <wincodec.h>')
            txt=txt.replace('bool DecodeStb(', (base/'webp.inc').read_text('utf8')+'\nbool DecodeStb(')
            txt=txt.replace('!DecodeStb(data, img, err)', '!(IsWebp(data)?DecodeWebp(data,img,err):DecodeStb(data,img,err))')
            assert 'DecodeWebp(data,img,err)' in txt
        write(gen/sub/f.name,txt)
for f in base.glob('*.h'):write(gen/'app'/f.name,f.read_bytes())
for f in base.glob('*.cpp'):write(gen/'app'/f.name,f.read_bytes())
def digest(b):return hashlib.sha256(b).hexdigest()
def sha(p):return digest(p.read_bytes())
obj=stage/'obj';obj.mkdir(exist_ok=True)
defs=['IMGUI_IMPL_WIN32_DISABLE_GAMEPAD','NDEBUG','WIN32_LEAN_AND_MEAN','NOMINMAX','UNICODE','_UNICODE','_WIN32_WINNT=0x0A00']
inc=[gen,gen/'app',vendors/'imgui',vendors/'imgui/backends',vendors/'minhook/include',vendors/'json/single_include',vendors/'stb',third]
args=['-O2','-Wall','-Wextra','-Wno-nontrivial-memcall','-Wno-unused-parameter','-Wno-missing-field-initializers','-ffunction-sections','-fdata-sections','-fno-ident']+['-D'+x for x in defs]+[('-iquote' if p==third else '-isystem' if vendors in p.parents else '-I')+str(p) for p in inc]
support=[vendors/'imgui'/(s+'.cpp') for s in ['imgui','imgui_draw','imgui_tables','imgui_widgets','backends/imgui_impl_dx12','backends/imgui_impl_win32']]
support +=[vendors/'minhook/src'/(s+'.c') for s in ['buffer','hook','trampoline','hde/hde64']]
support +=[third/(s+'.c') for s in ['quickjs','dtoa','libregexp','libunicode','cutils']]
support +=[gen/(s+'.cpp') for s in ['core/log','core/dds','core/world_map','win/fileio_win','win/input_hooks']]
what=sys.argv[1] if len(sys.argv)>1 else 'dll'
if what not in ('base','dll','check','render','bridge'):raise SystemExit('Use base, dll, check, render or bridge')
if what in ('check','bridge'): support.remove(gen/'win/input_hooks.cpp')
if what!='base':
    js=';\n'.join((root/'source/web'/name).read_text(encoding='utf-8-sig') for name in ['progress.js','catalogue.js','journey.js','access.js'])+';\n'+(base/'model.js').read_text('utf8')
    # No eval of files from the game installation. The JS logic is compiled
    # into the DLL and has no JS filesystem, process or network module.
    def literal(s):
        return '\n'.join('R"atlasjs('+s[i:i+7400]+')atlasjs"' for i in range(0,len(s),7400))
    write(gen/'app/rules.inc',literal(js))
    chars={c for p in [*base.glob('*.cpp'),*base.glob('*.h'),*base.glob('*.js'),root/'data/book.json',root/'data/collection.json',root/'data/entrances.json',root/'source/web/journey.js'] for c in p.read_text('utf8') if 127<ord(c)<=65535}
    write(gen/'app/glyphs.inc',literal(''.join(sorted(chars))))
    support +=[gen/'app'/p.name for p in sorted(base.glob('*.cpp')) if p.name not in ('module.cpp','tests.cpp','render.cpp','bridge_test.cpp')]
    support +=[gen/'app/font.cpp',gen/'win/textures_dx12.cpp']
    if what=='dll':support +=[gen/'win'/(s+'.cpp') for s in ['gamepad_win','dx12_hook','game_memory']]+[gen/'app/module.cpp']
    elif what=='render':
        probe=(root/'source/tests/probe12.cpp').read_text('utf8')
        front=probe[:probe.index('struct FakeGame')].replace('#include "fake.h"','#include "app.h"')
        body=probe[probe.index('namespace qt::dx12 {'):probe.index('    void waitImage')]
        body=body[:body.index('    FakeGame sample;')]+"""    App app;
    Exchange& wire;
    explicit Run(Exchange& data):app(data),wire(data) {}
    void start() {
        app.Frame(1);
        app.SetVisible(true);
"""+body[body.index('        g_app=&app;'):]
        body=body.replace("work/dx12-","work/qa-native-panel/dx12-").replace('GraceGuide renderer validation','GraceAtlas isolated renderer')
        body=body.replace('unsigned bright=0,painted=0;', 'unsigned bright=0,painted=0,offHud=0;')
        body=body.replace('if(p[1]>30)painted++;','if(p[1]>30){++painted;if(x<width*2/3||y>height/3)++offHud;}')
        body=body.replace('PROVE(bright>230&&painted>2000);',
            'if(std::string(label)=="hud"){PROVE(bright>140&&painted>300&&painted<12000&&offHud==0);}else PROVE(bright>230&&painted>2000);')
        write(gen/'app/render.cpp',front+body+(base/'render.inc').read_text('utf8'))
        support+=[gen/'app/render.cpp']
    elif what=='bridge': support+=[gen/'app/bridge_test.cpp']
    else:support+=[gen/'app/tests.cpp']
def fingerprint(paths):
    h=hashlib.sha256()
    for p in paths:h.update(p.read_bytes())
    return h.digest()
basic=fingerprint([vendors/'imgui/imgui.h',vendors/'imgui/imconfig.h'])
headers=fingerprint(sorted(gen.rglob('*.h')))
jshead=fingerprint(sorted(third.glob('*.h')))
def compile(f):
    unit=gen in f.parents
    c=f.suffix=='.c'
    command=[str(tc/('clang.exe' if c else 'clang++.exe'))]+([] if c else ['-std=c++20'])+args+([] if unit else ['-w'])+['-c',str(f)]
    if f.name=='route.cpp':
        packs=Path(os.environ['ProgramFiles'])/'dotnet/packs/Microsoft.NETCore.App.Host.win-x64'
        framework=max((p for p in packs.glob('10.*') if p.is_dir()),key=lambda p:tuple(map(int,p.name.split('.'))))
        command.append('-isystem'+str(framework/'runtimes/win-x64/native'))
    if f.parent==third:command.extend(['-D_GNU_SOURCE','-DCONFIG_VERSION="'+qver+'"','-fwrapv'])
    h=hashlib.sha256(basic+str(command).encode()+f.read_bytes())
    if f.parent==third:h.update(jshead)
    if unit and f not in (gen/'win/input_hooks.cpp',gen/'win/fileio_win.cpp') and 'core' not in f.parts:h.update(headers)
    if f.name in ('rules.cpp','render.cpp','panel.cpp','model.cpp','module.cpp','tests.cpp'):
        h.update(fingerprint([gen/'app/rules.inc',gen/'app/glyphs.inc']))
    if f.name=='render.cpp':h.update(fingerprint([gen/'win/dx12_hook.cpp',gen/'win/gamepad_win.cpp']))
    dest=obj/(f.stem+'-'+h.hexdigest()[:16]+'.o')
    if dest.exists():return dest
    tmp=dest.with_suffix('.new')
    r=sp.run(command+['-o',str(tmp)],stdout=sp.PIPE,stderr=sp.STDOUT,env=env,creationflags=0x4000)
    if r.stdout:print(r.stdout.decode('utf8','replace')[:2100],flush=True)
    if r.returncode:raise RuntimeError(f.name)
    tmp.replace(dest)
    for old in obj.glob(f.stem+'-*.o'):
        if old!=dest and old.parent==obj and not old.is_symlink():old.unlink()
    return dest
with cf.ThreadPoolExecutor(max_workers=2) as pool:
    objects=list(pool.map(compile,support))
if what=='base':print('Dependencies ready',len(objects));sys.exit(0)
dest=stage/('GraceAtlas.dll' if what=='dll' else what+'.exe')
flags=['-static','-s','-Wl,--gc-sections','-Wl,--no-insert-timestamp']
if what!='dll':flags.remove('-s')
if what=='dll':flags+=['-shared','-Wl,--exclude-all-symbols']
libraries=['d3dcompiler','dwmapi','imm32','user32','gdi32','kernel32','ole32','windowscodecs','shell32','uuid','version','winpthread']
if what=='render':libraries+=['d3d12','dxgi']
sp.run([str(tc/'clang++.exe'),*flags,'-o',str(dest),*[str(p) for p in objects],*['-l'+s for s in libraries]],env=env,check=True)
print(dest.name,dest.stat().st_size,sha(dest))
