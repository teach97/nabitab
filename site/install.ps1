# Nabitab one-line installer for Windows 10/11.
#   irm https://nabitab.set-up.cloud/install.ps1 | iex
#
# What it does:
#   1. Downloads nabitab.exe from the latest GitHub release and checks its SHA-256.
#   2. Runs "nabitab install": copies it to %USERPROFILE%\.nabitab and registers it with Chrome.
#   3. Runs "nabitab connect all": adds Nabitab to every installed AI agent (config files are backed up).
#   4. Until the Chrome Web Store listing is live, unpacks the extension to %USERPROFILE%\.nabitab\extension.
# Source: https://github.com/teach97/nabitab

& {
  $ErrorActionPreference = 'Stop'
  $ProgressPreference = 'SilentlyContinue'
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

  # Set this to the Chrome Web Store page once the listing is live.
  $storeUrl = ''
  # NABITAB_RELEASE_BASE is only for testing the script against local files.
  $base = if ($env:NABITAB_RELEASE_BASE) { $env:NABITAB_RELEASE_BASE } else { 'https://github.com/teach97/nabitab/releases/latest/download' }
  $home_ = Join-Path $env:USERPROFILE '.nabitab'
  $tmp = Join-Path $env:TEMP ('nabitab-' + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $tmp | Out-Null

  try {
    Write-Host 'Nabitab: downloading the helper...'
    Invoke-WebRequest "$base/SHA256SUMS.txt" -OutFile "$tmp\SHA256SUMS.txt" -UseBasicParsing
    Invoke-WebRequest "$base/nabitab.exe" -OutFile "$tmp\nabitab.exe" -UseBasicParsing
    $sums = Get-Content "$tmp\SHA256SUMS.txt"
    $want = (($sums | Where-Object { $_ -match 'nabitab\.exe\s*$' }) -split '\s+')[0]
    $got = (Get-FileHash "$tmp\nabitab.exe" -Algorithm SHA256).Hash
    if (-not $want -or $got -ne $want) { throw 'The downloaded nabitab.exe does not match the published checksum. Nothing was installed.' }

    Write-Host 'Nabitab: registering with Chrome...'
    & "$tmp\nabitab.exe" install
    if ($LASTEXITCODE -ne 0) { throw 'nabitab install failed.' }

    Write-Host 'Nabitab: connecting your AI agents...'
    & "$home_\nabitab.exe" connect all
    if ($LASTEXITCODE -ne 0) { Write-Warning 'Some agents could not be connected. Open the Nabitab panel in Chrome to connect them.' }

    Write-Host ''
    if ($storeUrl) {
      Write-Host "Last step: add the extension to Chrome -> $storeUrl"
      Start-Process $storeUrl
    } else {
      $ext = Join-Path $home_ 'extension'
      Invoke-WebRequest "$base/nabitab-extension.zip" -OutFile "$tmp\extension.zip" -UseBasicParsing
      $wantZip = (($sums | Where-Object { $_ -match 'nabitab-extension\.zip\s*$' }) -split '\s+')[0]
      if (-not $wantZip -or (Get-FileHash "$tmp\extension.zip" -Algorithm SHA256).Hash -ne $wantZip) { throw 'The downloaded extension does not match the published checksum.' }
      if (Test-Path $ext) { Remove-Item -Recurse -Force $ext }
      Expand-Archive "$tmp\extension.zip" -DestinationPath $tmp
      Move-Item (Join-Path $tmp 'nabitab-extension') $ext
      Set-Clipboard -Value $ext
      Write-Host 'Last step: load the extension in Chrome.'
      Write-Host '  1. Open chrome://extensions and turn on Developer mode.'
      Write-Host '  2. Click "Load unpacked" and choose this folder (already copied to your clipboard):'
      Write-Host "     $ext"
    }
    Write-Host 'Then restart your AI agent. Done.'
  } catch {
    Write-Host "Nabitab install failed: $($_.Exception.Message)" -ForegroundColor Red
  } finally {
    Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
  }
}
