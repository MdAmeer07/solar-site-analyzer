-- Core tables. Non-destructive: safe to run against an existing database.
CREATE TABLE IF NOT EXISTS sites (
    site_id INT PRIMARY KEY AUTO_INCREMENT,
    site_name VARCHAR(255) NOT NULL,
    latitude DECIMAL(10, 7) NOT NULL,
    longitude DECIMAL(10, 7) NOT NULL,
    area_sqm INT NOT NULL,
    solar_irradiance_kwh DECIMAL(4, 2) NOT NULL COMMENT 'kWh/m2/day (daily average)',
    grid_distance_km DECIMAL(5, 2) NOT NULL,
    slope_degrees DECIMAL(4, 2) NOT NULL,
    road_distance_km DECIMAL(5, 2) NOT NULL,
    elevation_m INT NOT NULL,
    land_type VARCHAR(50) NOT NULL,
    region VARCHAR(100) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CHECK (latitude BETWEEN -90 AND 90),
    CHECK (longitude BETWEEN -180 AND 180),
    CHECK (area_sqm > 0),
    CHECK (solar_irradiance_kwh >= 0),
    CHECK (grid_distance_km >= 0),
    CHECK (road_distance_km >= 0),
    CHECK (slope_degrees BETWEEN 0 AND 90),
    INDEX idx_lat_lng (latitude, longitude),
    INDEX idx_region (region),
    INDEX idx_land_type (land_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS analysis_parameters (
    param_id INT PRIMARY KEY AUTO_INCREMENT,
    parameter_name VARCHAR(100) NOT NULL UNIQUE,
    weight_value DECIMAL(4, 3) NOT NULL,
    description TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CHECK (weight_value >= 0 AND weight_value <= 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS analysis_results (
    result_id INT PRIMARY KEY AUTO_INCREMENT,
    site_id INT NOT NULL,
    solar_irradiance_score DECIMAL(5, 2) NOT NULL,
    area_score DECIMAL(5, 2) NOT NULL,
    grid_distance_score DECIMAL(5, 2) NOT NULL,
    slope_score DECIMAL(5, 2) NOT NULL,
    infrastructure_score DECIMAL(5, 2) NOT NULL,
    total_suitability_score DECIMAL(5, 2) NOT NULL,
    analysis_timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    parameters_snapshot JSON COMMENT 'Weights used for this run',
    FOREIGN KEY (site_id) REFERENCES sites(site_id) ON DELETE CASCADE,
    INDEX idx_total_score (total_suitability_score),
    INDEX idx_site_latest (site_id, analysis_timestamp, result_id),
    INDEX idx_analysis_timestamp (analysis_timestamp)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
