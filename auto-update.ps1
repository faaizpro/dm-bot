#requires -Version 5.0

$ErrorActionPreference = "Stop"
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Definition
$updateBranch = "main"
$checkIntervalSeconds = 60
$botProcess = $null

$runtimeFiles = @(
    ".env",
    "config.json",
    "users.json",
    "log-config.json",
    "selection.json"
)

function Stop-Bot {
    if ($null -ne $botProcess -and -not $botProcess.HasExited) {
        try {
            $botProcess.Kill($true)
            $botProcess.WaitForExit(5000)
        } catch {
            Write-Host "Failed to stop bot: $($_.Exception.Message)"
        }
    }
    $botProcess = $null
}

function Start-Bot {
    $botProcess = Start-Process node `
        -ArgumentList (Join-Path $scriptDir "index.js") `
        -WorkingDirectory $scriptDir `
        -PassThru `
        -WindowStyle Hidden
    Write-Host "Bot started (PID $($botProcess.Id))."
}

function Get-PendingRuntimeFiles {
    $result = @()
    foreach ($fileName in $runtimeFiles) {
        $filePath = Join-Path $scriptDir $fileName
        if (Test-Path $filePath) {
            $result += $fileName
        }
    }
    return $result
}

function Apply-AutoUpdate {
    Push-Location $scriptDir
    try {
        & git fetch origin $updateBranch
        if ($LASTEXITCODE -ne 0) {
            throw "git fetch failed"
        }

        $localCommit = (& git rev-parse HEAD).Trim()
        $remoteCommit = (& git rev-parse "origin/$updateBranch").Trim()
        if ($localCommit -eq $remoteCommit) {
            return $false
        }

        & git merge-base --is-ancestor HEAD "origin/$updateBranch"
        if ($LASTEXITCODE -ne 0) {
            Write-Host "Local commit is ahead of or diverged from GitHub. Skipping update."
            return $false
        }

        Write-Host "Update found: $localCommit -> $remoteCommit"

        $backupDir = Join-Path ([System.IO.Path]::GetTempPath()) ("dm-bot-update-" + [guid]::NewGuid().ToString("N"))
        New-Item -ItemType Directory -Path $backupDir -Force | Out-Null

        foreach ($fileName in (Get-PendingRuntimeFiles)) {
            Copy-Item (Join-Path $scriptDir $fileName) (Join-Path $backupDir $fileName) -Force
        }

        $stashBefore = (& git rev-parse -q --verify refs/stash 2>$null | Out-String).Trim()
        $stashPaths = @()
        foreach ($fileName in @(
            "index.js",
            "README.md",
            "package.json",
            "package-lock.json"
        )) {
            if (Test-Path (Join-Path $scriptDir $fileName)) {
                $stashPaths += $fileName
            }
        }
        & git stash push --include-untracked -m "dm-bot-auto-update" -- @stashPaths
        if ($LASTEXITCODE -ne 0) {
            throw "git stash failed"
        }

        & git pull --ff-only origin $updateBranch
        if ($LASTEXITCODE -ne 0) {
            throw "git pull failed"
        }

        foreach ($fileName in $runtimeFiles) {
            $backupPath = Join-Path $backupDir $fileName
            if (Test-Path $backupPath) {
                Copy-Item $backupPath (Join-Path $scriptDir $fileName) -Force
            }
        }

        $stashAfter = (& git rev-parse -q --verify refs/stash 2>$null | Out-String).Trim()
        if ($stashAfter -and $stashAfter -ne $stashBefore) {
            & git stash apply "stash@{0}"
            if ($LASTEXITCODE -ne 0) {
                throw "Could not reapply local source changes"
            }
        }

        & npm install --omit=dev
        if ($LASTEXITCODE -ne 0) {
            throw "npm install failed"
        }

        if ($stashAfter -and $stashAfter -ne $stashBefore) {
            & git stash drop "stash@{0}"
        }

        Remove-Item $backupDir -Recurse -Force
        return $true
    } finally {
        Pop-Location
    }
}

try {
    Push-Location $scriptDir
    & git rev-parse --is-inside-work-tree | Out-Null
    if ($LASTEXITCODE -ne 0) {
        throw "The bot folder is not a Git repository"
    }
    Pop-Location

    if (Apply-AutoUpdate) {
        Write-Host "Bot updated from GitHub."
    } else {
        Write-Host "Bot is already up to date."
    }

    Start-Bot

    while ($true) {
        Start-Sleep -Seconds $checkIntervalSeconds
        try {
            if (Apply-AutoUpdate) {
                Write-Host "New update found. Restarting bot..."
                Stop-Bot
                Start-Bot
            }
        } catch {
            Write-Host "Auto-update failed: $($_.Exception.Message)"
        }
    }
} finally {
    Stop-Bot
}
