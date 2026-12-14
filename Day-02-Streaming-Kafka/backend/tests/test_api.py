"""End-to-end API tests against an isolated SQLite database."""

import os

from sqlalchemy import select

from app.core.database import SessionLocal
from app.models.order import Order
from app.models.outbox import OutboxEvent


def test_health(client):
    response = client.get("/api/monitoring/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["checks"]["database"] is True


def test_root(client):
    response = client.get("/")
    assert response.status_code == 200
    assert response.json()["service"]


def test_register_login_and_profile(client):
    email = "flow-%s@test.io" % os.urandom(4).hex()
    register = client.post(
        "/api/auth/register",
        json={"email": email, "password": "Customer12345!", "full_name": "Flow User"},
    )
    assert register.status_code == 201
    token = register.json()["access_token"]
    headers = {"Authorization": "Bearer " + token}

    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["email"] == email
    assert me.json()["role"] == "CUSTOMER"

    login = client.post(
        "/api/auth/login", json={"email": email, "password": "Customer12345!"}
    )
    assert login.status_code == 200
    assert login.json()["user"]["email"] == email


def test_duplicate_registration_rejected(client):
    email = "dupe-%s@test.io" % os.urandom(4).hex()
    body = {"email": email, "password": "Customer12345!", "full_name": "Dupe"}
    assert client.post("/api/auth/register", json=body).status_code == 201
    second = client.post("/api/auth/register", json=body)
    assert second.status_code in (400, 409)
    assert "exists" in second.json()["detail"].lower()


def test_invalid_login(client):
    response = client.post(
        "/api/auth/login",
        json={"email": "admin@test.io", "password": "wrong-password"},
    )
    assert response.status_code == 401


def test_catalog_lists_seeded_product(client):
    response = client.get("/api/products")
    assert response.status_code == 200
    body = response.json()
    assert body["total"] >= 1
    names = [p["name"] for p in body["items"]]
    assert "Test Widget" in names


def test_admin_routes_require_admin(client, customer_headers):
    anonymous = client.get("/api/admin/dashboard")
    assert anonymous.status_code == 401
    forbidden = client.get("/api/admin/dashboard", headers=customer_headers)
    assert forbidden.status_code == 403


def test_admin_dashboard(client, admin_headers):
    response = client.get("/api/admin/dashboard", headers=admin_headers)
    assert response.status_code == 200
    body = response.json()
    assert body["total_products"] >= 1
    assert "recent_orders" in body


def test_cart_checkout_emits_outbox(client, customer_headers):
    add = client.post(
        "/api/cart/items",
        headers=customer_headers,
        json={"product_id": 1, "quantity": 2},
    )
    assert add.status_code == 201, add.text
    assert add.json()["item_count"] == 2
    assert add.json()["total"] == 25.0

    checkout = client.post(
        "/api/orders",
        headers=customer_headers,
        json={
            "shipping_name": "Test Buyer",
            "shipping_address": "1 Test Street",
            "shipping_city": "Paris",
            "shipping_country": "France",
            "notes": "unit test",
        },
    )
    assert checkout.status_code == 201, checkout.text
    order = checkout.json()
    assert order["total_amount"] == 25.0
    assert len(order["items"]) == 1

    db = SessionLocal()
    try:
        events = db.scalars(
            select(OutboxEvent).where(OutboxEvent.aggregate_id == str(order["id"]))
        ).all()
        assert any(e.event_type == "ORDER_CREATED" for e in events)
        assert all(e.status == "PENDING" for e in events)

        stored = db.get(Order, order["id"])
        assert stored is not None
        assert float(stored.total_amount) == 25.0
    finally:
        db.close()


def test_order_lifecycle_and_status_event(client, customer_headers, admin_headers):
    client.post(
        "/api/cart/items",
        headers=customer_headers,
        json={"product_id": 1, "quantity": 1},
    )
    checkout = client.post(
        "/api/orders",
        headers=customer_headers,
        json={
            "shipping_name": "Lifecycle",
            "shipping_address": "2 Test Street",
            "shipping_city": "Lyon",
            "shipping_country": "France",
        },
    )
    assert checkout.status_code == 201
    order_id = checkout.json()["id"]

    confirmed = client.patch(
        "/api/admin/orders/%s/status" % order_id,
        headers=admin_headers,
        json={"status": "CONFIRMED"},
    )
    assert confirmed.status_code == 200, confirmed.text
    assert confirmed.json()["status"] == "CONFIRMED"

    processing = client.patch(
        "/api/admin/orders/%s/status" % order_id,
        headers=admin_headers,
        json={"status": "PROCESSING"},
    )
    assert processing.status_code == 200, processing.text
    assert processing.json()["status"] == "PROCESSING"

    shipped = client.patch(
        "/api/admin/orders/%s/status" % order_id,
        headers=admin_headers,
        json={"status": "SHIPPED"},
    )
    assert shipped.status_code == 200, shipped.text
    assert shipped.json()["status"] == "SHIPPED"

    invalid = client.patch(
        "/api/admin/orders/%s/status" % order_id,
        headers=admin_headers,
        json={"status": "PENDING"},
    )
    assert invalid.status_code == 400

    db = SessionLocal()
    try:
        events = db.scalars(
            select(OutboxEvent).where(OutboxEvent.aggregate_id == str(order_id))
        ).all()
        types = {e.event_type for e in events}
        assert "ORDER_CONFIRMED" in types
        assert "ORDER_PROCESSING" in types
        assert "ORDER_SHIPPED" in types
    finally:
        db.close()


def test_empty_cart_checkout_rejected(client, customer_headers):
    response = client.post(
        "/api/orders",
        headers=customer_headers,
        json={
            "shipping_name": "Empty",
            "shipping_address": "3 Test Street",
            "shipping_city": "Nice",
            "shipping_country": "France",
        },
    )
    assert response.status_code == 400


def test_monitoring_requires_admin(client, customer_headers, admin_headers):
    assert client.get("/api/monitoring/overview").status_code == 401
    assert (
        client.get("/api/monitoring/overview", headers=customer_headers).status_code
        == 403
    )
    response = client.get("/api/monitoring/counts", headers=admin_headers)
    assert response.status_code == 200
    assert response.json()["users"] >= 1
