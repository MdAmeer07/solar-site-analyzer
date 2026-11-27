# API reference

Base path: `/api`. Interactive OpenAPI docs: `/api/docs`.

## Errors

```json
{ "error": { "code": "validation_error", "message": "Request validation failed",
             "details": ["query.limit: Input should be greater than or equal to 1"] } }
```

| Status | Meaning |
|---|---|
| 401 | Missing or wrong `X-API-Key` |
| 403 | Writes disabled (production without `API_KEY`) |
| 404 | Not found |
| 413 | Upload too large (Nginx may answer first, without the JSON body) |
| 422 | Invalid input |
| 500 | Unexpected error (details are only in server logs) |

## Shared filter parameters

Accepted by `GET /sites` and `GET /export`.

| Name | Values | Default |
|---|---|---|
| `min_score`, `max_score` | 0–100 (`min` ≤ `max`) | none |
| `region`, `land_type` | exact match | none |
| `search` | part of the site name | none |
| `sort_by` | `total_score`, `site_name`, `area_sqm`, `solar_irradiance_kwh`, `grid_distance_km`, `slope_degrees`, `road_distance_km`, `elevation_m`, `site_id` | `total_score` |
| `order` | `asc`, `desc` | `desc` |

## GET /sites

Also accepts `limit` (1–500, default 100) and `offset` (default 0).

`GET /api/sites?limit=1`

```json
{
  "items": [{
    "site_id": 4, "site_name": "Udumalpet Solar Park",
    "latitude": 10.5857, "longitude": 77.2486, "area_sqm": 78000,
    "solar_irradiance_kwh": 6.1, "grid_distance_km": 0.8, "slope_degrees": 2.1,
    "road_distance_km": 0.5, "elevation_m": 515,
    "land_type": "Wasteland", "region": "Tamil Nadu",
    "scores": { "solar": 100.0, "area": 100.0, "grid": 100.0, "slope": 100.0, "infrastructure": 100.0 },
    "total_score": 100.0, "category": "Excellent", "analyzed_at": "2026-11-26 10:35:19"
  }],
  "total": 50, "limit": 1, "offset": 0
}
```

`scores`, `total_score`, `category` and `analyzed_at` are `null` for a site with no analysis.

## GET /sites/{id}

Returns all list fields plus the following (`GET /api/sites/6`, list fields omitted):

```json
{
  "rank": 50, "total_ranked": 50, "estimated_capacity_mw": 1.5,
  "breakdown": [
    { "factor": "solar", "raw_value": 4.2, "unit": "kWh/m²/day", "score": 48.0, "weight": 0.35, "contribution": 16.8 },
    { "factor": "area", "raw_value": 15000.0, "unit": "m²", "score": 22.22, "weight": 0.25, "contribution": 5.55 },
    { "factor": "grid", "raw_value": 12.5, "unit": "km", "score": 39.47, "weight": 0.2, "contribution": 7.89 },
    { "factor": "slope", "raw_value": 15.8, "unit": "degrees", "score": 42.0, "weight": 0.15, "contribution": 6.3 },
    { "factor": "infrastructure", "raw_value": 4.2, "unit": "km", "score": 17.78, "weight": 0.05, "contribution": 0.89 }
  ],
  "weights_used": { "solar": 0.35, "area": 0.25, "grid": 0.2, "slope": 0.15, "infrastructure": 0.05 }
}
```

## POST /analyze

| Field | Required | Notes |
|---|---|---|
| `weights` | yes | Exactly `solar`, `area`, `grid`, `slope`, `infrastructure`; each 0–1; sum 1.0 ± 0.001 |
| `persist` | no (`false`) | `true` saves results and weights; needs the API key if configured |
| `site_ids` | no | 1–1000 IDs; unknown IDs are rejected |
| `polygon` | no | 3–200 `[latitude, longitude]` pairs |

`persist=true` cannot be combined with `site_ids` or `polygon`. If both of those are given, a
site must match both.

```bash
curl -X POST http://localhost:8000/api/analyze -H 'Content-Type: application/json' -d '{
  "weights": {"solar":0.5,"area":0.2,"grid":0.15,"slope":0.1,"infrastructure":0.05},
  "polygon": [[11.0,77.1],[11.0,77.2],[11.1,77.2],[11.1,77.1]]
}'
```

Response: `weights`, `persisted`, `area_km2` (`null` without a polygon), `results` (site objects,
best first) and `statistics` (same shape as `GET /statistics`, for the selected sites). For the
sample data, this request returns `area_km2: 121.35` and three sites: Sulur Airbase Adjacent
(100.0), Chettipalayam Plains (99.84) and Somayampalayam Site (98.91). In preview results,
`analyzed_at` still shows the time of the last saved analysis.

## GET /weights

```json
{ "weights": { "solar": 0.35, "area": 0.25, "grid": 0.2, "slope": 0.15, "infrastructure": 0.05 },
  "defaults": { "solar": 0.35, "area": 0.25, "grid": 0.2, "slope": 0.15, "infrastructure": 0.05 } }
```

## GET /statistics

| Field | Content (sample data) |
|---|---|
| `total_sites`, `scored_sites` | 50, 50 |
| `average_score`, `median_score` | 89.52, 95.97 |
| `min_score`, `max_score`, `std_dev` | 37.44, 100.0, 15.32 |
| `factor_averages` | `{"solar": 96.56, "area": 83.87, "grid": 83.98, "slope": 93.61, "infrastructure": 78.31}` |
| `category_distribution` | `[{"category": "Excellent", "count": 43}, ...]` |
| `score_histogram` | `[{"range": "0-10", "count": 0}, ...]` |
| `by_land_type`, `by_region` | `[{"land_type": "Wasteland", "count": 2, "average_score": 99.47, "max_score": 100.0}, ...]` |
| `top_sites` | up to 10 site objects, best first |

## GET /export

`format=csv` (default) or `json`, plus the shared filters. Returns an attachment. JSON has the
shape `{"count": n, "sites": [...]}`. CSV header:

```
site_id,site_name,latitude,longitude,area_sqm,solar_irradiance_kwh,grid_distance_km,slope_degrees,road_distance_km,elevation_m,land_type,region,solar_score,area_score,grid_score,slope_score,infrastructure_score,total_score,category
```

## POST /sites/upload

`multipart/form-data` with a `file` field (UTF-8 CSV with the sample file's columns, at most
10,000 rows and 2 MB). Rows are inserted or updated by `site_id` and scored with the active
weights. One invalid row rejects the whole file; up to 20 problems are listed in `details`.

```bash
curl -X POST http://localhost:8000/api/sites/upload -H "X-API-Key: $API_KEY" \
  -F "file=@backend/data/solar_sites_data.csv"
```

`201`: `{ "processed": 50, "inserted": 0, "updated": 50 }`

## GET /health

`200 {"status":"ok","database":"up"}` or `503 {"status":"unavailable","database":"down"}`.
