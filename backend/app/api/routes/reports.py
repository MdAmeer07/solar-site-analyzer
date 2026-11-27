from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Query, Response

from app.api.deps import FiltersDep, SiteServiceDep

router = APIRouter(tags=["reports"])


@router.get("/statistics")
def statistics(service: SiteServiceDep):
    """Portfolio summary, distributions and the top 10 sites."""
    return service.get_statistics()


@router.get("/export")
def export_sites(
    service: SiteServiceDep,
    filters: FiltersDep,
    format: Annotated[str, Query(pattern="^(csv|json)$")] = "csv",
):
    """Download filtered results as CSV or JSON."""
    body, media_type = service.export_sites(format, filters)
    filename = f"solar-sites-{datetime.now(UTC):%Y%m%d-%H%M%S}.{format}"
    return Response(
        body,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
