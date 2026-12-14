"""Convert ORM objects into API schemas."""

from __future__ import annotations

from app.models.cart import Cart
from app.models.order import Order
from app.schemas.cart import CartItemOut, CartOut
from app.schemas.order import AdminOrderDetail, AdminOrderOut, OrderDetail, OrderItemOut, OrderOut


def cart_to_schema(cart: Cart) -> CartOut:
    items: list[CartItemOut] = []
    subtotal = 0.0
    for item in cart.items:
        product = item.product
        if product is None:
            continue
        line_total = float(product.price) * item.quantity
        subtotal += line_total
        items.append(
            CartItemOut(
                id=item.id,
                product_id=product.id,
                product_name=product.name,
                image_url=product.image_url,
                category_name=product.category.name if product.category else "",
                unit_price=float(product.price),
                quantity=item.quantity,
                line_total=round(line_total, 2),
                stock=product.stock,
                is_active=product.is_active,
            )
        )
    return CartOut(
        items=items,
        item_count=sum(item.quantity for item in items),
        subtotal=round(subtotal, 2),
        total=round(subtotal, 2),
    )


def _order_items(order: Order) -> list[OrderItemOut]:
    return [OrderItemOut.model_validate(item) for item in order.items]


def order_to_schema(order: Order, detail: bool = False) -> OrderOut:
    base = dict(
        id=order.id,
        order_number=order.order_number,
        status=order.status,
        subtotal=float(order.subtotal),
        total_amount=float(order.total_amount),
        shipping_name=order.shipping_name,
        shipping_address=order.shipping_address,
        shipping_city=order.shipping_city,
        shipping_country=order.shipping_country,
        notes=order.notes,
        created_at=order.created_at,
        updated_at=order.updated_at,
        item_count=sum(item.quantity for item in order.items),
    )
    if detail:
        return OrderDetail(**base, items=_order_items(order))
    return OrderOut(**base)


def admin_order_to_schema(order: Order, detail: bool = False) -> AdminOrderOut:
    base = dict(
        id=order.id,
        order_number=order.order_number,
        status=order.status,
        subtotal=float(order.subtotal),
        total_amount=float(order.total_amount),
        shipping_name=order.shipping_name,
        shipping_address=order.shipping_address,
        shipping_city=order.shipping_city,
        shipping_country=order.shipping_country,
        notes=order.notes,
        created_at=order.created_at,
        updated_at=order.updated_at,
        item_count=sum(item.quantity for item in order.items),
        customer_id=order.user_id,
        customer_email=order.user.email if order.user else "",
        customer_name=order.user.full_name if order.user else "",
    )
    if detail:
        return AdminOrderDetail(**base, items=_order_items(order))
    return AdminOrderOut(**base)
