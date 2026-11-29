#requires -Version 5.1
<#
.SYNOPSIS
Starts the local Talence Platform at http://localhost:3000.
.DESCRIPTION
Starts Docker Desktop when needed, starts the existing local Supabase stack
and background integration worker, and runs Next.js in this terminal.
Ctrl+C stops the web server; Supabase and the worker keep running.
#>
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$platformRoot = Split-Path -Parent $PSScriptRoot
$supabaseCli = Join-Path $platformRoot 'node_modules\.bin\supabase.cmd'
$nextCli = Join-Path $platformRoot 'node_modules\.bin\next.cmd'
$webEnvironment = Join-Path $platformRoot 'apps\web\.env.local'
$npmCommand = Get-Command npm.cmd -ErrorAction SilentlyContinue

if (-not $npmCommand) {
    throw 'Install Node.js 24 or newer with npm 11 or newer, then open a new PowerShell terminal.'
}
if (-not (Test-Path -LiteralPath $supabaseCli) -or -not (Test-Path -LiteralPath $nextCli)) {
    throw "Dependencies are missing. Run npm.cmd ci from '$platformRoot', then retry."
}
if (-not (Test-Path -LiteralPath $webEnvironment)) {
    throw 'Complete the Windows setup in README.md, including apps/web/.env.local, then retry.'
}

# Include per-user Docker installs when this terminal inherited an older PATH.
$dockerCommand = Get-Command docker.exe -ErrorAction SilentlyContinue
if (-not $dockerCommand) {
    $dockerBins = @(
        (Join-Path $env:LOCALAPPDATA 'Programs\DockerDesktop\resources\bin'),
        (Join-Path $env:LOCALAPPDATA 'Programs\Docker\Docker\resources\bin'),
        (Join-Path $env:ProgramFiles 'Docker\Docker\resources\bin')
    )
    $dockerBin = $dockerBins | Where-Object {
        Test-Path -LiteralPath (Join-Path $_ 'docker.exe')
    } | Select-Object -First 1
    if (-not $dockerBin) {
        throw 'Install Docker Desktop with the Linux container engine, then retry.'
    }
    $env:PATH = "$dockerBin;$env:PATH"
    $dockerCommand = Get-Command docker.exe
}

function Test-TalenceDockerReady {
    try {
        $null = & $dockerCommand.Source info --format '{{.ServerVersion}}' 2>$null
        return ($LASTEXITCODE -eq 0)
    } catch {
        return $false
    }
}

function Invoke-TalenceCommand {
    param([string]$FilePath, [string[]]$ArgumentList, [string]$FailureMessage)

    # Supabase and npm also write successful progress to stderr. In Windows
    # PowerShell, redirected stderr must not terminate an otherwise healthy CLI.
    $ErrorActionPreference = 'Continue'
    & $FilePath @ArgumentList
    if ($LASTEXITCODE -ne 0) {
        throw $FailureMessage
    }
}

function Start-TalenceSupabase {
    param([string]$FilePath)

    # Docker may restore the existing containers before their health checks pass.
    # Keep native stderr visible without making progress messages terminating errors.
    $ErrorActionPreference = 'Continue'
    $deadline = (Get-Date).AddMinutes(3)
    while ($true) {
        $containerStarting = $false
        & $FilePath start 2>&1 | ForEach-Object {
            $line = $_.ToString()
            Write-Host $line
            if ($line -match 'container is not ready:\s*starting\b') {
                $containerStarting = $true
            }
        }
        if ($LASTEXITCODE -eq 0) {
            return
        }
        if (-not $containerStarting) {
            throw 'Supabase failed to start. Resolve the error above, then retry. For diagnostics, run npx.cmd supabase start --debug from the repository.'
        }
        if ((Get-Date) -ge $deadline) {
            throw 'Supabase containers are still starting after three minutes. Run npx.cmd supabase start --debug from the repository to diagnose the startup failure.'
        }

        Write-Host 'Supabase containers are still starting; retrying in five seconds...'
        Start-Sleep -Seconds 5
    }
}

if (-not (Test-TalenceDockerReady)) {
    $dockerDesktopPaths = @(
        (Join-Path $env:LOCALAPPDATA 'Programs\DockerDesktop\Docker Desktop.exe'),
        (Join-Path $env:LOCALAPPDATA 'Programs\Docker\Docker\Docker Desktop.exe'),
        (Join-Path $env:LOCALAPPDATA 'Programs\Docker\Docker Desktop.exe'),
        (Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe')
    )
    $dockerDesktop = $dockerDesktopPaths | Where-Object {
        Test-Path -LiteralPath $_
    } | Select-Object -First 1
    if (-not $dockerDesktop) {
        throw 'Start Docker Desktop with the Linux container engine, then retry.'
    }

    Write-Host 'Starting Docker Desktop; waiting up to two minutes for its engine...'
    Start-Process -FilePath $dockerDesktop -WindowStyle Hidden
    $dockerDeadline = (Get-Date).AddMinutes(2)
    while (-not (Test-TalenceDockerReady)) {
        if ((Get-Date) -ge $dockerDeadline) {
            throw 'Docker did not become ready. Open Docker Desktop, resolve its startup error, then retry.'
        }
        Start-Sleep -Seconds 2
    }
}

Push-Location -LiteralPath $platformRoot
try {
    Write-Host 'Starting local Supabase...'
    Start-TalenceSupabase -FilePath $supabaseCli

    Write-Host 'Starting the integration worker...'
    Invoke-TalenceCommand -FilePath (Get-Command node.exe).Source `
        -ArgumentList @((Join-Path $PSScriptRoot 'start-integration-worker.mjs')) `
        -FailureMessage 'The integration worker failed to start. Check .talence/integration-worker.log and the Python setup.'

    Write-Host 'Starting Talence Platform at http://localhost:3000'
    Write-Host 'Press Ctrl+C to stop the web server. Supabase and the integration worker will keep running.'
    Invoke-TalenceCommand -FilePath $npmCommand.Source `
        -ArgumentList @('run', 'dev', '--workspace', '@talence/web', '--', '--hostname', '127.0.0.1', '--port', '3000') `
        -FailureMessage 'The web server exited with an error. Check the output above (including whether port 3000 is already in use).'
} finally {
    Pop-Location
}
