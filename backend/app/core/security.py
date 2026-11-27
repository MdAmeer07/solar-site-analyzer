"""Protection for endpoints that change data."""

import hmac

from app.core.config import Settings
from app.core.errors import ForbiddenError, UnauthorizedError


def authorize_write(settings: Settings, provided_key: str | None) -> None:
    """Require the API key when configured. Production fails closed without one."""
    if not settings.api_key:
        if settings.is_production:
            raise ForbiddenError("Write operations are disabled because API_KEY is not set")
        return
    if not provided_key or not hmac.compare_digest(
        provided_key.encode(), settings.api_key.encode()
    ):
        raise UnauthorizedError("A valid X-API-Key header is required")
