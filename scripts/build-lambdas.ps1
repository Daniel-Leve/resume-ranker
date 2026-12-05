<#
Build all Lambda artifacts from the generated, function-specific source trees.
This script never deploys or contacts AWS.
#>
param(
    [switch]$UseContainer
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

& .\.venv\Scripts\python.exe .\scripts\prepare_lambda_sources.py
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$env:TEMP = Join-Path $root 'tmp'
$env:TMP = $env:TEMP
New-Item -ItemType Directory -Force -Path $env:TEMP | Out-Null

$samArgs = @('build', '--no-cached')
if ($UseContainer) { $samArgs += '--use-container' }
& sam @samArgs
exit $LASTEXITCODE
