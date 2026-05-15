@echo off
setlocal EnableDelayedExpansion

REM ======================================================================
REM  The Archivist — One-Time Installer
REM
REM  Run this once after unzipping. It:
REM    1. Verifies Node.js is installed (prompts you to install if not)
REM    2. Installs the app's dependencies
REM    3. Builds the production bundle
REM    4. Places a "The Archivist" shortcut on your Desktop
REM
REM  After this, you can just double-click the desktop shortcut. The
REM  installer never needs to run again unless you re-download.
REM ======================================================================

title Install — The Archivist

echo.
echo ======================================================================
echo   The Archivist — One-Time Installer
echo ======================================================================
echo.
echo   This will set up the Citadel on your machine and place a shortcut
echo   on your Desktop. It only needs to run once.
echo.
pause

set ROOT=%~dp0
if "%ROOT:~-1%"=="\" set ROOT=%ROOT:~0,-1%

REM ---- 1. Node.js check --------------------------------------------
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo ----------------------------------------------------------------------
  echo   Node.js is required but isn't installed.
  echo.
  echo   Please install the LTS version from:
  echo       https://nodejs.org/
  echo.
  echo   After installing, run this file again.
  echo ----------------------------------------------------------------------
  echo.
  pause
  exit /b 1
)
for /f "tokens=*" %%v in ('node -v') do set NODEVER=%%v
echo Found Node.js !NODEVER!

REM ---- 2. Dependencies ---------------------------------------------
cd /d "%ROOT%\app" || (
  echo ERROR: Could not find the app\ folder.
  pause
  exit /b 1
)
echo.
echo Installing dependencies (this may take a few minutes)...
call npm install
if errorlevel 1 (
  echo ERROR: npm install failed. See messages above.
  pause
  exit /b 1
)

REM ---- 3. Build ----------------------------------------------------
echo.
echo Building the app...
call npm run build
if errorlevel 1 (
  echo ERROR: build failed.
  pause
  exit /b 1
)

REM ---- 4. Desktop shortcut -----------------------------------------
echo.
echo Creating Desktop shortcut...
set SHORTCUT=%USERPROFILE%\Desktop\The Archivist.lnk
set TARGET=%ROOT%\launch.bat
set ICON=%ROOT%\app\public\icon.svg

REM Use PowerShell to create the .lnk — it's the only built-in way on Windows
powershell -NoProfile -Command ^
  "$ws = New-Object -ComObject WScript.Shell; $sc = $ws.CreateShortcut('%SHORTCUT%'); $sc.TargetPath = '%TARGET%'; $sc.WorkingDirectory = '%ROOT%'; $sc.WindowStyle = 1; $sc.Description = 'Open The Archivist'; $sc.Save();"

if exist "%SHORTCUT%" (
  echo.
  echo ======================================================================
  echo   Done. You'll find "The Archivist" on your Desktop.
  echo   Double-click it any time to open the Citadel.
  echo ======================================================================
) else (
  echo.
  echo The build succeeded but I couldn't write the desktop shortcut.
  echo You can still launch the app by double-clicking launch.bat in
  echo this folder: %ROOT%
)

echo.
pause
endlocal
