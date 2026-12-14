"""StreamPulse FastAPI application entrypoint."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from app.api.routers import (
    admin,
    analytics,
    auth,
    cart,
    categories,
    monitoring,
    orders,
    products,
    users,
)
from app.core.config import settings, validate_auth_settings
from app.core.database import SessionLocal
from app.core.logging import configure_logging
from app.services.seed import seed_all

logger = logging.getLogger("streampulse")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    configure_logging()
    validate_auth_settings()
    try:
        Path(settings.media_dir).mkdir(parents=True, exist_ok=True)
    except OSError:
        logger.warning("Could not create media dir %s", settings.media_dir)

    if settings.seed_demo_data:
        db = SessionLocal()
        try:
            seed_all(db)
        except Exception as exc:  # noqa: BLE001 - never block startup
            db.rollback()
            logger.warning("Demo seed skipped: %s", exc)
        finally:
            db.close()
    yield


app = FastAPI(
    title=settings.app_name,
    description=(
        "Real-time e-commerce platform with a Kafka + Spark Structured "
        "Streaming pipeline and a data-engineering monitoring API."
    ),
    version=settings.version,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(users.router)
app.include_router(categories.router)
app.include_router(products.router)
app.include_router(cart.router)
app.include_router(orders.router)
app.include_router(admin.router)
app.include_router(analytics.router)
app.include_router(monitoring.router)

media_path = Path(settings.media_dir)
if media_path.exists():
    app.mount("/media", StaticFiles(directory=str(media_path)), name="media")


@app.get("/")
def root() -> JSONResponse:
    return JSONResponse(
        {
            "service": settings.app_name,
            "status": "ok",
            "version": settings.version,
            "docs": "/docs",
            "health": "/api/monitoring/health",
        }
    )


if __name__ == "__main__":  # pragma: no cover
    import uvicorn

    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)
