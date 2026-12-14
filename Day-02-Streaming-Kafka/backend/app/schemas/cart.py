from __future__ import annotations

from pydantic import BaseModel, Field


class CartItemOut(BaseModel):
    id: int
    product_id: int
    product_name: str
    image_url: str | None = None
    category_name: str = ""
    unit_price: float
    quantity: int
    line_total: float
    stock: int
    is_active: bool = True


class CartOut(BaseModel):
    items: list[CartItemOut]
    item_count: int
    subtotal: float
    total: float


class AddCartItemRequest(BaseModel):
    product_id: int
    quantity: int = Field(default=1, ge=1, le=999)


class UpdateCartItemRequest(BaseModel):
    quantity: int = Field(ge=0, le=999)
