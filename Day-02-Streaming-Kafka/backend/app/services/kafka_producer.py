"""Thin wrapper around confluent-kafka's Producer with JSON serialization."""

from __future__ import annotations

import json
import logging
import threading

from confluent_kafka import Producer

from app.core.config import settings

logger = logging.getLogger(__name__)


class EventProducer:
    def __init__(self, client_id: str = "streampulse-outbox") -> None:
        self._delivery_errors: dict[str, str] = {}
        self._lock = threading.Lock()
        self._producer = Producer(
            {
                "bootstrap.servers": settings.kafka_bootstrap_servers,
                "client.id": client_id,
                "enable.idempotence": True,
                "acks": "all",
                "retries": 8,
                "max.in.flight.requests.per.connection": 5,
                "linger.ms": 10,
                "socket.timeout.ms": 10000,
            }
        )

    def _on_delivery(self, key: str, err, _msg) -> None:
        if err is not None:
            with self._lock:
                self._delivery_errors[key] = str(err)

    def publish(self, topic: str, key: str, event: dict) -> None:
        payload = json.dumps(event, separators=(",", ":"), default=str).encode("utf-8")
        self._producer.produce(
            topic=topic,
            key=key.encode("utf-8"),
            value=payload,
            on_delivery=lambda err, msg: self._on_delivery(key, err, msg),
        )
        self._producer.poll(0)

    def flush(self, timeout: float = 10.0) -> int:
        return self._producer.flush(timeout)

    def take_errors(self) -> dict[str, str]:
        with self._lock:
            errors = dict(self._delivery_errors)
            self._delivery_errors.clear()
            return errors


_producer: EventProducer | None = None


def get_producer() -> EventProducer:
    global _producer
    if _producer is None:
        _producer = EventProducer()
    return _producer
