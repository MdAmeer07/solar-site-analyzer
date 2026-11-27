"""All SQL lives here.

Security: user-supplied values are always bound as parameters. The only dynamic
SQL fragments (sort column and direction) come from the whitelists below.
"""

import json
from collections.abc import Mapping, Sequence
from dataclasses import dataclass

from app.domain.dataset import REQUIRED_COLUMNS
from app.domain.scoring import FACTOR_SPEC, SiteScore

SORT_COLUMNS = {
    "total_score": "total_suitability_score",
    "site_name": "site_name",
    "area_sqm": "area_sqm",
    "solar_irradiance_kwh": "solar_irradiance_kwh",
    "grid_distance_km": "grid_distance_km",
    "slope_degrees": "slope_degrees",
    "road_distance_km": "road_distance_km",
    "elevation_m": "elevation_m",
    "site_id": "site_id",
}
SORT_DIRECTIONS = {"asc": "ASC", "desc": "DESC"}

# parameter_name in the database -> API factor name
PARAMETER_NAMES = {
    "solar_irradiance_weight": "solar",
    "area_weight": "area",
    "grid_distance_weight": "grid",
    "slope_weight": "slope",
    "infrastructure_weight": "infrastructure",
}


@dataclass(frozen=True)
class SiteFilters:
    min_score: float | None = None
    max_score: float | None = None
    region: str | None = None
    land_type: str | None = None
    search: str | None = None
    sort_by: str = "total_score"
    order: str = "desc"


class SiteRepository:
    """Thin DB-API repository. ``placeholder`` is '%s' for MySQL."""

    def __init__(self, connection, placeholder: str = "%s"):
        self._connection = connection
        self._ph = placeholder

    def _execute(self, sql: str, params: Sequence = ()):
        cursor = self._connection.cursor()
        cursor.execute(sql.replace("?", self._ph), tuple(params))
        return cursor

    def _fetch_all(self, sql: str, params: Sequence = ()) -> list[dict]:
        return [dict(row) for row in self._execute(sql, params).fetchall()]

    def _where(self, filters: SiteFilters) -> tuple[str, list]:
        clauses: list[str] = []
        params: list = []
        for value, clause in (
            (filters.min_score, "total_suitability_score >= ?"),
            (filters.max_score, "total_suitability_score <= ?"),
            (filters.region, "region = ?"),
            (filters.land_type, "land_type = ?"),
        ):
            if value is not None and value != "":
                clauses.append(clause)
                params.append(value)
        if filters.search:
            # Escape LIKE wildcards so the search text is matched literally.
            escaped = filters.search.replace("!", "!!").replace("%", "!%").replace("_", "!_")
            clauses.append("LOWER(site_name) LIKE LOWER(?) ESCAPE '!'")
            params.append(f"%{escaped}%")
        return (f" WHERE {' AND '.join(clauses)}" if clauses else ""), params

    def find(self, filters: SiteFilters, limit: int | None = None, offset: int = 0) -> list[dict]:
        where, params = self._where(filters)
        column = SORT_COLUMNS[filters.sort_by]
        direction = SORT_DIRECTIONS[filters.order]
        sql = f"SELECT * FROM sites_with_scores{where} ORDER BY {column} {direction}, site_id ASC"
        if limit is not None:
            sql += " LIMIT ? OFFSET ?"
            params += [limit, offset]
        return self._fetch_all(sql, params)

    def count(self, filters: SiteFilters) -> int:
        where, params = self._where(filters)
        rows = self._fetch_all(f"SELECT COUNT(*) AS n FROM sites_with_scores{where}", params)
        return int(rows[0]["n"])

    def get(self, site_id: int) -> dict | None:
        rows = self._fetch_all("SELECT * FROM sites_with_scores WHERE site_id = ?", [site_id])
        return rows[0] if rows else None

    def rank_of(self, total_score) -> int:
        rows = self._fetch_all(
            "SELECT COUNT(*) AS n FROM sites_with_scores WHERE total_suitability_score > ?",
            [total_score],
        )
        return int(rows[0]["n"]) + 1

    def scored_count(self) -> int:
        rows = self._fetch_all(
            "SELECT COUNT(*) AS n FROM sites_with_scores WHERE total_suitability_score IS NOT NULL"
        )
        return int(rows[0]["n"])

    def latest_snapshot(self, site_id: int) -> dict | None:
        rows = self._fetch_all(
            "SELECT parameters_snapshot FROM analysis_results WHERE site_id = ? "
            "ORDER BY analysis_timestamp DESC, result_id DESC LIMIT 1",
            [site_id],
        )
        if not rows or rows[0]["parameters_snapshot"] is None:
            return None
        return json.loads(rows[0]["parameters_snapshot"])

    def get_weights(self) -> dict[str, float]:
        rows = self._fetch_all(
            "SELECT parameter_name, weight_value FROM analysis_parameters WHERE is_active = ?",
            [True],
        )
        return {
            PARAMETER_NAMES[r["parameter_name"]]: float(r["weight_value"])
            for r in rows
            if r["parameter_name"] in PARAMETER_NAMES
        }

    def save_weights(self, weights: Mapping[str, float]) -> None:
        for parameter, factor in PARAMETER_NAMES.items():
            self._execute(
                "UPDATE analysis_parameters SET weight_value = ? WHERE parameter_name = ?",
                [weights[factor], parameter],
            )

    def existing_ids(self) -> set[int]:
        return {int(r["site_id"]) for r in self._fetch_all("SELECT site_id FROM sites")}

    def upsert_sites(self, sites: Sequence[dict]) -> tuple[int, int]:
        """Insert or update by site_id and return (inserted, updated)."""
        existing = self.existing_ids()
        updatable = [c for c in REQUIRED_COLUMNS if c != "site_id"]
        update_sql = (
            f"UPDATE sites SET {', '.join(f'{c} = ?' for c in updatable)} WHERE site_id = ?"
        )
        insert_sql = (
            f"INSERT INTO sites ({', '.join(REQUIRED_COLUMNS)}) "
            f"VALUES ({', '.join('?' for _ in REQUIRED_COLUMNS)})"
        )
        inserted = 0
        for site in sites:
            if site["site_id"] in existing:
                self._execute(update_sql, [site[c] for c in updatable] + [site["site_id"]])
            else:
                self._execute(insert_sql, [site[c] for c in REQUIRED_COLUMNS])
                inserted += 1
        return inserted, len(sites) - inserted

    def add_results(
        self, results: Sequence[tuple[int, SiteScore]], weights: Mapping[str, float]
    ) -> None:
        columns = [spec[2] for spec in FACTOR_SPEC.values()]
        sql = (
            f"INSERT INTO analysis_results (site_id, {', '.join(columns)}, "
            "total_suitability_score, parameters_snapshot) "
            f"VALUES ({', '.join('?' for _ in range(len(columns) + 3))})"
        )
        snapshot = json.dumps(dict(weights))
        for site_id, result in results:
            self._execute(
                sql,
                [site_id, *(result.scores[f] for f in FACTOR_SPEC), result.total, snapshot],
            )
