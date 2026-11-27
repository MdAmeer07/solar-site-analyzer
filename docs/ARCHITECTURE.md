# Architecture

```mermaid
flowchart LR
  A[Angular 19 + TypeScript] --> L[Leaflet map]
  A --> E[Apache ECharts]
  A --> N[Nginx / API proxy]
  N --> F[FastAPI + Pydantic]
  F --> S[Services / domain]
  S --> R[SQLAlchemy pooled DB-API repository]
  R --> M[(MySQL 8)]
  S --> P[Pandas / NumPy]
  O[Alembic migrations] --> M
```

## Layers
- **Frontend:** Angular standalone components, Angular Material, TypeScript, Leaflet and Apache ECharts.
- **API:** FastAPI REST endpoints and Pydantic request/response validation.
- **Services/domain:** scoring, statistics, geometry, data validation and exports.
- **Persistence:** SQLAlchemy-managed pooled MySQL connections, SQLAlchemy ORM mappings, and Alembic schema migrations. The existing repository currently retains parameterized DB-API SQL behind SQLAlchemy's pooled raw-connection interface.
- **Data:** Pandas CSV ingestion and NumPy weighted scoring calculations.

The SQL migrations in `database/migrations/` remain the compatibility bootstrap used by the Docker entrypoint. Alembic is configured for ORM-managed schema evolution (`cd backend && alembic upgrade head`); do not run both migration systems against a fresh database unless the schema already exists, as the SQL bootstrap is the current default deployment path.
