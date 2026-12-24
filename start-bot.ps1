$root = "C:\Users\Bliad\Documents\GitHub\Jastiper-Tracker"
$node = "C:\Program Files\nodejs\node.exe"

$r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = ('"' + $node + '" "' + $root + '\run-bot-launcher.mjs"'); CurrentDirectory = "$root\telegram-bot" }
"launcher RC=$($r.ReturnValue) PID=$($r.ProcessId)"

Start-Sleep -Seconds 14

"=== node procs ==="
Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Select-Object ProcessId,ParentProcessId,@{n='Cmd';e={$_.CommandLine.Substring(0,[Math]::Min(75,$_.CommandLine.Length))}} | Format-Table -AutoSize -Wrap
"=== bot log ==="
if (Test-Path "$root\telegram-bot\telegram-bot.log") { Get-Content "$root\telegram-bot\telegram-bot.log" -Tail 8 } else { "NO bot log" }
"=== bot err tail ==="
if (Test-Path "$root\telegram-bot\telegram-bot.err.log") { Get-Content "$root\telegram-bot\telegram-bot.err.log" -Tail 4 } else { "NO bot err log" }
