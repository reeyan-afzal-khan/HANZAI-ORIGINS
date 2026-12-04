<#
.SYNOPSIS
  Runs HANZAI-ORIGINS on this machine: serves web/ and opens it in the
  default browser. Ctrl+C stops it.
.DESCRIPTION
  It runs as for development unless told otherwise: offline caching is off,
  so a reload always shows the files as they are now (http://localhost:5178).
  -Release serves it as the published site is served, with the service
  worker (http://localhost:5179). On macOS and Linux: scripts/run.sh.
.EXAMPLE
  .\scripts\run.ps1
.EXAMPLE
  .\scripts\run.ps1 -Release -Port 8080 -NoOpen
#>
param(
  [switch]$Release,
  [ValidateRange(1, 65535)][int]$Port,
  [switch]$NoOpen
)
$ErrorActionPreference = 'Stop'

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host "Node.js was not found: run .\scripts\setup.ps1 first." -ForegroundColor Red
  exit 1
}
$arguments = @((Join-Path $PSScriptRoot 'serve.mjs'), (Join-Path (Split-Path -Parent $PSScriptRoot) 'web'))
if ($Port) { $arguments += "$Port" }
if (-not $Release) { $arguments += '--dev' }
if (-not $NoOpen) { $arguments += '--open' }
& node @arguments
exit $LASTEXITCODE
