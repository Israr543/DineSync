$ErrorActionPreference = 'Stop'
$demoFolder = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\.local\public-demo'))
if (!(Test-Path -LiteralPath (Join-Path $demoFolder 'running.json'))) { Write-Output 'No tunnel state found.'; return }
$state = Get-Content -Raw -LiteralPath (Join-Path $demoFolder 'running.json') | ConvertFrom-Json
$process = Get-Process -Id $state.tunnel -ErrorAction SilentlyContinue
if (!$process) {Write-Output 'The tunnel is already stopped.';return}
if ($process.Path -ne (Join-Path $demoFolder 'cloudflared.exe')) {throw 'Unexpected executable. Nothing was stopped.'}
Stop-Process -InputObject $process
Write-Output 'Public link disabled. Local DineSync is unaffected.'
