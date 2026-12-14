"""Generate realistic StreamPulse traffic through the public REST API.

Each simulated shopper registers, fills a cart, checks out, and (sometimes) an
admin advances the order status. Every step goes through the real backend so
the transactional outbox, Kafka topics and Spark windows see genuine events.

Usage (host, against the nginx frontend or backend directly):

    python producer/traffic_simulator.py --base-url http://localhost:8088 \
        --customers 5 --orders 50 --interval 1.0

Pass ``--orders 0`` to run forever until Ctrl+C.
"""

import argparse
import json
import random
import sys
import time
import urllib.error
import urllib.request
import uuid

SHIPPING_NAMES = ["Ada Lovelace", "Grace Hopper", "Alan Turing", "Linus Torvalds"]
CITIES = [("Paris", "France"), ("Berlin", "Germany"), ("Madrid", "Spain"), ("Milan", "Italy")]


def call(base, path, method="GET", body=None, token=None):
    data = None if body is None else json.dumps(body).encode("utf-8")
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    request = urllib.request.Request(
        base.rstrip("/") + path, data=data, headers=headers, method=method
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            if response.status == 204:
                return None
            return json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError("%s %s -> %s: %s" % (method, path, exc.code, detail))


def login(base, email, password):
    return call(base, "/api/auth/login", "POST", {"email": email, "password": password})


def ensure_customers(base, count, password):
    customers = []
    for index in range(count):
        email = "sim-%s-%s@streampulse.io" % (index, uuid.uuid4().hex[:6])
        try:
            data = call(
                base,
                "/api/auth/register",
                "POST",
                {"email": email, "password": password, "full_name": "Sim Shopper %d" % index},
            )
            customers.append((email, password, data["access_token"]))
        except RuntimeError as exc:
            print("skip customer: %s" % exc, file=sys.stderr)
    return customers


def place_order(base, token, products):
    chosen = random.sample(products, k=min(len(products), random.randint(1, 3)))
    for product in chosen:
        quantity = random.randint(1, 2)
        call(
            base,
            "/api/cart/items",
            "POST",
            {"product_id": product["id"], "quantity": quantity},
            token,
        )
    city, country = random.choice(CITIES)
    order = call(
        base,
        "/api/orders",
        "POST",
        {
            "shipping_name": random.choice(SHIPPING_NAMES),
            "shipping_address": "%d Main Street" % random.randint(1, 250),
            "shipping_city": city,
            "shipping_country": country,
            "notes": "simulated traffic",
        },
        token,
    )
    return order


def main():
    parser = argparse.ArgumentParser(description="StreamPulse traffic simulator")
    parser.add_argument("--base-url", default="http://localhost:8088")
    parser.add_argument("--admin-email", default="admin@streampulse.io")
    parser.add_argument("--admin-password", default="Admin12345!")
    parser.add_argument("--customers", type=int, default=5)
    parser.add_argument("--orders", type=int, default=20, help="0 = run forever")
    parser.add_argument("--interval", type=float, default=1.0, help="seconds between orders")
    parser.add_argument("--customer-password", default="Customer12345!")
    parser.add_argument("--no-status", action="store_true", help="never advance order status")
    args = parser.parse_args()

    print("Authenticating admin...")
    admin = login(args.base_url, args.admin_email, args.admin_password)
    admin_token = admin["access_token"]

    products = call(args.base_url, "/api/products?page_size=100")["items"]
    if not products:
        print("No products available; seed the catalog first.", file=sys.stderr)
        return 1

    print("Creating %d simulated customers..." % args.customers)
    customers = ensure_customers(args.base_url, args.customers, args.customer_password)
    if not customers:
        print("Could not create customers.", file=sys.stderr)
        return 1

    target = args.orders if args.orders > 0 else None
    created = 0
    started = time.time()
    try:
        while target is None or created < target:
            email, _password, token = random.choice(customers)
            order = place_order(args.base_url, token, products)
            created += 1
            status_note = order["status"]

            if not args.no_status and random.random() < 0.7:
                try:
                    call(
                        args.base_url,
                        "/api/admin/orders/%s/status" % order["id"],
                        "PATCH",
                        {"status": "CONFIRMED"},
                        admin_token,
                    )
                    status_note = "CONFIRMED"
                    if random.random() < 0.5:
                        call(
                            args.base_url,
                            "/api/admin/orders/%s/status" % order["id"],
                            "PATCH",
                            {"status": "PROCESSING"},
                            admin_token,
                        )
                        status_note = "PROCESSING"
                        if random.random() < 0.5:
                            call(
                                args.base_url,
                                "/api/admin/orders/%s/status" % order["id"],
                                "PATCH",
                                {"status": "SHIPPED"},
                                admin_token,
                            )
                            status_note = "SHIPPED"
                except RuntimeError as exc:
                    print("status update failed: %s" % exc, file=sys.stderr)

            elapsed = max(0.001, time.time() - started)
            print(
                "[%d/%s] %s -> %s (%s, %.2f orders/s)"
                % (
                    created,
                    target if target else "inf",
                    email,
                    order["order_number"],
                    status_note,
                    created / elapsed,
                )
            )
            if args.interval > 0:
                time.sleep(args.interval)
    except KeyboardInterrupt:
        print("\nStopped by user.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
