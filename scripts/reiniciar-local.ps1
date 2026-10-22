$ErrorActionPreference = 'Stop'
$backend = Split-Path $PSScriptRoot -Parent
$listener = Get-NetTCPConnection -State Listen -LocalPort 3000 -ErrorAction SilentlyContinue
if ($listener) {
    $backendProcess = Get-CimInstance Win32_Process -Filter "ProcessId=$($listener[0].OwningProcess)"
    $health = Invoke-RestMethod 'http://127.0.0.1:3000/api/v1/health' -TimeoutSec 3
    if ($health.service -ne 'backend-lectura' -or $backendProcess.CommandLine -notmatch 'dist[/\\]main.js') { throw 'Puerto ocupado por otro proceso' }
    Stop-Process -Id $backendProcess.ProcessId
}
$logs = Join-Path $env:LOCALAPPDATA 'LecturaTools\logs'
New-Item -ItemType Directory -Path $logs -Force | Out-Null
$env:DB_PORT = '3306'
$env:HOST = '127.0.0.1'
$env:PORT = '3000'
Start-Process -FilePath (Get-Command node.exe).Source -ArgumentList 'dist/main.js' -WorkingDirectory $backend -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logs 'student-backend.log') -RedirectStandardError (Join-Path $logs 'student-backend-error.log')
for ($attempt = 0; $attempt -lt 40; $attempt++) {
    Start-Sleep -Milliseconds 500
    try {
        $health = Invoke-RestMethod 'http://127.0.0.1:3000/api/v1/health' -TimeoutSec 1
        if ($health.service -eq 'backend-lectura') { Write-Output 'Backend de LectoAventura listo en puerto 3000, base de datos en 3306.'; exit 0 }
    } catch { }
}
throw 'El backend no respondió. Revisar logs de LecturaTools.'
