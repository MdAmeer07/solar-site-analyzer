# Requirements checklist

Verification levels used when this package was produced:

- **Tested**: automated tests ran and passed.
- **Static**: code written and checked for syntax and local imports, but **not executed**.

FastAPI, PyMySQL, MySQL, Angular, Angular Material, Leaflet and Apache ECharts were not available in the build environment,
and the Docker daemon was not running. So no HTTP route has run under FastAPI, no query has run
on MySQL, and the UI has never been rendered. Run the steps in the last section before submitting.

| Requirement | Where | Verification |
|---|---|---|
| Load the dataset / upload | `scripts/load_data.py`, `POST /api/sites/upload`, Data page | Parsing and import tested; script, route, page static |
| Scoring for each site | `app/domain/scoring.py` | Tested |
| Filter and sort | repository, `utils/filters.js`, FilterPanel | Query and logic tested; UI static |
| Site details | `GET /api/sites/{id}`, SiteDetailPanel | Service tested; route and UI static |
| Interactive colour-coded map | SiteMap | Colour logic tested; map static |
| Responsive UI | `assets/main.css` | Static; needs checking on real screen sizes |
| Dashboard: top 10, statistics, charts | `domain/statistics.py`, DashboardView | Statistics tested; UI static |
| Analysis parameter form | WeightControls | Weight logic tested; UI static |
| CSV / JSON export | `domain/export.py`, `GET /api/export` | Serialisation tested; route static |
| Five required endpoints | `app/api/routes/` | Services and schemas tested; routes static |
| Input validation and error handling | schemas, `main.py` | Schemas tested; HTTP handlers static |
| MySQL schema and migrations | `database/migrations/` | Run on SQLite after conversion; not on MySQL |
| README, API docs, architecture, limitations | root and `docs/` | Written |
| Git history, separate folders | repository | Done |
| Bonus: draw custom area | AreaAnalysis, `domain/geometry.py` | Geometry and service tested; UI static |
| Bonus: live recalculation | store, WeightControls | Service tested; UI static |
| Bonus: compare sites | CompareView | Selection logic tested; UI static |
| Bonus: caching | `core/cache.py` | Tested |
| Bonus: Docker | Dockerfiles, `docker-compose.yml` | Compose file validated; images not built |
| Bonus: unit tests | `backend/tests`, `frontend/tests` | Tested |
| Bonus: CI | `.github/workflows/ci.yml` | YAML parses; never run |
| Optional demo recording, hosted repository | not included | To be done by the submitter |

`scripts/smoke_test.py` passed all 15 checks against a temporary stand-in server (the real
services on SQLite behind a minimal Starlette router). That checks the script and response
data, not the FastAPI application.

## Verify before submitting

1. `cp .env.example .env && docker compose up --build --wait`
2. `python3 scripts/smoke_test.py` (expect 0 failures)
3. At http://localhost:8080, with the browser console open:
   - [ ] 50 markers and map tiles appear; the console has no errors or CSP violations
   - [ ] Filters change the map and table; both export buttons download the filtered data
   - [ ] Clicking a marker shows a five-factor breakdown
   - [ ] Sliders preview scores; scale, reset and save work
   - [ ] Drawing an area works, including after turning draw mode on and off
   - [ ] Dashboard shows five charts; Compare works with 2–4 sites
   - [ ] Uploading the sample CSV reports 0 new and 50 updated
   - [ ] Layout works at phone width, including the detail bottom sheet
4. Run `npm install` in `frontend/`, commit `package-lock.json`, then switch the Dockerfile and
   CI from `npm install` to `npm ci`.
5. Push to GitHub and confirm all three CI jobs pass.
