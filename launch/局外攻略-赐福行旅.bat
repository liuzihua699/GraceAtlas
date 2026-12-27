@echo off
setlocal EnableExtensions DisableDelayedExpansion
cd /d "%~dp0" || exit /b 1
set "atlas=%~dp0GraceAtlas\engine\WitcherGuide\app\atlas-bin\GraceAtlas.exe"
if not exist "%atlas%" goto :missing
if /i "%~1"=="--check" (
  "%atlas%" --check-guide
  exit /b
)
if not "%~1"=="" exit /b 2
start "" "%atlas%" --guide
exit /b 0
:missing
echo GraceAtlas.exe is missing. You can also open the HTML guide directly.
pause
exit /b 1
