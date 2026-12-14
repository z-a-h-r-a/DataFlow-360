"""Pytest fixtures: isolated SQLite database, seeded admin and catalog."""

import os
import sys
from decimal import Decimal
from pathlib import Path

TEST_DIR = Path(__file__).resolve().parent
TEST_DB = TEST_DIR / "test.db"
TEST_MEDIA = TEST_DIR / "test_media"

if TEST_DB.exists():
    TEST_DB.unlink()

os.environ["DATABASE_URL"] = "sqlite+pysqlite:///" + TEST_DB.as_posix()
os.environ["SEED_DEMO_DATA"] = "false"
os.environ["MEDIA_DIR"] = str(TEST_MEDIA)
os.environ["OUTPUTS_DIR"] = str(TEST_DIR / "test_outputs")
os.environ["ADMIN_EMAIL"] = "admin@test.io"
os.environ["ADMIN_PASSWORD"] = "Admin12345!"
os.environ["JWT_SECRET"] = "test-only-secret-that-is-at-least-32-characters"

sys.path.insert(0, str(TEST_DIR.parent))

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.core.database import Base, SessionLocal, engine  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.main import app  # noqa: E402
from app.models.category import Category  # noqa: E402
from app.models.product import Product  # noqa: E402
from app.models.user import ROLE_ADMIN, User  # noqa: E402

IDS = {}


@pytest.fixture(scope="session", autouse=True)
def database():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        admin = User(
            email="admin@test.io",
            full_name="Test Admin",
            hashed_password=hash_password("Admin12345!"),
            role=ROLE_ADMIN,
        )
        category = Category(name="Testing", slug="testing", description="Test category")
        db.add_all([admin, category])
        db.flush()
        product = Product(
            name="Test Widget",
            slug="test-widget",
            description="A widget used by the automated tests.",
            price=Decimal("12.50"),
            stock=100,
            category_id=category.id,
        )
        db.add(product)
        db.commit()
        IDS["admin_id"] = admin.id
        IDS["category_id"] = category.id
        IDS["product_id"] = product.id
    finally:
        db.close()
    yield
    Base.metadata.drop_all(bind=engine)


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture()
def admin_token(client):
    response = client.post(
        "/api/auth/login",
        json={"email": "admin@test.io", "password": "Admin12345!"},
    )
    assert response.status_code == 200, response.text
    return response.json()["access_token"]


@pytest.fixture()
def admin_headers(admin_token):
    return {"Authorization": "Bearer " + admin_token}


@pytest.fixture()
def customer_token(client):
    email = "buyer-%s@test.io" % os.urandom(4).hex()
    response = client.post(
        "/api/auth/register",
        json={
            "email": email,
            "password": "Customer12345!",
            "full_name": "Test Buyer",
        },
    )
    assert response.status_code == 201, response.text
    return response.json()["access_token"]


@pytest.fixture()
def customer_headers(customer_token):
    return {"Authorization": "Bearer " + customer_token}
