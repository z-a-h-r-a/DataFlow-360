"""Central configuration for StreamPulse.

All values come from environment variables (loaded from a local `.env` when
present). Defaults mirror `.env.example` so the stack is reproducible.
"""

from __future__ import annotations

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # Identity
    app_name: str = "StreamPulse API"
    environment: str = "development"
    version: str = "1.0.0"

    # Database
    database_url: str = (
        "postgresql+psycopg://streampulse:streampulse@localhost:5432/streampulse"
    )

    # Auth
    jwt_secret: str = ""
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 1440

    # CORS
    cors_origins: str = (
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:8088"
    )

    # Kafka
    kafka_bootstrap_servers: str = "localhost:29092"
    kafka_topic_orders: str = "orders"
    kafka_topic_order_status: str = "order-status-events"
    kafka_topic_rejected: str = "rejected-events"
    kafka_consumer_group_monitor: str = "streampulse-monitor"

    # Seed / bootstrap
    admin_email: str = "admin@streampulse.io"
    admin_password: str = ""
    seed_demo_data: bool = True
    demo_customer_email: str = "customer@streampulse.io"
    demo_customer_password: str = ""

    # Spark / storage (used by the monitor, not the API write path)
    spark_database_url: str = "jdbc:postgresql://postgres:5432/streampulse"
    spark_database_user: str = "streampulse"
    spark_database_password: str = "streampulse"
    spark_ui_url: str = "http://spark:4040"
    outputs_dir: str = "/app/outputs"
    media_dir: str = "/app/media"
    spark_checkpoint_dir: str = "/app/checkpoints"

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()


def validate_auth_settings() -> None:
    if len(settings.jwt_secret) < 32:
        raise RuntimeError("JWT_SECRET must be set to a random value of at least 32 characters")
