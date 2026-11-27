import csv
import io
import json

import pytest

from app.core.cache import TTLCache
from app.core.config import Settings
from app.core.errors import ForbiddenError, UnauthorizedError
from app.core.security import authorize_write
from app.domain.dataset import DatasetError, parse_sites_csv
from app.domain.export import neutralize_formula, to_csv, to_json
from app.domain.geometry import point_in_polygon, polygon_area_km2
from app.domain.statistics import summarize
from app.schemas.analysis import AnalyzeRequest
from scripts.migrate import split_statements

SQUARE = [(0, 0), (0, 1), (1, 1), (1, 0)]
HEADER = (
    "site_id,site_name,latitude,longitude,area_sqm,solar_irradiance_kwh,grid_distance_km,"
    "slope_degrees,road_distance_km,elevation_m,land_type,region\n"
)
ROW = "1,A,11,77,10000,5,2,3,1,300,Open Land,Tamil Nadu\n"
WEIGHTS = {"solar": 0.35, "area": 0.25, "grid": 0.2, "slope": 0.15, "infrastructure": 0.05}


def test_point_in_polygon():
    assert point_in_polygon(0.5, 0.5, SQUARE)
    assert not point_in_polygon(1.5, 0.5, SQUARE)


def test_polygon_area_of_one_degree_cell_at_equator():
    assert polygon_area_km2(SQUARE) == pytest.approx(12364, rel=0.01)


@pytest.mark.parametrize(
    "content",
    [
        b"",
        b"site_id,site_name\n1,A\n",
        HEADER.encode(),
        (HEADER + ROW + ROW).encode(),
        (HEADER + ROW.replace(",11,", ",111,")).encode(),
        (HEADER + ROW.replace(",5,", ",nan,")).encode(),
        (HEADER + "1,A,11\n").encode(),
        b"\xff\xfe\x00",
    ],
    ids=["empty", "columns", "no-rows", "duplicate", "latitude", "nan", "short-row", "encoding"],
)
def test_bad_datasets_are_rejected(content):
    with pytest.raises(DatasetError):
        parse_sites_csv(content)


def test_csv_with_byte_order_mark_is_accepted():
    assert parse_sites_csv(("﻿" + HEADER + ROW).encode())[0]["site_id"] == 1


def test_formula_injection_is_neutralised_but_numbers_are_untouched():
    assert neutralize_formula("=HYPERLINK(1)") == "'=HYPERLINK(1)"
    assert neutralize_formula(-3.5) == -3.5


def test_exports_round_trip(sample_sites):
    sites = [{**s, "scores": None, "total_score": None} for s in sample_sites]
    assert len(list(csv.DictReader(io.StringIO(to_csv(sites))))) == 50
    assert json.loads(to_json(sites))["count"] == 50


def test_statistics_handles_empty_input():
    summary = summarize([])
    assert summary["average_score"] is None
    assert summary["top_sites"] == []


def test_cache_expires_and_clears():
    now = [0.0]
    cache = TTLCache(10, clock=lambda: now[0])
    values = iter(range(10))
    load = lambda: next(values)  # noqa: E731
    assert cache.get_or_set("k", load) == 0
    assert cache.get_or_set("k", load) == 0
    now[0] = 11
    assert cache.get_or_set("k", load) == 1
    cache.clear()
    assert cache.get_or_set("k", load) == 2


def test_cache_does_not_keep_a_value_invalidated_during_load():
    cache = TTLCache(60)

    def stale_load():
        cache.clear()
        return "stale"

    cache.get_or_set("k", stale_load)
    assert cache.get_or_set("k", lambda: "fresh") == "fresh"


def test_write_authorisation():
    authorize_write(Settings(api_key="", app_env="development"), None)
    authorize_write(Settings(api_key="secret"), "secret")
    with pytest.raises(UnauthorizedError):
        authorize_write(Settings(api_key="secret"), "wrong")
    with pytest.raises(ForbiddenError):
        authorize_write(Settings(api_key="", app_env="production"), None)


@pytest.mark.parametrize(
    "payload",
    [
        {"weights": {**WEIGHTS, "solar": 0.9}},
        {"weights": {**WEIGHTS, "wind": 0}},
        {"weights": WEIGHTS, "polygon": [[0, 0], [1, 1]]},
        {"weights": WEIGHTS, "polygon": [[0, 0], [100, 1], [1, 1]]},
        {"weights": WEIGHTS, "site_ids": []},
    ],
)
def test_analyze_request_validation(payload):
    with pytest.raises(ValueError):
        AnalyzeRequest.model_validate(payload)


def test_analyze_request_defaults_to_preview():
    assert AnalyzeRequest.model_validate({"weights": WEIGHTS}).persist is False


def test_migration_splitter_ignores_comments():
    assert split_statements("-- a; b\nSELECT 1;\n\nSELECT 2;\n") == ["SELECT 1", "SELECT 2"]
