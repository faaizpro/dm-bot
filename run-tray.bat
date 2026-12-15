@echo off
title Discord DM Bot - Tray Launcher
cd /d "%~dp0"

:: Check if bot exe exists
if not exist "dm-bot.exe" (
    echo ERROR: dm-bot.exe not found!
    echo Please run build.bat first to create dm-bot.exe
    pause
    exit /b 1
)

:: Run tray.ps1 via PowerShell (hidden window)
powershell -ExecutionPolicy Bypass -WindowStyle Hidden -File "tray.ps1"
