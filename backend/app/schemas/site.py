from pydantic import BaseModel, ConfigDict, Field


class SiteInput(BaseModel):
    """One dataset row. Limits mirror the database column precision."""

    model_config = ConfigDict(str_strip_whitespace=True, allow_inf_nan=False)

    site_id: int = Field(ge=1, le=2_147_483_647)
    site_name: str = Field(min_length=1, max_length=255)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    area_sqm: int = Field(gt=0, le=2_147_483_647)
    solar_irradiance_kwh: float = Field(ge=0, le=15)
    grid_distance_km: float = Field(ge=0, le=999.99)
    slope_degrees: float = Field(ge=0, le=90)
    road_distance_km: float = Field(ge=0, le=999.99)
    elevation_m: int = Field(ge=-500, le=9000)
    land_type: str = Field(min_length=1, max_length=50)
    region: str = Field(min_length=1, max_length=100)


class FactorScores(BaseModel):
    solar: float
    area: float
    grid: float
    slope: float
    infrastructure: float


class SiteSummary(SiteInput):
    scores: FactorScores | None
    total_score: float | None
    category: str | None
    analyzed_at: str | None


class SiteList(BaseModel):
    items: list[SiteSummary]
    total: int
    limit: int
    offset: int


class BreakdownRow(BaseModel):
    factor: str
    raw_value: float
    unit: str
    score: float
    weight: float
    contribution: float


class SiteDetail(SiteSummary):
    rank: int | None
    total_ranked: int
    estimated_capacity_mw: float
    breakdown: list[BreakdownRow]
    weights_used: dict[str, float] | None
