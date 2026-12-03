"""Basic backend tests for the Day 01 dashboard API."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.core import config
from app.main import app

client = TestClient(app)


def test_health():
    response = client.get("/api/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert "checks" in body


def test_project_summary_documented_values():
    response = client.get("/api/project/summary")
    assert response.status_code == 200
    body = response.json()
    assert body["documented"]["models"] == 13
    assert body["documented"]["expected_checks"] == 94
    assert "live" in body


def test_docs_readme_available():
    response = client.get("/api/docs/readme")
    assert response.status_code == 200
    body = response.json()
    assert body["exists"] is True
    assert "Day 01" in body["content"]


def test_tests_results_available():
    response = client.get("/api/tests/results")
    assert response.status_code == 200
    body = response.json()
    assert "summary" in body and "tests" in body


def test_lineage_available():
    response = client.get("/api/lineage")
    assert response.status_code == 200
    body = response.json()
    assert len(body["nodes"]) > 0
    assert len(body["edges"]) > 0


def test_reject_write_query():
    response = client.post("/api/database/query", json={"sql": "delete from marts.fct_orders"})
    assert response.status_code == 400


def test_reject_stacked_statements():
    response = client.post(
        "/api/database/query",
        json={"sql": "select 1; drop table marts.fct_orders"},
    )
    assert response.status_code == 400


def test_reject_non_select():
    response = client.post("/api/database/query", json={"sql": "pragma database_list"})
    assert response.status_code == 400


@pytest.mark.skipif(not config.DB_PATH.exists(), reason="warehouse not built")
def test_safe_select_runs():
    response = client.post("/api/database/query", json={"sql": "select 1 as value"})
    assert response.status_code == 200
    body = response.json()
    assert body["rows"][0]["value"] == 1


@pytest.mark.skipif(not config.DB_PATH.exists(), reason="warehouse not built")
def test_analytics_kpis():
    response = client.get("/api/analytics/kpis")
    assert response.status_code == 200
    body = response.json()
    assert body["delivered_orders"] > 0


def test_demo_status_shape():
    response = client.get("/api/demo/status")
    assert response.status_code == 200
    body = response.json()
    assert body["state"] in {"healthy", "broken"}
    assert "can_break" in body and "can_restore" in body
