# v2 implementation changes

## Stack changes
- Replaced Vue 3/Vite with Angular 19 standalone components and TypeScript.
- Added Angular Material, Leaflet and Apache ECharts.
- Added Angular CLI build, serve and Karma/Jasmine test configuration.
- Added SQLAlchemy-managed MySQL connection pooling and ORM mappings.
- Added Alembic environment and a baseline migration that applies the canonical SQL migration files.
- Replaced standard-library CSV ingestion with Pandas validation and NumPy weighted scoring.
- Updated Docker frontend build, Nginx API proxy, CORS defaults, CI and documentation.

## Frontend capabilities
- Site map with suitability-coloured markers, filters, site details and CSV/JSON export.
- Dashboard with score distribution and top 10 sites.
- Configurable scoring weights with preview/save actions.
- CSV upload and dataset listing.
- Comparison view for up to four sites.

## Compatibility note
The existing SQL repository layer is preserved for this iteration. It continues to issue parameterized
DB-API SQL, but connections are now obtained from SQLAlchemy's pooled engine using a PyMySQL
dictionary cursor. SQLAlchemy ORM mappings are included; converting every repository query to ORM
is a separate refactor and is not falsely represented as completed.

## Verification
- Backend automated tests: 83 passed.
- Python syntax and JSON configuration checks: passed.
- Angular dependency installation/build could not be completed in this environment; run `npm install`,
  `npm test`, and `npm run build` in `frontend/` before submission.
- MySQL/Docker integration was not run in this environment.
