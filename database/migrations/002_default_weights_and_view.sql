-- INSERT IGNORE keeps any weights an operator has already changed.
INSERT IGNORE INTO analysis_parameters (parameter_name, weight_value, description) VALUES
('solar_irradiance_weight', 0.35, 'Weight for solar irradiance'),
('area_weight',             0.25, 'Weight for available land area'),
('grid_distance_weight',    0.20, 'Weight for distance to power grid'),
('slope_weight',            0.15, 'Weight for terrain slope'),
('infrastructure_weight',   0.05, 'Weight for road / infrastructure proximity');

-- Latest result per site. result_id breaks ties between runs in the same second.
CREATE OR REPLACE VIEW sites_with_scores AS
SELECT
    s.site_id, s.site_name, s.latitude, s.longitude, s.area_sqm,
    s.solar_irradiance_kwh, s.grid_distance_km, s.slope_degrees,
    s.road_distance_km, s.elevation_m, s.land_type, s.region,
    ar.solar_irradiance_score, ar.area_score, ar.grid_distance_score,
    ar.slope_score, ar.infrastructure_score, ar.total_suitability_score,
    ar.analysis_timestamp
FROM sites s
LEFT JOIN (
    SELECT site_id, solar_irradiance_score, area_score, grid_distance_score,
           slope_score, infrastructure_score, total_suitability_score, analysis_timestamp,
           ROW_NUMBER() OVER (
               PARTITION BY site_id ORDER BY analysis_timestamp DESC, result_id DESC
           ) AS rn
    FROM analysis_results
) ar ON s.site_id = ar.site_id AND ar.rn = 1;
