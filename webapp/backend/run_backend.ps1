# Start the Day 01 dashboard backend (FastAPI + uvicorn).
# Uses the existing Day-01 dbt virtual environment.
#
# Usage:
#   ./run_backend.ps1            # install deps if needed, then run
#   ./run_backend.ps1 -Install   # force reinstall of backend deps

param([switch]$Install)

$ErrorActionPreference = "Stop"
$backend = $PSScriptRoot
$project = Join-Path (Split-Path (Split-Path $backend -Parent) -Parent) "Day-01-ELT-dbt"
$python = Join-Path $project ".venv\Scripts\python.exe"

if (-not (Test-Path $python)) {
    throw "Python venv not found at $python. Run the Day-01 project setup first (./run.ps1 setup)."
}

$fastapiOk = & $python -c "import importlib.util,sys; sys.exit(0 if importlib.util.find_spec('fastapi') else 1)"
if ($Install -or $LASTEXITCODE -ne 0) {
    Write-Host "Installing backend dependencies..." -ForegroundColor Cyan
    & $python -m pip install -r (Join-Path $backend "requirements.txt")
}

$env:DAY01_PROJECT_DIR = $project
Write-Host "Starting backend on http://127.0.0.1:8000 (project: $project)" -ForegroundColor Green
Push-Location $backend
try {
    & $python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
}
finally {
    Pop-Location
}
