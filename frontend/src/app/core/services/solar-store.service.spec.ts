import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { DEFAULT_WEIGHTS, SiteSummary } from '../models/site.model';
import { SiteApiService } from './site-api.service';
import { SolarStoreService } from './solar-store.service';
import { computeStatisticsFromSites } from '../utils/filter.utils';

function sampleSite(id: number, score = 88): SiteSummary {
  return {
    site_id: id,
    site_name: `Site ${id}`,
    latitude: 11.0 + id * 0.05,
    longitude: 77.0 + id * 0.05,
    area_sqm: 50000,
    solar_irradiance_kwh: 5.8,
    grid_distance_km: 1.5,
    slope_degrees: 2.0,
    road_distance_km: 0.5,
    elevation_m: 400,
    land_type: 'Wasteland',
    region: 'Tamil Nadu',
    scores: { solar: 100, area: 100, grid: 90, slope: 100, infrastructure: 100 },
    total_score: score,
    category: score >= 80 ? 'Excellent' : 'Good',
    analyzed_at: '2026-11-26 11:00:00',
  };
}

describe('SolarStoreService', () => {
  it('loads portfolio into ready state and supports preview/revert', async () => {
    const initialSites = [sampleSite(1, 95), sampleSite(2, 75)];
    const previewSites = [sampleSite(1, 80), sampleSite(2, 99)];

    const mockApi = {
      getHealth: () => of({ status: 'ok', database: 'up' }),
      getSites: () => of({ items: initialSites, total: 2, limit: 500, offset: 0 }),
      getStatistics: () => of(computeStatisticsFromSites(initialSites)),
      getWeights: () => of({ weights: DEFAULT_WEIGHTS, defaults: DEFAULT_WEIGHTS }),
      analyze: () =>
        of({
          weights: { solar: 0.6, area: 0.1, grid: 0.1, slope: 0.1, infrastructure: 0.1 },
          persisted: false,
          area_km2: null,
          results: previewSites,
          statistics: computeStatisticsFromSites(previewSites),
        }),
    };

    TestBed.configureTestingModule({
      providers: [{ provide: SiteApiService, useValue: mockApi }],
    });
    const store = TestBed.inject(SolarStoreService);

    await store.initialize();
    expect(store.loadState()).toBe('ready');
    expect(store.connectionState()).toBe('connected');
    expect(store.sites().length).toBe(2);

    const res = await store.runAnalysis(
      { solar: 0.6, area: 0.1, grid: 0.1, slope: 0.1, infrastructure: 0.1 },
      false
    );
    expect(res.ok).toBeTrue();
    expect(store.previewMode()).toBeTrue();
    expect(store.sites()[1].total_score).toBe(99);

    store.exitPreviewMode();
    expect(store.previewMode()).toBeFalse();
    expect(store.sites()[1].total_score).toBe(75);
  });

  it('sets empty state when backend returns 0 sites and error state on failure', async () => {
    let shouldFail = false;
    const mockApi = {
      getHealth: () => of({ status: 'ok', database: 'up' }),
      getSites: () =>
        shouldFail
          ? throwError(() => ({ status: 503 }))
          : of({ items: [], total: 0, limit: 500, offset: 0 }),
      getStatistics: () => of(computeStatisticsFromSites([])),
      getWeights: () => of({ weights: DEFAULT_WEIGHTS, defaults: DEFAULT_WEIGHTS }),
    };

    TestBed.configureTestingModule({
      providers: [{ provide: SiteApiService, useValue: mockApi }],
    });
    const store = TestBed.inject(SolarStoreService);

    await store.initialize();
    expect(store.loadState()).toBe('empty');

    shouldFail = true;
    await store.loadPortfolio(true);
    expect(store.loadState()).toBe('error');
    expect(store.connectionState()).toBe('offline');
  });

  it('enforces max 4 sites in comparison selection', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: SiteApiService, useValue: {} }],
    });
    const store = TestBed.inject(SolarStoreService);

    [1, 2, 3, 4, 5].forEach((id) => store.toggleCompare(id));
    expect(store.compareIds()).toEqual([1, 2, 3, 4]);

    store.toggleCompare(2);
    expect(store.compareIds()).toEqual([1, 3, 4]);
  });
});
