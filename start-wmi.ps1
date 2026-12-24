$root = "C:\Users\Bliad\Documents\GitHub\Jastiper-Tracker"
$node = "C:\Program Files\nodejs\node.exe"

# 1. stop proses project ini (API + bot) yang sedang jalan
Get-CimInstance Win32_Process -Filter "Name='cmd.exe'" |
  Where-Object { $_.CommandLine -like "*Jastiper-Tracker*" } |
  ForEach-Object { "KILL CMD PID=$($_.ProcessId)"; Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
  Where-Object { $_.CommandLine -like "*Jastiper-Tracker*" } |
  ForEach-Object { "KILL NODE PID=$($_.ProcessId)"; Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }

# 2. tunggu port 8083 bebas
for ($i = 0; $i -lt 30; $i++) {
  if (-not (Get-NetTCPConnection -LocalPort 8083 -State Listen -ErrorAction SilentlyContinue)) { break }
  Start-Sleep -Seconds 1
}
"PORT_FREE=$(-not (Get-NetTCPConnection -LocalPort 8083 -State Listen -ErrorAction SilentlyContinue))"

# 3. API: cmd wrapper -> stdout masuk api-server.log
$r1 = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = ('cmd.exe /c "' + $root + '\run-api.cmd"'); CurrentDirectory = $root }
"API_RC=$($r1.ReturnValue) PID=$($r1.ProcessId)"

# 4. Bot: node launcher (cmd wrapper untuk bot menggantung saat dipicu via WMI)
$r2 = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = ('"' + $node + '" "' + $root + '\run-bot-launcher.mjs"'); CurrentDirectory = "$root\telegram-bot" }
"BOT_RC=$($r2.ReturnValue) PID=$($r2.ProcessId)"

Start-Sleep -Seconds 12

$c = Get-NetTCPConnection -LocalPort 8083 -State Listen -ErrorAction SilentlyContinue
if ($c) { "LISTEN_8083=PID $($c.OwningProcess)" } else { "LISTEN_8083=NONE" }
