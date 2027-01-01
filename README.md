# 赐福行旅 · GraceAtlas

《艾尔登法环》的中文离线攻略与手柄导航工具。根据角色当前的赐福、剧情、首领和物品记录，推荐接下来去哪、到了做什么、哪些支线容易错过。

- **局内版**用手柄选目标。ME3 直接加载 `GraceAtlas.dll`。中文面板、地图和行动提示在游戏内绘制，按需调用本机寻路引擎。
- **局外版**在本机浏览器查看攻略、读取 PC 存档、搜索物品和预览路线。文件只在本地解析，手动勾选保存在浏览器内。
- **进度判断**按角色和周目区分。路过某地不会自动记为拿到物品。对话等缺乏明确事件的步骤可以手动确认。

本仓库公开项目源码、原创路线笔记、启动模板和测试。克隆后可以运行源码检查。完整运行还需要本机的地图、数据包与导航组件。仓库没有打包游戏资源、玩家存档、视频、第三方运行程序或预计算寻路缓存。

## 启动器与模组管理

在 Windows 上使用[艾尔登法环启动器](source/launcher/README.md)管理 ME3 模组。首页可直接启动，模组管理支持拖入 DLL、资源目录、压缩包和已有 ME3 配置。手柄按 Y 进入管理，A 确认，B 返回。

启动器默认识别谏言联机、赐福行旅和谏言词条。启动器源码、界面素材和离线检查位于 [source/launcher](source/launcher)。编译后把 EXE 放在与 GraceAtlas、me3 同级的插件目录。ME3 和各模组需单独准备。原有的离线启动模板仍可使用。

## 局内导航

完整安装下，双击上一级目录的 `启动游戏-赐福行旅3D.bat`。批处理只负责调用 ME3。要在已有配置中加入导航，只添加下面这一项。模板中的路径以配置所在目录为基准，也可写绝对路径。

```toml
[[natives]]
path = 'GraceAtlas\GraceAtlas.dll'
initializer.delay.ms = 1000
```

不要同时加载 QuestTracker 或 GraceGuide 的交互面板。地面渲染库由插件按需调用，无需在 ME3 里再填一项。长按手柄 **View 约半秒**，松开后按 **A** 开始当前推荐。短按 View 仍可用原地图。键盘按 F6 唤出。

| 操作 | Xbox 或 Steam Input |
| --- | --- |
| 目标、支线、收集之间切换 | LB / RB |
| 详情、跳过 | 短按 X 查看，长按 X 约 0.7 秒跳过 |
| 地图 | Y 展开或收起，左摇杆移动，LT / RT 缩放，方向键选点，A 引导 |
| 搜索 | 列表按 R3，输入拼音首字母 |
| 行旅设置 | Menu 调整旅程、地面线样式、按键图标和提示，或撤回标记、停止引导 |
| 返回 | B |

面板不会暂停游戏。PlayStation 手柄通过 Steam Input 映射为 XInput，可在设置中切换按键图标。局内读取当前角色的事件进度，本次会话的手动跳过、确认和撤回不会写入存档。角色载入后，主线和支线按能确认的进度推荐下一步。

3D 地面线需要受支持的游戏版本和有效的本地角色位置。在自己的世界使用谏言模组时，联网状态不会中断引导。前往其他玩家的世界或角色读数失效时暂停，返回并读到有效位置后恢复。启用引导后，底层导航组件可能启动无界面的只读采样和寻路进程。右上角的直线距离供定位参考，实际可走的路线以有效地面标记为准。

## 局外攻略怎么用

已有完整本机安装时，打开 `艾尔登法环·赐福行旅.html`。首页只显示一个目标和它在地图上的位置。

1. 把 `ER0000.sl2` 拖进页面，或点右上角「读取存档」。多角色时选要玩的角色。也可以不读档，直接手动记录。
2. 在「目标」看下一站，点「开始引导」。完成或跳过后继续下一步。点目标上方的路线名可切换本体主线、萌新开荒、区域顺序或幽影之地。
3. 「支线」看顺路的人物，「收集」找身边的物品，「地图」展开全部区域。「更多」里有进度、视频和设置。

交界地、地下世界和幽影之地从全景到近景都使用同一张地图。滚轮围绕指针缩放，「＋」「－」围绕可见目标缩放。放到最大时「＋」变灰，点击重叠的标记就能选具体物品。需要看高低差时，打开「三维预览」。圆桌厅堂使用独立室内图。

手柄用肩键切页。在目标页按 X / □ 看详情，长按约 0.7 秒可跳过当前步骤。按 Y / △ 进入地图，再按一次返回。按 R3 搜索，按 Menu / Options 打开快捷菜单。

浏览器读取的是选中那一刻的存档。要自动跟随标准存档，使用完整安装的 `局外攻略-赐福行旅.bat`，它不会启动游戏。页面中的参考线和三维预览只用于查看路线。

## 先检查源码

使用 Python 3.11 以上版本及 Node.js 20 以上版本。在仓库根目录运行以下命令。检查不会启动游戏、查找存档或访问网络。

```sh
python -B -X utf8 source/tests/source_check.py
```

## 构建局内 DLL

在已有地图、攻略数据和本地平台源码的 Windows x64 安装中构建。需要 Python 3.11 以上、LLVM-MinGW x64、.NET 10 SDK 和桌面运行时。首次构建会下载并校验 [QuickJS](https://bellard.org/quickjs/) 源码，见[许可](credits/QuickJS-LICENSE.txt)。

- `GRACE_TOOLCHAIN` 指向 LLVM-MinGW 的 `bin`。
- `GRACE_PLATFORM` 指向本地 DX12 平台源码目录，包含 `app`、`core`、`win` 和配套的 `game_memory`、`gamepad_win`、`dx12_hook` 实现。默认查找 `source/src` 和相邻的 GraceGuide 平台。该本地依赖未随仓库分发。
- `GRACE_THIRD_PARTY` 指向对应的 `third_party`，包含 ImGui、MinHook、stb 和 nlohmann/json。测试渲染另需配套的 `source/tests/probe12.cpp`。

```powershell
python -B -X utf8 source/native/build.py dll
python -B -X utf8 source/native/build_route.py
python -B -X utf8 source/native/build.py check
& .\work\qa-native-panel\check.exe
```

从 `work/qa-native-panel` 将 `GraceAtlas.dll` 放入攻略根目录，将 `native-bin` 放入 `engine/WitcherGuide/app`。测试程序只用于离线验证。单独克隆本仓库无法得到完整可运行的游戏插件。

## 构建局外桌面版

使用 Windows x64、.NET 10 SDK 和 WebView2。自动跟随存档的桌面版使用 `atlas-bin` 下的宿主。以下命令只编译到工作目录。

```powershell
dotnet restore source/host/GraceAtlas.csproj -r win-x64 --locked-mode
dotnet publish source/host/GraceAtlas.csproj -r win-x64 -c Release --no-restore --self-contained false -o work/publish
```

[启动模板](launch)部署到本目录的上一级，和 `GraceAtlas`、`me3`、`QuestTracker` 并排放置。局外桌面版只用于本地攻略。

## 重建局外页面和历史预览

在已有同版本完整本机安装的环境下，将源码放在 `GraceAtlas` 目录。构建前保留本机的 `data`、`tiles`、`engine` 及上层地图目录。生成器读取 `data` 中的书目、坐标、采集点、路线、地形索引等配套 JSON。直接运行下列命令会更新本机相应页面和校验清单。

```sh
python -B -X utf8 source/build_web.py
python -B -X utf8 source/build_web.py --panel
```

前一条生成上级目录里的 `艾尔登法环·赐福行旅.html`，后一条只生成历史预览 `data/game-panel.html`，局内 DLL 不加载此页面。纯 HTML 可单次选择或拖入 `ER0000.sl2`。需要自动跟随标准存档时，使用完整本机安装中的局外启动器。游戏运行时不要用局内启动器重复启动。

### 局外地图切片

已有完整切片时，重建局外 HTML 就能继续使用。浏览器从同目录的 `GraceAtlas/tiles` 读取当前视野内的文件，无需联网。只有旧安装资源时，页面会按可用底图的清晰度限制缩放。

如需自行构建六级切片，可以使用 [mramm28 分享的 v1.14 地图](https://www.reddit.com/r/fromsoftware/comments/1fvihbr/elden_ring_all_item_images_icons_and_maps_v114/) 中 `Maps_merged_cropped` 下的三张 `(Discovered).png`。地图美术归原权利人所有。仓库只提供构建代码，图片和切片留在本机。

| 地图 | 原图尺寸 | 最细切片拼接尺寸 |
| --- | --- | --- |
| 交界地 | 9389 × 9119 | 37556 × 36476 |
| 地下世界 | 9389 × 9119 | 37556 × 36476 |
| 幽影之地 | 4879 × 5940 | 19516 × 23760 |

原图之上两级由边缘感知插值生成。它们保留原有笔画，无法补出地图未画的房间和道路。最高倍率按屏幕像素密度和当前可用的切片计算。遇到缺图时自动降级。

在能加载 `sharp` 的 Node.js 环境中运行构建。脚本按内容校验图源，只处理指定目录的三张图。切片写入独立目录，全部完成后才更新 `data/guide-tiles.json`。下列命令只更新局外攻略。

```sh
node source/content/guide_tiles.cjs "Maps_merged_cropped"
python -B -X utf8 source/build_web.py
node source/tests/guide-art.cjs --decode
```

已配置 Playwright 和 Edge 时，可用 `node source/tests/guide-resolution.cjs` 在无窗口浏览器中检查礼拜堂近景、标记位置和缺图降级。

## 代码导览

| 目录 | 内容 |
| --- | --- |
| [source/content](source/content) | 原创中文支线、风险提醒、分区笔记、视频时间索引和本机数据生成脚本 |
| [source/web](source/web) | 存档解析、推荐逻辑、地图和三维路线预览 |
| [source/guide](source/guide) | 局外攻略的目标页、进度跟随、地图与手柄交互 |
| [source/native](source/native) | ME3 局内 DLL、手柄、DX12 地图、推荐与寻路接口 |
| [source/game](source/game) | 早期网页面板和离线回放 |
| [source/host](source/host) | 局外桌面版和两端共用的寻路、会话校验与动作提示 |
| [source/navigation](source/navigation) | 本机导航数据的分块处理、路径计算适配与验证 |
| [source/tests](source/tests) | 源码检查、进度模拟、手柄交互和隔离回放。依赖完整安装的检查需额外准备数据 |

## 验证范围

源码检查与带数据的离线模拟是两类检查。后者覆盖主线推进、支线冲突、临时收集、地图缩放和模拟手柄。地面标记在实际游戏中的位置、手柄驱动配置及特殊关卡可达性还需实机验证。提示不会代替角色移动，面板也不会暂停游戏。

## 来源与声明

导航组件对接 [WitcherGuide v0.2.34-alpha](https://github.com/jnnpsubm/WitcherGuide-EldenRing-Dev/releases/tag/v0.2.34-alpha)，见[上游声明](credits/WitcherGuide-LICENSE.txt)。地图和图鉴数据在本机由已有的 QuestTracker 等资源生成。存档事件表参考 [ER Save Manager 历史版本](https://github.com/Hapfel1/er-save-manager/tree/a2d1bf41ff429daa6b74380228f7005b47fcc981)，附[对应 MIT 声明](credits/SaveFlags-MIT.txt)。校验依赖 [SparkMD5](credits/SparkMD5-LICENSE.txt)。

攻略参考[萌新开荒](https://b23.tv/iQzQWU1)、[全剧情白金](https://b23.tv/FwlIzxK)、[区域顺序](https://www.bilibili.com/opus/933022013786685463)、[箱庭分区合集](https://b23.tv/uckBy7C)及[城堡](https://b23.tv/ttKLk7Q)和[大世界](https://b23.tv/BA7SlEY)导航演示。时间索引来自抽样画面和人工编排，可能存在偏差。

非官方玩家工具。游戏和第三方项目相关权利归各自权利人。第三方声明仅适用于对应部分。
