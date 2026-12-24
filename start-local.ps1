# Start both backend API and frontend on the same port (8083)
# Backend serves both the API routes and the built frontend static files

$ErrorActionPreference = "Stop"
$ProjectRoot = "C:\Users\USER\Desktop\Jastiper-Tracker"

Write-Host "Building frontend..." -ForegroundColor Cyan
Set-Location $ProjectRoot
pnpm --filter @workspace/jastiper-calendar run build

if ($LASTEXITCODE -ne 0) {
    Write-Host "Frontend build failed!" -ForegroundColor Red
    exit 1
}

Write-Host "Starting backend on port 8083 (serving both API + frontend)..." -ForegroundColor Cyan
$env:PORT = "8083"
$env:API_PORT = "8083"
$env:NODE_ENV = "production"

node artifacts/api-server/dist/index.mjs
