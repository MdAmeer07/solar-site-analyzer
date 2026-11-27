"""CSV / JSON serialisation for exported results."""

import csv
import io
import json
from collections.abc import Sequence

from app.domain.scoring import FACTORS

BASE_COLUMNS = (
    "site_id",
    "site_name",
    "latitude",
    "longitude",
    "area_sqm",
    "solar_irradiance_kwh",
    "grid_distance_km",
    "slope_degrees",
    "road_distance_km",
    "elevation_m",
    "land_type",
    "region",
)
CSV_COLUMNS = (
    BASE_COLUMNS
    + tuple(f"{name}_score" for name in FACTORS)
    + (
        "total_score",
        "category",
    )
)
_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def neutralize_formula(value):
    """Stop spreadsheet apps from executing text cells (CSV injection).

    Only strings are changed, so negative numbers stay numeric.
    """
    if isinstance(value, str) and value.startswith(_FORMULA_PREFIXES):
        return f"'{value}"
    return value


def to_csv(sites: Sequence[dict]) -> str:
    buffer = io.StringIO()
    writer = csv.DictWriter(buffer, fieldnames=CSV_COLUMNS, extrasaction="ignore")
    writer.writeheader()
    for site in sites:
        scores = site.get("scores") or {}
        row = {**site, **{f"{name}_score": scores.get(name) for name in FACTORS}}
        writer.writerow({key: neutralize_formula(row.get(key)) for key in CSV_COLUMNS})
    return buffer.getvalue()


def to_json(sites: Sequence[dict]) -> str:
    return json.dumps({"count": len(sites), "sites": list(sites)}, indent=2, ensure_ascii=False)
