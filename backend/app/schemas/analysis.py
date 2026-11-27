from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.domain.scoring import validate_weights


class Weights(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)

    solar: float = Field(ge=0, le=1)
    area: float = Field(ge=0, le=1)
    grid: float = Field(ge=0, le=1)
    slope: float = Field(ge=0, le=1)
    infrastructure: float = Field(ge=0, le=1)


class AnalyzeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)

    weights: Weights
    persist: bool = Field(
        default=False,
        description="Save results and make these weights the default. False previews only.",
    )
    site_ids: list[int] | None = Field(default=None, min_length=1, max_length=1000)
    polygon: list[tuple[float, float]] | None = Field(
        default=None, min_length=3, max_length=200, description="[[lat, lng], ...]"
    )

    @field_validator("weights")
    @classmethod
    def weights_sum_to_one(cls, value: Weights) -> Weights:
        validate_weights(value.model_dump())
        return value

    @field_validator("polygon")
    @classmethod
    def coordinates_in_range(cls, value):
        if value and any(not (-90 <= lat <= 90 and -180 <= lng <= 180) for lat, lng in value):
            raise ValueError("Polygon coordinates must be valid [latitude, longitude] pairs")
        return value
