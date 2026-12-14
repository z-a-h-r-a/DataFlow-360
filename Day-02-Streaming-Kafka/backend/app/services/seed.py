"""Idempotent bootstrap data: admin, demo customer, categories and products."""

from __future__ import annotations

import hashlib
import html
import logging
import re
from decimal import Decimal
from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import hash_password
from app.models.cart import Cart
from app.models.category import Category
from app.models.product import Product
from app.models.user import ROLE_ADMIN, ROLE_CUSTOMER, User

logger = logging.getLogger(__name__)

CATEGORIES = [
    ("Electronics", "Computers, audio, wearables and smart devices."),
    ("Fashion", "Apparel, footwear and accessories for every season."),
    ("Home & Kitchen", "Furniture, cookware and home essentials."),
    ("Books", "Engineering, fiction and non-fiction titles."),
    ("Sports & Outdoors", "Training, hiking and outdoor gear."),
    ("Beauty", "Skincare, grooming and personal care."),
]

PRODUCTS = [
    ("Aurora Wireless Headphones", "Electronics", 129.90, 42, "Active noise cancelling over-ear headphones with 30h battery life.", "#4f46e5"),
    ("Nimbus Mechanical Keyboard", "Electronics", 89.00, 65, "Hot-swappable 75% mechanical keyboard with RGB and USB-C.", "#0ea5e9"),
    ("Pulse Smartwatch 2", "Electronics", 179.50, 30, "AMOLED smartwatch with health tracking and 10-day battery.", "#14b8a6"),
    ("Volt 65W GaN Charger", "Electronics", 39.99, 120, "Compact 65W gallium nitride charger with dual USB-C ports.", "#6366f1"),
    ("Atlas Trail Jacket", "Fashion", 149.00, 25, "Water-resistant shell jacket designed for cold-weather trails.", "#f97316"),
    ("Everyday Canvas Sneakers", "Fashion", 59.90, 80, "Breathable canvas sneakers with a cushioned insole.", "#ef4444"),
    ("Merino Crew Sweater", "Fashion", 84.00, 40, "Mid-weight merino wool sweater, temperature regulating.", "#8b5cf6"),
    ("Copper Pour-Over Kettle", "Home & Kitchen", 74.95, 35, "Gooseneck electric kettle with precise temperature control.", "#b45309"),
    ("Cast Iron Skillet 12\"", "Home & Kitchen", 45.00, 55, "Pre-seasoned cast iron skillet, oven and induction safe.", "#374151"),
    ("Linen Duvet Set", "Home & Kitchen", 119.00, 22, "Stone-washed French linen duvet cover with two pillowcases.", "#0d9488"),
    ("Streaming Systems Handbook", "Books", 54.99, 48, "Practical guide to Kafka, Spark Structured Streaming and data quality.", "#1d4ed8"),
    ("Designing Data-Intensive Apps", "Books", 62.50, 33, "Foundational book on reliable, scalable and maintainable systems.", "#7c3aed"),
    ("Summit Yoga Mat", "Sports & Outdoors", 48.00, 60, "6mm non-slip yoga mat with alignment marks.", "#059669"),
    ("Ridge 30L Daypack", "Sports & Outdoors", 89.00, 28, "Weatherproof hiking daypack with laptop sleeve.", "#d97706"),
    ("Botanical Face Serum", "Beauty", 34.50, 90, "Vitamin C and hyaluronic acid serum for daily hydration.", "#db2777"),
    ("Mineral Sunscreen SPF50", "Beauty", 27.00, 75, "Lightweight mineral sunscreen, reef-safe formula.", "#eab308"),
]

PRODUCT_IMAGES = {
    "Aurora Wireless Headphones": "/images/products/aurora-wireless-headphones.jpg",
    "Nimbus Mechanical Keyboard": "/images/products/nimbus-mechanical-keyboard.jpg",
    "Pulse Smartwatch 2": "/images/products/pulse-smartwatch-2.webp",
    "Volt 65W GaN Charger": "/images/products/volt-65w-gan-charger.jpg",
    "Atlas Trail Jacket": "/images/products/atlas-trail-jacket.jpg",
    "Everyday Canvas Sneakers": "/images/products/everyday-canvas-sneakers.jpg",
    "Merino Crew Sweater": "/images/products/merino-crew-sweater.avif",
    "Copper Pour-Over Kettle": "/images/products/copper-pour-over-kettle.jpg",
    'Cast Iron Skillet 12"': "/images/products/cast-iron-skillet-12.webp",
    "Linen Duvet Set": "/images/products/linen-duvet-set.jpg",
    "Streaming Systems Handbook": "/images/products/streaming-systems-handbook.jpg",
    "Designing Data-Intensive Apps": "/images/products/designing-data-intensive-apps.jpg",
    "Summit Yoga Mat": "/images/products/summit-yoga-mat.jpg",
    "Ridge 30L Daypack": "/images/products/ridge-30l-daypack.jpg",
    "Botanical Face Serum": "/images/products/botanical-face-serum.jpg",
    "Mineral Sunscreen SPF50": "/images/products/mineral-sunscreen-spf50.jpg",
}


def slugify(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return slug or "item"


def _write_placeholder_image(name: str, color: str) -> str:
    media_root = Path(settings.media_dir) / "products"
    media_root.mkdir(parents=True, exist_ok=True)
    slug = slugify(name)
    path = media_root / f"{slug}.svg"
    if not path.exists():
        safe = html.escape(name)
        svg = f"""<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="{color}"/>
      <stop offset="100%" stop-color="#0f172a"/>
    </linearGradient>
  </defs>
  <rect width="600" height="600" rx="24" fill="url(#g)"/>
  <circle cx="470" cy="130" r="120" fill="#ffffff" opacity="0.08"/>
  <circle cx="120" cy="500" r="170" fill="#ffffff" opacity="0.06"/>
  <text x="50%" y="50%" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-size="30" font-weight="700" fill="#ffffff">{safe}</text>
  <text x="50%" y="57%" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-size="16" fill="#e2e8f0" opacity="0.85">StreamPulse</text>
</svg>
"""
        path.write_text(svg, encoding="utf-8")
    return f"/media/products/{slug}.svg"


def _ensure_user(db: Session, email: str, password: str, full_name: str, role: str) -> User:
    user = db.scalar(select(User).where(User.email == email))
    if user:
        return user
    if not password.strip():
        raise RuntimeError(f"Configure a password before seeding the {role.lower()} account")
    user = User(
        email=email,
        full_name=full_name,
        hashed_password=hash_password(password),
        role=role,
        is_active=True,
    )
    db.add(user)
    db.flush()
    logger.info("Seeded %s user %s", role, email)
    return user


def seed_all(db: Session) -> None:
    admin = _ensure_user(
        db, settings.admin_email, settings.admin_password, "StreamPulse Admin", ROLE_ADMIN
    )
    customer = _ensure_user(
        db,
        settings.demo_customer_email,
        settings.demo_customer_password,
        "Demo Customer",
        ROLE_CUSTOMER,
    )
    if customer.cart is None and db.scalar(select(Cart).where(Cart.user_id == customer.id)) is None:
        db.add(Cart(user_id=customer.id))

    if db.scalar(select(func.count()).select_from(Category)) == 0:
        for name, description in CATEGORIES:
            db.add(Category(name=name, slug=slugify(name), description=description))
        db.flush()
        logger.info("Seeded %d categories", len(CATEGORIES))

    if db.scalar(select(func.count()).select_from(Product)) == 0:
        by_name = {c.name: c for c in db.scalars(select(Category)).all()}
        for name, category_name, price, stock, description, color in PRODUCTS:
            db.add(
                Product(
                    name=name,
                    slug=slugify(name),
                    description=description,
                    price=Decimal(str(price)),
                    stock=stock,
                    image_url=PRODUCT_IMAGES.get(name) or _write_placeholder_image(name, color),
                    is_active=True,
                    category_id=by_name[category_name].id,
                )
            )
        logger.info("Seeded %d products", len(PRODUCTS))

    demo_slugs = [slugify(name) for name, *_ in PRODUCTS]
    existing_products = db.scalars(
        select(Product).where(Product.slug.in_(demo_slugs))
    ).all()
    for product in existing_products:
        target = PRODUCT_IMAGES.get(product.name)
        if target and (not product.image_url or product.image_url.endswith(".svg")):
            product.image_url = target

    db.commit()
