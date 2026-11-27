"""Test fixtures.

Integration tests run the real repository SQL against SQLite, using a schema
derived from the real MySQL migrations. This needs no database server. It does
not replace the MySQL smoke test in CI.
"""

import re
import sqlite3
from pathlib import Path

import pytest

from app.core.cache import TTLCache
from app.domain.dataset import parse_sites_csv
from app.repositories.site_repository import SiteRepository
from app.services.analysis_service import AnalysisService
from app.services.site_service import SiteService
from scripts.migrate import split_statements

ROOT = Path(__file__).resolve().parents[2]
SAMPLE_CSV = ROOT / "backend" / "data" / "solar_sites_data.csv"


def to_sqlite(statement: str) -> str:
    statement = re.sub(r"\s+COMMENT\s+'[^']*'", "", statement)
    statement = re.sub(r",\s*INDEX\s+\w+\s*\([^)]*\)", "", statement)
    statement = re.sub(r"\)\s*ENGINE=.*$", ")", statement, flags=re.S)
    statement = statement.replace("INT PRIMARY KEY AUTO_INCREMENT", "INTEGER PRIMARY KEY")
    statement = statement.replace(" ON UPDATE CURRENT_TIMESTAMP", "")
    statement = statement.replace("INSERT IGNORE", "INSERT OR IGNORE")
    return statement.replace("CREATE OR REPLACE VIEW", "CREATE VIEW IF NOT EXISTS")


@pytest.fixture
def connect(tmp_path):
    database = tmp_path / "test.db"

    def factory():
        connection = sqlite3.connect(database)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
        return connection

    connection = factory()
    for path in sorted((ROOT / "database" / "migrations").glob("*.sql")):
        for statement in split_statements(path.read_text(encoding="utf-8")):
            connection.execute(to_sqlite(statement))
    connection.commit()
    connection.close()
    return factory


def repository(connection):
    return SiteRepository(connection, placeholder="?")


@pytest.fixture
def cache():
    return TTLCache(ttl_seconds=60)


@pytest.fixture
def analysis_service(connect, cache):
    return AnalysisService(connect, repository, cache)


@pytest.fixture
def site_service(connect, cache):
    return SiteService(connect, repository, cache)


@pytest.fixture
def sample_sites():
    return parse_sites_csv(SAMPLE_CSV.read_bytes())


@pytest.fixture
def loaded(analysis_service, sample_sites):
    analysis_service.import_sites(sample_sites)
