# Convenience runner for Windows (PowerShell 7+).
# Usage: ./run.ps1 [setup|data|build|analyses|docs|serve|all]
# Note: ports 8080/8081 are used by Oracle on this machine, so docs use 8082.

param(
    [Parameter(Position = 0)]
    [ValidateSet("setup", "data", "build", "analyses", "docs", "serve", "all")]
    [string]$Task = "all"
)

$ErrorActionPreference = "Stop"
$python = ".\.venv\Scripts\python.exe"
$dbt = ".\.venv\Scripts\dbt.exe"
$env:DBT_PROFILES_DIR = "profiles"

function Invoke-Setup {
    py -3.11 -m venv .venv
    & $python -m pip install --upgrade pip
    & $python -m pip install -r requirements.txt
    & $dbt deps
}

function Invoke-Data { & $python "scripts\generate_raw_data.py" }
function Invoke-Build { & $dbt build }
function Invoke-Analyses { & $python "scripts\run_analyses.py" }
function Invoke-Docs { & $dbt docs generate }
function Invoke-Serve { & $dbt docs serve --port 8082 --no-browser }

if (-not (Test-Path $python) -and $Task -ne "setup") {
    throw "Virtual environment not found. Run: ./run.ps1 setup"
}

switch ($Task) {
    "setup" { Invoke-Setup }
    "data" { Invoke-Data }
    "build" { Invoke-Build }
    "analyses" { Invoke-Analyses }
    "docs" { Invoke-Docs }
    "serve" { Invoke-Serve }
    "all" {
        Invoke-Data
        Invoke-Build
        Invoke-Analyses
        Invoke-Docs
    }
}
