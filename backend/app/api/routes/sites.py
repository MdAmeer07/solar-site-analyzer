from typing import Annotated

from fastapi import APIRouter, File, Path, Query, Request, UploadFile

from app.api.deps import AnalysisServiceDep, FiltersDep, SiteServiceDep, WriteAccess
from app.core.errors import PayloadTooLargeError, ValidationFailedError
from app.domain.dataset import DatasetError, parse_sites_csv
from app.schemas.site import SiteDetail, SiteList

router = APIRouter(prefix="/sites", tags=["sites"])


@router.get("", response_model=SiteList)
def list_sites(
    service: SiteServiceDep,
    filters: FiltersDep,
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
    offset: Annotated[int, Query(ge=0)] = 0,
):
    """List sites with their latest scores."""
    return service.list_sites(filters, limit, offset)


@router.post("/upload", status_code=201, dependencies=[WriteAccess])
def upload_sites(
    request: Request,
    service: AnalysisServiceDep,
    file: Annotated[UploadFile, File(description="UTF-8 CSV dataset")],
):
    """Insert or update sites from CSV. Any invalid row rejects the whole file."""
    limit = request.app.state.settings.max_upload_bytes
    content = file.file.read(limit + 1)
    if len(content) > limit:
        raise PayloadTooLargeError(f"File exceeds {limit} bytes")
    try:
        sites = parse_sites_csv(content)
    except DatasetError as exc:
        raise ValidationFailedError(str(exc), exc.errors) from exc
    return service.import_sites(sites)


@router.get("/{site_id}", response_model=SiteDetail)
def get_site(service: SiteServiceDep, site_id: Annotated[int, Path(ge=1)]):
    """Site detail with the full score breakdown and rank."""
    return service.get_site(site_id)
