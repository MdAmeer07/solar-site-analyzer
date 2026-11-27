"""SQLAlchemy-managed MySQL connection pool.

The current repository uses DB-API cursor semantics. SQLAlchemy's pooled raw
connection keeps that contract while centralising pool lifecycle and config.
ORM mappings are defined in app.db.models for future query migration.
"""
from collections.abc import Iterator
from contextlib import contextmanager
from functools import lru_cache
from sqlalchemy import create_engine
from sqlalchemy.engine import URL
from sqlalchemy.engine import Engine
from app.core.config import Settings


class _DictCursorConnection:
    """Proxy SQLAlchemy's pooled raw connection so ``cursor()`` returns DictCursor rows
    without breaking SQLAlchemy's internal tuple-based dialect initialization."""

    def __init__(self, raw_conn) -> None:
        self._conn = raw_conn

    def cursor(self, *args, **kwargs):
        if not args and "cursor" not in kwargs:
            from pymysql.cursors import DictCursor

            return self._conn.cursor(DictCursor)
        return self._conn.cursor(*args, **kwargs)

    def __getattr__(self, name: str):
        return getattr(self._conn, name)


@lru_cache(maxsize=8)
def _engine(host: str, port: int, user: str, password: str, database: str) -> Engine:
    url = URL.create(
        "mysql+pymysql",
        username=user,
        password=password,
        host=host,
        port=port,
        database=database,
        query={"charset": "utf8mb4"},
    )
    return create_engine(
        url,
        pool_pre_ping=True,
        pool_recycle=1800,
        pool_size=5,
        max_overflow=10,
        pool_timeout=30,
    )


def mysql_connect(settings: Settings, database: str | None = None):
    engine = _engine(
        settings.db_host,
        settings.db_port,
        settings.db_user,
        settings.db_password,
        database or settings.db_name,
    )
    return _DictCursorConnection(engine.raw_connection())


@contextmanager
def transaction(connect) -> Iterator:
    connection = connect()
    try:
        yield connection
        connection.commit()
    except BaseException:
        connection.rollback()
        raise
    finally:
        connection.close()
