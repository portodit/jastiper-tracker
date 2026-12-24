$port = 8000
$proc = Get-NetTCPConnection -LocalPort $port -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess
if ($proc) {
    Stop-Process -Id $proc -Force -ErrorAction SilentlyContinue
    Write-Host "Killed PID $proc"
} else {
    Write-Host "No process on port $port"
}
Start-Sleep -Milliseconds 800
