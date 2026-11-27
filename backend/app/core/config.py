"""Runtime configuration, read from environment variables."""

import os
from dataclasses import dataclass, field


def _int(name: str, default: int) -> int:
    return int(os.getenv(name, str(default)))


@dataclass(frozen=True)
class Settings:
    app_env: str = field(default_factory=lambda: os.getenv("APP_ENV", "development"))
    db_host: str = field(default_factory=lambda: os.getenv("DB_HOST", "127.0.0.1"))
    db_port: int = field(default_factory=lambda: _int("DB_PORT", 3306))
    db_user: str = field(default_factory=lambda: os.getenv("DB_USER", "solar"))
    db_password: str = field(default_factory=lambda: os.getenv("DB_PASSWORD", ""), repr=False)
    db_name: str = field(default_factory=lambda: os.getenv("DB_NAME", "solar_site_analyzer"))
    api_key: str = field(default_factory=lambda: os.getenv("API_KEY", ""), repr=False)
    cors_origins: tuple[str, ...] = field(
        default_factory=lambda: tuple(
            o.strip()
            for o in os.getenv("CORS_ORIGINS", "http://localhost:4200").split(",")
            if o.strip()
        )
    )
    cache_ttl_seconds: int = field(default_factory=lambda: _int("CACHE_TTL_SECONDS", 60))
    max_upload_bytes: int = field(default_factory=lambda: _int("MAX_UPLOAD_BYTES", 2_000_000))

    @property
    def is_production(self) -> bool:
        return self.app_env.lower() == "production"


def get_settings() -> Settings:
    return Settings()
