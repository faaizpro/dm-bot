#requires -Version 5.0
Add-Type -AssemblyName System.Windows.Forms, System.Drawing

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Definition
$autoUpdater = Join-Path $scriptDir "auto-update.ps1"
$botExe = Join-Path $scriptDir "dm-bot.exe"
$envFile = Join-Path $scriptDir ".env"
$botProcess = $null

# ---------- CHECK NODE.JS ----------
try {
    $nodeCheck = & node -v 2>$null
    if (-not $nodeCheck) {
        [System.Windows.Forms.MessageBox]::Show("Node.js is not installed! Opening Node.js website...", "Discord DM Bot", 0, [System.Windows.Forms.MessageBoxIcon]::Warning)
        Start-Process "https://nodejs.org/"
        exit
    }
} catch {
    [System.Windows.Forms.MessageBox]::Show("Node.js check failed! Opening Node.js website...", "Discord DM Bot", 0, [System.Windows.Forms.MessageBoxIcon]::Warning)
    Start-Process "https://nodejs.org/"
    exit
}

# ---------- CHECK .env FILE ----------
if (-not (Test-Path $envFile)) {
    [System.Windows.Forms.MessageBox]::Show(".env file not found! Please create .env file with DISCORD_TOKEN.", "Discord DM Bot", 0, [System.Windows.Forms.MessageBoxIcon]::Error)
    exit
}

# ---------- CHECK TOKEN ----------
$envContent = Get-Content $envFile -Raw
if ($envContent -match "DISCORD_TOKEN=YOUR_BOT_TOKEN_HERE" -or $envContent -notmatch "DISCORD_TOKEN=") {
    [System.Windows.Forms.MessageBox]::Show("Discord Bot Token not found! Please set DISCORD_TOKEN in .env file.", "Discord DM Bot", 0, [System.Windows.Forms.MessageBoxIcon]::Warning)
    exit
}

# ---------- CHECK AUTO-UPDATER ----------
if (-not (Test-Path $autoUpdater)) {
    [System.Windows.Forms.MessageBox]::Show("Auto-updater not found!`n$autoUpdater", "Discord DM Bot", 0, [System.Windows.Forms.MessageBoxIcon]::Error)
    exit
}

# ---------- TRAY ICON ----------
$notifyIcon = New-Object System.Windows.Forms.NotifyIcon

# Use bot exe icon if available, else default windows icon
if (Test-Path $botExe) {
    $notifyIcon.Icon = [System.Drawing.Icon]::ExtractAssociatedIcon($botExe)
} else {
    $notifyIcon.Icon = [System.Drawing.SystemIcons]::Information
}
$notifyIcon.Text = "Discord DM Bot"
$notifyIcon.Visible = $true

# ---------- CONTEXT MENU ----------
$menu = New-Object System.Windows.Forms.ContextMenuStrip

$startItem = New-Object System.Windows.Forms.ToolStripMenuItem
$startItem.Text = "▶ Start Bot"
$startItem.Add_Click({
    if ($botProcess -ne $null -and !$botProcess.HasExited) {
        [System.Windows.Forms.MessageBox]::Show("Bot is already running!", "Discord DM Bot")
        return
    }
    try {
        $botProcess = Start-Process powershell `
            -ArgumentList "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-File", "`"$autoUpdater`"" `
            -PassThru `
            -WorkingDirectory $scriptDir
        $notifyIcon.Text = "Discord DM Bot - Running"
        $notifyIcon.ShowBalloonTip(3000, "Discord DM Bot", "Bot started and coming online...", [System.Windows.Forms.ToolTipIcon]::Info)
    } catch {
        [System.Windows.Forms.MessageBox]::Show("Failed to start bot:`n$($_.Exception.Message)", "Discord DM Bot", 0, [System.Windows.Forms.MessageBoxIcon]::Error)
    }
})

$stopItem = New-Object System.Windows.Forms.ToolStripMenuItem
$stopItem.Text = "⏹ Stop Bot"
$stopItem.Add_Click({
    if ($botProcess -ne $null -and !$botProcess.HasExited) {
        try {
            $botProcess.Kill($true)
            $botProcess.WaitForExit(1000)
            $notifyIcon.Text = "Discord DM Bot - Stopped"
            $notifyIcon.ShowBalloonTip(3000, "Discord DM Bot", "Bot stopped.", [System.Windows.Forms.ToolTipIcon]::Info)
        } catch {
            [System.Windows.Forms.MessageBox]::Show("Failed to stop bot:`n$($_.Exception.Message)", "Discord DM Bot", 0, [System.Windows.Forms.MessageBoxIcon]::Error)
        }
    } else {
        [System.Windows.Forms.MessageBox]::Show("Bot is not running!", "Discord DM Bot")
    }
})

$restartItem = New-Object System.Windows.Forms.ToolStripMenuItem
$restartItem.Text = "🔄 Restart Bot"
$restartItem.Add_Click({
    if ($botProcess -ne $null -and !$botProcess.HasExited) {
        $botProcess.Kill($true)
        $botProcess.WaitForExit(1000)
    }
    try {
        $botProcess = Start-Process powershell `
            -ArgumentList "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-File", "`"$autoUpdater`"" `
            -PassThru `
            -WorkingDirectory $scriptDir
        $notifyIcon.Text = "Discord DM Bot - Running"
        $notifyIcon.ShowBalloonTip(3000, "Discord DM Bot", "Bot restarted.", [System.Windows.Forms.ToolTipIcon]::Info)
    } catch {
        [System.Windows.Forms.MessageBox]::Show("Failed to restart bot:`n$($_.Exception.Message)", "Discord DM Bot", 0, [System.Windows.Forms.MessageBoxIcon]::Error)
    }
})

$sep = New-Object System.Windows.Forms.ToolStripSeparator

$exitItem = New-Object System.Windows.Forms.ToolStripMenuItem
$exitItem.Text = "❌ Exit Tray"
$exitItem.Add_Click({
    if ($botProcess -ne $null -and !$botProcess.HasExited) {
        $botProcess.Kill($true)
    }
    $notifyIcon.Visible = $false
    [System.Windows.Forms.Application]::Exit()
})

$menu.Items.Add($startItem)
$menu.Items.Add($stopItem)
$menu.Items.Add($restartItem)
$menu.Items.Add($sep)
$menu.Items.Add($exitItem)

$notifyIcon.ContextMenuStrip = $menu

# ---------- START BOT AUTOMATICALLY ON LAUNCH ----------
if (Test-Path $autoUpdater) {
    try {
        $botProcess = Start-Process powershell `
            -ArgumentList "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-File", "`"$autoUpdater`"" `
            -PassThru `
            -WorkingDirectory $scriptDir
        $notifyIcon.Text = "Discord DM Bot - Running"
        $notifyIcon.ShowBalloonTip(3000, "Discord DM Bot", "Bot started automatically!", [System.Windows.Forms.ToolTipIcon]::Info)
    } catch {
        $notifyIcon.Text = "Discord DM Bot - Failed to start"
        $notifyIcon.ShowBalloonTip(5000, "Discord DM Bot", "Auto-start failed: $($_.Exception.Message)", [System.Windows.Forms.ToolTipIcon]::Error)
    }
} else {
    $notifyIcon.Text = "Discord DM Bot - Auto-updater missing"
    $notifyIcon.ShowBalloonTip(5000, "Discord DM Bot", "auto-update.ps1 not found in this folder!", [System.Windows.Forms.ToolTipIcon]::Error)
}

# ---------- KEEP APP ALIVE ----------
[System.Windows.Forms.Application]::Run()
