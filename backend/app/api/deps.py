"""FastAPI dependency providers."""

from typing import Annotated

from fastapi import Depends, Header, Query, Request

from app.core.security import authorize_write
from app.repositories.site_repository import SiteFilters
from app.services.analysis_service import AnalysisService
from app.services.site_service import SiteService


def site_service(request: Request) -> SiteService:
    return request.app.state.site_service


def analysis_service(request: Request) -> AnalysisService:
    return request.app.state.analysis_service


def require_write_access(
    request: Request, x_api_key: Annotated[str | None, Header()] = None
) -> None:
    authorize_write(request.app.state.settings, x_api_key)


def site_filters(
    min_score: Annotated[float | None, Query(ge=0, le=100)] = None,
    max_score: Annotated[float | None, Query(ge=0, le=100)] = None,
    region: Annotated[str | None, Query(max_length=100)] = None,
    land_type: Annotated[str | None, Query(max_length=50)] = None,
    search: Annotated[str | None, Query(max_length=100)] = None,
    sort_by: Annotated[
        str,
        Query(
            pattern="^(total_score|site_name|area_sqm|solar_irradiance_kwh|grid_distance_km|"
            "slope_degrees|road_distance_km|elevation_m|site_id)$"
        ),
    ] = "total_score",
    order: Annotated[str, Query(pattern="^(asc|desc)$")] = "desc",
) -> SiteFilters:
    return SiteFilters(min_score, max_score, region, land_type, search, sort_by, order)


SiteServiceDep = Annotated[SiteService, Depends(site_service)]
AnalysisServiceDep = Annotated[AnalysisService, Depends(analysis_service)]
FiltersDep = Annotated[SiteFilters, Depends(site_filters)]
WriteAccess = Depends(require_write_access)
