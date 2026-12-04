<#
.SYNOPSIS
  Gets a checkout of HANZAI-ORIGINS ready on Windows.
.DESCRIPTION
  Checks for Node.js 22 or later, which every script here runs on, then
  installs the npm packages: Capacitor, which only the Android app needs.
  The web app itself needs nothing else. On macOS and Linux: scripts/setup.sh.
.EXAMPLE
  .\scripts\setup.ps1
#>
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot

function Stop-Setup([string]$Message) {
  Write-Host $Message -ForegroundColor Red
  exit 1
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Stop-Setup ("Node.js 22 or later is needed and was not found. Install it from https://nodejs.org " +
    "or with: winget install OpenJS.NodeJS.LTS - then open a new terminal and run this again.")
}
$version = (& node --version | Out-String).Trim()
$major = 0
if (-not [int]::TryParse(($version.TrimStart('v') -split '\.')[0], [ref]$major)) {
  Stop-Setup "Could not read the Node.js version ($version)."
}
if ($major -lt 22) {
  Stop-Setup "Node.js $version is too old: 22 or later is needed (winget upgrade OpenJS.NodeJS.LTS)."
}
Write-Host "Node.js $version"

if (Get-Command npm -ErrorAction SilentlyContinue) {
  Push-Location $root
  try { & npm install } finally { Pop-Location }
  if ($LASTEXITCODE) { exit $LASTEXITCODE }
} else {
  Write-Host "npm was not found, so Capacitor was not installed. The web app runs without it; the Android app needs it." -ForegroundColor Yellow
}

# Only the Android app needs these, so a missing one is reported, not fatal.
if (-not (Get-Command java -ErrorAction SilentlyContinue)) {
  Write-Host "For the Android app, also install JDK 17 (java was not found)."
}
if (-not ($env:ANDROID_HOME -or $env:ANDROID_SDK_ROOT -or (Test-Path (Join-Path $root 'android\local.properties')))) {
  Write-Host "For the Android app, also install the Android SDK and set ANDROID_HOME."
}

Write-Host "Ready. Run the app with: .\scripts\run.ps1" -ForegroundColor Green
