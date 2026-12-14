from __future__ import annotations

import shutil
import uuid
from decimal import Decimal
from pathlib import Path

from fastapi import (
    APIRouter,
    Depends,
    File,
    HTTPException,
    Query,
    Response,
    UploadFile,
    status,
)
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import require_admin
from app.core.config import settings
from app.core.database import get_db
from app.models.category import Category
from app.models.order import (
    ORDER_STATUSES,
    ORDER_TRANSITIONS,
    STATUS_EVENT_TYPES,
    Order,
    OrderItem,
)
from app.models.product import Product
from app.models.user import ROLE_CUSTOMER, User
from app.schemas.catalog import ProductCreate, ProductOut, ProductUpdate
from app.schemas.order import (
    AdminOrderDetail,
    AdminOrderOut,
    OrderStatusUpdate,
)
from app.services.events import enqueue_order_event
from app.services.presenters import admin_order_to_schema
from app.services.seed import slugify

router = APIRouter(prefix="/api/admin", tags=["admin"])

MAX_IMAGE_BYTES = 5 * 1024 * 1024


# --------------------------------------------------------------------------- #
# Dashboard
# --------------------------------------------------------------------------- #
@router.get("/dashboard")
def dashboard(
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> dict:
    total_products = db.scalar(select(func.count()).select_from(Product)) or 0
    total_categories = db.scalar(select(func.count()).select_from(Category)) or 0
    total_customers = (
        db.scalar(
            select(func.count()).select_from(User).where(User.role == ROLE_CUSTOMER)
        )
        or 0
    )
    total_orders = db.scalar(select(func.count()).select_from(Order)) or 0
    revenue = db.scalar(
        select(func.coalesce(func.sum(Order.total_amount), 0)).where(
            Order.status != "CANCELLED"
        )
    ) or Decimal("0")
    pending_orders = (
        db.scalar(select(func.count()).select_from(Order).where(Order.status == "PENDING"))
        or 0
    )
    low_stock = (
        db.scalar(
            select(func.count())
            .select_from(Product)
            .where(Product.is_active.is_(True), Product.stock < 5)
        )
        or 0
    )
    status_rows = db.execute(
        select(Order.status, func.count()).group_by(Order.status)
    ).all()
    recent = db.scalars(
        select(Order)
        .options(selectinload(Order.items), selectinload(Order.user))
        .order_by(Order.created_at.desc())
        .limit(8)
    ).all()
    return {
        "total_products": total_products,
        "total_categories": total_categories,
        "total_customers": total_customers,
        "total_orders": total_orders,
        "total_revenue": float(revenue),
        "pending_orders": pending_orders,
        "low_stock_products": low_stock,
        "orders_by_status": [{"status": s, "count": c} for s, c in status_rows],
        "recent_orders": [
            admin_order_to_schema(order).model_dump(mode="json") for order in recent
        ],
    }


# --------------------------------------------------------------------------- #
# Products
# --------------------------------------------------------------------------- #
def _load_product(db: Session, product_id: int) -> Product:
    product = db.scalar(
        select(Product)
        .where(Product.id == product_id)
        .options(selectinload(Product.category))
    )
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found")
    return product


def _validate_category(db: Session, category_id: int) -> Category:
    category = db.get(Category, category_id)
    if category is None:
        raise HTTPException(status_code=400, detail="Category does not exist")
    return category


@router.get("/products", response_model=list[ProductOut])
def list_products(
    search: str | None = Query(default=None, max_length=120),
    category_id: int | None = None,
    include_inactive: bool = True,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> list[ProductOut]:
    stmt = select(Product).options(selectinload(Product.category))
    if not include_inactive:
        stmt = stmt.where(Product.is_active.is_(True))
    if category_id is not None:
        stmt = stmt.where(Product.category_id == category_id)
    if search:
        term = f"%{search.strip()}%"
        stmt = stmt.where(or_(Product.name.ilike(term), Product.description.ilike(term)))
    products = db.scalars(stmt.order_by(Product.created_at.desc())).all()
    return [ProductOut.model_validate(p) for p in products]


@router.post("/products", response_model=ProductOut, status_code=status.HTTP_201_CREATED)
def create_product(
    payload: ProductCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> ProductOut:
    _validate_category(db, payload.category_id)
    slug = (payload.slug or slugify(payload.name)).strip().lower()
    if db.scalar(select(Product).where(Product.slug == slug)):
        raise HTTPException(status_code=409, detail="A product with this slug already exists")
    product = Product(
        name=payload.name.strip(),
        slug=slug,
        description=payload.description,
        price=payload.price,
        stock=payload.stock,
        image_url=payload.image_url,
        is_active=payload.is_active,
        category_id=payload.category_id,
    )
    db.add(product)
    db.commit()
    return ProductOut.model_validate(_load_product(db, product.id))


@router.put("/products/{product_id}", response_model=ProductOut)
def update_product(
    product_id: int,
    payload: ProductUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> ProductOut:
    product = _load_product(db, product_id)
    if payload.category_id is not None:
        _validate_category(db, payload.category_id)
        product.category_id = payload.category_id
    if payload.name is not None:
        product.name = payload.name.strip()
    if payload.description is not None:
        product.description = payload.description
    if payload.price is not None:
        product.price = payload.price
    if payload.stock is not None:
        product.stock = payload.stock
    if payload.image_url is not None:
        product.image_url = payload.image_url
    if payload.is_active is not None:
        product.is_active = payload.is_active
    if payload.slug is not None:
        slug = payload.slug.strip().lower()
        clash = db.scalar(
            select(Product).where(Product.slug == slug, Product.id != product_id)
        )
        if clash:
            raise HTTPException(status_code=409, detail="A product with this slug already exists")
        product.slug = slug
    db.commit()
    return ProductOut.model_validate(_load_product(db, product_id))


@router.patch("/products/{product_id}/status", response_model=ProductOut)
def set_product_status(
    product_id: int,
    is_active: bool,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> ProductOut:
    product = _load_product(db, product_id)
    product.is_active = is_active
    db.commit()
    return ProductOut.model_validate(_load_product(db, product_id))


@router.delete(
    "/products/{product_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
)
def delete_product(
    product_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> Response:
    product = _load_product(db, product_id)
    db.delete(product)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/products/{product_id}/image", response_model=ProductOut)
def upload_product_image(
    product_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> ProductOut:
    product = _load_product(db, product_id)
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Only image uploads are allowed")

    suffix = Path(file.filename or "image.png").suffix.lower() or ".png"
    if suffix not in {".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"}:
        raise HTTPException(status_code=400, detail="Unsupported image extension")

    target_dir = Path(settings.media_dir) / "products"
    target_dir.mkdir(parents=True, exist_ok=True)
    filename = f"{slugify(product.name)}-{uuid.uuid4().hex[:8]}{suffix}"
    target = target_dir / filename

    size = 0
    with target.open("wb") as buffer:
        while chunk := file.file.read(64 * 1024):
            size += len(chunk)
            if size > MAX_IMAGE_BYTES:
                buffer.close()
                target.unlink(missing_ok=True)
                raise HTTPException(status_code=413, detail="Image exceeds the 5 MB limit")
            buffer.write(chunk)

    product.image_url = f"/media/products/{filename}"
    db.commit()
    return ProductOut.model_validate(_load_product(db, product_id))


# --------------------------------------------------------------------------- #
# Orders
# --------------------------------------------------------------------------- #
@router.get("/orders", response_model=list[AdminOrderOut])
def list_orders(
    status_filter: str | None = Query(default=None, alias="status"),
    search: str | None = Query(default=None, max_length=120),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> list[AdminOrderOut]:
    stmt = (
        select(Order)
        .options(selectinload(Order.items), selectinload(Order.user))
        .order_by(Order.created_at.desc())
    )
    if status_filter:
        stmt = stmt.where(Order.status == status_filter.upper())
    if search:
        term = f"%{search.strip()}%"
        stmt = stmt.join(Order.user).where(
            or_(
                Order.order_number.ilike(term),
                User.email.ilike(term),
                User.full_name.ilike(term),
            )
        )
    orders = db.scalars(stmt).all()
    return [admin_order_to_schema(o) for o in orders]


@router.get("/orders/{order_id}", response_model=AdminOrderDetail)
def get_order(
    order_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> AdminOrderDetail:
    order = db.scalar(
        select(Order)
        .where(Order.id == order_id)
        .options(selectinload(Order.items), selectinload(Order.user))
    )
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    return admin_order_to_schema(order, detail=True)


@router.patch("/orders/{order_id}/status", response_model=AdminOrderDetail)
def update_order_status(
    order_id: int,
    payload: OrderStatusUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> AdminOrderDetail:
    target = payload.status.upper()
    if target not in ORDER_STATUSES:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid status. Allowed: {', '.join(ORDER_STATUSES)}",
        )
    order = db.scalar(
        select(Order)
        .where(Order.id == order_id)
        .with_for_update()
        .options(selectinload(Order.items), selectinload(Order.user))
    )
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    if target == order.status:
        return admin_order_to_schema(order, detail=True)
    allowed = ORDER_TRANSITIONS.get(order.status, set())
    if target not in allowed:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot move order from {order.status} to {target}",
        )

    if target == "CANCELLED":
        for item in order.items:
            if item.product_id is not None:
                product = db.get(Product, item.product_id)
                if product is not None:
                    product.stock += item.quantity

    order.status = target
    db.flush()
    event_type = STATUS_EVENT_TYPES.get(target, f"ORDER_{target}")
    enqueue_order_event(db, order, event_type, target)
    db.commit()

    stored = db.scalar(
        select(Order)
        .where(Order.id == order.id)
        .options(selectinload(Order.items), selectinload(Order.user))
    )
    return admin_order_to_schema(stored, detail=True)


# --------------------------------------------------------------------------- #
# Customers
# --------------------------------------------------------------------------- #
@router.get("/customers")
def list_customers(
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> list[dict]:
    rows = db.execute(
        select(
            User.id,
            User.email,
            User.full_name,
            User.created_at,
            func.count(Order.id),
            func.coalesce(func.sum(Order.total_amount), 0),
        )
        .outerjoin(Order, (Order.user_id == User.id) & (Order.status != "CANCELLED"))
        .where(User.role == ROLE_CUSTOMER)
        .group_by(User.id, User.email, User.full_name, User.created_at)
        .order_by(User.created_at.desc())
    ).all()
    return [
        {
            "id": row[0],
            "email": row[1],
            "full_name": row[2],
            "created_at": row[3].isoformat() if row[3] else None,
            "order_count": int(row[4]),
            "total_spent": float(row[5]),
        }
        for row in rows
    ]
