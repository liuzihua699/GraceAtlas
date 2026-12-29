# 赐福行旅 · GraceAtlas

《艾尔登法环》的中文离线攻略与手柄导航工具。根据角色当前的赐福、剧情、首领和物品记录，推荐接下来去哪、到了做什么、哪些支线容易错过。

- **局内版**用手柄选目标。单独的 Windows 宿主显示中文面板，ME3 加载地面标记，导航引擎计算路线。
- **局外版**在本机浏览器查看攻略、读取 PC 存档、搜索物品和预览路线。文件只在本地解析，手动勾选保存在浏览器内。
- **进度判断**按角色和周目区分。路过某地不会自动记为拿到物品。对话等缺乏明确事件的步骤可以手动确认。

本仓库公开项目源码、原创路线笔记、启动模板和测试。克隆后可以单独构建 Windows 宿主和运行源码检查。完整运行还需要本机的地图、数据包与导航组件。仓库没有打包游戏资源、玩家存档、视频、第三方运行程序或预计算寻路缓存。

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

## 构建 Windows 宿主

使用 Windows x64、.NET 10 SDK 和 WebView2。默认配置分别查找 `atlas-bin` 与 `game-bin` 下的宿主，两者由同一份源码生成。以下命令只编译到工作目录。

```powershell
dotnet restore source/host/GraceAtlas.csproj -r win-x64 --locked-mode
dotnet publish source/host/GraceAtlas.csproj -r win-x64 -c Release --no-restore --self-contained false -o work/publish
```

宿主对接的是单人离线配置。三个[启动模板](launch)部署到本目录的上一级，和 `GraceAtlas`、`me3`、`QuestTracker` 并排放置。单独加载地面标记 DLL 无法启动推荐和寻路。请保留其他模组的配置。

## 重建两个页面

在已有同版本完整本机安装的环境下，将源码放在 `GraceAtlas` 目录。构建前保留本机的 `data`、`tiles`、`engine` 及上层地图目录。生成器读取 `data` 中的书目、坐标、采集点、路线、地形索引等配套 JSON。直接运行下列命令会更新本机相应页面和校验清单。

```sh
python -B -X utf8 source/build_web.py
python -B -X utf8 source/build_web.py --panel
```

前一条生成上级目录里的 `艾尔登法环·赐福行旅.html`，后一条生成 `data/game-panel.html`。纯 HTML 可单次选择或拖入 `ER0000.sl2`。需要自动跟随标准存档时，使用完整本机安装中的局外启动器。游戏运行时不要用局内启动器重复启动。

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
| [source/game](source/game) | 手柄优先的局内面板与地图 |
| [source/host](source/host) | WebView2、输入、提示、离线连接和启动前检查 |
| [source/navigation](source/navigation) | 本机导航数据的分块处理、路径计算适配与验证 |
| [source/tests](source/tests) | 源码检查、进度模拟、手柄交互和隔离回放。依赖完整安装的检查需额外准备数据 |

## 验证范围

源码检查与带数据的离线模拟是两类检查。后者覆盖主线推进、支线冲突、临时收集、地图缩放和模拟手柄。地面标记在实际游戏中的位置、手柄驱动配置及特殊关卡可达性还需实机验证。提示不会代替角色移动，面板也不会暂停游戏。

## 来源与声明

导航组件对接 [WitcherGuide v0.2.34-alpha](https://github.com/jnnpsubm/WitcherGuide-EldenRing-Dev/releases/tag/v0.2.34-alpha)，见[上游声明](credits/WitcherGuide-LICENSE.txt)。地图和图鉴数据在本机由已有的 QuestTracker 等资源生成。存档事件表参考 [ER Save Manager 历史版本](https://github.com/Hapfel1/er-save-manager/tree/a2d1bf41ff429daa6b74380228f7005b47fcc981)，附[对应 MIT 声明](credits/SaveFlags-MIT.txt)。校验依赖 [SparkMD5](credits/SparkMD5-LICENSE.txt)。

攻略参考[萌新开荒](https://b23.tv/iQzQWU1)、[全剧情白金](https://b23.tv/FwlIzxK)、[区域顺序](https://www.bilibili.com/opus/933022013786685463)、[箱庭分区合集](https://b23.tv/uckBy7C)及[城堡](https://b23.tv/ttKLk7Q)和[大世界](https://b23.tv/BA7SlEY)导航演示。时间索引来自抽样画面和人工编排，可能存在偏差。

非官方玩家工具。游戏和第三方项目相关权利归各自权利人。第三方声明仅适用于对应部分。
