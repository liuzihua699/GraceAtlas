@echo off
setlocal EnableExtensions DisableDelayedExpansion
set "profile=%~dp0GraceAtlas.me3"
if not "%~2"=="" exit /b 2
if not "%~1"=="" if /i not "%~1"=="--check" exit /b 2
if not exist "%profile%" goto :missing
if not exist "%~dp0me3\bin\me3.exe" goto :missing
if not exist "%~dp0GraceAtlas\GraceAtlas.dll" goto :missing
if not exist "%~dp0GraceAtlas\engine\WitcherGuide\app\native-bin\GraceAtlas.RouteCore.dll" goto :missing
cd /d "%~dp0me3\bin" || exit /b 1
if /i "%~1"=="--check" goto :check
me3.exe launch -g eldenring -p "%profile%"
set "result=%errorlevel%"
if not "%result%"=="0" pause
exit /b %result%

:check
me3.exe profile show --file "%profile%"
exit /b %errorlevel%

:missing
echo Missing ME3 profile or required mod files. Check the plugin folder.
if /i not "%~1"=="--check" pause
exit /b 1
