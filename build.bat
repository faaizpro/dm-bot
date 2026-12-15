@echo off
title Build Discord DM Bot - EXE + Tray
cd /d "%~dp0"

echo ====================================
echo   Discord DM Bot - EXE Builder
echo ====================================
echo.

REM Check if node_modules exists
if not exist "node_modules" (
    echo [1/3] Installing dependencies...
    npm install
    if errorlevel 1 (
        echo ERROR: npm install failed!
        pause
        exit /b 1
    )
) else (
    echo [1/3] Dependencies already installed.
)
echo.

REM Build bot exe using pkg
echo [2/3] Building dm-bot.exe with pkg...
npx pkg . --output dm-bot.exe --targets node16-win-x64
if errorlevel 1 (
    echo ERROR: pkg build failed!
    pause
    exit /b 1
)
echo.

echo [3/3] Build complete!
echo.
echo ====================================
echo   SUCCESS: dm-bot.exe created!
echo   Run tray-launcher.exe (after converting tray.ps1)
echo   OR just run dm-bot.exe directly.
echo ====================================
echo.
pause
