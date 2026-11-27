"""Suitability scoring. Pure functions with no framework or database dependency.

This module is the single source of truth for the formulas in the
"Scoring Calculation Reference". Every score is on a 0-100 scale.
"""

from collections.abc import Mapping
import numpy as np
from dataclasses import dataclass

FACTORS = ("solar", "area", "grid", "slope", "infrastructure")

DEFAULT_WEIGHTS: dict[str, float] = {
    "solar": 0.35,
    "area": 0.25,
    "grid": 0.20,
    "slope": 0.15,
    "infrastructure": 0.05,
}

WEIGHT_SUM_TOLERANCE = 0.001

# (lower bound, label), checked from the highest band down.
CATEGORIES = ((80, "Excellent"), (60, "Good"), (40, "Fair"), (20, "Poor"), (0, "Very Poor"))


def solar_score(irradiance_kwh: float) -> float:
    if irradiance_kwh >= 5.5:
        return 100.0
    if irradiance_kwh < 3.0:
        return 0.0
    return (irradiance_kwh - 3.0) / 2.5 * 100


def area_score(area_sqm: float) -> float:
    if area_sqm >= 50_000:
        return 100.0
    if area_sqm < 5_000:
        return 0.0
    return (area_sqm - 5_000) / 45_000 * 100


def grid_score(distance_km: float) -> float:
    if distance_km <= 1:
        return 100.0
    if distance_km >= 20:
        return 0.0
    return 100 - (distance_km - 1) / 19 * 100


def slope_score(degrees: float) -> float:
    if degrees <= 5:
        return 100.0
    if degrees > 20:
        return 0.0
    if degrees <= 15:
        return 100 - (degrees - 5) / 10 * 50
    return 50 - (degrees - 15) / 5 * 50


def infrastructure_score(road_distance_km: float) -> float:
    if road_distance_km <= 0.5:
        return 100.0
    if road_distance_km >= 5:
        return 0.0
    return 100 - (road_distance_km - 0.5) / 4.5 * 100


# factor -> (scoring function, input column, persisted score column)
FACTOR_SPEC = {
    "solar": (solar_score, "solar_irradiance_kwh", "solar_irradiance_score"),
    "area": (area_score, "area_sqm", "area_score"),
    "grid": (grid_score, "grid_distance_km", "grid_distance_score"),
    "slope": (slope_score, "slope_degrees", "slope_score"),
    "infrastructure": (infrastructure_score, "road_distance_km", "infrastructure_score"),
}


@dataclass(frozen=True)
class SiteScore:
    scores: dict[str, float]
    total: float


def validate_weights(weights: Mapping[str, float]) -> dict[str, float]:
    """Return a clean copy of ``weights`` or raise ``ValueError``.

    All five factors are required so that a typo can never silently drop one.
    """
    missing = set(FACTORS) - set(weights)
    unknown = set(weights) - set(FACTORS)
    if missing or unknown:
        raise ValueError(
            f"Weights must contain exactly {list(FACTORS)}; "
            f"missing={sorted(missing)}, unknown={sorted(unknown)}"
        )
    clean = {name: float(weights[name]) for name in FACTORS}
    for name, value in clean.items():
        # The comparison is False for NaN, so NaN is rejected too.
        if not 0 <= value <= 1:
            raise ValueError(f"Weight '{name}' must be between 0 and 1")
    total = sum(clean.values())
    if abs(total - 1.0) > WEIGHT_SUM_TOLERANCE:
        raise ValueError(f"Weights must sum to 1.0, got {total:.4f}")
    return clean


def score_site(site: Mapping, weights: Mapping[str, float] = DEFAULT_WEIGHTS) -> SiteScore:
    """Score one site. The total uses unrounded sub-scores to avoid compounding error."""
    raw = {name: func(float(site[column])) for name, (func, column, _) in FACTOR_SPEC.items()}
    total = float(np.dot([raw[name] for name in FACTORS], [weights[name] for name in FACTORS]))
    return SiteScore(
        scores={name: round(value, 2) for name, value in raw.items()},
        total=round(min(max(total, 0.0), 100.0), 2),
    )


def categorize(score: float) -> str:
    for lower_bound, label in CATEGORIES:
        if score >= lower_bound:
            return label
    return CATEGORIES[-1][1]
