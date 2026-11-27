"""Load the sample CSV and calculate scores.

Usage (from backend/):
    python -m scripts.load_data [path.csv] [--if-empty]
"""

import argparse
from functools import partial
from pathlib import Path

from app.core.cache import TTLCache
from app.core.config import get_settings
from app.db.connection import mysql_connect, transaction
from app.domain.dataset import DatasetError, parse_sites_csv
from app.repositories.site_repository import SiteRepository
from app.services.analysis_service import AnalysisService

SAMPLE = Path(__file__).resolve().parents[1] / "data" / "solar_sites_data.csv"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv_path", nargs="?", type=Path, default=SAMPLE)
    parser.add_argument("--if-empty", action="store_true", help="skip if sites already exist")
    args = parser.parse_args()

    connect = partial(mysql_connect, get_settings())
    if args.if_empty:
        with transaction(connect) as conn:
            if SiteRepository(conn).existing_ids():
                print("Sites already loaded; nothing to do")
                return
    try:
        sites = parse_sites_csv(args.csv_path.read_bytes())
    except (OSError, DatasetError) as exc:
        details = "\n".join(getattr(exc, "errors", []))
        raise SystemExit(f"Could not load dataset: {exc}\n{details}") from exc

    summary = AnalysisService(connect, SiteRepository, TTLCache(0)).import_sites(sites)
    print(
        f"Processed {summary['processed']} sites "
        f"({summary['inserted']} inserted, {summary['updated']} updated)"
    )


if __name__ == "__main__":
    main()
