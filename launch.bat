@echo off
setlocal EnableDelayedExpansion

REM ======================================================================
REM  The Archivist — Launcher
REM
REM  Double-click to open the Citadel. Starts:
REM    - the production preview server (port 4173)
REM    - the local helper service (port 4174) — powers "Populate the
REM      Archive" and other local actions
REM  Then opens your default browser.
REM
REM  When you close the window, both services stop.
REM ======================================================================

title The Archivist
cd /d "%~dp0app" || (
  echo ERROR: Could not find the app\ folder next to this script.
  pause
  exit /b 1
)

REM ---- Sanity checks ------------------------------------------------
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo Node.js is not installed or not on your PATH.
  echo Install the LTS version from https://nodejs.org/ and try again.
  echo.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Installing dependencies for the first time...
  call npm install
  if errorlevel 1 (
    echo ERROR: npm install failed.
    pause
    exit /b 1
  )
)

REM ---- Build the production bundle once, if missing ----------------
if not exist "dist\index.html" (
  echo Building the app for the first time...
  call npm run build
  if errorlevel 1 (
    echo ERROR: build failed.
    pause
    exit /b 1
  )
)

REM ---- Start helper service in a new window -----------------------
start "Archivist Helper" /min cmd /c "npm run helper"

REM ---- Start preview server in a new window -----------------------
start "Archivist Preview" /min cmd /c "npm run preview"

REM ---- Give them a moment to bind ports, then launch the browser ---
timeout /t 3 /nobreak >nul
start "" "http://localhost:4173"

echo.
echo ======================================================================
echo   The Citadel is open at http://localhost:4173
echo ======================================================================
echo.
echo   Two helper windows are running in the background:
echo     - Archivist Preview  (the app)
echo     - Archivist Helper   (powers Populate the Archive)
echo.
echo   Close this window and both will stop.
echo.
pause

REM ---- Cleanup on close --------------------------------------------
echo Shutting down the Citadel...
taskkill /FI "WINDOWTITLE eq Archivist Preview*" /F >nul 2>nul
taskkill /FI "WINDOWTITLE eq Archivist Helper*"  /F >nul 2>nul
endlocal
