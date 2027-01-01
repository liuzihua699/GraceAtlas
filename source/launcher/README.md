# 艾尔登法环启动器

双击桌面上的 **艾尔登法环启动器**。首页按「启动游戏」，需要调整插件时再进「模组管理」。开关会立即保存，下次启动游戏时生效。请把 EXE 留在与 `me3`、`GraceAtlas` 同级的目录。

![启动器首页](Art/Home.png)

## 管理模组

- 从任意页面拖入文件或文件夹，或点「模组管理 → 导入模组」。确认页可以取消勾选依赖库，也可以先取消「导入后立即启用」。请只启用来源可信的 DLL。
- 原生插件支持 64 位 DLL。直接导入的 DLL 和目录沿用原路径，请保留源文件和配套资源。选择资源包时，请选包含 `parts`、`msg`、`regulation.bin` 等内容的上一级模组目录。
- ZIP、7Z、RAR 和单独的 `regulation.bin` 会在 `Launcher\Mods` 里建立副本。取消时清理本次解压目录。加密、分卷或需要专用安装器的包，请按作者说明准备可供 ME3 加载的文件。
- 导入 `.me3` 时读取本地 DLL、资源包和加载延迟，跳过已在列表中的项目。原配置的联机、存档等全局参数不会随模组导入。
- 点模组名或「…」可以打开文件夹、调整同类加载顺序，新增模组还可重命名、设定 DLL 延迟或移除。移除时可选择清理解压副本，原压缩包和直接引用的文件都保留。
- 「恢复默认」会启用谏言联机、赐福行旅、谏言词条，并停用其余模组。切换任务面板、同名 DLL、多个 `regulation.bin` 时会提示冲突。启动器不会合并参数表，其他资源覆盖和运行兼容性仍需依照作者说明。

![模组管理](Art/Mods.png)

## 操作

| 操作 | XInput 手柄 | 键盘 |
| --- | --- | --- |
| 移动 | 方向键或左摇杆 | 方向键、Tab |
| 确认或切换 | A | 回车、空格 |
| 返回 | B | Esc |
| 打开管理 / 选择导入 | Y | Ctrl+O 选文件，Ctrl+Shift+O 选文件夹 |
| 当前模组详情 | X | 选中「…」后回车 |

手柄功能只在启动器前台生效。系统文件选择器可用键鼠操作。进入游戏后，长按 View 约半秒或按 F6 打开赐福行旅。

## 运行与配置

使用本机 ME3 和 .NET 10 桌面运行时 x64。默认直接调用 `me3\bin\me3.exe` 和 `Messages-Atlas.me3`。默认配置中赐福行旅仍为游戏内 DLL，加载延迟 1000 毫秒。开启原有谏言联机时沿用它的启动参数，停用后使用离线参数。检测到游戏进程后启动器自动退出。

更改清单时保存在 `Launcher\State\Mods.json`，保留上一版 `.bak`。自定义组合启动时生成 `Launcher\State\Active.me3`。独立 EXE 不需要批处理，不改动旧 ME3、游戏目录或存档。将 EXE 移到其他机器时仍需配套的插件与 ME3 文件。

## 源码与自检

在此目录内使用 .NET 10 SDK。默认构建生成框架依赖的单文件 EXE。以下 PowerShell 命令只编译和检查，不启动游戏。

```powershell
$env:TEMP = (New-Item -ItemType Directory -Force -Path .work\temp).FullName
$env:TMP = $env:TEMP
dotnet restore Launcher.csproj --locked-mode
dotnet build Launcher.csproj -c Release --no-restore -p:QualityCheck=true -o .work\checks
dotnet .work\checks\Limgrave.OfflineChecks.dll
dotnet publish Launcher.csproj -c Release --no-restore -o .work\release
```

发布后将 .work\release 里的 EXE 放到与 GraceAtlas、me3 同级的插件目录。完整测试依赖原安装的默认清单、插件和 ME3。默认在仓库上一级查找安装，也能用环境变量 GRACE_INSTALL_ROOT 指定插件目录。检查版排除了启动游戏的代码，界面截图在内存离屏渲染。已安装的 EXE 传入 `--check` 可无窗口检查当前清单、界面资源和 ME3 配置，返回 0 表示通过。

[第三方许可](ThirdPartyNotices.txt) · [内置 imagegen 生成的原创背景](Art/Horizon.png) · [完整提示词](Art/Background.txt)
