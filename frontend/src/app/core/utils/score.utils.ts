import {
  FACTOR_KEYS,
  FactorKey,
  SiteSummary,
  SuitabilityCategory,
  SuitabilityTier,
  Weights,
} from '../models/site.model';

export const TIER_COLORS: Record<SuitabilityTier, string> = {
  excellent: '#126B47',
  good: '#11786B',
  fair: '#C77D1A',
  poor: '#C93B3B',
  unscored: '#6B7570',
};

export const TIER_BG_COLORS: Record<SuitabilityTier, string> = {
  excellent: '#DCF2E7',
  good: '#DFF3F0',
  fair: '#FEF3DB',
  poor: '#FEEAEA',
  unscored: '#ECEEE9',
};

export const CATEGORY_COLORS: Record<SuitabilityCategory, string> = {
  Excellent: TIER_COLORS.excellent,
  Good: TIER_COLORS.good,
  Fair: TIER_COLORS.fair,
  Poor: TIER_COLORS.poor,
  'Very Poor': '#991B1B',
};

export function getCategoryColor(category: string | null | undefined): string {
  if (category && category in CATEGORY_COLORS) {
    return CATEGORY_COLORS[category as SuitabilityCategory];
  }
  return TIER_COLORS.unscored;
}

export function getSuitabilityTier(score: number | null | undefined): SuitabilityTier {
  if (score === null || score === undefined || Number.isNaN(score)) {
    return 'unscored';
  }
  if (score >= 80) return 'excellent';
  if (score >= 60) return 'good';
  if (score >= 40) return 'fair';
  return 'poor';
}

export function getTierColor(score: number | null | undefined): string {
  return TIER_COLORS[getSuitabilityTier(score)];
}

export function getTierLabel(
  category: SuitabilityCategory | null | undefined,
  score: number | null | undefined
): string {
  if (category) return category;
  const tier = getSuitabilityTier(score);
  switch (tier) {
    case 'excellent':
      return 'Excellent';
    case 'good':
      return 'Good';
    case 'fair':
      return 'Fair';
    case 'poor':
      return 'Poor';
    default:
      return 'Unscored';
  }
}

export function formatScore(score: number | null | undefined, digits = 1): string {
  if (score === null || score === undefined || Number.isNaN(score)) {
    return '—';
  }
  return score.toFixed(digits);
}

export function estimateCapacityMw(areaSqm: number): number {
  return Math.round((areaSqm / 10_000) * 100) / 100;
}

export function formatCoordinates(lat: number, lng: number): string {
  const latHem = lat >= 0 ? 'N' : 'S';
  const lngHem = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}°${latHem}, ${Math.abs(lng).toFixed(4)}°${lngHem}`;
}

/** Pure scoring helpers mirroring backend app/domain/scoring.py for live draft impact preview. */
export function computeFactorSubScores(site: SiteSummary): Record<FactorKey, number> {
  const solar =
    site.solar_irradiance_kwh >= 5.5
      ? 100
      : site.solar_irradiance_kwh < 3.0
        ? 0
        : ((site.solar_irradiance_kwh - 3.0) / 2.5) * 100;

  const area =
    site.area_sqm >= 50_000
      ? 100
      : site.area_sqm < 5_000
        ? 0
        : ((site.area_sqm - 5_000) / 45_000) * 100;

  const grid =
    site.grid_distance_km <= 1
      ? 100
      : site.grid_distance_km >= 20
        ? 0
        : 100 - ((site.grid_distance_km - 1) / 19) * 100;

  const slope =
    site.slope_degrees <= 5
      ? 100
      : site.slope_degrees > 20
        ? 0
        : site.slope_degrees <= 15
          ? 100 - ((site.slope_degrees - 5) / 10) * 50
          : 50 - ((site.slope_degrees - 15) / 5) * 50;

  const infrastructure =
    site.road_distance_km <= 0.5
      ? 100
      : site.road_distance_km >= 5
        ? 0
        : 100 - ((site.road_distance_km - 0.5) / 4.5) * 100;

  return { solar, area, grid, slope, infrastructure };
}

export function computeWeightedTotal(site: SiteSummary, weights: Weights): number {
  const sub = site.scores ?? computeFactorSubScores(site);
  const raw = FACTOR_KEYS.reduce((acc, k) => acc + sub[k] * weights[k], 0);
  return Math.round(Math.min(Math.max(raw, 0), 100) * 100) / 100;
}

export function totalWeightPercent(weights: Weights): number {
  return Math.round(FACTOR_KEYS.reduce((sum, k) => sum + weights[k] * 100, 0) * 10) / 10;
}

export function areWeightsValid(weights: Weights): boolean {
  const sum = FACTOR_KEYS.reduce((acc, k) => acc + weights[k], 0);
  return (
    FACTOR_KEYS.every((k) => weights[k] >= 0 && weights[k] <= 1) && Math.abs(sum - 1) <= 0.001
  );
}

/** Normalize integer percentages (0..100) so they sum to exactly 100. */
export function normalizePercentages(pcts: Record<FactorKey, number>): Record<FactorKey, number> {
  const sum = FACTOR_KEYS.reduce((acc, k) => acc + Math.max(0, pcts[k]), 0);
  if (sum <= 0) {
    return { solar: 20, area: 20, grid: 20, slope: 20, infrastructure: 20 };
  }
  const scaled = {} as Record<FactorKey, number>;
  let running = 0;
  for (let i = 0; i < FACTOR_KEYS.length; i++) {
    const k = FACTOR_KEYS[i];
    if (i === FACTOR_KEYS.length - 1) {
      scaled[k] = Math.max(0, 100 - running);
    } else {
      const val = Math.round((Math.max(0, pcts[k]) / sum) * 100);
      scaled[k] = val;
      running += val;
    }
  }
  return scaled;
}
