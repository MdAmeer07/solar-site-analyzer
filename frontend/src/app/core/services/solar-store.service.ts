import { Injectable, computed, inject, signal } from '@angular/core';
import { catchError, firstValueFrom, forkJoin, of } from 'rxjs';
import {
  DEFAULT_FILTERS,
  DEFAULT_WEIGHTS,
  ImportHistoryEntry,
  SiteDetail,
  SiteFilterState,
  SiteSummary,
  StatisticsResponse,
  Weights,
} from '../models/site.model';
import {
  applySiteFilters,
  computeStatisticsFromSites,
  uniqueSortedValues,
} from '../utils/filter.utils';
import { SiteApiService } from './site-api.service';
import { ToastService } from './toast.service';

export type LoadState = 'loading' | 'ready' | 'empty' | 'error';
export type ConnectionState = 'checking' | 'connected' | 'degraded' | 'offline';

const API_KEY_STORAGE = 'solar_intelligence_api_key';

export function extractApiError(err: unknown, fallback: string): string {
  const anyErr = err as {
    status?: number;
    error?: { error?: { message?: string; details?: string[] }; detail?: string };
    message?: string;
  };
  const apiMsg = anyErr?.error?.error?.message;
  if (apiMsg) return apiMsg;
  if (typeof anyErr?.error?.detail === 'string') return anyErr.error.detail;
  if (anyErr?.status === 0) {
    return 'Cannot reach the Solar Intelligence API service. Verify the FastAPI server and proxy are running.';
  }
  if (anyErr?.status === 503) {
    return 'Database connection is unavailable. Check that MySQL is running and accessible.';
  }
  return fallback;
}

@Injectable({ providedIn: 'root' })
export class SolarStoreService {
  private readonly api = inject(SiteApiService);
  private readonly toast = inject(ToastService);

  // Core portfolio state
  readonly loadState = signal<LoadState>('loading');
  readonly refreshing = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly errorDetails = signal<string[]>([]);
  readonly connectionState = signal<ConnectionState>('checking');

  private readonly savedSites = signal<SiteSummary[]>([]);
  private readonly savedStatistics = signal<StatisticsResponse | null>(null);

  readonly sites = signal<SiteSummary[]>([]);
  readonly statistics = signal<StatisticsResponse | null>(null);

  // Weights & Preview / Polygon simulation state
  readonly savedWeights = signal<Weights>({ ...DEFAULT_WEIGHTS });
  readonly defaultWeights = signal<Weights>({ ...DEFAULT_WEIGHTS });
  readonly activeWeights = signal<Weights>({ ...DEFAULT_WEIGHTS });
  readonly previewMode = signal<boolean>(false);
  readonly previewPolygon = signal<[number, number][] | null>(null);
  readonly previewAreaKm2 = signal<number | null>(null);

  // Filters & Selection
  readonly filters = signal<SiteFilterState>({ ...DEFAULT_FILTERS });
  readonly selectedSiteId = signal<number | null>(null);
  readonly selectedSiteDetail = signal<SiteDetail | null>(null);
  readonly detailLoading = signal<boolean>(false);
  readonly detailError = signal<string | null>(null);

  // Comparison (max 4 sites)
  readonly compareIds = signal<number[]>([]);

  // Import history & API Key
  readonly importHistory = signal<ImportHistoryEntry[]>([]);
  readonly apiKey = signal<string>(this.readStoredApiKey());
  readonly apiKeyModalOpen = signal<boolean>(false);

  // Derived signals
  readonly regions = computed(() => uniqueSortedValues(this.sites(), 'region'));
  readonly landTypes = computed(() => uniqueSortedValues(this.sites(), 'land_type'));

  readonly filteredSites = computed(() => applySiteFilters(this.sites(), this.filters()));

  readonly selectedSite = computed(() => {
    const id = this.selectedSiteId();
    if (id === null) return null;
    return this.sites().find((s) => s.site_id === id) ?? null;
  });

  readonly compareSites = computed(() => {
    const byId = new Map(this.sites().map((s) => [s.site_id, s]));
    return this.compareIds()
      .map((id) => byId.get(id))
      .filter((s): s is SiteSummary => Boolean(s));
  });

  readonly lastUpdatedAt = computed(() => {
    const timestamps = this.sites()
      .map((s) => s.analyzed_at)
      .filter((t): t is string => Boolean(t));
    if (!timestamps.length) return null;
    return [...timestamps].sort().at(-1) ?? null;
  });

  readonly activeFilterCount = computed(() => {
    const f = this.filters();
    let count = 0;
    if (f.search.trim()) count++;
    if (f.region) count++;
    if (f.land_type) count++;
    if (f.min_score !== null) count++;
    if (f.max_score !== null) count++;
    if (f.tier !== 'all') count++;
    return count;
  });

  async initialize(): Promise<void> {
    await this.loadPortfolio(true);
  }

  async loadPortfolio(isInitial = false): Promise<void> {
    if (isInitial || this.loadState() === 'error') {
      this.loadState.set('loading');
    } else {
      this.refreshing.set(true);
    }
    this.errorMessage.set(null);
    this.errorDetails.set([]);
    this.connectionState.set('checking');

    try {
      const [health, firstPage, statsRes, weightsRes] = await firstValueFrom(
        forkJoin([
          this.api.getHealth().pipe(
            catchError(() => of({ status: 'unavailable' as const, database: 'down' as const }))
          ),
          this.api.getSites({ sort_by: 'total_score', order: 'desc' }, 500, 0),
          this.api.getStatistics(),
          this.api.getWeights().pipe(
            catchError(() =>
              of({ weights: { ...DEFAULT_WEIGHTS }, defaults: { ...DEFAULT_WEIGHTS } })
            )
          ),
        ])
      );

      this.connectionState.set(
        health.status === 'ok' && health.database === 'up' ? 'connected' : 'degraded'
      );

      let allSites = [...firstPage.items];
      // Fetch remaining pages if dataset has more than 500 sites
      while (allSites.length < firstPage.total) {
        const nextPage = await firstValueFrom(
          this.api.getSites({ sort_by: 'total_score', order: 'desc' }, 500, allSites.length)
        );
        if (!nextPage.items.length) break;
        allSites = [...allSites, ...nextPage.items];
      }

      this.savedSites.set(allSites);
      this.savedStatistics.set(statsRes);
      this.savedWeights.set({ ...weightsRes.weights });
      this.defaultWeights.set({ ...weightsRes.defaults });
      this.activeWeights.set({ ...weightsRes.weights });

      this.sites.set(allSites);
      this.statistics.set(statsRes);
      this.previewMode.set(false);
      this.previewPolygon.set(null);
      this.previewAreaKm2.set(null);

      this.loadState.set(allSites.length > 0 ? 'ready' : 'empty');

      // Refresh selected site detail if still present
      const currentSelected = this.selectedSiteId();
      if (currentSelected !== null) {
        if (allSites.some((s) => s.site_id === currentSelected)) {
          void this.selectSite(currentSelected);
        } else {
          this.clearSelection();
        }
      }
    } catch (err) {
      this.connectionState.set('offline');
      const msg = extractApiError(
        err,
        'Unable to load solar site intelligence. Check that FastAPI and MySQL are running.'
      );
      this.errorMessage.set(msg);
      this.loadState.set('error');
    } finally {
      this.refreshing.set(false);
    }
  }

  async selectSite(siteId: number): Promise<void> {
    this.selectedSiteId.set(siteId);
    this.detailLoading.set(true);
    this.detailError.set(null);

    try {
      const detail = await firstValueFrom(this.api.getSiteDetail(siteId));
      // If preview weights are active, merge preview scores into detail breakdown transparently
      if (this.previewMode()) {
        const previewSite = this.sites().find((s) => s.site_id === siteId);
        if (previewSite && previewSite.scores && previewSite.total_score !== null) {
          const weights = this.activeWeights();
          detail.total_score = previewSite.total_score;
          detail.scores = previewSite.scores;
          detail.category = previewSite.category;
          detail.weights_used = { ...weights };
          detail.breakdown = detail.breakdown.map((row) => {
            const score = previewSite.scores![row.factor];
            const weight = weights[row.factor];
            return {
              ...row,
              score,
              weight,
              contribution: Math.round(score * weight * 100) / 100,
            };
          });
        }
      }
      this.selectedSiteDetail.set(detail);
    } catch (err) {
      this.detailError.set(extractApiError(err, 'Failed to load full site breakdown.'));
    } finally {
      this.detailLoading.set(false);
    }
  }

  clearSelection(): void {
    this.selectedSiteId.set(null);
    this.selectedSiteDetail.set(null);
    this.detailError.set(null);
  }

  updateFilters(patch: Partial<SiteFilterState>): void {
    this.filters.update((curr) => ({ ...curr, ...patch }));
  }

  resetFilters(): void {
    this.filters.set({ ...DEFAULT_FILTERS });
  }

  toggleCompare(siteId: number): void {
    const current = this.compareIds();
    if (current.includes(siteId)) {
      this.compareIds.set(current.filter((id) => id !== siteId));
      return;
    }
    if (current.length >= 4) {
      this.toast.show(
        'warning',
        'Comparison limit reached',
        'You can compare up to 4 sites at once. Remove a site to add another.'
      );
      return;
    }
    this.compareIds.set([...current, siteId]);
  }

  removeCompare(siteId: number): void {
    this.compareIds.update((ids) => ids.filter((id) => id !== siteId));
  }

  clearCompare(): void {
    this.compareIds.set([]);
  }

  isComparing(siteId: number): boolean {
    return this.compareIds().includes(siteId);
  }

  async runAnalysis(
    weights: Weights,
    persist: boolean,
    polygon?: [number, number][] | null
  ): Promise<{ ok: boolean; status?: number; message?: string; count?: number; areaKm2?: number | null }> {
    try {
      const payload = {
        weights,
        persist,
        ...(polygon && polygon.length >= 3 ? { polygon } : {}),
      };
      const res = await firstValueFrom(this.api.analyze(payload, this.apiKey()));

      if (persist) {
        this.toast.show(
          'success',
          'Scoring weights saved',
          'All portfolio sites have been recalculated and persisted.'
        );
        await this.loadPortfolio(false);
        return { ok: true, count: res.results.length, areaKm2: res.area_km2 };
      }

      // Preview mode (or polygon analysis): keep saved weights untouched, update active view
      this.activeWeights.set({ ...res.weights });
      this.previewMode.set(true);
      this.previewPolygon.set(polygon && polygon.length >= 3 ? polygon : null);
      this.previewAreaKm2.set(res.area_km2);
      this.sites.set(res.results);
      this.statistics.set(res.statistics);
      this.loadState.set(res.results.length > 0 ? 'ready' : 'empty');

      if (this.selectedSiteId() !== null) {
        const stillInSet = res.results.some((s) => s.site_id === this.selectedSiteId());
        if (stillInSet) {
          void this.selectSite(this.selectedSiteId()!);
        } else {
          this.clearSelection();
        }
      }

      return { ok: true, count: res.results.length, areaKm2: res.area_km2 };
    } catch (err) {
      const anyErr = err as { status?: number };
      const message = extractApiError(err, 'Analysis request failed.');
      if (anyErr?.status === 401) {
        this.apiKeyModalOpen.set(true);
      }
      return { ok: false, status: anyErr?.status, message };
    }
  }

  exitPreviewMode(): void {
    const saved = this.savedSites();
    this.sites.set(saved);
    this.statistics.set(this.savedStatistics() ?? computeStatisticsFromSites(saved));
    this.activeWeights.set({ ...this.savedWeights() });
    this.previewMode.set(false);
    this.previewPolygon.set(null);
    this.previewAreaKm2.set(null);
    this.loadState.set(saved.length > 0 ? 'ready' : 'empty');
    if (this.selectedSiteId() !== null) {
      void this.selectSite(this.selectedSiteId()!);
    }
  }

  setApiKey(key: string): void {
    const clean = key.trim();
    this.apiKey.set(clean);
    try {
      if (clean) {
        sessionStorage.setItem(API_KEY_STORAGE, clean);
      } else {
        sessionStorage.removeItem(API_KEY_STORAGE);
      }
    } catch {
      // Ignore storage errors in restricted environments
    }
  }

  recordImportHistory(entry: ImportHistoryEntry): void {
    this.importHistory.update((items) => [entry, ...items].slice(0, 15));
  }

  async exportFiltered(
    format: 'csv' | 'json',
    filtersOverride?: Partial<SiteFilterState>
  ): Promise<void> {
    try {
      const { blob, filename } = await firstValueFrom(
        this.api.exportSites(format, filtersOverride ?? this.filters())
      );
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      anchor.click();
      URL.revokeObjectURL(url);
      this.toast.show('success', `Exported ${format.toUpperCase()}`, `Downloaded ${filename}`);
    } catch (err) {
      this.toast.show('error', 'Export failed', extractApiError(err, 'Could not export sites.'));
    }
  }

  private readStoredApiKey(): string {
    try {
      return sessionStorage.getItem(API_KEY_STORAGE) ?? '';
    } catch {
      return '';
    }
  }
}
