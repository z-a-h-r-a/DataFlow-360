# Day 01 - Modern ELT with dbt + DuckDB
# Activate the virtual environment before running these targets.

PYTHON ?= python
DBT ?= dbt
PROFILES ?= --profiles-dir profiles

.PHONY: help setup data seed build run test docs serve analyses all clean

help:
	@echo "setup      Install Python dependencies and dbt packages"
	@echo "data       (Re)generate the reproducible raw dataset in seeds/"
	@echo "seed       Load raw CSV seeds into DuckDB"
	@echo "build      Run models + tests (dbt build)"
	@echo "run        Run models only"
	@echo "test       Run tests only"
	@echo "analyses   Execute the 3 analytical queries -> outputs/"
	@echo "docs       Generate dbt docs + lineage (target/)"
	@echo "serve      Serve dbt docs + lineage on http://localhost:8082"
	@echo "all        build + analyses + docs"
	@echo "clean      Remove dbt artefacts and local DuckDB files"

setup:
	$(PYTHON) -m pip install -r requirements.txt
	$(DBT) deps

data:
	$(PYTHON) scripts/generate_raw_data.py

seed:
	$(DBT) seed $(PROFILES)

build:
	$(DBT) build $(PROFILES)

run:
	$(DBT) run $(PROFILES)

test:
	$(DBT) test $(PROFILES)

analyses:
	$(PYTHON) scripts/run_analyses.py

docs:
	$(DBT) docs generate $(PROFILES)

serve:
	$(DBT) docs serve $(PROFILES) --port 8082 --no-browser

all: build analyses docs

clean:
	$(DBT) clean
	rm -rf outputs/*.duckdb outputs/*.duckdb.wal
