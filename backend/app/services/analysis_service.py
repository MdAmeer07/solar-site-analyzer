"""Write-side use cases: re-scoring and dataset import."""

from app.core.cache import TTLCache
from app.core.errors import ValidationFailedError
from app.db.connection import transaction
from app.domain import statistics
from app.domain.geometry import point_in_polygon, polygon_area_km2
from app.domain.scoring import DEFAULT_WEIGHTS, categorize, score_site, validate_weights
from app.repositories.site_repository import SiteFilters
from app.services.mappers import to_site


class AnalysisService:
    def __init__(self, connect, repository_factory, cache: TTLCache):
        self._connect = connect
        self._repository = repository_factory
        self._cache = cache

    def get_weights(self) -> dict:
        with transaction(self._connect) as conn:
            return {
                "weights": self._repository(conn).get_weights() or dict(DEFAULT_WEIGHTS),
                "defaults": dict(DEFAULT_WEIGHTS),
            }

    def analyze(
        self,
        weights: dict,
        persist: bool = False,
        site_ids: list[int] | None = None,
        polygon: list | None = None,
    ) -> dict:
        """Re-score sites. With ``persist=False`` nothing is written."""
        try:
            weights = validate_weights(weights)
        except ValueError as exc:
            raise ValidationFailedError(str(exc)) from exc
        if persist and (site_ids or polygon):
            # Mixing weight sets across sites would make rankings meaningless.
            raise ValidationFailedError("persist=true must apply to all sites")

        with transaction(self._connect) as conn:
            repo = self._repository(conn)
            sites = [to_site(r) for r in repo.find(SiteFilters(sort_by="site_id", order="asc"))]

            if site_ids is not None:
                unknown = set(site_ids) - {s["site_id"] for s in sites}
                if unknown:
                    raise ValidationFailedError(f"Unknown site_ids: {sorted(unknown)}")
                sites = [s for s in sites if s["site_id"] in set(site_ids)]
            if polygon is not None:
                sites = [
                    s for s in sites if point_in_polygon(s["latitude"], s["longitude"], polygon)
                ]

            computed = []
            for site in sites:
                result = score_site(site, weights)
                computed.append((site["site_id"], result))
                site.update(
                    scores=result.scores,
                    total_score=result.total,
                    category=categorize(result.total),
                )

            if persist:
                repo.save_weights(weights)
                repo.add_results(computed, weights)

        if persist:
            self._cache.clear()  # only after the transaction has committed

        sites.sort(key=lambda s: (-s["total_score"], s["site_id"]))
        return {
            "weights": weights,
            "persisted": persist,
            "area_km2": None if polygon is None else round(polygon_area_km2(polygon), 2),
            "results": sites,
            "statistics": statistics.summarize(sites),
        }

    def import_sites(self, sites: list[dict]) -> dict:
        """Upsert validated rows and score them, all in one transaction."""
        with transaction(self._connect) as conn:
            repo = self._repository(conn)
            weights = repo.get_weights() or dict(DEFAULT_WEIGHTS)
            inserted, updated = repo.upsert_sites(sites)
            repo.add_results([(s["site_id"], score_site(s, weights)) for s in sites], weights)
        self._cache.clear()
        return {"processed": len(sites), "inserted": inserted, "updated": updated}
