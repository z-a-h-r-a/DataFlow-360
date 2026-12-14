from __future__ import annotations

from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    slug: str
    description: str | None = None
    product_count: int = 0


class CategoryCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str | None = None
    slug: str | None = Field(default=None, max_length=140)


class CategoryUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    description: str | None = None
    slug: str | None = Field(default=None, max_length=140)


class ProductOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    slug: str
    description: str
    price: float
    stock: int
    image_url: str | None = None
    is_active: bool
    category_id: int
    category: CategoryOut | None = None
    created_at: datetime


class ProductCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: str = Field(default="", max_length=5000)
    price: Decimal = Field(gt=0, max_digits=10, decimal_places=2)
    stock: int = Field(ge=0, default=0)
    category_id: int
    image_url: str | None = Field(default=None, max_length=500)
    is_active: bool = True
    slug: str | None = Field(default=None, max_length=220)


class ProductUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=5000)
    price: Decimal | None = Field(default=None, gt=0, max_digits=10, decimal_places=2)
    stock: int | None = Field(default=None, ge=0)
    category_id: int | None = None
    image_url: str | None = Field(default=None, max_length=500)
    is_active: bool | None = None
    slug: str | None = Field(default=None, max_length=220)


class ProductList(BaseModel):
    items: list[ProductOut]
    total: int
    page: int
    page_size: int
    categories: list[CategoryOut] = []
