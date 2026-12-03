# DataFlow 360 — ELT Control Center

An interactive dashboard on top of the existing **Day 01 · Modern ELT with dbt & DuckDB** project. It does not duplicate or rewrite the pipeline: the web app reads the real dbt artifacts and queries the real DuckDB warehouse built by `Day-01-ELT-dbt`.

---

## What you get

| Page | Purpose |
| --- | --- |
| **Overview** | Project health, live KPIs, revenue trend, quality snapshot, warehouse inventory |
| **Pipeline** | Run allowlisted dbt actions (`setup`, `data`, `build`, `test`, `analytics`, `docs`, `full`) and stream logs live |
| **Data Quality** | Every dbt test parsed from `target/run_results.json`, filterable and exportable |
| **Business Analytics** | Revenue, categories, RFM segments, order status mix, delivery performance |
| **Data Lineage** | Interactive manifest graph (React Flow) and a star-schema model map |
| **Database Explorer** | Browse schemas/tables, preview rows, run read-only SQL |
| **Demo Center** | “Break it, then fix it”: inject a data defect, fail the quality gate, restore and rebuild |
| **Documentation** | Renders the project Markdown (`README`, architecture, decisions) |

---

## Architecture

```
Day-01-ELT-dbt/                     existing, untouched pipeline
  seeds/  models/  tests/  analyses/
  outputs/day01.duckdb              warehouse queried read-only
  target/manifest.json              lineage + metadata
  target/run_results.json           last build/test results
            │
            ▼
webapp/backend/  (FastAPI)
  /api/*            summary, pipeline jobs, tests, analytics,
                    lineage, database explorer, demo, docs
            │
            ▼
webapp/frontend/  (React + TypeScript + Vite + Tailwind)
  built to dist/ and served by FastAPI at the same origin
```

The backend and frontend are intentionally decoupled:

- **Backend** — FastAPI + DuckDB, Python venv reused from the dbt project.
- **Frontend** — React 18, TypeScript, Vite, Tailwind CSS, Recharts, React Flow.
- **Production** — `npm run build` emits `frontend/dist`; FastAPI serves it at `/`.
- **Development** — Vite dev server on `:5173` proxies `/api` to `:8000`.

---

## Quick start

```powershell
# From the repository root
cd webapp
./start.ps1
```

`start.ps1` will:

1. verify the Day-01 Python virtual environment,
2. install backend dependencies if missing,
3. build the frontend if `frontend/dist` is absent (or with `-Build`),
4. start uvicorn on `http://127.0.0.1:8000` and open the browser.

Options:

```powershell
./start.ps1 -Build        # force a fresh frontend build
./start.ps1 -Install      # force reinstall backend dependencies
./start.ps1 -NoBrowser    # do not open a browser
./start.ps1 -Port 8010    # serve on another port
```

### Manual mode (hot reload)

```powershell
# Terminal 1 — API
cd webapp/backend
./run_backend.ps1

# Terminal 2 — frontend
cd webapp/frontend
npm install      # first time only
npm run dev      # http://localhost:5173, proxies /api to :8000
```

> **Port note (Windows):** Oracle commonly occupies `8080` and `8081`. The dbt docs server from the Day-01 project uses `8082` (`./run.ps1 serve`), and this dashboard uses `8000`. This avoids the `Access Error: 404` seen when dbt docs was started on a taken port.

---

## Prerequisites

- Completed **Day 01** build: `Day-01-ELT-dbt/outputs/day01.duckdb` and `target/` exist.
  If not: `cd Day-01-ELT-dbt; ./run.ps1 all`
- Python 3.11 venv at `Day-01-ELT-dbt/.venv` (dbt + DuckDB installed).
- Node.js 20+ and npm (only to build/serve the frontend).

---

## API reference

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | API, project and database readiness |
| `GET` | `/api/project/summary` | Manifest metadata, live KPIs, last run summary |
| `GET` | `/api/pipeline/status` | Busy state, stages, recent jobs |
| `POST` | `/api/pipeline/{action}` | Start an allowlisted action |
| `GET` | `/api/jobs/{id}?since=` | Job status and incremental logs |
| `GET` | `/api/tests/results` | Parsed dbt test results |
| `GET` | `/api/analytics/{kpis,revenue,categories,rfm,order-status,delivery}` | Live marts queries |
| `GET` | `/api/lineage` | Manifest graph + star schema |
| `GET` | `/api/database/tables` | Warehouse relations |
| `GET` | `/api/database/table/{schema}/{name}` | Schema + row preview |
| `POST` | `/api/database/query` | Read-only SQL (SELECT/WITH/SHOW/DESCRIBE/EXPLAIN) |
| `GET` | `/api/demo/status` · `POST /api/demo/{break,restore}-data` | Defect injection / recovery |
| `GET` | `/api/docs` · `/api/docs/{key}` | Markdown documentation |

Interactive API docs: `http://127.0.0.1:8000/docs`.

---

## Safety model

- **Allowlisted actions only** — no arbitrary command execution from the browser.
- **Single exclusive job slot** — one dbt process at a time, with captured logs.
- **Read-only SQL** — the explorer rejects mutating statements and caps rows/time.
- **Demo isolation** — only the synthetic seed file is modified, a backup is kept in `outputs/_demo_backup/`, and the seed is restored automatically on server startup if a demo was interrupted.
- **No secrets** — configuration is read from environment variables with safe defaults (`.env.example`).

---

## Live values vs documented benchmarks

The UI clearly separates two kinds of numbers:

- **Live** — read from DuckDB (`outputs/day01.duckdb`) and `target/run_results.json` at request time.
- **Documented** — the verified reference build from the Day-01 README: **94 checks** (13 models + 7 seeds + 74 data tests), including **4 singular tests**, generated with **seed 42**.

Data is **synthetic** (Olist-like e-commerce, fixed seed) and illustrates the pipeline, not real market activity.

---

## Demo flow (Break it, then fix it)

1. Open **Demo Center** and confirm state is `healthy`.
2. Click **Break the data** → a backup is created, the first positive item price becomes `-10.00`.
3. `dbt build` runs and fails on `assert_positive_amounts`; the quality gate turns red.
4. Click **Restore & rebuild** → the backup is copied back and `dbt build` re-runs.
5. All checks return to passing and live KPIs recover.

---

## Testing & verification

```powershell
# Backend API tests (11)
cd webapp/backend
..\..\Day-01-ELT-dbt\.venv\Scripts\python.exe -m pytest -q

# Frontend typecheck + production build
cd webapp/frontend
npm run build

# Data pipeline (from the Day-01 project)
cd Day-01-ELT-dbt
./run.ps1 build
```

Last verified on this machine: backend tests **11 passed**, frontend build succeeded, `dbt build` **PASS=94**, lineage graph **20 nodes / 23 edges**, live delivered orders **5,529**.

---

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| Dashboard KPIs are empty | Build the warehouse: Pipeline → `dbt build`, or `./run.ps1 all` in `Day-01-ELT-dbt` |
| `Access Error: 404` on dbt docs | Port conflict: use `./run.ps1 serve` (serves on `:8082`) |
| `Port 8000 already in use` | `./start.ps1 -Port 8010` |
| `npm` not found | Install Node.js 20+ or use a prebuilt `frontend/dist` |
| SQL `table not found` | Qualify by schema: `select * from marts.fct_orders` |
