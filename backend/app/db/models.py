"""SQLAlchemy ORM mappings for the MySQL 8 schema."""
from sqlalchemy import Boolean, CheckConstraint, DECIMAL, ForeignKey, Index, Integer, String, Text, TIMESTAMP, text
from sqlalchemy.dialects.mysql import JSON
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

class Base(DeclarativeBase):
    pass

class Site(Base):
    __tablename__ = "sites"
    site_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    site_name: Mapped[str] = mapped_column(String(255), nullable=False)
    latitude: Mapped[float] = mapped_column(DECIMAL(10,7), nullable=False)
    longitude: Mapped[float] = mapped_column(DECIMAL(10,7), nullable=False)
    area_sqm: Mapped[int] = mapped_column(Integer, nullable=False)
    solar_irradiance_kwh: Mapped[float] = mapped_column(DECIMAL(4,2), nullable=False)
    grid_distance_km: Mapped[float] = mapped_column(DECIMAL(5,2), nullable=False)
    slope_degrees: Mapped[float] = mapped_column(DECIMAL(4,2), nullable=False)
    road_distance_km: Mapped[float] = mapped_column(DECIMAL(5,2), nullable=False)
    elevation_m: Mapped[int] = mapped_column(Integer, nullable=False)
    land_type: Mapped[str] = mapped_column(String(50), nullable=False)
    region: Mapped[str] = mapped_column(String(100), nullable=False)
    results: Mapped[list["AnalysisResult"]] = relationship(back_populates="site", cascade="all, delete-orphan")

class AnalysisParameter(Base):
    __tablename__ = "analysis_parameters"
    __table_args__ = (CheckConstraint("weight_value >= 0 AND weight_value <= 1"),)
    param_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    parameter_name: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    weight_value: Mapped[float] = mapped_column(DECIMAL(4,3), nullable=False)
    description: Mapped[str|None] = mapped_column(Text)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)

class AnalysisResult(Base):
    __tablename__ = "analysis_results"
    result_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    site_id: Mapped[int] = mapped_column(ForeignKey("sites.site_id", ondelete="CASCADE"), nullable=False)
    solar_irradiance_score: Mapped[float] = mapped_column(DECIMAL(5,2), nullable=False)
    area_score: Mapped[float] = mapped_column(DECIMAL(5,2), nullable=False)
    grid_distance_score: Mapped[float] = mapped_column(DECIMAL(5,2), nullable=False)
    slope_score: Mapped[float] = mapped_column(DECIMAL(5,2), nullable=False)
    infrastructure_score: Mapped[float] = mapped_column(DECIMAL(5,2), nullable=False)
    total_suitability_score: Mapped[float] = mapped_column(DECIMAL(5,2), nullable=False)
    analysis_timestamp: Mapped[str] = mapped_column(TIMESTAMP, server_default=text("CURRENT_TIMESTAMP"))
    parameters_snapshot: Mapped[dict|None] = mapped_column(JSON)
    site: Mapped[Site] = relationship(back_populates="results")
