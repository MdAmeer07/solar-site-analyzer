import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
  computed,
  effect,
  inject,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import * as L from 'leaflet';
import type { EChartsCoreOption } from 'echarts';
import { FACTOR_KEYS, FACTOR_META, SiteSummary } from '../../core/models/site.model';
import { SolarStoreService } from '../../core/services/solar-store.service';
import { CHART_THEME, CHART_TOOLTIP_STYLE } from '../../core/utils/chart-theme';
import {
  estimateCapacityMw,
  formatScore,
  getCategoryColor,
  getTierColor,
} from '../../core/utils/score.utils';
import { EchartsBoxComponent } from '../../shared/components/echarts-box.component';
import { IconComponent } from '../../shared/components/icon.component';
import { StatePanelComponent } from '../../shared/components/state-panel.component';
import { TierBadgeComponent } from '../../shared/components/tier-badge.component';

@Component({
  selector: 'app-overview-page',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    EchartsBoxComponent,
    IconComponent,
    StatePanelComponent,
    TierBadgeComponent,
  ],
  templateUrl: './overview-page.component.html',
  styleUrl: './overview-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OverviewPageComponent implements AfterViewInit, OnDestroy {
  readonly store = inject(SolarStoreService);
  private readonly router = inject(Router);

  @ViewChild('miniMapHost') miniMapHost?: ElementRef<HTMLDivElement>;
  private miniMap?: L.Map;
  private markerLayer = L.layerGroup();

  readonly factorKeys = FACTOR_KEYS;
  readonly factorMeta = FACTOR_META;

  readonly excellentStats = computed(() => {
    const sites = this.store.sites();
    const total = sites.length;
    const count = sites.filter((s) => (s.total_score ?? -1) >= 80).length;
    const pct = total > 0 ? Math.round((count / total) * 100) : 0;
    return { count, pct };
  });

  readonly topSite = computed(() => {
    const statsTop = this.store.statistics()?.top_sites?.[0];
    if (statsTop) return statsTop;
    return [...this.store.sites()].sort((a, b) => (b.total_score ?? -1) - (a.total_score ?? -1))[0] ?? null;
  });

  readonly topSites = computed(() => {
    const statsList = this.store.statistics()?.top_sites;
    if (statsList?.length) return statsList.slice(0, 6);
    return [...this.store.sites()]
      .sort((a, b) => (b.total_score ?? -1) - (a.total_score ?? -1))
      .slice(0, 6);
  });

  readonly histogramOption = computed<EChartsCoreOption>(() => {
    const bins = this.store.statistics()?.score_histogram ?? [];
    return {
      grid: { left: 8, right: 8, top: 14, bottom: 8, containLabel: true },
      tooltip: {
        trigger: 'axis',
        ...CHART_TOOLTIP_STYLE,
        formatter: (params: unknown) => {
          const item = (Array.isArray(params) ? params[0] : params) as {
            name: string;
            value: number;
          };
          return `<strong>Score ${item.name}</strong><br/>Sites: <b>${item.value}</b>`;
        },
      },
      xAxis: {
        type: 'category',
        data: bins.map((b) => b.range),
        axisLine: { lineStyle: { color: CHART_THEME.axisLine } },
        axisLabel: { color: CHART_THEME.textSecondary, fontSize: 10, interval: 1 },
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        splitLine: { lineStyle: { color: CHART_THEME.splitLine } },
        axisLabel: { color: CHART_THEME.textSecondary, fontSize: 10 },
      },
      series: [
        {
          type: 'bar',
          barMaxWidth: 24,
          data: bins.map((b) => {
            const lower = Number(b.range.split('-')[0]);
            return {
              value: b.count,
              itemStyle: {
                color: getTierColor(lower),
                borderRadius: [3, 3, 0, 0],
              },
            };
          }),
        },
      ],
    };
  });

  readonly regionalOption = computed<EChartsCoreOption>(() => {
    const regions = [...(this.store.statistics()?.by_region ?? [])].slice(0, 8).reverse();
    return {
      grid: { left: 8, right: 16, top: 10, bottom: 8, containLabel: true },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        ...CHART_TOOLTIP_STYLE,
      },
      xAxis: {
        type: 'value',
        min: 0,
        max: 100,
        splitLine: { lineStyle: { color: CHART_THEME.splitLine } },
        axisLabel: { color: CHART_THEME.textSecondary, fontSize: 11 },
      },
      yAxis: {
        type: 'category',
        data: regions.map((r) => r.region),
        axisLine: { lineStyle: { color: CHART_THEME.axisLine } },
        axisLabel: { color: CHART_THEME.textPrimary, fontSize: 11, width: 92, overflow: 'truncate' },
      },
      series: [
        {
          name: 'Average Score',
          type: 'bar',
          barMaxWidth: 13,
          data: regions.map((r) => r.average_score),
          itemStyle: { color: CHART_THEME.primarySeries, borderRadius: [0, 3, 3, 0] },
        },
        {
          name: 'Max Score',
          type: 'bar',
          barMaxWidth: 13,
          data: regions.map((r) => r.max_score),
          itemStyle: { color: CHART_THEME.peakSeries, borderRadius: [0, 3, 3, 0] },
        },
      ],
    };
  });

  constructor() {
    effect(() => {
      const state = this.store.loadState();
      const sites = this.store.sites();
      if (state === 'ready') {
        setTimeout(() => this.syncMiniMap(sites), 40);
      }
    });
  }

  ngAfterViewInit(): void {
    if (this.store.loadState() === 'ready') {
      setTimeout(() => this.syncMiniMap(this.store.sites()), 40);
    }
  }

  ngOnDestroy(): void {
    this.miniMap?.remove();
  }

  private syncMiniMap(sites: SiteSummary[]): void {
    const el = this.miniMapHost?.nativeElement;
    if (!el) return;
    if (!this.miniMap) {
      this.miniMap = L.map(el, {
        zoomControl: false,
        attributionControl: false,
      }).setView([10.9, 77.15], 8);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 18,
      }).addTo(this.miniMap);
      this.markerLayer.addTo(this.miniMap);
    }

    this.markerLayer.clearLayers();
    const bounds: [number, number][] = [];

    for (const s of sites) {
      bounds.push([s.latitude, s.longitude]);
      const color = getTierColor(s.total_score);
      L.circleMarker([s.latitude, s.longitude], {
        radius: 5.5,
        color: '#FFFFFF',
        weight: 1.5,
        fillColor: color,
        fillOpacity: 0.92,
      })
        .bindTooltip(
          `<strong>${s.site_name}</strong><br/>Score: ${formatScore(s.total_score)} · ${s.region}`,
          { className: 'si-map-tooltip', direction: 'top' }
        )
        .on('click', () => this.inspectSite(s.site_id))
        .addTo(this.markerLayer);
    }

    this.miniMap.invalidateSize();
    if (bounds.length > 0) {
      this.miniMap.fitBounds(bounds, { padding: [24, 24], maxZoom: 11 });
    }
  }

  inspectSite(siteId: number): void {
    void this.store.selectSite(siteId);
    void this.router.navigate(['/map']);
  }

  capacityMw(areaSqm: number): number {
    return estimateCapacityMw(areaSqm);
  }

  categoryColor(category: string): string {
    return getCategoryColor(category);
  }
}
