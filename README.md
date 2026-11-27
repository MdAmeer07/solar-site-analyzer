# Solar Intelligence — Solar Panel Site Analyzer

A geospatial renewable-energy intelligence platform for discovering, scoring, analyzing, and comparing solar installation sites. Combines a multi-page Angular 19 control-room frontend (Leaflet GIS, Apache ECharts, responsive design tokens) with a FastAPI, Pydantic, SQLAlchemy, and MySQL 8 backend.

**Stack:** Angular 19, TypeScript, Leaflet, Apache ECharts · FastAPI, Pydantic · SQLAlchemy, Alembic · MySQL 8 · Pandas, NumPy · Docker, Docker Compose, GitHub Actions

## Core Capabilities

- **Overview (`/overview`)**: Portfolio KPIs (`Total Sites`, `Average Suitability`, `Excellent Sites`, `Highest Suitability Score`), geographic distribution mini-map, score histogram, regional performance chart, 5-factor breakdown, Top 10 leaderboard, and explicit loading / empty / error state handling.
- **Map Explorer (`/map`)**: Split geospatial workspace (~70% interactive map, ~30% contextual explorer/inspector) with zoom-aware marker clustering, 4 basemap layers (`Clean Light GIS`, `Standard Streets`, `Terrain & Relief`, `Satellite Imagery`), floating search & suitability tier filters, fullscreen toggle, custom polygon area drawing (`POST /api/analyze`), and a 5-factor site breakdown inspector (`GET /api/sites/{id}`).
- **Analytics (`/analytics`)**: Filterable statistical suite (Region, Land Type, Suitability Tier) driving 6 ECharts visualizations—score distribution histogram, category breakdown donut, regional comparison, criteria contribution, land-type performance, and clickable top-sites leaderboard—plus a summary telemetry ribbon.
- **Scoring Configuration (`/scoring`)**: Interactive 5-factor weight calibrator (`solar`, `area`, `grid`, `slope`, `infrastructure`) with optional auto-balance, 100% validation/scaling, client-side portfolio impact simulation, non-destructive `Preview Portfolio Scores` mode (`persist=false`) with a global revert banner, and confirmed database persistence (`persist=true`).
- **Data Management (`/data`)**: 5-step CSV import workflow (drag-and-drop, 12-column schema reference, client pre-check, upload progress, line-level backend validation reporting, session import log) paired with a searchable, sortable, paginated Site Registry table and filtered CSV/JSON export (`GET /api/export`).
- **Site Comparison (`/compare`)**: Side-by-side evaluation of 2–4 candidate sites with an ECharts 5-axis criteria radar chart and a structured comparison matrix featuring directional best-in-row highlights.

## Quick start (Docker)

Needs Docker with Compose v2. The first run downloads images and packages.

```bash
cp .env.example .env          # then change the passwords
docker compose up --build --wait
python3 scripts/smoke_test.py # optional end-to-end check
```

| What | URL |
|---|---|
| Application | http://localhost:8080 |
| API docs (Swagger UI, loads its assets from a CDN) | http://localhost:8000/api/docs |

On start, the backend applies migrations, loads the 50 sample sites if the database is empty,
and calculates their scores. `docker compose down` stops the stack; add `-v` to also delete the
database.

## Local development (without Docker for the app)

Needs Python 3.12+, Node.js 18.19+ (or 20.11+ / 22+), Angular CLI 19, and MySQL 8.0.16+ (window functions and `CHECK` constraints).

### 1. Database

Either run `docker compose up -d db` (listens on `127.0.0.1:3307`), or in your own MySQL:

```sql
CREATE DATABASE solar_site_analyzer CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'solar'@'localhost' IDENTIFIED BY 'change-me';
GRANT ALL PRIVILEGES ON solar_site_analyzer.* TO 'solar'@'localhost';
```

### 2. Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate            # Windows PowerShell: .venv\Scripts\Activate.ps1
pip install -r requirements.txt -r requirements-dev.txt

# The app reads real environment variables; it does not read .env files.
export DB_HOST=127.0.0.1 DB_PORT=3306 DB_USER=solar DB_PASSWORD=change-me
# PowerShell: $env:DB_PASSWORD="change-me"   (same pattern for the others)

python -m scripts.migrate            # create tables, view and default weights
python -m scripts.load_data          # load the sample CSV and score it
uvicorn app.main:app --reload --port 8000
```

Use `DB_PORT=3307` and your `.env` password if the database is the Compose one.

### 3. Frontend

```bash
cd frontend
npm install
npm start                            # http://localhost:4200, proxies /api to http://127.0.0.1:8000
```

`frontend/proxy.conf.json` targets `http://127.0.0.1:8000` so `/api` requests work reliably on dual-stack Windows/macOS/Linux hosts.

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | `127.0.0.1`, `3306`, `solar`, empty, `solar_site_analyzer` | MySQL connection |
| `API_KEY` | empty | If set, uploads and `persist=true` need the `X-API-Key` header (configurable in-app via sidebar `Configure API Key`) |
| `APP_ENV` | `development` | With `production` and no `API_KEY`, writes are disabled |
| `CORS_ORIGINS` | `http://localhost:4200` | Comma-separated allowed origins |
| `CACHE_TTL_SECONDS` | `60` | Cache for list and statistics; `0` disables it |
| `MAX_UPLOAD_BYTES` | `2000000` | CSV upload limit (`frontend/nginx.conf` sets `client_max_body_size 3m;` to match) |

## Using the app

- **Overview:** inspect portfolio health, KPI metrics, score distribution, and top-ranked sites; click any site or marker to jump to its details.
- **Map Explorer:** search or filter by suitability tier, region, land type, and score bounds; toggle marker clustering or switch basemaps; click a marker or list card for the 5-factor breakdown; use **Draw Area** to click 3+ corners and run `POST /api/analyze` over a custom polygon.
- **Analytics:** slice charts dynamically by region, land type, or tier and export filtered data.
- **Scoring Configuration:** adjust the 5 criterion sliders (or toggle auto-balance), check projected portfolio impact, click **Preview Portfolio Scores** to test unsaved rankings across all views, or **Save & Recalculate Database** to persist.
- **Data Management:** drag-and-drop a UTF-8 CSV (same 12 columns as `backend/data/solar_sites_data.csv`), validate headers/size before upload, review backend row counts or validation errors, and browse/sort/export the full Site Registry.
- **Site Comparison:** add 2–4 sites from Map Explorer, Overview, Data Management, or the inline selector on `/compare` to view the 5-axis radar overlay and comparison matrix.

## Tests

```bash
cd backend && ruff check . && ruff format --check . && pytest
cd frontend && npm test && npm run build
```

- **Backend tests:** integration tests execute the real repository SQL on SQLite using a schema converted from the MySQL migrations; CI also starts the full Docker stack and runs `scripts/smoke_test.py`.
- **Frontend tests & build:** `npm test` runs Karma/Jasmine unit tests (`ChromeHeadlessNoSandbox` in `frontend/karma.conf.js`), and `npm run build` outputs the lazy-loaded production bundle to `frontend/dist/solar-site-analyzer`.

## Project layout

```
backend/
  app/domain/             pure logic: scoring, statistics, geometry, CSV parsing, export
  app/services/           use cases and transaction boundaries
  app/repositories/       all SQL
  app/api/                HTTP routes and dependencies
  app/schemas/            request / response models
  app/core/               config, cache, errors, security
  scripts/                migrate.py, load_data.py
  tests/
frontend/
  src/styles/tokens.css   Solar Intelligence color, typography, and spacing tokens
  src/app/core/           models, SiteApiService, SolarStoreService (Signals), ToastService, pure utilities + specs
  src/app/shared/         reusable UI components (TierBadge, EchartsBox, StatePanel, ApiKeyDialog, ToastContainer)
  src/app/features/       lazy-loaded routes: overview, map-explorer, analytics, scoring, data-management, compare
database/migrations/      SQL applied in order
database/reference/       the schema supplied with the assignment (unchanged, not executed)
docs/                     API, architecture, design decisions, deployment, checklist
```

## Documentation

- [API reference](docs/API.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Design decisions, assumptions and issues found in the supplied material](docs/DESIGN_DECISIONS.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Requirements checklist](docs/REQUIREMENTS_CHECKLIST.md)

## Known limitations

- **Single shared weight set, no user accounts.** One API key protects writes. `persist=false` analysis is public, and there is no rate limiting.
- **API key in the browser** is held in `sessionStorage`, so any script running on the page could read it. It is not a substitute for user authentication.
- **Cache is per process.** With multiple workers, other workers can serve stale data until the TTL expires. Scripts run outside the API also rely on the TTL.
- **Client-side filtering & analytics:** the UI fetches pages of up to 500 sites and performs interactive filtering, clustering, and filtered analytics in memory—ideal for hundreds or a few thousand sites, not massive multi-million-row datasets.
- **History grows** with every saved analysis or import; there is no retention job. Concurrent imports of the same new IDs can conflict and roll back.
- **Spatial model:** sites are points, not parcels. Polygon selection uses planar ray casting and an approximate area, so it is unsuitable near the poles or across the antimeridian.
- **Distances and slope are taken from the dataset**, not derived from GIS layers.
- **Map tiles** come from public OpenStreetMap / OpenTopoMap / Esri servers, which require internet access and are not meant for heavy commercial production traffic without a dedicated tile provider.
- **Legacy v1 test file:** `frontend/tests/utils.test.js` remains from the v1 Vue setup; active Angular unit tests live under `frontend/src/app/**/*.spec.ts`.

## Stack alignment notes (v2 / v3)

The original v1 frontend was Vue 3/Vite with Chart.js, and the database layer used direct PyMySQL connections with hand-managed SQL migrations. v2 replaced the frontend with Angular 19, TypeScript, Leaflet, and Apache ECharts, added SQLAlchemy-managed MySQL connection pooling, ORM mappings, Alembic, Pandas CSV ingestion, and NumPy weighted scoring. v3 transforms the frontend into the **Solar Intelligence** multi-route application with a unified design system, full API coverage (including polygon analysis, site detail breakdowns, weight previews, step-based CSV import, and multi-site comparison), explicit loading/empty/error states, and Karma/Jasmine unit tests.

For Alembic-based schema changes, set `DATABASE_URL` and run `cd backend && alembic upgrade head`.
The Docker entrypoint continues to apply the existing idempotent SQL migration scripts so that the supplied schema and current application remain compatible.
