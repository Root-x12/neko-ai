param(
  [string]$IdentityName = $env:NEKO_STORE_IDENTITY,
  [string]$Publisher = $env:NEKO_STORE_PUBLISHER,
  [string]$PublisherDisplayName = $env:NEKO_STORE_PUBLISHER_DISPLAY,
  [string]$DisplayName = $env:NEKO_STORE_DISPLAY,
  [switch]$Preview
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
if (-not $IsWindows) { throw 'Build the Store package using the Windows SDK on a Windows runner.' }

$desktop = Split-Path -Parent $PSScriptRoot
if ($Preview) {
  if ($IdentityName -or $Publisher -or $PublisherDisplayName -or $DisplayName) {
    throw 'Preview builds may not use Partner Center values.'
  }
  $IdentityName = 'Rootx12.NekoAIPreview'
  $Publisher = 'CN=Neko AI Build Validation'
  $PublisherDisplayName = 'Neko AI Build Validation'
  $DisplayName = 'Neko AI'
} elseif ($IdentityName -notmatch '^[A-Za-z0-9.-]{3,50}$' -or $Publisher -notmatch '^CN=.+$' -or
          [string]::IsNullOrWhiteSpace($PublisherDisplayName) -or [string]::IsNullOrWhiteSpace($DisplayName)) {
  throw 'Use the package identity, publisher, publisher display name, and reserved app name from Partner Center.'
}
if (-not $Preview -and $IdentityName -eq 'Rootx12.NekoAIPreview') { throw 'The fixture identity cannot be submitted.' }

$meta = Get-Content (Join-Path $desktop 'package.json') -Raw | ConvertFrom-Json
if ($meta.version -notmatch '^\d+\.\d+\.\d+$') { throw 'Expected a three-part desktop version.' }
$version = (Get-Content (Join-Path $PSScriptRoot 'MSIX_VERSION') -Raw).Trim()
if ($version -notmatch '^[1-9]\d*\.\d+\.\d+\.0
if (@($parsed.Major, $parsed.Minor, $parsed.Build) | Where-Object { $_ -gt 65535 }) { throw 'Package version is out of range.' }

$sdk = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10\bin'
$sdkBin = Get-ChildItem -LiteralPath $sdk -Directory | Where-Object {
  $_.Name -match '^\d+\.\d+\.\d+\.\d+$' -and (Test-Path (Join-Path $_.FullName 'x64\makeappx.exe'))
} | Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1
if (-not $sdkBin) { throw 'Windows SDK MakeAppx.exe (x64) was not found.' }
$makeAppx = Join-Path $sdkBin.FullName 'x64\makeappx.exe'

$payload = Join-Path $desktop 'dist\win-unpacked'
$files = @('Neko AI.exe', 'resources\app.asar', 'resources\neko-runtime\neko-ai.exe',
           'resources\neko-runtime\web\index.html', 'resources\neko-runtime\web\icon-512.png')
foreach ($file in $files) {
  if (-not (Test-Path -LiteralPath (Join-Path $payload $file) -PathType Leaf)) { throw "Missing desktop build file: $file" }
}
$dir = Join-Path $desktop 'dist-store'
$verification = Join-Path $dir 'verification'
$assets = Join-Path $payload 'Assets'
New-Item -Path $dir, $assets -ItemType Directory -Force | Out-Null

Add-Type -AssemblyName System.Drawing
$source = [System.Drawing.Image]::FromFile((Join-Path $payload 'resources\neko-runtime\web\icon-512.png'))
try {
  foreach ($logo in @(@('StoreLogo.png',50), @('Square150x150Logo.png',150), @('Square44x44Logo.png',44))) {
    $size = [int]$logo[1]
    $bitmap = [System.Drawing.Bitmap]::new($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    try {
      $drawing = [System.Drawing.Graphics]::FromImage($bitmap)
      try {
        $drawing.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $drawing.DrawImage($source, 0, 0, $size, $size)
        $bitmap.Save((Join-Path $assets $logo[0]), [System.Drawing.Imaging.ImageFormat]::Png)
      } finally { $drawing.Dispose() }
    } finally { $bitmap.Dispose() }
  }
} finally { $source.Dispose() }

[xml]$manifest = Get-Content (Join-Path $PSScriptRoot 'AppxManifest.xml') -Raw
$manifest.Package.Identity.SetAttribute('Name', $IdentityName)
$manifest.Package.Identity.SetAttribute('Publisher', $Publisher)
$manifest.Package.Identity.SetAttribute('Version', $version)
$manifest.Package.Properties.DisplayName = $DisplayName
$manifest.Package.Properties.PublisherDisplayName = $PublisherDisplayName
$manifest.Package.Applications.Application.VisualElements.SetAttribute('DisplayName', $DisplayName)
$manifest.Save((Join-Path $payload 'AppxManifest.xml'))

$label = if ($Preview) { 'Store-preview' } else { 'Store-submission' }
$package = Join-Path $dir "NekoAI-$($meta.version)-$label-x64.msix"
& $makeAppx pack /d $payload /p $package /o
if ($LASTEXITCODE -ne 0) { throw 'MakeAppx failed to package the desktop payload.' }
& $makeAppx unpack /p $package /d $verification /o
if ($LASTEXITCODE -ne 0) { throw 'MakeAppx failed to unpack the resulting package.' }
[xml]$check = Get-Content (Join-Path $verification 'AppxManifest.xml') -Raw
if ($check.Package.Identity.Name -cne $IdentityName -or $check.Package.Identity.Publisher -cne $Publisher -or
    $check.Package.Identity.Version -cne $version -or $check.Package.Identity.ProcessorArchitecture -cne 'x64' -or
    $check.Package.Applications.Application.Executable -cne 'Neko AI.exe') {
  throw 'The packaged manifest does not match the expected identity or entry point.'
}
foreach ($file in ($files + @('Assets\StoreLogo.png','Assets\Square150x150Logo.png','Assets\Square44x44Logo.png'))) {
  if (-not (Test-Path -LiteralPath (Join-Path $verification $file) -PathType Leaf)) { throw "Package omitted $file" }
}
$hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $package).Hash.ToLowerInvariant()
"$hash  $([IO.Path]::GetFileName($package))" | Set-Content -Encoding ascii (Join-Path $dir 'SHA256SUMS.txt')
Write-Host "PASS: packaged and validated $label ($version). This is unsigned; do not distribute it as signed."
) { throw 'Store package version needs a positive major and a final revision of 0.' }
$parsed = [version]$version
if (@($parsed.Major, $parsed.Minor, $parsed.Build) | Where-Object { $_ -gt 65535 }) { throw 'Package version is out of range.' }

$sdk = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10\bin'
$sdkBin = Get-ChildItem -LiteralPath $sdk -Directory | Where-Object {
  $_.Name -match '^\d+\.\d+\.\d+\.\d+$' -and (Test-Path (Join-Path $_.FullName 'x64\makeappx.exe'))
} | Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1
if (-not $sdkBin) { throw 'Windows SDK MakeAppx.exe (x64) was not found.' }
$makeAppx = Join-Path $sdkBin.FullName 'x64\makeappx.exe'

$payload = Join-Path $desktop 'dist\win-unpacked'
$files = @('Neko AI.exe', 'resources\app.asar', 'resources\neko-runtime\neko-ai.exe',
           'resources\neko-runtime\web\index.html', 'resources\neko-runtime\web\icon-512.png')
foreach ($file in $files) {
  if (-not (Test-Path -LiteralPath (Join-Path $payload $file) -PathType Leaf)) { throw "Missing desktop build file: $file" }
}
$dir = Join-Path $desktop 'dist-store'
$verification = Join-Path $dir 'verification'
$assets = Join-Path $payload 'Assets'
New-Item -Path $dir, $assets -ItemType Directory -Force | Out-Null

Add-Type -AssemblyName System.Drawing
$source = [System.Drawing.Image]::FromFile((Join-Path $payload 'resources\neko-runtime\web\icon-512.png'))
try {
  foreach ($logo in @(@('StoreLogo.png',50), @('Square150x150Logo.png',150), @('Square44x44Logo.png',44))) {
    $size = [int]$logo[1]
    $bitmap = [System.Drawing.Bitmap]::new($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    try {
      $drawing = [System.Drawing.Graphics]::FromImage($bitmap)
      try {
        $drawing.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $drawing.DrawImage($source, 0, 0, $size, $size)
        $bitmap.Save((Join-Path $assets $logo[0]), [System.Drawing.Imaging.ImageFormat]::Png)
      } finally { $drawing.Dispose() }
    } finally { $bitmap.Dispose() }
  }
} finally { $source.Dispose() }

[xml]$manifest = Get-Content (Join-Path $PSScriptRoot 'AppxManifest.xml') -Raw
$manifest.Package.Identity.SetAttribute('Name', $IdentityName)
$manifest.Package.Identity.SetAttribute('Publisher', $Publisher)
$manifest.Package.Identity.SetAttribute('Version', $version)
$manifest.Package.Properties.DisplayName = $DisplayName
$manifest.Package.Properties.PublisherDisplayName = $PublisherDisplayName
$manifest.Package.Applications.Application.VisualElements.SetAttribute('DisplayName', $DisplayName)
$manifest.Save((Join-Path $payload 'AppxManifest.xml'))

$label = if ($Preview) { 'Store-preview' } else { 'Store-submission' }
$package = Join-Path $dir "NekoAI-$($meta.version)-$label-x64.msix"
& $makeAppx pack /d $payload /p $package /o
if ($LASTEXITCODE -ne 0) { throw 'MakeAppx failed to package the desktop payload.' }
& $makeAppx unpack /p $package /d $verification /o
if ($LASTEXITCODE -ne 0) { throw 'MakeAppx failed to unpack the resulting package.' }
[xml]$check = Get-Content (Join-Path $verification 'AppxManifest.xml') -Raw
if ($check.Package.Identity.Name -cne $IdentityName -or $check.Package.Identity.Publisher -cne $Publisher -or
    $check.Package.Identity.Version -cne $version -or $check.Package.Identity.ProcessorArchitecture -cne 'x64' -or
    $check.Package.Applications.Application.Executable -cne 'Neko AI.exe') {
  throw 'The packaged manifest does not match the expected identity or entry point.'
}
foreach ($file in ($files + @('Assets\StoreLogo.png','Assets\Square150x150Logo.png','Assets\Square44x44Logo.png'))) {
  if (-not (Test-Path -LiteralPath (Join-Path $verification $file) -PathType Leaf)) { throw "Package omitted $file" }
}
$hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $package).Hash.ToLowerInvariant()
"$hash  $([IO.Path]::GetFileName($package))" | Set-Content -Encoding ascii (Join-Path $dir 'SHA256SUMS.txt')
Write-Host "PASS: packaged and validated $label ($version). This is unsigned; do not distribute it as signed."
