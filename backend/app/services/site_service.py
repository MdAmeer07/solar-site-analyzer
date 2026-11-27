"""Read-side use cases: listing, detail, statistics and export."""

from app.core.cache import TTLCache
from app.core.errors import NotFoundError, ValidationFailedError
from app.db.connection import transaction
from app.domain import export, statistics
from app.domain.scoring import FACTOR_SPEC, FACTORS
from app.repositories.site_repository import SiteFilters
from app.services.mappers import to_site

UNITS = {
    "solar": "kWh/m²/day",
    "area": "m²",
    "grid": "km",
    "slope": "degrees",
    "infrastructure": "km",
}
# Planning rule of thumb from the reference document: about 1 MW per 10,000 m².
SQM_PER_MW = 10_000


def check_score_range(filters: SiteFilters) -> None:
    if (
        filters.min_score is not None
        and filters.max_score is not None
        and filters.min_score > filters.max_score
    ):
        raise ValidationFailedError("min_score cannot be greater than max_score")


class SiteService:
    def __init__(self, connect, repository_factory, cache: TTLCache):
        self._connect = connect
        self._repository = repository_factory
        self._cache = cache

    def list_sites(self, filters: SiteFilters, limit: int, offset: int) -> dict:
        check_score_range(filters)

        def load():
            with transaction(self._connect) as conn:
                repo = self._repository(conn)
                return {
                    "items": [to_site(r) for r in repo.find(filters, limit, offset)],
                    "total": repo.count(filters),
                    "limit": limit,
                    "offset": offset,
                }

        return self._cache.get_or_set(("list", filters, limit, offset), load)

    def get_site(self, site_id: int) -> dict:
        with transaction(self._connect) as conn:
            repo = self._repository(conn)
            row = repo.get(site_id)
            if row is None:
                raise NotFoundError(f"Site {site_id} was not found")
            site = to_site(row)
            # Explain the score with the weights that actually produced it.
            weights = repo.latest_snapshot(site_id)
            ranked = site["total_score"] is not None
            rank = repo.rank_of(row["total_suitability_score"]) if ranked else None
            total_ranked = repo.scored_count()

        breakdown = []
        if ranked and weights:
            for name in FACTORS:
                score = site["scores"][name]
                breakdown.append(
                    {
                        "factor": name,
                        "raw_value": float(site[FACTOR_SPEC[name][1]]),
                        "unit": UNITS[name],
                        "score": score,
                        "weight": weights[name],
                        "contribution": round(score * weights[name], 2),
                    }
                )
        return {
            **site,
            "rank": rank,
            "total_ranked": total_ranked,
            "estimated_capacity_mw": round(site["area_sqm"] / SQM_PER_MW, 2),
            "breakdown": breakdown,
            "weights_used": weights,
        }

    def _all_sites(self, filters: SiteFilters) -> list[dict]:
        with transaction(self._connect) as conn:
            return [to_site(r) for r in self._repository(conn).find(filters)]

    def get_statistics(self) -> dict:
        return self._cache.get_or_set(
            ("statistics",), lambda: statistics.summarize(self._all_sites(SiteFilters()))
        )

    def export_sites(self, fmt: str, filters: SiteFilters) -> tuple[str, str]:
        check_score_range(filters)
        sites = self._all_sites(filters)
        if fmt == "csv":
            return export.to_csv(sites), "text/csv; charset=utf-8"
        return export.to_json(sites), "application/json"
