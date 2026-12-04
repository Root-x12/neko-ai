param([Parameter(Mandatory)][string]$Installer)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$destination = Join-Path $env:RUNNER_TEMP 'neko-stable-smoke'
$app = $null
$installed = $false
try {
  # Silent install is used only on this disposable Windows CI runner.
  $setup = Start-Process -FilePath $Installer -ArgumentList @('/S', "/D=$destination") -PassThru -Wait
  if ($setup.ExitCode -ne 0) { throw "Setup failed with exit code $($setup.ExitCode)." }
  $installed = $true
  $exe = Join-Path $destination 'Neko AI.exe'
  if (-not (Test-Path -LiteralPath $exe)) { throw 'Installed app executable is missing.' }
  $startMenu = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'
  $shortcut = Get-ChildItem -LiteralPath $startMenu -Recurse -Filter 'Neko AI.lnk' | Select-Object -First 1
  if (-not $shortcut) { throw 'Start menu shortcut is missing.' }
  $link = (New-Object -ComObject WScript.Shell).CreateShortcut($shortcut.FullName)
  if ($link.TargetPath -ne $exe) { throw 'Start menu shortcut does not point to the installed app.' }

  $app = Start-Process -FilePath $exe -PassThru
  $ready = $false
  for ($i = 0; $i -lt 60; $i++) {
    $app.Refresh()
    if ($app.HasExited) { throw "Desktop app exited early: $($app.ExitCode)." }
    try {
      $auth = Invoke-RestMethod 'http://127.0.0.1:8080/api/auth/status' -TimeoutSec 2
      $page = Invoke-WebRequest 'http://127.0.0.1:8080/' -TimeoutSec 2
      if ($null -ne $auth.needs_setup -and $page.StatusCode -eq 200 -and $page.Content -match 'Neko AI') {
        $ready = $true
        break
      }
    } catch { }
    Start-Sleep -Milliseconds 500
  }
  if (-not $ready) { throw 'Installed Neko AI did not serve its UI on loopback.' }

  $closed = $false
  for ($i = 0; $i -lt 20; $i++) {
    $app.Refresh()
    if ($app.CloseMainWindow()) { $closed = $true; break }
    Start-Sleep -Milliseconds 500
  }
  if (-not $closed -or -not $app.WaitForExit(15000) -or $app.ExitCode -ne 0) {
    throw 'The installed desktop window did not close cleanly.'
  }
  $listener = Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 8080 -State Listen -ErrorAction SilentlyContinue
  if ($listener) { throw 'Neko server still listened after the desktop app closed.' }
} finally {
  if ($app -and -not $app.HasExited) { Stop-Process -Id $app.Id -Force }
  if ($installed) {
    $uninstaller = Get-ChildItem -LiteralPath $destination -Filter 'Uninstall*.exe' | Select-Object -First 1
    if (-not $uninstaller) { throw 'Uninstaller is missing.' }
    $uninstall = Start-Process -FilePath $uninstaller.FullName -ArgumentList '/S' -PassThru -Wait
    if ($uninstall.ExitCode -ne 0) { throw "Uninstall failed with exit code $($uninstall.ExitCode)." }
    for ($i = 0; $i -lt 20 -and (Test-Path -LiteralPath $exe); $i++) { Start-Sleep -Milliseconds 250 }
    if (Test-Path -LiteralPath $exe) { throw 'The desktop executable was not removed on uninstall.' }
  }
}
Write-Host 'PASS: installer, Start shortcut, app launch, local UI, shutdown, and uninstall'
