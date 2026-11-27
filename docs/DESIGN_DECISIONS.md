# Design decisions and assumptions

## Issues found in the supplied material

| # | Observation | What this project does |
|---|---|---|
| 1 | The reference's worked example (Sulur Airbase Adjacent) computes **100.0**, then states an "actual database score" of **87.45**. No supplied rule or data produces 87.45. | Follows the published formula, giving 100. A test documents this. Worth raising with the assessor. |
| 2 | The brief lists slope as "100: 0–5°, 50: 5–15°, 0: >20°", which reads like steps. The reference code and the supplied stored procedure interpolate. | Uses interpolation (two of the three sources, and the more detailed ones). |
| 3 | The capacity notes give 100 W/m² with 50% ground coverage, which implies about 0.5 MW per 10,000 m², but also state 1 MW per 10,000 m². | Shows an "indicative capacity" using the table's 1 MW per 10,000 m². **Confirm before using for planning.** |
| 4 | The supplied view orders results by a timestamp with one-second precision, so two runs in the same second tie. | Adds `result_id` as a tie-breaker. |
| 5 | In the supplied procedure, a `SELECT ... INTO` that finds no weight would trigger the `NOT FOUND` handler and end the site loop. `CREATE PROCEDURE` also fails on a second run unless dropped first, and the setup script drops tables. | Uses non-destructive migrations. |
| 6 | `get_site_rank` is declared `DETERMINISTIC` although its result depends on table data. | Rank is calculated by a repository query. |
| 7 | With the default weights, 43 of 50 sample sites score 80 or higher (mean 89.5), so the five categories separate the best sites poorly. | Keeps the official categories and splits the top of the map colour scale into finer bands. |

## Decisions

**Scoring lives in Python only.** The supplied stored procedure and function are not recreated:
two copies of a formula drift apart, and Python is easy to unit test and preview without writing.
The original script is kept in `database/reference/`. Totals are computed from unrounded
sub-scores, so they can differ slightly in the last decimal from the procedure, which rounds
sub-scores first.

**Plain SQL instead of an ORM.** There are three tables and a few queries. A small repository
keeps the SQL visible and reviewable. An ORM with Alembic would be the next step if the model grows.

**Analyze previews by default.** The brief says `POST /api/analyze` triggers recalculation.
Because moving a slider should not change everyone's data, saving needs `persist: true`.
Saving applies to all sites so rankings never mix weight sets.

**All five weights are required and must sum to 1.0** (tolerance 0.001). The UI uses whole
percentages and can scale them to 100.

**Custom polygon drawing is implemented directly** on Leaflet click events, avoiding a plugin.

**Rank ties** share a rank (two sites at 100 are both rank 1).

**Statistics** use the population standard deviation and always cover the whole portfolio.
Histogram bins include the lower bound; the last bin also includes 100.

## Assumptions

- Irradiance is a daily average in kWh/m²/day, distances are kilometres, slope is degrees.
- `site_id` from the CSV is the stable identity used for upserts.
- Scores support screening. They do not replace land, environmental, or grid-capacity studies.
  For example, forest-adjacent or water-body land may carry legal restrictions the score ignores.
