# Jastiper Tracker - Start All (Port 8083)
# Backend serves both API + Frontend on port 8083
# Telegram bot also runs alongside

$ErrorActionPreference = "Stop"
$ProjectRoot = "C:\Users\Bliad\Documents\GitHub\Jastiper-Tracker"

# Kill existing processes on port 8083
Write-Host "[1/4] Stopping existing processes on port 8083..." -ForegroundColor Yellow
$existing8083 = Get-NetTCPConnection -LocalPort 8083 -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique
if ($existing8083) {
    Stop-Process -Id $existing8083 -Force -ErrorAction SilentlyContinue
    Write-Host "  - Stopped existing processes on port 8083" -ForegroundColor DarkGray
}
Start-Sleep -Seconds 2

# Step 1: Build Frontend
Write-Host "[2/4] Building frontend..." -ForegroundColor Cyan
Set-Location $ProjectRoot
pnpm --filter @workspace/jastiper-calendar run build
if ($LASTEXITCODE -ne 0) {
    Write-Host "Frontend build failed!" -ForegroundColor Red
    exit 1
}
Write-Host "  - Frontend built successfully" -ForegroundColor Green

# Step 2: Build Backend
Write-Host "[3/4] Building backend..." -ForegroundColor Cyan
Set-Location $ProjectRoot
pnpm --filter @workspace/api-server run build
if ($LASTEXITCODE -ne 0) {
    Write-Host "Backend build failed!" -ForegroundColor Red
    exit 1
}
Write-Host "  - Backend built successfully" -ForegroundColor Green

# Step 3: Start Backend API Server (serving both API + Frontend on port 8083)
Write-Host "[4/4] Starting services on port 8083..." -ForegroundColor Cyan
$env:PORT = "8083"
$env:API_PORT = "8083"
$env:NODE_ENV = "production"
$env:BASE_PATH = "/"

$backendDir = "$ProjectRoot\artifacts\api-server"
$botDir = "$ProjectRoot\telegram-bot"

# Start backend (visible window)
Start-Process -FilePath "node" -ArgumentList "--enable-source-maps", "dist\index.mjs" -WorkingDirectory $backendDir
Write-Host "  - Backend starting on port 8083 (API + Frontend) [window terbuka]" -ForegroundColor DarkGray

# Start telegram bot (visible window -可以看到 console log)
$tsxCli = "$botDir\node_modules\tsx\dist\cli.mjs"
Start-Process -FilePath "node" -ArgumentList $tsxCli, "src\index.ts" -WorkingDirectory $botDir
Write-Host "  - Telegram Bot starting [window terbuka -可以看到 status bot]" -ForegroundColor DarkGray

Start-Sleep -Seconds 5

# Verify
Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  Status:" -ForegroundColor Cyan

$backendUp = Get-NetTCPConnection -LocalPort 8083 -State Listen -ErrorAction SilentlyContinue
if ($backendUp) {
    Write-Host "  [OK] Backend + Frontend - http://localhost:8083" -ForegroundColor Green
} else {
    Write-Host "  [!!] Backend + Frontend - FAILED" -ForegroundColor Red
}

# Bot process check - now in visible window
Start-Sleep -Seconds 3
$botRunning = Get-Process node -ErrorAction SilentlyContinue | Where-Object { $_.StartTime -gt (Get-Date).AddMinutes(-2) }
$botCount = @($botRunning).Count
if ($botRunning) {
    Write-Host "  [OK] Telegram Bot - $($botCount) node process(es) running" -ForegroundColor Green
} else {
    Write-Host "  [!!] Telegram Bot - Process may have exited" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "  Dashboard: http://localhost:8083" -ForegroundColor White
Write-Host "  API:       http://localhost:8083/api" -ForegroundColor White
Write-Host "========================================" -ForegroundColor Cyan

Start-Process "http://localhost:8083"
