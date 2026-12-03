# Start the Day 01 dashboard (FastAPI backend + prebuilt React frontend).
#
# Usage:
#   ./start.ps1                # build the frontend if needed, then serve on :8000
#   ./start.ps1 -Build         # force a fresh frontend production build
#   ./start.ps1 -Install       # force reinstall of backend Python dependencies
#   ./start.ps1 -NoBrowser     # do not open the browser automatically
#   ./start.ps1 -Port 8010     # serve on a different port

param(
    [switch]$Build,
    [switch]$Install,
    [switch]$NoBrowser,
    [int]$Port = 8000
)

$ErrorActionPreference = "Stop"
$webapp = $PSScriptRoot
$repo = Split-Path $webapp -Parent
$project = Join-Path $repo "Day-01-ELT-dbt"
$backend = Join-Path $webapp "backend"
$frontend = Join-Path $webapp "frontend"
$distIndex = Join-Path $frontend "dist\index.html"
$python = Join-Path $project ".venv\Scripts\python.exe"

if (-not (Test-Path $python)) {
    throw "Python venv not found at $python. Run the Day-01 setup first: ./run.ps1 setup"
}

$fastapiOk = & $python -c "import importlib.util,sys; sys.exit(0 if importlib.util.find_spec('fastapi') else 1)"
if ($Install -or $LASTEXITCODE -ne 0) {
    Write-Host "Installing backend dependencies..." -ForegroundColor Cyan
    & $python -m pip install -r (Join-Path $backend "requirements.txt")
}

$needBuild = $Build -or -not (Test-Path $distIndex)
if ($needBuild) {
    if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
        throw "npm was not found. Install Node.js 20+ or build the frontend elsewhere."
    }
    if (-not (Test-Path (Join-Path $frontend "node_modules"))) {
        Write-Host "Installing frontend dependencies..." -ForegroundColor Cyan
        Push-Location $frontend
        try { npm install } finally { Pop-Location }
    }
    Write-Host "Building frontend (production)..." -ForegroundColor Cyan
    Push-Location $frontend
    try { npm run build } finally { Pop-Location }
}

$env:DAY01_PROJECT_DIR = $project
$url = "http://127.0.0.1:$Port"

Write-Host ""
Write-Host "DataFlow 360 — ELT Control Center" -ForegroundColor Green
Write-Host "  App:     $url" -ForegroundColor Green
Write-Host "  API:     $url/api/health" -ForegroundColor DarkGray
Write-Host "  Swagger: $url/docs" -ForegroundColor DarkGray
Write-Host "  dbt:     $url/api/docs (markdown) · use ./run.ps1 serve for dbt docs on :8082" -ForegroundColor DarkGray
Write-Host ""

if (-not $NoBrowser) {
    Start-Job -ScriptBlock {
        param($target)
        Start-Sleep -Seconds 3
        Start-Process $target
    } -ArgumentList $url | Out-Null
}

Push-Location $backend
try {
    & $python -m uvicorn app.main:app --host 127.0.0.1 --port $Port
}
finally {
    Pop-Location
    Get-Job | Where-Object { $_.State -ne "Completed" } | Remove-Job -Force -ErrorAction SilentlyContinue
}
