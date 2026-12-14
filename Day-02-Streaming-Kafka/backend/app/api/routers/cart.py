from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.cart import Cart, CartItem
from app.models.product import Product
from app.models.user import User
from app.schemas.cart import AddCartItemRequest, CartOut, UpdateCartItemRequest
from app.services.presenters import cart_to_schema

router = APIRouter(prefix="/api/cart", tags=["cart"])


def _cart_query():
    return select(Cart).options(
        selectinload(Cart.items)
        .selectinload(CartItem.product)
        .selectinload(Product.category)
    )


def _load_cart(db: Session, user: User) -> Cart:
    cart = db.scalar(_cart_query().where(Cart.user_id == user.id))
    if cart is None:
        cart = Cart(user_id=user.id)
        db.add(cart)
        db.commit()
        cart = db.scalar(_cart_query().where(Cart.user_id == user.id))
    return cart


@router.get("", response_model=CartOut)
def get_cart(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> CartOut:
    cart = _load_cart(db, user)
    return cart_to_schema(cart)


@router.post("/items", response_model=CartOut, status_code=201)
def add_item(
    payload: AddCartItemRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CartOut:
    cart = _load_cart(db, user)
    product = db.scalar(
        select(Product)
        .where(Product.id == payload.product_id)
        .options(selectinload(Product.category))
    )
    if product is None or not product.is_active:
        raise HTTPException(status_code=404, detail="Product not available")

    existing = next((item for item in cart.items if item.product_id == product.id), None)
    desired = (existing.quantity if existing else 0) + payload.quantity
    if desired > product.stock:
        raise HTTPException(
            status_code=400,
            detail=f"Only {product.stock} unit(s) of '{product.name}' in stock",
        )

    if existing:
        existing.quantity = desired
    else:
        db.add(CartItem(cart_id=cart.id, product_id=product.id, quantity=payload.quantity))
    db.commit()
    db.expire_all()
    return cart_to_schema(_load_cart(db, user))


@router.patch("/items/{item_id}", response_model=CartOut)
def update_item(
    item_id: int,
    payload: UpdateCartItemRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CartOut:
    cart = _load_cart(db, user)
    item = next((i for i in cart.items if i.id == item_id), None)
    if item is None:
        raise HTTPException(status_code=404, detail="Cart item not found")

    if payload.quantity == 0:
        db.delete(item)
    else:
        product = item.product
        if payload.quantity > product.stock:
            raise HTTPException(
                status_code=400,
                detail=f"Only {product.stock} unit(s) of '{product.name}' in stock",
            )
        item.quantity = payload.quantity
    db.commit()
    db.expire_all()
    return cart_to_schema(_load_cart(db, user))


@router.delete("/items/{item_id}", response_model=CartOut)
def remove_item(
    item_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CartOut:
    cart = _load_cart(db, user)
    item = next((i for i in cart.items if i.id == item_id), None)
    if item is None:
        raise HTTPException(status_code=404, detail="Cart item not found")
    db.delete(item)
    db.commit()
    db.expire_all()
    return cart_to_schema(_load_cart(db, user))


@router.delete("", response_model=CartOut)
def clear_cart(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> CartOut:
    cart = _load_cart(db, user)
    cart.items.clear()
    db.commit()
    db.expire_all()
    return cart_to_schema(_load_cart(db, user))
