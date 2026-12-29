$ErrorActionPreference = 'Stop'
$desktop = Split-Path -Parent $PSScriptRoot
$exe = Join-Path $desktop 'dist-store\verification\Neko AI.exe'
if (Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 8080 -State Listen -ErrorAction SilentlyContinue) {
  throw 'Expected a fresh runner with no listener on 8080.'
}
$app = Start-Process -FilePath $exe -PassThru
try {
  $ready = $false
  for ($i = 0; $i -lt 60; $i++) {
    $app.Refresh()
    if ($app.HasExited) { throw "MSIX payload exited early: $($app.ExitCode)." }
    try {
      $page = Invoke-WebRequest 'http://127.0.0.1:8080/' -TimeoutSec 2
      $auth = Invoke-RestMethod 'http://127.0.0.1:8080/api/auth/status' -TimeoutSec 2
      if ($page.StatusCode -eq 200 -and $page.Content -match 'Neko AI' -and $auth.needs_setup -eq $true) {
        $ready = $true
        break
      }
    } catch { }
    Start-Sleep -Milliseconds 500
  }
  if (-not $ready) { throw 'MSIX payload did not serve the local chat and first-run UI.' }
  $closed = $false
  for ($i = 0; $i -lt 20; $i++) {
    $app.Refresh()
    if ($app.CloseMainWindow()) { $closed = $true; break }
    Start-Sleep -Milliseconds 500
  }
  if (-not $closed -or -not $app.WaitForExit(15000) -or $app.ExitCode -ne 0) {
    throw 'MSIX payload failed to exit cleanly.'
  }
  if (Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 8080 -State Listen -ErrorAction SilentlyContinue) {
    throw 'MSIX payload local server kept running after exit.'
  }
  Write-Host 'PASS: unpacked Store payload opened the chat UI and stopped on exit (not an installed MSIX test).'
} finally {
  if (-not $app.HasExited) { Stop-Process -Id $app.Id -Force }
}
