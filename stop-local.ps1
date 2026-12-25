$ErrorActionPreference='Stop'
$pidFile=Join-Path $PSScriptRoot 'local\service.pid'
if (Test-Path -LiteralPath $pidFile) {
    $serviceId=[int](Get-Content -LiteralPath $pidFile -Raw)
    $item=Get-CimInstance Win32_Process -Filter "ProcessId=$serviceId"
    $entry=Join-Path $PSScriptRoot 'app.py'
    if ($item -and $item.Name -eq 'python.exe' -and $item.CommandLine.Contains(('"' + $entry + '"'))) {
        Stop-Process -Id $serviceId
        Write-Output 'Glass 1 stopped.'
    } else { Write-Output 'No matching Glass 1 process.' }
}
