# Start Talence Platform from your PowerShell profile

This is the complete function to paste into your `$PROFILE`. It opens a new
**Windows Terminal tab** named **Talence Platform** in the most recently used
Terminal window. If Terminal is not open, it creates a window. Your original
prompt is available immediately.

The new tab runs the existing startup script, which starts Docker Desktop, waits
for local Supabase, starts or reuses the Integration Worker, and runs the web
server. Once the sign-in page responds, it opens Talence in your default browser,
normally as a new tab in an existing browser window. The browser creates a
window if none is open; its own link-opening preferences still apply.

Windows Terminal is the terminal application. PowerShell runs the existing
`.ps1` startup script inside the new Terminal tab.

## Paste this function into your profile

Open your profile with `notepad $PROFILE`. Replace your existing
`Start-Talence-Platform` function with the entire block below. Keep your other
functions, including `Start-Talence-Scanner`.

Copy only the PowerShell code, without the Markdown backticks.

```powershell
function Start-Talence-Platform {
    $platformRoot = 'C:\Users\judge\talence-platform'
    $launcherPath = Join-Path $platformRoot 'scripts\Start-Talence-Platform.ps1'
    $terminal = Get-Command wt.exe -ErrorAction SilentlyContinue

    if (-not $terminal) {
        throw 'Windows Terminal was not found. Install it or enable its wt.exe app execution alias.'
    }
    if (-not (Test-Path -LiteralPath $launcherPath)) {
        throw "Talence startup script not found: $launcherPath"
    }

    # This code runs inside the new Terminal tab, independently of this prompt.
    $runInTab = @'
$launcherPath = '__TALENCE_LAUNCHER__'
$browserJob = Start-Job -ScriptBlock {
    $url = 'http://localhost:3000'
    $deadline = (Get-Date).AddMinutes(10)
    $ready = $false

    while ((Get-Date) -lt $deadline) {
        try {
            $null = Invoke-WebRequest -Uri "$url/login" `
                -UseBasicParsing -TimeoutSec 5 -ErrorAction Stop
            $ready = $true
            break
        } catch {
            Start-Sleep -Seconds 2
        }
    }

    if ($ready) {
        # Let the default browser open a tab in its existing window.
        Start-Process -FilePath $url
    }
}

try {
    & $launcherPath
} finally {
    Stop-Job -Job $browserJob -ErrorAction SilentlyContinue
    Remove-Job -Job $browserJob -Force -ErrorAction SilentlyContinue
}
'@

    # Encode the command to preserve quoting across PowerShell and Terminal.
    $runInTab = $runInTab.Replace('__TALENCE_LAUNCHER__', $launcherPath.Replace("'", "''"))
    $encodedCommand = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($runInTab))

    # -w 0 reuses the most recently active Terminal window when one exists.
    & $terminal.Source -w 0 new-tab --title 'Talence Platform' `
        --suppressApplicationTitle -d $platformRoot `
        powershell.exe -NoLogo -NoExit -EncodedCommand $encodedCommand
}
```

Save and close Notepad. Reload your profile in the current PowerShell terminal:

```powershell
. $PROFILE
```

Then start the platform from any folder:

```powershell
Start-Talence-Platform
```

Future PowerShell sessions load the function automatically, including PowerShell
tabs in Windows Terminal. If the web server is already running in another tab or
terminal, continue using that session or stop it with Ctrl+C before starting a
new one; the web server uses port 3000.

## What stays running

Use Ctrl+C in the **Talence Platform** tab to stop the web server. The Terminal
tab stays open so you can read its output. Docker, Supabase, and the background
Integration Worker remain running. To let the worker finish its current job and
stop:

```powershell
node 'C:\Users\judge\talence-platform\scripts\start-integration-worker.mjs' --stop
```

The function uses the existing repository setup, Windows Terminal (`wt.exe`),
and your default browser. Keep the repository's startup scripts in place. The
browser wait lasts up to ten minutes and is cancelled if the startup script
exits. Future worker or Supabase startup improvements take effect through the
repository script without copying its implementation into your profile again.

The existing-window behavior uses Microsoft's documented
[`wt -w 0 new-tab` options](https://learn.microsoft.com/en-us/windows/terminal/command-line-arguments#options-and-commands).
