import {
  areWeightsValid,
  computeFactorSubScores,
  computeWeightedTotal,
  estimateCapacityMw,
  formatScore,
  getSuitabilityTier,
  getTierColor,
  normalizePercentages,
  TIER_COLORS,
} from './score.utils';
import { DEFAULT_WEIGHTS, SiteSummary } from '../models/site.model';

const SAMPLE_SITE: SiteSummary = {
  site_id: 9,
  site_name: 'Sulur Airbase Adjacent',
  latitude: 11.0244,
  longitude: 77.1686,
  area_sqm: 95000,
  solar_irradiance_kwh: 6.2,
  grid_distance_km: 0.5,
  slope_degrees: 0.8,
  road_distance_km: 0.2,
  elevation_m: 405,
  land_type: 'Open Land',
  region: 'Tamil Nadu',
  scores: { solar: 100, area: 100, grid: 100, slope: 100, infrastructure: 100 },
  total_score: 100,
  category: 'Excellent',
  analyzed_at: '2026-11-26 10:35:19',
};

describe('score.utils', () => {
  it('classifies suitability tiers accurately across boundaries', () => {
    expect(getSuitabilityTier(100)).toBe('excellent');
    expect(getSuitabilityTier(80)).toBe('excellent');
    expect(getSuitabilityTier(79.9)).toBe('good');
    expect(getSuitabilityTier(60)).toBe('good');
    expect(getSuitabilityTier(59.9)).toBe('fair');
    expect(getSuitabilityTier(40)).toBe('fair');
    expect(getSuitabilityTier(39.9)).toBe('poor');
    expect(getSuitabilityTier(0)).toBe('poor');
    expect(getSuitabilityTier(null)).toBe('unscored');
  });

  it('returns consistent semantic colors and score formatting', () => {
    expect(getTierColor(92)).toBe(TIER_COLORS.excellent);
    expect(getTierColor(65)).toBe(TIER_COLORS.good);
    expect(getTierColor(45)).toBe(TIER_COLORS.fair);
    expect(getTierColor(15)).toBe(TIER_COLORS.poor);
    expect(getTierColor(null)).toBe(TIER_COLORS.unscored);
    expect(formatScore(null)).toBe('—');
    expect(formatScore(0)).toBe('0.0');
    expect(formatScore(89.54, 1)).toBe('89.5');
  });

  it('computes factor sub-scores and weighted totals matching backend formulas', () => {
    const subs = computeFactorSubScores(SAMPLE_SITE);
    expect(subs.solar).toBe(100);
    expect(subs.area).toBe(100);
    expect(subs.grid).toBe(100);
    expect(subs.slope).toBe(100);
    expect(subs.infrastructure).toBe(100);
    expect(computeWeightedTotal(SAMPLE_SITE, DEFAULT_WEIGHTS)).toBe(100);
    expect(estimateCapacityMw(SAMPLE_SITE.area_sqm)).toBe(9.5);
  });

  it('validates weights and normalizes percentages to 100', () => {
    expect(areWeightsValid(DEFAULT_WEIGHTS)).toBeTrue();
    expect(
      areWeightsValid({ solar: 0.5, area: 0.2, grid: 0.2, slope: 0.2, infrastructure: 0.1 })
    ).toBeFalse();

    const norm = normalizePercentages({
      solar: 70,
      area: 50,
      grid: 40,
      slope: 30,
      infrastructure: 10,
    });
    const sum = Object.values(norm).reduce((a, b) => a + b, 0);
    expect(sum).toBe(100);
  });
});
