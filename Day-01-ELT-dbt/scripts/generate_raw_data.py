"""Generate a reproducible synthetic e-commerce dataset (Olist-like schema).

The data mimics the public Brazilian E-Commerce (Olist) dataset so the dbt
models can be swapped to the real dataset with minimal changes. A fixed seed
guarantees byte-for-byte reproducibility.

Usage:
    python scripts/generate_raw_data.py
"""

from __future__ import annotations

import csv
import random
from datetime import datetime, timedelta
from pathlib import Path

SEED = 42
N_CUSTOMERS = 2_000
N_PRODUCTS = 500
N_SELLERS = 40
N_ORDERS = 6_000

START = datetime(2024, 1, 1, 0, 0, 0)
END = datetime(2025, 12, 28, 23, 59, 59)

SEEDS_DIR = Path(__file__).resolve().parent.parent / "seeds"

CATEGORIES = {
    "beleza_saude": "health_beauty",
    "informatica_acessorios": "computers_accessories",
    "automotivo": "auto",
    "brinquedos": "toys",
    "moveis_decoracao": "furniture_decor",
    "utilidades_domesticas": "housewares",
    "relogios_presentes": "watches_gifts",
    "telefonia": "telephony",
    "ferramentas_jardim": "garden_tools",
    "esporte_lazer": "sports_leisure",
    "perfumaria": "perfumery",
    "bebes": "baby",
    "eletrodomesticos": "home_appliances",
    "cool_stuff": "cool_stuff",
    "papelaria": "stationery",
}

STATES = [
    "SP", "RJ", "MG", "RS", "PR", "SC", "BA", "DF", "ES", "GO",
    "PE", "CE", "PA", "MT", "MA", "MS", "PB", "RN", "AL", "PI",
]

CITIES = {
    "SP": "sao paulo", "RJ": "rio de janeiro", "MG": "belo horizonte",
    "RS": "porto alegre", "PR": "curitiba", "SC": "florianopolis",
    "BA": "salvador", "DF": "brasilia", "ES": "vitoria", "GO": "goiania",
    "PE": "recife", "CE": "fortaleza", "PA": "belem", "MT": "cuiaba",
    "MA": "sao luis", "MS": "campo grande", "PB": "joao pessoa",
    "RN": "natal", "AL": "maceio", "PI": "teresina",
}

STATUS_WEIGHTS = [
    ("delivered", 0.92),
    ("shipped", 0.03),
    ("canceled", 0.02),
    ("processing", 0.02),
    ("unavailable", 0.01),
]

PAYMENT_TYPES = [
    ("credit_card", 0.72),
    ("boleto", 0.18),
    ("voucher", 0.07),
    ("debit_card", 0.03),
]


def weighted_choice(rng: random.Random, pairs):
    r = rng.random()
    cumulative = 0.0
    for value, weight in pairs:
        cumulative += weight
        if r <= cumulative:
            return value
    return pairs[-1][0]


def random_state_city(rng: random.Random) -> tuple[str, str, str]:
    state = rng.choice(STATES)
    city = CITIES.get(state, "cidade desconhecida")
    zip_code = f"{rng.randint(1000, 99999):05d}"
    return zip_code, city, state


def random_datetime(rng: random.Random) -> datetime:
    delta = (END - START).total_seconds()
    return START + timedelta(seconds=rng.uniform(0, delta))


def write_csv(name: str, header: list[str], rows: list[list]) -> None:
    SEEDS_DIR.mkdir(parents=True, exist_ok=True)
    path = SEEDS_DIR / name
    with path.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.writer(fh)
        writer.writerow(header)
        writer.writerows(rows)
    print(f"  wrote {path.name}: {len(rows)} rows")


def iso(dt: datetime | None) -> str:
    return dt.strftime("%Y-%m-%d %H:%M:%S") if dt else ""


def generate() -> None:
    rng = random.Random(SEED)

    # Customers -----------------------------------------------------------
    customers = []
    for i in range(1, N_CUSTOMERS + 1):
        zip_code, city, state = random_state_city(rng)
        customers.append(
            [f"cust_{i:05d}", f"uniq_{i:05d}", zip_code, city, state]
        )

    # Products ------------------------------------------------------------
    products = []
    categories = list(CATEGORIES.keys())
    for i in range(1, N_PRODUCTS + 1):
        products.append(
            [
                f"prod_{i:04d}",
                rng.choice(categories),
                rng.randint(20, 60),
                rng.randint(100, 2000),
                rng.randint(1, 6),
                rng.randint(100, 30_000),
                rng.randint(10, 100),
                rng.randint(2, 50),
                rng.randint(10, 80),
            ]
        )

    # Sellers -------------------------------------------------------------
    sellers = []
    for i in range(1, N_SELLERS + 1):
        zip_code, city, state = random_state_city(rng)
        sellers.append([f"seller_{i:03d}", zip_code, city, state])

    # Orders, items & payments -------------------------------------------
    product_ids = [p[0] for p in products]
    seller_ids = [s[0] for s in sellers]
    customer_ids = [c[0] for c in customers]

    orders = []
    order_items = []
    payments = []

    for i in range(1, N_ORDERS + 1):
        order_id = f"order_{i:06d}"
        customer_id = rng.choice(customer_ids)
        status = weighted_choice(rng, STATUS_WEIGHTS)
        purchase = random_datetime(rng)
        approved = purchase + timedelta(minutes=rng.randint(1, 120))

        delivered_carrier = None
        delivered_customer = None
        if status in ("delivered", "shipped"):
            delivered_carrier = purchase + timedelta(days=rng.randint(1, 5))
        if status == "delivered":
            delivered_customer = purchase + timedelta(days=rng.randint(3, 25))
        estimated = purchase + timedelta(days=rng.randint(7, 35))

        orders.append(
            [
                order_id,
                customer_id,
                status,
                iso(purchase),
                iso(approved),
                iso(delivered_carrier),
                iso(delivered_customer),
                iso(estimated),
            ]
        )

        n_items = weighted_choice(
            rng, [(1, 0.70), (2, 0.20), (3, 0.07), (4, 0.03)]
        )
        order_total = 0.0
        for j in range(1, n_items + 1):
            product_id = rng.choice(product_ids)
            seller_id = rng.choice(seller_ids)
            price = round(rng.uniform(15, 800), 2)
            freight = round(rng.uniform(5, 60), 2)
            shipping_limit = purchase + timedelta(days=rng.randint(3, 10))
            order_items.append(
                [
                    order_id,
                    j,
                    product_id,
                    seller_id,
                    iso(shipping_limit),
                    f"{price:.2f}",
                    f"{freight:.2f}",
                ]
            )
            order_total += price + freight

        order_total = round(order_total, 2)
        payment_type = weighted_choice(rng, PAYMENT_TYPES)
        installments = rng.randint(1, 12) if payment_type == "credit_card" else 1
        if rng.random() < 0.10:
            # Split payment: voucher + primary method.
            first = round(order_total * 0.4, 2)
            second = round(order_total - first, 2)
            payments.append([order_id, 1, "voucher", 1, f"{first:.2f}"])
            payments.append(
                [order_id, 2, payment_type, installments, f"{second:.2f}"]
            )
        else:
            payments.append(
                [order_id, 1, payment_type, installments, f"{order_total:.2f}"]
            )

    # Category translation ------------------------------------------------
    translation = [[pt, en] for pt, en in CATEGORIES.items()]

    write_csv(
        "raw_customers.csv",
        ["customer_id", "customer_unique_id", "customer_zip_code_prefix",
         "customer_city", "customer_state"],
        customers,
    )
    write_csv(
        "raw_products.csv",
        ["product_id", "product_category_name", "product_name_length",
         "product_description_length", "product_photos_qty",
         "product_weight_g", "product_length_cm", "product_height_cm",
         "product_width_cm"],
        products,
    )
    write_csv(
        "raw_sellers.csv",
        ["seller_id", "seller_zip_code_prefix", "seller_city", "seller_state"],
        sellers,
    )
    write_csv(
        "raw_orders.csv",
        ["order_id", "customer_id", "order_status", "order_purchase_timestamp",
         "order_approved_at", "order_delivered_carrier_date",
         "order_delivered_customer_date", "order_estimated_delivery_date"],
        orders,
    )
    write_csv(
        "raw_order_items.csv",
        ["order_id", "order_item_id", "product_id", "seller_id",
         "shipping_limit_date", "price", "freight_value"],
        order_items,
    )
    write_csv(
        "raw_payments.csv",
        ["order_id", "payment_sequential", "payment_type",
         "payment_installments", "payment_value"],
        payments,
    )
    write_csv(
        "raw_category_translation.csv",
        ["product_category_name", "product_category_name_english"],
        translation,
    )


if __name__ == "__main__":
    generate()
