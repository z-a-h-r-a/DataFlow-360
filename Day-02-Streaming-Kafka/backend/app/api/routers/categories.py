from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import require_admin
from app.core.database import get_db
from app.models.category import Category
from app.models.product import Product
from app.models.user import User
from app.schemas.catalog import (
    CategoryCreate,
    CategoryOut,
    CategoryUpdate,
    ProductOut,
)
from app.services.seed import slugify

router = APIRouter(prefix="/api/categories", tags=["categories"])


def _to_out(db: Session, category: Category) -> CategoryOut:
    count = db.scalar(
        select(func.count()).select_from(Product).where(Product.category_id == category.id)
    )
    return CategoryOut(
        id=category.id,
        name=category.name,
        slug=category.slug,
        description=category.description,
        product_count=int(count or 0),
    )


@router.get("", response_model=list[CategoryOut])
def list_categories(db: Session = Depends(get_db)) -> list[CategoryOut]:
    categories = db.scalars(select(Category).order_by(Category.name)).all()
    return [_to_out(db, c) for c in categories]


@router.get("/{category_id}", response_model=CategoryOut)
def get_category(category_id: int, db: Session = Depends(get_db)) -> CategoryOut:
    category = db.get(Category, category_id)
    if category is None:
        raise HTTPException(status_code=404, detail="Category not found")
    return _to_out(db, category)


@router.get("/{category_id}/products", response_model=list[ProductOut])
def category_products(category_id: int, db: Session = Depends(get_db)) -> list[ProductOut]:
    if db.get(Category, category_id) is None:
        raise HTTPException(status_code=404, detail="Category not found")
    products = db.scalars(
        select(Product)
        .where(Product.category_id == category_id, Product.is_active.is_(True))
        .order_by(Product.name)
    ).all()
    return [ProductOut.model_validate(p) for p in products]


@router.post("", response_model=CategoryOut, status_code=status.HTTP_201_CREATED)
def create_category(
    payload: CategoryCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> CategoryOut:
    name = payload.name.strip()
    slug = (payload.slug or slugify(name)).strip().lower()
    if db.scalar(select(Category).where(Category.name == name)):
        raise HTTPException(status_code=409, detail="Category name already exists")
    if db.scalar(select(Category).where(Category.slug == slug)):
        raise HTTPException(status_code=409, detail="Category slug already exists")
    category = Category(name=name, slug=slug, description=payload.description)
    db.add(category)
    db.commit()
    db.refresh(category)
    return _to_out(db, category)


@router.put("/{category_id}", response_model=CategoryOut)
def update_category(
    category_id: int,
    payload: CategoryUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> CategoryOut:
    category = db.get(Category, category_id)
    if category is None:
        raise HTTPException(status_code=404, detail="Category not found")
    if payload.name is not None:
        name = payload.name.strip()
        clash = db.scalar(
            select(Category).where(Category.name == name, Category.id != category_id)
        )
        if clash:
            raise HTTPException(status_code=409, detail="Category name already exists")
        category.name = name
    if payload.slug is not None:
        slug = payload.slug.strip().lower()
        clash = db.scalar(
            select(Category).where(Category.slug == slug, Category.id != category_id)
        )
        if clash:
            raise HTTPException(status_code=409, detail="Category slug already exists")
        category.slug = slug
    if payload.description is not None:
        category.description = payload.description
    db.commit()
    db.refresh(category)
    return _to_out(db, category)


@router.delete(
    "/{category_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
)
def delete_category(
    category_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> Response:
    category = db.get(Category, category_id)
    if category is None:
        raise HTTPException(status_code=404, detail="Category not found")
    count = db.scalar(
        select(func.count()).select_from(Product).where(Product.category_id == category_id)
    )
    if count:
        raise HTTPException(
            status_code=409,
            detail=f"Category still has {count} product(s); reassign or delete them first",
        )
    db.delete(category)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
