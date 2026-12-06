param([Parameter(Mandatory)][string]$Installer, [string]$BaselineInstaller)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$destination = Join-Path $env:RUNNER_TEMP 'neko-stable-smoke'
$app = $null
$installed = $false
$fixture = Join-Path $env:RUNNER_TEMP 'neko-upgrade-fixture.json'
$fixtureTool = Join-Path $PSScriptRoot 'windows-upgrade-fixture.cjs'
try {
  if ($BaselineInstaller) {
    $versionPattern = '^NekoAI-(\d+\.\d+\.\d+)-win-x64\.exe$'
    $oldVersion = [regex]::Match([IO.Path]::GetFileName($BaselineInstaller), $versionPattern).Groups[1].Value
    $newVersion = [regex]::Match([IO.Path]::GetFileName($Installer), $versionPattern).Groups[1].Value
    if (-not $oldVersion -or -not $newVersion -or [version]$oldVersion -ge [version]$newVersion) {
      throw 'Expected an upgrade to a newer Windows installer version.'
    }
    $previous = Start-Process -FilePath $BaselineInstaller -ArgumentList @('/S', "/D=$destination") -PassThru -Wait
    if ($previous.ExitCode -ne 0) { throw "Baseline setup failed: $($previous.ExitCode)." }
    $installed = $true
    $oldExe = Join-Path $destination 'Neko AI.exe'
    if ((Get-Item -LiteralPath $oldExe).VersionInfo.ProductVersion -notmatch ('^' + [regex]::Escape($oldVersion) + '(?:\.0)?$')) {
      throw 'Baseline executable version did not match the release.'
    }
    $runtime = Join-Path $destination 'resources\neko-runtime'
    & node $fixtureTool seed $fixture $runtime
    if ($LASTEXITCODE -ne 0) { throw 'Could not seed and verify the baseline fixture.' }
  }
  # Silent install is used only on this disposable Windows CI runner.
  $setup = Start-Process -FilePath $Installer -ArgumentList @('/S', "/D=$destination") -PassThru -Wait
  if ($setup.ExitCode -ne 0) { throw "Setup failed with exit code $($setup.ExitCode)." }
  $installed = $true
  $exe = Join-Path $destination 'Neko AI.exe'
  if (-not (Test-Path -LiteralPath $exe)) { throw 'Installed app executable is missing.' }
  if ($BaselineInstaller -and (Get-Item -LiteralPath $exe).VersionInfo.ProductVersion -notmatch ('^' + [regex]::Escape($newVersion) + '(?:\.0)?$')) {
    throw 'The new installer did not replace the baseline executable.'
  }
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

  if ($BaselineInstaller) {
    & node $fixtureTool verify $fixture
    if ($LASTEXITCODE -ne 0) { throw 'Settings or chat history did not survive the upgrade.' }
  }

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
  Remove-Item -LiteralPath $fixture -Force -ErrorAction SilentlyContinue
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
