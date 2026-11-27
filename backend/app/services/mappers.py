"""Convert database rows (Decimal, datetime) into JSON-friendly dictionaries."""

from app.domain.dataset import REQUIRED_COLUMNS
from app.domain.scoring import FACTOR_SPEC, categorize

_FLOAT_COLUMNS = {
    "latitude",
    "longitude",
    "solar_irradiance_kwh",
    "grid_distance_km",
    "slope_degrees",
    "road_distance_km",
}


def to_site(row: dict) -> dict:
    site = {c: float(row[c]) if c in _FLOAT_COLUMNS else row[c] for c in REQUIRED_COLUMNS}
    total = row.get("total_suitability_score")
    analyzed_at = row.get("analysis_timestamp")
    site["scores"] = (
        None if total is None else {name: float(row[spec[2]]) for name, spec in FACTOR_SPEC.items()}
    )
    site["total_score"] = None if total is None else float(total)
    site["category"] = None if total is None else categorize(float(total))
    site["analyzed_at"] = None if analyzed_at is None else str(analyzed_at)
    return site
