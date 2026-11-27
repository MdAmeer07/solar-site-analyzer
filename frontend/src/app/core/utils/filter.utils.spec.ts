import {
  applySiteFilters,
  buildExportParams,
  clusterSitesForZoom,
  computeStatisticsFromSites,
  uniqueSortedValues,
} from './filter.utils';
import { DEFAULT_FILTERS, SiteSummary } from '../models/site.model';

function makeSite(
  id: number,
  name: string,
  score: number | null,
  extra: Partial<SiteSummary> = {}
): SiteSummary {
  return {
    site_id: id,
    site_name: name,
    latitude: 11.0 + id * 0.01,
    longitude: 77.0 + id * 0.01,
    area_sqm: 45000,
    solar_irradiance_kwh: 5.7,
    grid_distance_km: 2.1,
    slope_degrees: 3.0,
    road_distance_km: 0.8,
    elevation_m: 400,
    land_type: 'Agricultural',
    region: 'Tamil Nadu',
    scores: score === null ? null : { solar: score, area: score, grid: score, slope: score, infrastructure: score },
    total_score: score,
    category: score === null ? null : score >= 80 ? 'Excellent' : score >= 60 ? 'Good' : 'Fair',
    analyzed_at: '2026-11-26 10:00:00',
    ...extra,
  };
}

describe('filter.utils', () => {
  const sites = [
    makeSite(1, 'Alpha Park', 72, { land_type: 'Industrial', region: 'Karnataka' }),
    makeSite(2, 'Beta Plains', 94, { land_type: 'Wasteland', region: 'Tamil Nadu' }),
    makeSite(3, 'Gamma Ridge', null, { land_type: 'Hilly', region: 'Tamil Nadu' }),
  ];

  it('sorts descending by total_score with unscored sites last', () => {
    const ids = applySiteFilters(sites, DEFAULT_FILTERS).map((s) => s.site_id);
    expect(ids).toEqual([2, 1, 3]);
  });

  it('filters by search, region, land_type, tier, and score bounds', () => {
    expect(applySiteFilters(sites, { ...DEFAULT_FILTERS, search: 'alp' }).map((s) => s.site_id)).toEqual([1]);
    expect(applySiteFilters(sites, { ...DEFAULT_FILTERS, region: 'Tamil Nadu', tier: 'excellent' }).map((s) => s.site_id)).toEqual([2]);
    expect(applySiteFilters(sites, { ...DEFAULT_FILTERS, min_score: 70, max_score: 80 }).map((s) => s.site_id)).toEqual([1]);
  });

  it('extracts sorted unique region and land_type values', () => {
    expect(uniqueSortedValues(sites, 'region')).toEqual(['Karnataka', 'Tamil Nadu']);
    expect(uniqueSortedValues(sites, 'land_type')).toEqual(['Hilly', 'Industrial', 'Wasteland']);
  });

  it('builds clean export params omitting empty fields', () => {
    expect(buildExportParams({ min_score: 80, region: 'Tamil Nadu', search: '  solar ' })).toEqual({
      min_score: '80',
      region: 'Tamil Nadu',
      search: 'solar',
    });
  });

  it('computes accurate portfolio statistics and zoom clusters', () => {
    const stats = computeStatisticsFromSites(sites);
    expect(stats.total_sites).toBe(3);
    expect(stats.scored_sites).toBe(2);
    expect(stats.average_score).toBe(83);
    expect(stats.max_score).toBe(94);
    expect(stats.min_score).toBe(72);

    const lowZoom = clusterSitesForZoom(sites, 6, true);
    expect(lowZoom.clusters.length).toBe(1);
    expect(lowZoom.clusters[0].sites.length).toBe(3);

    const highZoom = clusterSitesForZoom(sites, 13, true);
    expect(highZoom.clusters.length).toBe(0);
    expect(highZoom.singles.length).toBe(3);
  });
});
