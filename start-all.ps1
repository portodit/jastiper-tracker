# Jastiper Tracker - Start All Services
# Run this script to start both backend and telegram bot

$ErrorActionPreference = "Stop"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  Jastiper Tracker - Starting..." -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Kill existing processes
Write-Host "[1/2] Stopping existing processes..." -ForegroundColor Yellow
$existing8082 = Get-NetTCPConnection -LocalPort 8082 -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess
$existing3000 = Get-NetTCPConnection -LocalPort 3000 -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess

if ($existing8082) {
    Stop-Process -Id $existing8082 -Force -ErrorAction SilentlyContinue
    Write-Host "  - Stopped existing backend (port 8082)" -ForegroundColor DarkGray
}
if ($existing3000) {
    Stop-Process -Id $existing3000 -Force -ErrorAction SilentlyContinue
    Write-Host "  - Stopped existing bot (port 3000)" -ForegroundColor DarkGray
}
Start-Sleep -Seconds 2

# Start Backend API Server
Write-Host "[2/2] Starting services..." -ForegroundColor Yellow
$env:PORT = "8082"

$backendDir = "C:\Users\USER\Desktop\Jastiper-Tracker\artifacts\api-server"
$botDir = "C:\Users\USER\Desktop\Jastiper-Tracker\telegram-bot"

Start-Process -FilePath "node" -ArgumentList "--enable-source-maps","dist\index.mjs" -WorkingDirectory $backendDir
Write-Host "  - Backend starting on port 8082 (HTTPS) / 8083 (HTTP)..." -ForegroundColor DarkGray

Start-Process -FilePath "node" -ArgumentList "dist\index.js" -WorkingDirectory $botDir
Write-Host "  - Telegram Bot starting on port 3000..." -ForegroundColor DarkGray

Start-Sleep -Seconds 6

# Verify
Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  Status:" -ForegroundColor Cyan

$backendUp = Get-NetTCPConnection -LocalPort 8082 -State Listen -ErrorAction SilentlyContinue
# Bot connects OUTBOUND to Telegram, check for established connection instead
$botUp = Get-NetTCPConnection -RemotePort 443 -State Established -ErrorAction SilentlyContinue | Where-Object { $_.OwningProcess -ne $null }

if ($backendUp) {
    Write-Host "  [OK] Backend API  - http://localhost:8083" -ForegroundColor Green
} else {
    Write-Host "  [!!] Backend API  - FAILED" -ForegroundColor Red
}

if ($botUp) {
    Write-Host "  [OK] Telegram Bot - Connected to Telegram" -ForegroundColor Green
} else {
    Write-Host "  [!!] Telegram Bot - FAILED" -ForegroundColor Red
}

Write-Host ""
Write-Host "  Frontend: http://localhost:8083/batch/1" -ForegroundColor White
Write-Host "========================================" -ForegroundColor Cyan

Start-Process "http://localhost:8083/batch/1"
