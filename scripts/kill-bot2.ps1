$procs = Get-Process node -ErrorAction SilentlyContinue
$found = $false
foreach ($p in $procs) {
    try {
        $cmd = $p.CommandLine
        if ($cmd -and ($cmd -like "*telegram-bot*" -or $cmd -like "*dist\index.js*")) {
            Write-Host "Killing PID $($p.Id): $cmd"
            Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
            $found = $true
        }
    } catch {}
}
if (-not $found) {
    Write-Host "No telegram bot process found by CommandLine. Killing all node processes except API server."
    foreach ($p in $procs) {
        try {
            $cmd = $p.CommandLine
            if ($cmd -and $cmd -like "*api-server*") {
                Write-Host "Keeping API server PID $($p.Id)"
            } else {
                Write-Host "Killing PID $($p.Id)"
                Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
            }
        } catch {
            Write-Host "Killing PID $($p.Id) (no CommandLine)"
            Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
        }
    }
}
Write-Host "Done"
