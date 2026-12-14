from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.api.deps import require_admin
from app.core.config import settings
from app.core.database import get_db
from app.models.order import Order
from app.models.streaming import KafkaMessage
from app.models.user import User
from app.services import monitoring as monitor

router = APIRouter(prefix="/api/monitoring", tags=["monitoring"])


@router.get("/health")
def health(db: Session = Depends(get_db)) -> dict:
    try:
        db.execute(text("SELECT 1"))
        database = True
    except Exception:  # noqa: BLE001
        database = False
    return {
        "status": "ok" if database else "degraded",
        "time": datetime.now(timezone.utc).isoformat(),
        "service": settings.app_name,
        "version": settings.version,
        "checks": {"database": database},
    }


@router.get("/overview")
def overview(
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> dict:
    return monitor.pipeline_overview(db)


@router.get("/kafka")
def kafka_detail(
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> dict:
    return monitor.kafka_overview()


@router.get("/spark")
def spark_detail(
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> dict:
    return monitor.spark_overview(db)


@router.get("/quality")
def quality_detail(
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> dict:
    return monitor.quality_overview(db)


@router.get("/storage")
def storage_detail(
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> dict:
    return monitor.storage_overview(db)


@router.get("/events")
def events(
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> list[dict]:
    return monitor.latest_events(db, limit)


@router.get("/rejections")
def rejections(
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> list[dict]:
    return monitor.recent_rejections(db, limit)


@router.get("/services")
def services(
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> list[dict]:
    return monitor.service_heartbeats(db)


@router.get("/counts")
def counts(
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> dict:
    return {
        "orders": db.scalar(select(func.count()).select_from(Order)) or 0,
        "kafka_messages": db.scalar(select(func.count()).select_from(KafkaMessage)) or 0,
        "users": db.scalar(select(func.count()).select_from(User)) or 0,
    }
