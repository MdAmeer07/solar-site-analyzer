import math

import pytest

from app.domain.scoring import (
    DEFAULT_WEIGHTS,
    area_score,
    categorize,
    grid_score,
    infrastructure_score,
    score_site,
    slope_score,
    solar_score,
    validate_weights,
)


@pytest.mark.parametrize(
    ("func", "value", "expected"),
    [
        (solar_score, 2.99, 0),
        (solar_score, 3.0, 0),
        (solar_score, 4.5, 60),
        (solar_score, 5.5, 100),
        (solar_score, 6.2, 100),
        (area_score, 4999, 0),
        (area_score, 5000, 0),
        (area_score, 25000, 44.444),
        (area_score, 50000, 100),
        (grid_score, 0.5, 100),
        (grid_score, 1, 100),
        (grid_score, 8, 63.158),
        (grid_score, 20, 0),
        (grid_score, 25, 0),
        (slope_score, 0, 100),
        (slope_score, 5, 100),
        (slope_score, 8, 85),
        (slope_score, 15, 50),
        (slope_score, 18, 20),
        (slope_score, 20, 0),
        (slope_score, 25, 0),
        (infrastructure_score, 0.5, 100),
        (infrastructure_score, 1.5, 77.778),
        (infrastructure_score, 5, 0),
        (infrastructure_score, 6, 0),
    ],
)
def test_factor_scores_match_reference(func, value, expected):
    assert func(value) == pytest.approx(expected, abs=0.001)


def test_default_weights_sum_to_one():
    assert sum(DEFAULT_WEIGHTS.values()) == pytest.approx(1)


def test_reference_worked_example_scores_100_by_the_formula():
    # The reference quotes a "database score" of 87.45; its own formula gives 100.
    site = {
        "solar_irradiance_kwh": 6.2,
        "area_sqm": 95000,
        "grid_distance_km": 0.5,
        "slope_degrees": 0.8,
        "road_distance_km": 0.2,
    }
    assert score_site(site).total == 100


def test_all_sample_scores_are_in_range(sample_sites):
    assert len(sample_sites) == 50
    assert all(0 <= score_site(s).total <= 100 for s in sample_sites)


@pytest.mark.parametrize(
    "change",
    [{"solar": 0.9}, {"solar": -0.1, "area": 0.7}, {"solar": math.nan}],
)
def test_invalid_weights_are_rejected(change):
    with pytest.raises(ValueError):
        validate_weights({**DEFAULT_WEIGHTS, **change})


def test_missing_or_unknown_weight_is_rejected():
    with pytest.raises(ValueError):
        validate_weights({"solar": 1.0})
    with pytest.raises(ValueError):
        validate_weights({**DEFAULT_WEIGHTS, "wind": 0})


@pytest.mark.parametrize(
    ("score", "label"),
    [
        (100, "Excellent"),
        (80, "Excellent"),
        (79.99, "Good"),
        (60, "Good"),
        (40, "Fair"),
        (20, "Poor"),
        (19.99, "Very Poor"),
        (0, "Very Poor"),
    ],
)
def test_category_boundaries(score, label):
    assert categorize(score) == label
