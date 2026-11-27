"""CSV dataset parsing using Pandas plus Pydantic row validation."""
import io
import pandas as pd
from pydantic import ValidationError
from app.schemas.site import SiteInput

MAX_ROWS = 10_000
MAX_REPORTED_ERRORS = 20
REQUIRED_COLUMNS = tuple(SiteInput.model_fields)

class DatasetError(ValueError):
    def __init__(self, message: str, errors: list[str] | None = None):
        super().__init__(message)
        self.errors = errors or []

def parse_sites_csv(content: bytes) -> list[dict]:
    try:
        frame = pd.read_csv(io.BytesIO(content), encoding="utf-8-sig")
    except UnicodeDecodeError as exc:
        raise DatasetError("File must be UTF-8 encoded") from exc
    except Exception as exc:
        raise DatasetError(f"Unable to parse CSV: {exc}") from exc
    missing = [column for column in REQUIRED_COLUMNS if column not in frame.columns]
    if missing:
        raise DatasetError(f"Missing required columns: {', '.join(missing)}")
    if frame.empty:
        raise DatasetError("Dataset contains no rows")
    if len(frame) > MAX_ROWS:
        raise DatasetError(f"File exceeds the {MAX_ROWS} row limit")
    sites, errors, seen_ids = [], [], set()
    for index, row in frame.loc[:, REQUIRED_COLUMNS].iterrows():
        line = int(index) + 2
        try:
            values = row.where(pd.notna(row), None).to_dict()
            site = SiteInput.model_validate(values)
        except ValidationError as exc:
            errors.extend(f"Line {line}, {'.'.join(map(str,e['loc']))}: {e['msg']}" for e in exc.errors())
            continue
        if site.site_id in seen_ids:
            errors.append(f"Line {line}: duplicate site_id {site.site_id}")
        seen_ids.add(site.site_id)
        sites.append(site.model_dump())
    if errors:
        raise DatasetError("Dataset validation failed", errors[:MAX_REPORTED_ERRORS])
    if not sites:
        raise DatasetError("Dataset contains no rows")
    return sites
