param([switch]$Open)
$ErrorActionPreference = 'Stop'
$python = if ($env:GLASS_PYTHON) { $env:GLASS_PYTHON } else { Join-Path $HOME '.conda\envs\DeepSeek-OCR\python.exe' }
if (-not (Test-Path -LiteralPath $python)) { throw 'Please set GLASS_PYTHON to the full path of python.exe.' }
$env:PYTHONUTF8 = '1'
$env:GLASS_PORT = '8770'
$url = 'http://127.0.0.1:8770/'
$stateDir = Join-Path $PSScriptRoot 'local'
$env:GLASS_DATA = $stateDir
$parent = Split-Path -Parent $PSScriptRoot
if (Test-Path -LiteralPath (Join-Path $parent 'models\Qwen3-VL-2B-Instruct')) { $env:GLASS_MODELS=Join-Path $parent 'models' }
if (Test-Path -LiteralPath (Join-Path $parent 'vendor')) { $env:GLASS_VENDOR=Join-Path $parent 'vendor' }
$null = New-Item -Path $stateDir -ItemType Directory -Force
$pidFile = Join-Path $stateDir 'service.pid'
$entry = Join-Path $PSScriptRoot 'app.py'
function Test-GlassHealthRunning {
    try {
        $health = Invoke-RestMethod -Uri ($url+'api/health') -Headers @{'X-Glass'='personal'} -TimeoutSec 2
        return $health.app -eq 'glass1-memory'
    } catch {return $false}
}
if (-not (Test-GlassHealthRunning)) {
    $service = Start-Process -FilePath $python -ArgumentList @('-B','-u',('"' + $entry + '"')) -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -RedirectStandardError (Join-Path $stateDir 'error.log') -RedirectStandardOutput (Join-Path $stateDir 'service.log') -PassThru
    $service.Id | Set-Content -LiteralPath $pidFile -Encoding ASCII
    foreach ($attempt in 1..25) {
        Start-Sleep -Milliseconds 450
        if ($service.HasExited) { throw "Could not start. See local\error.log." }
        if (Test-GlassHealthRunning) {break}
    }
}
if (-not (Test-GlassHealthRunning)) {throw "No response from $url"}
Write-Output $url
if ($Open) { Start-Process -FilePath $url }

