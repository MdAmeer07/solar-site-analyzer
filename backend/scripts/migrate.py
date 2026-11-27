"""Apply SQL files in database/migrations once each, in filename order.

Usage (from backend/):  python -m scripts.migrate
Statements are split on ';' at end of line, so migrations must not define
stored routines. MySQL DDL auto-commits; the scripts are written to be re-runnable.
"""

import os
import re
import time
from pathlib import Path

from app.core.config import get_settings
from app.db.connection import mysql_connect

DEFAULT_DIR = Path(__file__).resolve().parents[2] / "database" / "migrations"


def split_statements(sql: str) -> list[str]:
    without_comments = "\n".join(
        line for line in sql.splitlines() if not line.lstrip().startswith("--")
    )
    return [s.strip() for s in re.split(r";\s*(?:\n|$)", without_comments) if s.strip()]


def connect_with_retry(settings, attempts: int = 30, delay_seconds: float = 2):
    for attempt in range(1, attempts + 1):
        try:
            return mysql_connect(settings)
        except Exception as exc:
            if attempt == attempts:
                raise
            print(f"Database not ready ({type(exc).__name__}), retrying...")
            time.sleep(delay_seconds)


def main() -> None:
    directory = Path(os.getenv("MIGRATIONS_DIR", DEFAULT_DIR))
    files = sorted(directory.glob("*.sql"))
    if not files:
        raise SystemExit(f"No migration files found in {directory}")

    connection = connect_with_retry(get_settings())
    try:
        cursor = connection.cursor()
        cursor.execute(
            "CREATE TABLE IF NOT EXISTS schema_migrations ("
            "filename VARCHAR(255) PRIMARY KEY, "
            "applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)"
        )
        cursor.execute("SELECT filename FROM schema_migrations")
        applied = {row["filename"] for row in cursor.fetchall()}
        for path in files:
            if path.name in applied:
                continue
            for statement in split_statements(path.read_text(encoding="utf-8")):
                cursor.execute(statement)
            cursor.execute("INSERT INTO schema_migrations (filename) VALUES (%s)", (path.name,))
            connection.commit()
            print(f"Applied {path.name}")
        print("Database is up to date")
    finally:
        connection.close()


if __name__ == "__main__":
    main()
