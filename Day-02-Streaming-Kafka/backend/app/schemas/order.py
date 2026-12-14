from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class CheckoutRequest(BaseModel):
    shipping_name: str = Field(min_length=1, max_length=200)
    shipping_address: str = Field(min_length=1, max_length=300)
    shipping_city: str = Field(min_length=1, max_length=120)
    shipping_country: str = Field(min_length=1, max_length=120)
    notes: str | None = Field(default=None, max_length=1000)


class OrderItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    product_id: int | None = None
    product_name: str
    category_name: str
    unit_price: float
    quantity: int
    line_total: float


class OrderOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    order_number: str
    status: str
    subtotal: float
    total_amount: float
    shipping_name: str
    shipping_address: str
    shipping_city: str
    shipping_country: str
    notes: str | None = None
    created_at: datetime
    updated_at: datetime
    item_count: int = 0


class OrderDetail(OrderOut):
    items: list[OrderItemOut] = []


class AdminOrderOut(OrderOut):
    customer_id: int
    customer_email: str
    customer_name: str


class AdminOrderDetail(AdminOrderOut):
    items: list[OrderItemOut] = []


class OrderStatusUpdate(BaseModel):
    status: str = Field(min_length=1, max_length=20)
