import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
  effect,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import * as L from 'leaflet';
import {
  FACTOR_META,
  SiteSummary,
  SortColumn,
} from '../../core/models/site.model';
import { SolarStoreService } from '../../core/services/solar-store.service';
import { ToastService } from '../../core/services/toast.service';
import { clusterSitesForZoom } from '../../core/utils/filter.utils';
import {
  estimateCapacityMw,
  formatCoordinates,
  formatScore,
  getSuitabilityTier,
  getTierColor,
} from '../../core/utils/score.utils';
import { IconComponent } from '../../shared/components/icon.component';
import { StatePanelComponent } from '../../shared/components/state-panel.component';
import { TierBadgeComponent } from '../../shared/components/tier-badge.component';

type BasemapId = 'positron' | 'osm' | 'terrain' | 'satellite';

interface BasemapConfig {
  id: BasemapId;
  label: string;
  url: string;
  attribution: string;
  subdomains?: string;
}

const BASEMAPS: Record<BasemapId, BasemapConfig> = {
  positron: {
    id: 'positron',
    label: 'Clean Light GIS',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
  },
  osm: {
    id: 'osm',
    label: 'Standard Streets',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
  },
  terrain: {
    id: 'terrain',
    label: 'Terrain & Relief',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap &copy; OpenTopoMap',
  },
  satellite: {
    id: 'satellite',
    label: 'Satellite Imagery',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
  },
};

@Component({
  selector: 'app-map-explorer-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, IconComponent, StatePanelComponent, TierBadgeComponent],
  templateUrl: './map-explorer-page.component.html',
  styleUrl: './map-explorer-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MapExplorerPageComponent implements AfterViewInit, OnDestroy {
  readonly store = inject(SolarStoreService);
  private readonly toast = inject(ToastService);

  @ViewChild('mapShell') mapShell?: ElementRef<HTMLDivElement>;
  @ViewChild('mapCanvas') mapCanvas?: ElementRef<HTMLDivElement>;

  private map?: L.Map;
  private tileLayer?: L.TileLayer;
  private markerLayer = L.layerGroup();
  private polygonLayer = L.layerGroup();
  private hasInitialFitted = false;

  readonly factorMeta = FACTOR_META;
  readonly basemaps = Object.values(BASEMAPS);

  readonly activeBasemap = signal<BasemapId>('positron');
  readonly layerMenuOpen = signal(false);
  readonly legendOpen = signal(true);
  readonly clusteringEnabled = signal(true);
  readonly isFullscreen = signal(false);
  readonly currentZoom = signal(8);
  readonly filtersExpanded = signal(false);

  readonly drawMode = signal(false);
  readonly draftPolygon = signal<[number, number][]>([]);
  readonly analyzingPolygon = signal(false);

  readonly sortOptions: { value: SortColumn; label: string }[] = [
    { value: 'total_score', label: 'Suitability Score' },
    { value: 'solar_irradiance_kwh', label: 'Solar Irradiance' },
    { value: 'area_sqm', label: 'Land Area' },
    { value: 'grid_distance_km', label: 'Grid Distance' },
    { value: 'slope_degrees', label: 'Terrain Slope' },
    { value: 'site_name', label: 'Site Name' },
  ];

  private readonly onFullscreenChange = (): void => {
    this.isFullscreen.set(Boolean(document.fullscreenElement));
    setTimeout(() => this.map?.invalidateSize(), 100);
  };

  constructor() {
    effect(() => {
      const state = this.store.loadState();
      const filtered = this.store.filteredSites();
      const selectedId = this.store.selectedSiteId();
      const clustering = this.clusteringEnabled();
      const zoom = this.currentZoom();
      const savedPoly = this.store.previewPolygon();
      const draft = this.draftPolygon();

      if (state === 'ready' || state === 'empty') {
        setTimeout(() => {
          this.ensureMap();
          this.renderMarkers(filtered, selectedId, zoom, clustering);
          this.renderPolygonOverlay(draft.length ? draft : savedPoly);
        }, 20);
      }
    });
  }

  ngAfterViewInit(): void {
    document.addEventListener('fullscreenchange', this.onFullscreenChange);
    if (this.store.loadState() === 'ready' || this.store.loadState() === 'empty') {
      setTimeout(() => {
        this.ensureMap();
        this.renderMarkers(
          this.store.filteredSites(),
          this.store.selectedSiteId(),
          this.currentZoom(),
          this.clusteringEnabled()
        );
      }, 40);
    }
  }

  ngOnDestroy(): void {
    document.removeEventListener('fullscreenchange', this.onFullscreenChange);
    this.map?.remove();
    this.map = undefined;
  }

  private ensureMap(): void {
    const el = this.mapCanvas?.nativeElement;
    if (!el) return;
    if (this.map) {
      this.map.invalidateSize();
      return;
    }

    this.map = L.map(el, {
      zoomControl: false,
      attributionControl: true,
    }).setView([10.9, 77.15], 8);

    this.applyBasemap(this.activeBasemap());
    this.polygonLayer.addTo(this.map);
    this.markerLayer.addTo(this.map);

    this.currentZoom.set(this.map.getZoom());

    this.map.on('zoomend', () => {
      if (this.map) {
        this.currentZoom.set(this.map.getZoom());
      }
    });

    this.map.on('click', (e: L.LeafletMouseEvent) => {
      if (!this.drawMode()) return;
      const point: [number, number] = [
        Number(e.latlng.lat.toFixed(5)),
        Number(e.latlng.lng.toFixed(5)),
      ];
      this.draftPolygon.update((pts) => (pts.length < 200 ? [...pts, point] : pts));
    });
  }

  private applyBasemap(id: BasemapId): void {
    if (!this.map) return;
    if (this.tileLayer) {
      this.map.removeLayer(this.tileLayer);
    }
    const cfg = BASEMAPS[id];
    this.tileLayer = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      subdomains: cfg.subdomains ?? 'abc',
      maxZoom: 19,
    });
    this.tileLayer.addTo(this.map);
  }

  selectBasemap(id: BasemapId): void {
    this.activeBasemap.set(id);
    this.layerMenuOpen.set(false);
    this.applyBasemap(id);
  }

  toggleClustering(): void {
    this.clusteringEnabled.update((v) => !v);
  }

  zoomIn(): void {
    this.map?.zoomIn();
  }

  zoomOut(): void {
    this.map?.zoomOut();
  }

  resetExtent(): void {
    if (!this.map) return;
    const sites = this.store.filteredSites().length
      ? this.store.filteredSites()
      : this.store.sites();
    if (sites.length > 0) {
      const bounds = L.latLngBounds(sites.map((s) => [s.latitude, s.longitude] as [number, number]));
      this.map.fitBounds(bounds, { padding: [46, 46], maxZoom: 12 });
    } else {
      this.map.setView([10.9, 77.15], 8);
    }
  }

  toggleFullscreen(): void {
    const shell = this.mapShell?.nativeElement;
    if (!shell) return;
    if (!document.fullscreenElement) {
      shell.requestFullscreen?.().catch(() => {
        this.toast.show('warning', 'Fullscreen unavailable', 'Browser blocked fullscreen mode.');
      });
    } else {
      document.exitFullscreen?.();
    }
  }

  private renderMarkers(
    sites: SiteSummary[],
    selectedId: number | null,
    zoom: number,
    clustering: boolean
  ): void {
    if (!this.map) return;
    this.markerLayer.clearLayers();

    if (!this.hasInitialFitted && sites.length > 0) {
      this.hasInitialFitted = true;
      const bounds = L.latLngBounds(sites.map((s) => [s.latitude, s.longitude] as [number, number]));
      this.map.fitBounds(bounds, { padding: [46, 46], maxZoom: 12 });
    }

    const { clusters, singles } = clusterSitesForZoom(sites, zoom, clustering);

    for (const cluster of clusters) {
      const color = getTierColor(cluster.averageScore);
      const count = cluster.sites.length;
      const size = count >= 20 ? 44 : count >= 8 ? 38 : 34;

      const icon = L.divIcon({
        className: 'si-cluster-icon',
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
        html: `<div class="si-cluster-badge" style="width:${size}px;height:${size}px;border:3px solid ${color};">${count}</div>`,
      });

      const marker = L.marker([cluster.latitude, cluster.longitude], { icon });
      marker.bindTooltip(
        `<strong>${count} sites in cluster</strong><br/>Mean score: ${formatScore(cluster.averageScore)}`,
        { className: 'si-map-tooltip', direction: 'top' }
      );
      marker.on('click', () => {
        if (!this.map || this.drawMode()) return;
        const bounds = L.latLngBounds(
          cluster.sites.map((s) => [s.latitude, s.longitude] as [number, number])
        );
        this.map.fitBounds(bounds, { padding: [48, 48], maxZoom: 14 });
      });
      marker.addTo(this.markerLayer);
    }

    for (const site of singles) {
      const isSelected = site.site_id === selectedId;
      const color = getTierColor(site.total_score);
      const showScoreLabel = zoom >= 11 || isSelected;
      const size = isSelected ? 34 : showScoreLabel ? 28 : 16;

      const icon = L.divIcon({
        className: 'si-site-marker-icon',
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
        html: showScoreLabel
          ? `<div class="si-site-pin ${isSelected ? 'is-selected' : ''}" style="width:${size}px;height:${size}px;background:${color};font-size:${isSelected ? 11 : 10}px;">${site.total_score !== null ? Math.round(site.total_score) : '—'}</div>`
          : `<div class="si-site-pin" style="width:${size}px;height:${size}px;background:${color};"></div>`,
      });

      const marker = L.marker([site.latitude, site.longitude], {
        icon,
        zIndexOffset: isSelected ? 1000 : 0,
      });
      marker.bindTooltip(
        `<strong>${site.site_name}</strong><br/>${site.region} · Score ${formatScore(site.total_score)} (${site.category ?? 'Unscored'})`,
        { className: 'si-map-tooltip', direction: 'top' }
      );
      marker.on('click', () => {
        if (this.drawMode()) return;
        this.focusSite(site);
      });
      marker.addTo(this.markerLayer);
    }
  }

  private renderPolygonOverlay(polygon: [number, number][] | null): void {
    this.polygonLayer.clearLayers();
    if (!polygon || !polygon.length) return;

    if (polygon.length >= 2) {
      L.polygon(polygon, {
        color: '#126B47',
        weight: 2,
        dashArray: this.drawMode() ? '6 4' : undefined,
        fillColor: '#B85D0B',
        fillOpacity: 0.14,
      }).addTo(this.polygonLayer);
    }

    if (this.drawMode()) {
      for (const pt of polygon) {
        L.circleMarker(pt, {
          radius: 5,
          color: '#111C18',
          weight: 2,
          fillColor: '#C4DF7D',
          fillOpacity: 1,
        }).addTo(this.polygonLayer);
      }
    }
  }

  focusSite(site: SiteSummary): void {
    void this.store.selectSite(site.site_id);
    if (this.map) {
      this.map.setView([site.latitude, site.longitude], Math.max(this.map.getZoom(), 11), {
        animate: true,
      });
    }
  }

  centerSelected(): void {
    const s = this.store.selectedSite();
    if (s && this.map) {
      this.map.setView([s.latitude, s.longitude], Math.max(this.map.getZoom(), 12), {
        animate: true,
      });
    }
  }

  toggleDrawMode(): void {
    if (this.drawMode()) {
      this.cancelDrawing();
    } else {
      this.drawMode.set(true);
      this.draftPolygon.set([]);
    }
  }

  undoPolygonPoint(): void {
    this.draftPolygon.update((pts) => pts.slice(0, -1));
  }

  cancelDrawing(): void {
    this.drawMode.set(false);
    this.draftPolygon.set([]);
  }

  async analyzeDrawnPolygon(): Promise<void> {
    const pts = this.draftPolygon();
    if (pts.length < 3) {
      this.toast.show('warning', 'Need 3+ vertices', 'Click at least three corners on the map to define an area.');
      return;
    }
    this.analyzingPolygon.set(true);
    const res = await this.store.runAnalysis(this.store.activeWeights(), false, pts);
    this.analyzingPolygon.set(false);
    this.drawMode.set(false);
    this.draftPolygon.set([]);

    if (res.ok) {
      this.toast.show(
        'success',
        'Custom area analyzed',
        `${res.count ?? 0} site(s) found inside ${res.areaKm2 ?? 0} km² polygon.`
      );
    } else {
      this.toast.show('error', 'Polygon analysis failed', res.message);
    }
  }

  siteTier(score: number | null | undefined): string {
    return getSuitabilityTier(score);
  }

  formatCoords(lat: number, lng: number): string {
    return formatCoordinates(lat, lng);
  }

  capacityMw(areaSqm: number): number {
    return estimateCapacityMw(areaSqm);
  }

  setSearch(search: string): void {
    this.store.updateFilters({ search });
  }

  setRegion(region: string): void {
    this.store.updateFilters({ region });
  }

  setLandType(land_type: string): void {
    this.store.updateFilters({ land_type });
  }

  setTier(tier: 'all' | 'excellent' | 'good_plus' | 'fair_below'): void {
    this.store.updateFilters({ tier });
  }

  setSortBy(sort_by: SortColumn): void {
    this.store.updateFilters({ sort_by });
  }

  toggleSortOrder(): void {
    this.store.updateFilters({
      order: this.store.filters().order === 'desc' ? 'asc' : 'desc',
    });
  }

  setMinScore(value: string): void {
    const num = value === '' ? null : Math.max(0, Math.min(100, Number(value)));
    this.store.updateFilters({ min_score: Number.isNaN(num as number) ? null : num });
  }

  setMaxScore(value: string): void {
    const num = value === '' ? null : Math.max(0, Math.min(100, Number(value)));
    this.store.updateFilters({ max_score: Number.isNaN(num as number) ? null : num });
  }
}
