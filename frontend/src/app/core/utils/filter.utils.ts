import {
  CategoryDistributionItem,
  FACTOR_KEYS,
  FactorKey,
  HistogramBin,
  LandTypeStat,
  RegionStat,
  SiteFilterState,
  SiteSummary,
  StatisticsResponse,
  SuitabilityCategory,
} from '../models/site.model';
import { getSuitabilityTier } from './score.utils';

export function applySiteFilters(sites: SiteSummary[], filters: SiteFilterState): SiteSummary[] {
  const query = filters.search.trim().toLowerCase();

  const filtered = sites.filter((site) => {
    if (query) {
      const hay = `${site.site_name} ${site.region} ${site.land_type}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    if (filters.region && site.region !== filters.region) return false;
    if (filters.land_type && site.land_type !== filters.land_type) return false;

    const score = site.total_score;
    if (filters.min_score !== null && (score === null || score < filters.min_score)) return false;
    if (filters.max_score !== null && (score === null || score > filters.max_score)) return false;

    if (filters.tier !== 'all') {
      const tier = getSuitabilityTier(score);
      if (filters.tier === 'excellent' && tier !== 'excellent') return false;
      if (filters.tier === 'good_plus' && tier !== 'excellent' && tier !== 'good') return false;
      if (filters.tier === 'fair_below' && (tier === 'excellent' || tier === 'good')) return false;
    }
    return true;
  });

  const dir = filters.order === 'asc' ? 1 : -1;
  return [...filtered].sort((a, b) => {
    if (filters.sort_by === 'site_name') {
      return a.site_name.localeCompare(b.site_name) * dir || a.site_id - b.site_id;
    }
    const av = a[filters.sort_by];
    const bv = b[filters.sort_by];
    if (av === null && bv === null) return a.site_id - b.site_id;
    if (av === null) return 1;
    if (bv === null) return -1;
    return (Number(av) - Number(bv)) * dir || a.site_id - b.site_id;
  });
}

export function uniqueSortedValues(sites: SiteSummary[], key: 'region' | 'land_type'): string[] {
  return [...new Set(sites.map((s) => s[key]).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

export function buildExportParams(filters: Partial<SiteFilterState>): Record<string, string> {
  const params: Record<string, string> = {};
  if (filters.min_score !== null && filters.min_score !== undefined) {
    params['min_score'] = String(filters.min_score);
  }
  if (filters.max_score !== null && filters.max_score !== undefined) {
    params['max_score'] = String(filters.max_score);
  }
  if (filters.region) params['region'] = filters.region;
  if (filters.land_type) params['land_type'] = filters.land_type;
  if (filters.search?.trim()) params['search'] = filters.search.trim();
  if (filters.sort_by) params['sort_by'] = filters.sort_by;
  if (filters.order) params['order'] = filters.order;
  return params;
}

const CATEGORIES: SuitabilityCategory[] = ['Excellent', 'Good', 'Fair', 'Poor', 'Very Poor'];

function categorizeScore(score: number): SuitabilityCategory {
  if (score >= 80) return 'Excellent';
  if (score >= 60) return 'Good';
  if (score >= 40) return 'Fair';
  if (score >= 20) return 'Poor';
  return 'Very Poor';
}

export function computeStatisticsFromSites(sites: SiteSummary[]): StatisticsResponse {
  const scored = sites.filter((s) => s.total_score !== null) as (SiteSummary & {
    total_score: number;
  })[];
  const totals = scored.map((s) => s.total_score).sort((a, b) => a - b);
  const n = totals.length;

  const avg = n ? totals.reduce((a, b) => a + b, 0) / n : null;
  const med = n
    ? n % 2 === 1
      ? totals[(n - 1) / 2]
      : (totals[n / 2 - 1] + totals[n / 2]) / 2
    : null;
  const std =
    n && avg !== null
      ? Math.sqrt(totals.reduce((acc, v) => acc + Math.pow(v - avg, 2), 0) / n)
      : null;

  const catCounts = new Map<SuitabilityCategory, number>(CATEGORIES.map((c) => [c, 0]));
  for (const s of scored) {
    const cat = s.category ?? categorizeScore(s.total_score);
    catCounts.set(cat, (catCounts.get(cat) ?? 0) + 1);
  }
  const category_distribution: CategoryDistributionItem[] = CATEGORIES.map((category) => ({
    category,
    count: catCounts.get(category) ?? 0,
  }));

  const bins = Array.from({ length: 10 }, () => 0);
  for (const t of totals) {
    bins[Math.min(Math.floor(t / 10), 9)] += 1;
  }
  const score_histogram: HistogramBin[] = bins.map((count, i) => ({
    range: `${i * 10}-${(i + 1) * 10}`,
    count,
  }));

  const factor_averages = {} as Record<FactorKey, number | null>;
  for (const key of FACTOR_KEYS) {
    const vals = scored.map((s) => s.scores?.[key]).filter((v): v is number => v !== undefined);
    factor_averages[key] = vals.length
      ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100
      : null;
  }

  const groupMap = <K extends 'land_type' | 'region'>(key: K) => {
    const groups = new Map<string, number[]>();
    for (const s of scored) {
      const k = s[key];
      const arr = groups.get(k) ?? [];
      arr.push(s.total_score);
      groups.set(k, arr);
    }
    return [...groups.entries()]
      .map(([name, vals]) => ({
        [key]: name,
        count: vals.length,
        average_score: Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100,
        max_score: Math.max(...vals),
      }))
      .sort((a, b) => b.average_score - a.average_score);
  };

  return {
    total_sites: sites.length,
    scored_sites: n,
    average_score: avg !== null ? Math.round(avg * 100) / 100 : null,
    median_score: med !== null ? Math.round(med * 100) / 100 : null,
    min_score: n ? totals[0] : null,
    max_score: n ? totals[n - 1] : null,
    std_dev: std !== null ? Math.round(std * 100) / 100 : null,
    factor_averages,
    category_distribution,
    score_histogram,
    by_land_type: groupMap('land_type') as unknown as LandTypeStat[],
    by_region: groupMap('region') as unknown as RegionStat[],
    top_sites: [...scored]
      .sort((a, b) => b.total_score - a.total_score || a.site_id - b.site_id)
      .slice(0, 10),
  };
}

export interface MapCluster {
  id: string;
  latitude: number;
  longitude: number;
  sites: SiteSummary[];
  averageScore: number | null;
}

/**
 * Deterministic zoom-aware spatial grid clustering so nearby markers never collide at
 * country/regional zoom levels and automatically separate as the user zooms in.
 */
export function clusterSitesForZoom(
  sites: SiteSummary[],
  zoom: number,
  enabled = true
): { clusters: MapCluster[]; singles: SiteSummary[] } {
  if (!enabled || zoom >= 12 || sites.length <= 1) {
    return { clusters: [], singles: sites };
  }
  // Cell size shrinks exponentially as zoom increases
  const cellDeg = 45 / Math.pow(2, Math.max(zoom, 1));
  const buckets = new Map<string, SiteSummary[]>();
  for (const s of sites) {
    const gx = Math.floor((s.latitude + 90) / cellDeg);
    const gy = Math.floor((s.longitude + 180) / cellDeg);
    const key = `${gx}:${gy}`;
    const arr = buckets.get(key) ?? [];
    arr.push(s);
    buckets.set(key, arr);
  }

  const clusters: MapCluster[] = [];
  const singles: SiteSummary[] = [];

  for (const [key, group] of buckets.entries()) {
    if (group.length === 1) {
      singles.push(group[0]);
    } else {
      const lat = group.reduce((a, s) => a + s.latitude, 0) / group.length;
      const lng = group.reduce((a, s) => a + s.longitude, 0) / group.length;
      const scored = group.map((s) => s.total_score).filter((v): v is number => v !== null);
      const avg = scored.length ? scored.reduce((a, b) => a + b, 0) / scored.length : null;
      clusters.push({
        id: key,
        latitude: lat,
        longitude: lng,
        sites: group,
        averageScore: avg,
      });
    }
  }
  return { clusters, singles };
}
