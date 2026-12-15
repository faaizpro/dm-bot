@echo off
title Discord DM Bot - Tray Launcher
cd /d "%~dp0"

:: Check if Node.js is installed
where node >nul 2>&1
if errorlevel 1 (
    echo Node.js not found! Opening Node.js website...
    start "" "https://nodejs.org/"
    echo Please install Node.js and run this again.
    pause
    exit /b 1
)

:: Check if bot exe exists
if not exist "dm-bot.exe" (
    echo ERROR: dm-bot.exe not found!
    echo Please run build.bat first to create dm-bot.exe
    pause
    exit /b 1
)

:: Check if .env exists
if not exist ".env" (
    echo ERROR: .env file not found!
    echo Please create .env file with DISCORD_TOKEN
    pause
    exit /b 1
)

:: Check if token is set (not placeholder)
findstr /C:"DISCORD_TOKEN=YOUR_BOT_TOKEN_HERE" .env >nul 2>&1
if errorlevel 0 (
    echo Token not configured! Showing notification...
    powershell -Command "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.MessageBox]::Show('Discord Bot Token not found! Please set DISCORD_TOKEN in .env file.', 'Discord DM Bot', 0, [System.Windows.Forms.MessageBoxIcon]::Warning)"
    exit /b 1
)

:: Run tray.ps1 via PowerShell (hidden window)
powershell -ExecutionPolicy Bypass -WindowStyle Hidden -File "tray.ps1"

