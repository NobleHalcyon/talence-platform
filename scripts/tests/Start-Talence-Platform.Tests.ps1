#requires -Version 5.1
# Run with: Invoke-Pester .\scripts\tests\Start-Talence-Platform.Tests.ps1

# Load only the startup helper, without launching Docker or the web server.
$launcherPath = Join-Path (Split-Path -Parent $PSScriptRoot) 'Start-Talence-Platform.ps1'
$tokens = $null
$parseErrors = $null
$ast = [System.Management.Automation.Language.Parser]::ParseFile($launcherPath, [ref]$tokens, [ref]$parseErrors)
if ($parseErrors.Count -gt 0) { throw 'The platform launcher has PowerShell syntax errors.' }
$helper = $ast.Find({
    param($node)
    $node -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq 'Start-TalenceSupabase'
}, $true)
. ([scriptblock]::Create($helper.Extent.Text))

Describe 'Local Supabase startup readiness' {
    BeforeEach {
        $script:elapsedSeconds = 0
        $script:attemptIndex = 0
        $script:responses = @()
        $script:cliPath = Join-Path $TestDrive 'supabase fixture.cmd'
        $script:callsPath = Join-Path $TestDrive 'calls.txt'
        Set-Content -LiteralPath $script:callsPath -Value '' -NoNewline

        # Native stderr and exit codes reproduce Windows PowerShell 5.1 behavior.
        function Set-StartupResponse {
            $response = $script:responses[[Math]::Min($script:attemptIndex, $script:responses.Count - 1)]
            $command = @(
                '@echo off'
                'echo %*>>"%~dp0calls.txt"'
                ('echo ' + $response.Message + ' 1>&2')
                ('exit /b ' + $response.ExitCode)
            ) -join "`r`n"
            Set-Content -LiteralPath $script:cliPath -Value $command -Encoding ASCII
        }

        Mock Get-Date { [datetime]::new(2026, 11, 27).AddSeconds($script:elapsedSeconds) }
        Mock Write-Host {}
        Mock Start-Sleep {
            param($Seconds)
            $script:elapsedSeconds += $Seconds
            $script:attemptIndex++
            Set-StartupResponse
        }
    }

    It 'accepts a successful CLI exit even when progress is written to stderr' {
        $script:responses = @(@{ Message = 'supabase start is already running.'; ExitCode = 0 })
        Set-StartupResponse
        { Start-TalenceSupabase -FilePath $script:cliPath } | Should Not Throw
        @(Get-Content -LiteralPath $script:callsPath).Count | Should Be 1
        Assert-MockCalled Start-Sleep -Times 0 -Exactly -Scope It
    }

    It 'waits through database and auth startup before succeeding' {
        $script:responses = @(
            @{ Message = 'supabase_db_talence-platform container is not ready: starting'; ExitCode = 1 }
            @{ Message = 'supabase_auth_talence-platform container is not ready: starting'; ExitCode = 1 }
            @{ Message = 'Started supabase local development setup.'; ExitCode = 0 }
        )
        Set-StartupResponse
        { Start-TalenceSupabase -FilePath $script:cliPath } | Should Not Throw
        @(Get-Content -LiteralPath $script:callsPath).Count | Should Be 3
        @(Get-Content -LiteralPath $script:callsPath | Where-Object { $_ -ne 'start' }).Count | Should Be 0
        Assert-MockCalled Start-Sleep -Times 2 -Exactly -Scope It -ParameterFilter { $Seconds -eq 5 }
    }

    It 'stops immediately for a port conflict' {
        $script:responses = @(@{ Message = 'Bind for 0.0.0.0:54322 failed: port is already allocated'; ExitCode = 1 })
        Set-StartupResponse
        { Start-TalenceSupabase -FilePath $script:cliPath } | Should Throw 'Supabase failed to start'
        Assert-MockCalled Start-Sleep -Times 0 -Exactly -Scope It
    }

    It 'does not treat unhealthy as still starting' {
        $script:responses = @(@{ Message = 'supabase_db_talence-platform container is not ready: unhealthy'; ExitCode = 1 })
        Set-StartupResponse
        { Start-TalenceSupabase -FilePath $script:cliPath } | Should Throw 'Supabase failed to start'
        Assert-MockCalled Start-Sleep -Times 0 -Exactly -Scope It
    }

    It 'does not retry a failed already-running message without a starting container' {
        $script:responses = @(@{ Message = 'supabase start is already running.'; ExitCode = 1 })
        Set-StartupResponse
        { Start-TalenceSupabase -FilePath $script:cliPath } | Should Throw 'Supabase failed to start'
        Assert-MockCalled Start-Sleep -Times 0 -Exactly -Scope It
    }

    It 'stops retrying when a permanent error follows a transient startup error' {
        $script:responses = @(
            @{ Message = 'supabase_db_talence-platform container is not ready: starting'; ExitCode = 1 }
            @{ Message = 'failed to parse config'; ExitCode = 1 }
        )
        Set-StartupResponse
        { Start-TalenceSupabase -FilePath $script:cliPath } | Should Throw 'Supabase failed to start'
        @(Get-Content -LiteralPath $script:callsPath).Count | Should Be 2
        Assert-MockCalled Start-Sleep -Times 1 -Exactly -Scope It
    }

    It 'times out after three minutes without accepting an unready stack' {
        $script:responses = @(@{ Message = 'supabase_db_talence-platform container is not ready: starting'; ExitCode = 1 })
        Set-StartupResponse
        { Start-TalenceSupabase -FilePath $script:cliPath } | Should Throw 'still starting after three minutes'
        $script:elapsedSeconds | Should Be 180
        @(Get-Content -LiteralPath $script:callsPath).Count | Should Be 37
    }
}
