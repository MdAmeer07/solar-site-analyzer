import pytest

from app.core.errors import NotFoundError, ValidationFailedError
from app.domain.scoring import DEFAULT_WEIGHTS
from app.repositories.site_repository import SiteFilters
from app.schemas.site import SiteDetail, SiteList

SOLAR_ONLY = {"solar": 1, "area": 0, "grid": 0, "slope": 0, "infrastructure": 0}


def count(connect, table):
    connection = connect()
    try:
        return connection.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
    finally:
        connection.close()


def test_import_is_idempotent_for_sites(analysis_service, sample_sites, connect):
    first = analysis_service.import_sites(sample_sites)
    second = analysis_service.import_sites(sample_sites)
    assert (first["inserted"], second["inserted"], second["updated"]) == (50, 0, 50)
    assert count(connect, "sites") == 50
    assert count(connect, "analysis_results") == 100  # history is kept


def test_failed_import_rolls_back_everything(analysis_service, sample_sites, connect):
    broken = [sample_sites[0], {**sample_sites[1], "latitude": 500}]  # violates CHECK
    with pytest.raises(Exception, match="CHECK"):
        analysis_service.import_sites(broken)
    assert count(connect, "sites") == 0


def test_pagination_and_default_sort(loaded, site_service):
    page = site_service.list_sites(SiteFilters(), limit=10, offset=0)
    SiteList.model_validate(page)  # response contract
    assert page["total"] == 50
    totals = [s["total_score"] for s in page["items"]]
    assert totals == sorted(totals, reverse=True)
    following = site_service.list_sites(SiteFilters(), limit=10, offset=10)
    assert not {s["site_id"] for s in page["items"]} & {s["site_id"] for s in following["items"]}


def test_filters_combine(loaded, site_service):
    filters = SiteFilters(min_score=80, max_score=99, land_type="Industrial", search="a")
    items = site_service.list_sites(filters, 100, 0)["items"]
    assert items
    assert all(
        80 <= s["total_score"] <= 99
        and s["land_type"] == "Industrial"
        and "a" in s["site_name"].lower()
        for s in items
    )


@pytest.mark.parametrize("hostile", ["%", "_", "' OR 1=1 --", "x'; DROP TABLE sites; --"])
def test_search_treats_input_as_literal_text(loaded, site_service, connect, hostile):
    assert site_service.list_sites(SiteFilters(search=hostile), 100, 0)["total"] == 0
    assert count(connect, "sites") == 50


def test_unknown_sort_column_never_reaches_sql(loaded, site_service):
    with pytest.raises(KeyError):
        site_service.list_sites(SiteFilters(sort_by="1; DROP TABLE sites"), 10, 0)


def test_inverted_score_range_is_rejected(site_service):
    with pytest.raises(ValidationFailedError):
        site_service.list_sites(SiteFilters(min_score=90, max_score=10), 10, 0)


def test_detail_breakdown_adds_up(loaded, site_service):
    detail = site_service.get_site(6)
    SiteDetail.model_validate(detail)
    assert sum(r["contribution"] for r in detail["breakdown"]) == pytest.approx(
        detail["total_score"], abs=0.03
    )
    assert detail["rank"] == 50
    assert detail["weights_used"] == DEFAULT_WEIGHTS


def test_tied_sites_share_a_rank(loaded, site_service):
    assert site_service.get_site(4)["rank"] == site_service.get_site(9)["rank"] == 1


def test_missing_site(site_service):
    with pytest.raises(NotFoundError):
        site_service.get_site(999)


def test_preview_does_not_write(loaded, analysis_service, site_service, connect):
    before = site_service.get_site(1)["total_score"]
    result = analysis_service.analyze(SOLAR_ONLY)
    assert len(result["results"]) == 50
    assert count(connect, "analysis_results") == 50
    assert site_service.get_site(1)["total_score"] == before


def test_persist_updates_results_weights_and_cache(loaded, analysis_service, site_service):
    site_service.get_statistics()  # warm the cache
    analysis_service.analyze(SOLAR_ONLY, persist=True)
    # Both runs can share a timestamp; result_id must decide which is latest.
    assert site_service.get_site(1)["total_score"] == 100
    assert analysis_service.get_weights()["weights"] == SOLAR_ONLY
    assert site_service.get_statistics()["factor_averages"]["solar"] > 0
    assert site_service.get_site(1)["weights_used"] == SOLAR_ONLY


def test_persist_rejects_a_subset(loaded, analysis_service):
    with pytest.raises(ValidationFailedError):
        analysis_service.analyze(DEFAULT_WEIGHTS, persist=True, site_ids=[1])


def test_polygon_and_id_selection(loaded, analysis_service):
    everywhere = [(10, 76), (10, 78), (12, 78), (12, 76)]
    nowhere = [(0, 0), (0, 1), (1, 1)]
    assert len(analysis_service.analyze(DEFAULT_WEIGHTS, polygon=everywhere)["results"]) == 50
    assert analysis_service.analyze(DEFAULT_WEIGHTS, polygon=nowhere)["results"] == []
    assert len(analysis_service.analyze(DEFAULT_WEIGHTS, site_ids=[1, 2])["results"]) == 2
    with pytest.raises(ValidationFailedError):
        analysis_service.analyze(DEFAULT_WEIGHTS, site_ids=[999])


def test_statistics_totals_are_consistent(loaded, site_service):
    stats = site_service.get_statistics()
    assert stats["total_sites"] == 50
    assert sum(b["count"] for b in stats["score_histogram"]) == 50
    assert sum(c["count"] for c in stats["category_distribution"]) == 50
    assert sum(g["count"] for g in stats["by_land_type"]) == 50
    assert len(stats["top_sites"]) == 10
    assert stats["max_score"] == 100


def test_export_honours_filters(loaded, site_service):
    body, media_type = site_service.export_sites("csv", SiteFilters(min_score=99))
    assert media_type.startswith("text/csv")
    expected = site_service.list_sites(SiteFilters(min_score=99), 500, 0)["total"]
    assert len(body.strip().splitlines()) == expected + 1
