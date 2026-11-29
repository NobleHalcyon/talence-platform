#requires -Version 5.1
<#
.SYNOPSIS
Installs Start-Talence-Platform into your PowerShell profile for all hosts.
.DESCRIPTION
Run once from each PowerShell edition you use. Re-running updates only the
managed Talence Platform block and preserves other profile commands.
#>
[CmdletBinding()]
param(
    [string]$ProfilePath = $PROFILE.CurrentUserAllHosts
)

$ErrorActionPreference = 'Stop'
$launcherPath = Join-Path $PSScriptRoot 'Start-Talence-Platform.ps1'
if (-not (Test-Path -LiteralPath $launcherPath)) {
    throw "Launcher not found: $launcherPath"
}

$ProfilePath = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($ProfilePath)
$profileDirectory = Split-Path -Parent $ProfilePath
$null = New-Item -ItemType Directory -Path $profileDirectory -Force
$profileContent = if (Test-Path -LiteralPath $ProfilePath) {
    [System.IO.File]::ReadAllText($ProfilePath)
} else {
    ''
}

$escapedLauncherPath = $launcherPath.Replace("'", "''")
$profileBlock = @'
# BEGIN Talence Platform
function Start-Talence-Platform {{
    & '{0}' @args
}}
# END Talence Platform
'@ -f $escapedLauncherPath
$profileBlock = $profileBlock.Replace("`r`n", "`n").Replace("`n", "`r`n") + "`r`n"
$blockPattern = '(?ms)^# BEGIN Talence Platform\r?\n.*?^# END Talence Platform(?:\r?\n|$)'

if ([regex]::IsMatch($profileContent, $blockPattern)) {
    $updatedContent = [regex]::Replace($profileContent, $blockPattern, [System.Text.RegularExpressions.MatchEvaluator]{
        param($match)
        $profileBlock
    })
} else {
    $separator = if ($profileContent.Length -gt 0) { "`r`n`r`n" } else { '' }
    $updatedContent = $profileContent + $separator + $profileBlock
}

if ($updatedContent -ne $profileContent) {
    # A BOM keeps existing non-ASCII profile text readable in Windows PowerShell 5.1.
    [System.IO.File]::WriteAllText($ProfilePath, $updatedContent, [System.Text.UTF8Encoding]::new($true))
}

Write-Host "Installed Start-Talence-Platform in $ProfilePath"
Write-Host 'Open a new PowerShell terminal, then run Start-Talence-Platform from any folder.'
Write-Host "To load it in this terminal now: . '$($ProfilePath.Replace("'", "''"))'"
