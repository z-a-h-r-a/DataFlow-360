from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.database import get_db
from app.models.category import Category
from app.models.order import Order, OrderItem
from app.models.product import Product
from app.schemas.catalog import CategoryOut, ProductList, ProductOut

router = APIRouter(prefix="/api/products", tags=["products"])


@router.get("", response_model=ProductList)
def list_products(
    search: str | None = Query(default=None, max_length=120),
    category_id: int | None = None,
    sort: str = Query(default="newest", pattern="^(newest|price_asc|price_desc|name)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=100),
    db: Session = Depends(get_db),
) -> ProductList:
    stmt = select(Product).where(Product.is_active.is_(True))
    if category_id is not None:
        stmt = stmt.where(Product.category_id == category_id)
    if search:
        term = f"%{search.strip()}%"
        stmt = stmt.where(or_(Product.name.ilike(term), Product.description.ilike(term)))

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0

    if sort == "price_asc":
        stmt = stmt.order_by(Product.price.asc())
    elif sort == "price_desc":
        stmt = stmt.order_by(Product.price.desc())
    elif sort == "name":
        stmt = stmt.order_by(Product.name.asc())
    else:
        stmt = stmt.order_by(Product.created_at.desc())

    stmt = (
        stmt.options(selectinload(Product.category))
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    items = db.scalars(stmt).all()

    categories = db.scalars(select(Category).order_by(Category.name)).all()
    category_out = [
        CategoryOut(
            id=c.id,
            name=c.name,
            slug=c.slug,
            description=c.description,
            product_count=0,
        )
        for c in categories
    ]
    return ProductList(
        items=[ProductOut.model_validate(p) for p in items],
        total=int(total),
        page=page,
        page_size=page_size,
        categories=category_out,
    )


@router.get("/best-sellers", response_model=list[ProductOut])
def best_sellers(
    limit: int = Query(default=4, ge=1, le=24),
    db: Session = Depends(get_db),
) -> list[ProductOut]:
    sales = (
        select(
            OrderItem.product_id.label("product_id"),
            func.sum(OrderItem.quantity).label("sold"),
        )
        .join(Order, Order.id == OrderItem.order_id)
        .where(Order.status != "CANCELLED", OrderItem.product_id.is_not(None))
        .group_by(OrderItem.product_id)
        .subquery()
    )
    products = db.scalars(
        select(Product)
        .join(sales, sales.c.product_id == Product.id)
        .where(Product.is_active.is_(True))
        .options(selectinload(Product.category))
        .order_by(sales.c.sold.desc(), Product.name.asc())
        .limit(limit)
    ).all()
    return [ProductOut.model_validate(product) for product in products]


@router.get("/{product_id}", response_model=ProductOut)
def get_product(product_id: int, db: Session = Depends(get_db)) -> ProductOut:
    product = db.scalar(
        select(Product)
        .where(Product.id == product_id)
        .options(selectinload(Product.category))
    )
    if product is None or not product.is_active:
        raise HTTPException(status_code=404, detail="Product not found")
    return ProductOut.model_validate(product)
