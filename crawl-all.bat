@echo off
setlocal EnableDelayedExpansion

REM ======================================================================
REM  Sacred Texts — Full Archive Crawl
REM
REM  Double-click this file to mirror all of sacred-texts.com to your PC.
REM  It will take hours (overnight is normal). You can Ctrl-C any time
REM  and re-run later — it picks up where it left off.
REM
REM  Tweak these two values if you want a smaller or larger crawl:
REM ======================================================================
set MAX_PAGES=5000
set MAX_DEPTH=5
set CONCURRENCY=3

echo.
echo ======================================================================
echo   Sacred Texts Offline Archive — Full Crawl
echo ======================================================================
echo.

REM --- Find the app directory regardless of where this is launched from ---
set SCRIPT_DIR=%~dp0
cd /d "%SCRIPT_DIR%app" || (
  echo ERROR: Could not find the app\ directory next to this batch file.
  pause
  exit /b 1
)

REM --- Verify node is installed ---
where node >nul 2>nul
if errorlevel 1 (
  echo ERROR: Node.js is not installed or not on your PATH.
  echo.
  echo Install it from https://nodejs.org/ (LTS version is fine).
  echo Then double-click this file again.
  pause
  exit /b 1
)

REM --- Verify curl is installed (Windows 10+ ships it) ---
where curl >nul 2>nul
if errorlevel 1 (
  echo ERROR: curl is not on your PATH.
  echo.
  echo curl ships with Windows 10 and 11. If you're on an older Windows,
  echo install it from https://curl.se/windows/ first.
  pause
  exit /b 1
)

REM --- Verify dependencies are installed ---
if not exist "node_modules" (
  echo Installing dependencies for the first time...
  echo.
  call npm install
  if errorlevel 1 (
    echo ERROR: npm install failed. See the messages above.
    pause
    exit /b 1
  )
  echo.
)

echo About to mirror all ~40 sacred-texts.com categories.
echo   Max pages per category: %MAX_PAGES%
echo   Max depth per category: %MAX_DEPTH%
echo   Parallel crawlers:      %CONCURRENCY%
echo.
echo Estimated time: 6-16 hours wall-clock. Safe to Ctrl-C and resume.
echo.
pause

node scripts\crawl-all.mjs --max-pages %MAX_PAGES% --max-depth %MAX_DEPTH% --concurrency %CONCURRENCY%

echo.
echo Done. Press any key to close this window.
pause >nul
