export type FactorKey = 'solar' | 'area' | 'grid' | 'slope' | 'infrastructure';

export type SuitabilityCategory = 'Excellent' | 'Good' | 'Fair' | 'Poor' | 'Very Poor';

export type SuitabilityTier = 'excellent' | 'good' | 'fair' | 'poor' | 'unscored';

export interface FactorScores {
  solar: number;
  area: number;
  grid: number;
  slope: number;
  infrastructure: number;
}

export type Weights = FactorScores;

export const FACTOR_KEYS: readonly FactorKey[] = [
  'solar',
  'area',
  'grid',
  'slope',
  'infrastructure',
];

export const DEFAULT_WEIGHTS: Weights = {
  solar: 0.35,
  area: 0.25,
  grid: 0.2,
  slope: 0.15,
  infrastructure: 0.05,
};

export interface FactorMetadata {
  key: FactorKey;
  label: string;
  shortLabel: string;
  rawField: keyof SiteSummary;
  unit: string;
  description: string;
  ruleSummary: string;
}

export const FACTOR_META: Record<FactorKey, FactorMetadata> = {
  solar: {
    key: 'solar',
    label: 'Solar Irradiance',
    shortLabel: 'Irradiance',
    rawField: 'solar_irradiance_kwh',
    unit: 'kWh/m²/day',
    description: 'Daily average global horizontal solar irradiance.',
    ruleSummary: '100 pts at >= 5.5 kWh/m²/day, linear down to 0 pts below 3.0.',
  },
  area: {
    key: 'area',
    label: 'Available Land Area',
    shortLabel: 'Land Area',
    rawField: 'area_sqm',
    unit: 'm²',
    description: 'Contiguous developable parcel area for solar array layout.',
    ruleSummary: '100 pts at >= 50,000 m², linear down to 0 pts below 5,000 m².',
  },
  grid: {
    key: 'grid',
    label: 'Power Grid Proximity',
    shortLabel: 'Grid Dist.',
    rawField: 'grid_distance_km',
    unit: 'km',
    description: 'Distance to nearest substation or transmission tie-in point.',
    ruleSummary: '100 pts at <= 1.0 km, linear down to 0 pts at >= 20.0 km.',
  },
  slope: {
    key: 'slope',
    label: 'Terrain Slope',
    shortLabel: 'Slope',
    rawField: 'slope_degrees',
    unit: '°',
    description: 'Average terrain gradient affecting mounting and grading costs.',
    ruleSummary: '100 pts at <= 5°, 50 pts at 15°, linear to 0 pts above 20°.',
  },
  infrastructure: {
    key: 'infrastructure',
    label: 'Road & Access Proximity',
    shortLabel: 'Road Dist.',
    rawField: 'road_distance_km',
    unit: 'km',
    description: 'Distance to serviceable access road for construction & O&M.',
    ruleSummary: '100 pts at <= 0.5 km, linear down to 0 pts at >= 5.0 km.',
  },
};

export interface SiteSummary {
  site_id: number;
  site_name: string;
  latitude: number;
  longitude: number;
  area_sqm: number;
  solar_irradiance_kwh: number;
  grid_distance_km: number;
  slope_degrees: number;
  road_distance_km: number;
  elevation_m: number;
  land_type: string;
  region: string;
  scores: FactorScores | null;
  total_score: number | null;
  category: SuitabilityCategory | null;
  analyzed_at: string | null;
}

export interface BreakdownRow {
  factor: FactorKey;
  raw_value: number;
  unit: string;
  score: number;
  weight: number;
  contribution: number;
}

export interface SiteDetail extends SiteSummary {
  rank: number | null;
  total_ranked: number;
  estimated_capacity_mw: number;
  breakdown: BreakdownRow[];
  weights_used: Weights | null;
}

export interface SiteListResponse {
  items: SiteSummary[];
  total: number;
  limit: number;
  offset: number;
}

export interface CategoryDistributionItem {
  category: SuitabilityCategory;
  count: number;
}

export interface HistogramBin {
  range: string;
  count: number;
}

export interface LandTypeStat {
  land_type: string;
  count: number;
  average_score: number;
  max_score: number;
}

export interface RegionStat {
  region: string;
  count: number;
  average_score: number;
  max_score: number;
}

export interface StatisticsResponse {
  total_sites: number;
  scored_sites: number;
  average_score: number | null;
  median_score: number | null;
  min_score: number | null;
  max_score: number | null;
  std_dev: number | null;
  factor_averages: Record<FactorKey, number | null>;
  category_distribution: CategoryDistributionItem[];
  score_histogram: HistogramBin[];
  by_land_type: LandTypeStat[];
  by_region: RegionStat[];
  top_sites: SiteSummary[];
}

export interface WeightsResponse {
  weights: Weights;
  defaults: Weights;
}

export interface AnalyzeRequestPayload {
  weights: Weights;
  persist: boolean;
  site_ids?: number[];
  polygon?: [number, number][];
}

export interface AnalyzeResponse {
  weights: Weights;
  persisted: boolean;
  area_km2: number | null;
  results: SiteSummary[];
  statistics: StatisticsResponse;
}

export interface UploadResponse {
  processed: number;
  inserted: number;
  updated: number;
}

export interface HealthResponse {
  status: 'ok' | 'unavailable';
  database: 'up' | 'down';
}

export type SortColumn =
  | 'total_score'
  | 'site_name'
  | 'area_sqm'
  | 'solar_irradiance_kwh'
  | 'grid_distance_km'
  | 'slope_degrees'
  | 'road_distance_km'
  | 'elevation_m'
  | 'site_id';

export type SortOrder = 'asc' | 'desc';

export interface SiteFilterState {
  search: string;
  region: string;
  land_type: string;
  min_score: number | null;
  max_score: number | null;
  tier: 'all' | 'excellent' | 'good_plus' | 'fair_below';
  sort_by: SortColumn;
  order: SortOrder;
}

export const DEFAULT_FILTERS: SiteFilterState = {
  search: '',
  region: '',
  land_type: '',
  min_score: null,
  max_score: null,
  tier: 'all',
  sort_by: 'total_score',
  order: 'desc',
};

export interface ImportHistoryEntry {
  id: string;
  timestamp: string;
  filename: string;
  status: 'success' | 'error';
  processed?: number;
  inserted?: number;
  updated?: number;
  message: string;
  details?: string[];
}
