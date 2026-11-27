from typing import Annotated

from fastapi import APIRouter, Header, Request

from app.api.deps import AnalysisServiceDep
from app.core.security import authorize_write
from app.schemas.analysis import AnalyzeRequest

router = APIRouter(tags=["analysis"])


@router.post("/analyze")
def analyze(
    body: AnalyzeRequest,
    request: Request,
    service: AnalysisServiceDep,
    x_api_key: Annotated[str | None, Header()] = None,
):
    """Recalculate scores with custom weights. Only ``persist=true`` needs the API key."""
    if body.persist:
        authorize_write(request.app.state.settings, x_api_key)
    return service.analyze(body.weights.model_dump(), body.persist, body.site_ids, body.polygon)


@router.get("/weights")
def get_weights(service: AnalysisServiceDep):
    """Active and default scoring weights."""
    return service.get_weights()
