from __future__ import annotations

import secrets
from datetime import datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.cart import Cart, CartItem
from app.models.order import Order, OrderItem
from app.models.product import Product
from app.models.user import ROLE_ADMIN, User
from app.schemas.order import CheckoutRequest, OrderDetail, OrderOut
from app.services.events import enqueue_order_event
from app.services.presenters import order_to_schema

router = APIRouter(prefix="/api/orders", tags=["orders"])


def _order_query():
    return select(Order).options(
        selectinload(Order.items), selectinload(Order.user)
    )


def _generate_order_number(db: Session) -> str:
    for _ in range(6):
        candidate = f"SP-{datetime.now(timezone.utc):%Y%m%d}-{secrets.token_hex(3).upper()}"
        if db.scalar(select(Order.id).where(Order.order_number == candidate)) is None:
            return candidate
    raise HTTPException(status_code=500, detail="Could not generate a unique order number")


@router.post("", response_model=OrderDetail, status_code=201)
def checkout(
    payload: CheckoutRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> OrderDetail:
    cart = db.scalar(
        select(Cart)
        .where(Cart.user_id == user.id)
        .options(
            selectinload(Cart.items)
            .selectinload(CartItem.product)
            .selectinload(Product.category)
        )
    )
    if cart is None or not cart.items:
        raise HTTPException(status_code=400, detail="Your cart is empty")

    product_ids = [item.product_id for item in cart.items]
    locked = {
        p.id: p
        for p in db.scalars(
            select(Product).where(Product.id.in_(product_ids)).with_for_update()
        ).all()
    }

    subtotal = Decimal("0.00")
    prepared: list[tuple[CartItem, Product]] = []
    for item in cart.items:
        product = locked.get(item.product_id)
        if product is None or not product.is_active:
            raise HTTPException(
                status_code=400, detail="A product in your cart is no longer available"
            )
        if item.quantity > product.stock:
            raise HTTPException(
                status_code=400,
                detail=f"Only {product.stock} unit(s) of '{product.name}' left in stock",
            )
        subtotal += Decimal(str(product.price)) * item.quantity
        prepared.append((item, product))

    order = Order(
        order_number=_generate_order_number(db),
        user_id=user.id,
        status="PENDING",
        subtotal=subtotal,
        total_amount=subtotal,
        shipping_name=payload.shipping_name.strip(),
        shipping_address=payload.shipping_address.strip(),
        shipping_city=payload.shipping_city.strip(),
        shipping_country=payload.shipping_country.strip(),
        notes=payload.notes,
    )
    db.add(order)
    db.flush()

    for item, product in prepared:
        line_total = Decimal(str(product.price)) * item.quantity
        order.items.append(
            OrderItem(
                product_id=product.id,
                product_name=product.name,
                category_name=product.category.name if product.category else "uncategorized",
                unit_price=product.price,
                quantity=item.quantity,
                line_total=line_total,
            )
        )
        product.stock -= item.quantity

    db.flush()
    enqueue_order_event(db, order, "ORDER_CREATED", "PENDING")

    cart.items.clear()
    db.commit()

    stored = db.scalar(_order_query().where(Order.id == order.id))
    return order_to_schema(stored, detail=True)


@router.get("", response_model=list[OrderOut])
def list_my_orders(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[OrderOut]:
    orders = db.scalars(
        _order_query().where(Order.user_id == user.id).order_by(Order.created_at.desc())
    ).all()
    return [order_to_schema(o) for o in orders]


@router.get("/{order_id}", response_model=OrderDetail)
def get_my_order(
    order_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> OrderDetail:
    order = db.scalar(_order_query().where(Order.id == order_id))
    if order is None or (order.user_id != user.id and user.role != ROLE_ADMIN):
        raise HTTPException(status_code=404, detail="Order not found")
    return order_to_schema(order, detail=True)


@router.post("/{order_id}/cancel", response_model=OrderDetail)
def cancel_my_order(
    order_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> OrderDetail:
    order = db.scalar(
        _order_query().where(Order.id == order_id).with_for_update()
    )
    if order is None or order.user_id != user.id:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.status not in ("PENDING", "CONFIRMED"):
        raise HTTPException(
            status_code=400, detail=f"Order in status {order.status} cannot be cancelled"
        )

    for item in order.items:
        if item.product_id is not None:
            product = db.get(Product, item.product_id)
            if product is not None:
                product.stock += item.quantity
    order.status = "CANCELLED"
    db.flush()
    enqueue_order_event(db, order, "ORDER_CANCELLED", "CANCELLED")
    db.commit()

    stored = db.scalar(_order_query().where(Order.id == order.id))
    return order_to_schema(stored, detail=True)
