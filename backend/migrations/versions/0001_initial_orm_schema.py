"""Apply the canonical MySQL schema and seed data."""
from pathlib import Path
import re
from alembic import op

revision = "0001_initial_orm_schema"
down_revision = None
branch_labels = None
depends_on = None

def _statements(sql: str):
    without_comments = "\n".join(
        line for line in sql.splitlines() if not line.lstrip().startswith("--")
    )
    return [statement.strip() for statement in re.split(r";\s*(?:\n|$)", without_comments)
            if statement.strip()]

def upgrade():
    root = Path(__file__).resolve().parents[3]
    for migration in sorted((root / "database" / "migrations").glob("*.sql")):
        for statement in _statements(migration.read_text(encoding="utf-8")):
            op.execute(statement)

def downgrade():
    op.execute("DROP VIEW IF EXISTS sites_with_scores")
    op.execute("DROP TABLE IF EXISTS analysis_results")
    op.execute("DROP TABLE IF EXISTS sites")
    op.execute("DROP TABLE IF EXISTS analysis_parameters")
