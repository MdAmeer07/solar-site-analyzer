import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import type { EChartsCoreOption } from 'echarts';
import { FACTOR_KEYS, FACTOR_META, SiteSummary } from '../../core/models/site.model';
import { SolarStoreService } from '../../core/services/solar-store.service';
import {
  CHART_THEME,
  CHART_TOOLTIP_STYLE,
  COMPARE_SERIES_PALETTE,
} from '../../core/utils/chart-theme';
import {
  estimateCapacityMw,
  formatCoordinates,
} from '../../core/utils/score.utils';
import { EchartsBoxComponent } from '../../shared/components/echarts-box.component';
import { IconComponent } from '../../shared/components/icon.component';
import { StatePanelComponent } from '../../shared/components/state-panel.component';
import { TierBadgeComponent } from '../../shared/components/tier-badge.component';

@Component({
  selector: 'app-compare-page',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    EchartsBoxComponent,
    IconComponent,
    StatePanelComponent,
    TierBadgeComponent,
  ],
  templateUrl: './compare-page.component.html',
  styleUrl: './compare-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComparePageComponent {
  readonly store = inject(SolarStoreService);
  private readonly router = inject(Router);

  readonly factorKeys = FACTOR_KEYS;
  readonly factorMeta = FACTOR_META;
  readonly palette = COMPARE_SERIES_PALETTE;
  readonly pickerSiteId = signal<string>('');

  readonly getScore = (s: SiteSummary) => s.total_score;
  readonly getArea = (s: SiteSummary) => s.area_sqm;
  readonly getIrradiance = (s: SiteSummary) => s.solar_irradiance_kwh;
  readonly getGrid = (s: SiteSummary) => s.grid_distance_km;
  readonly getSlope = (s: SiteSummary) => s.slope_degrees;
  readonly getRoad = (s: SiteSummary) => s.road_distance_km;

  isBestFactor(site: SiteSummary, key: (typeof FACTOR_KEYS)[number]): boolean {
    return this.isBestNumeric(site, (s) => s.scores?.[key], 'max');
  }

  readonly availableToAdd = computed(() => {
    const selected = new Set(this.store.compareIds());
    return this.store.sites().filter((s) => !selected.has(s.site_id));
  });

  readonly radarOption = computed<EChartsCoreOption>(() => {
    const sites = this.store.compareSites();
    return {
      tooltip: {
        ...CHART_TOOLTIP_STYLE,
      },
      legend: {
        bottom: 0,
        textStyle: { color: CHART_THEME.textPrimary, fontSize: 11 },
      },
      radar: {
        center: ['50%', '43%'],
        radius: '48%',
        axisNameGap: 8,
        indicator: FACTOR_KEYS.map((k) => ({ name: FACTOR_META[k].shortLabel, max: 100 })),
        splitArea: { areaStyle: { color: [CHART_THEME.radarAreaEven, CHART_THEME.radarAreaOdd] } },
        axisName: { color: CHART_THEME.textPrimary, fontSize: 11, fontWeight: 600 },
      },
      series: [
        {
          type: 'radar',
          data: sites.map((s, idx) => ({
            name: s.site_name,
            value: FACTOR_KEYS.map((k) => s.scores?.[k] ?? 0),
            symbolSize: 6,
            lineStyle: {
              width: 2.2,
              color: COMPARE_SERIES_PALETTE[idx % COMPARE_SERIES_PALETTE.length],
            },
            itemStyle: { color: COMPARE_SERIES_PALETTE[idx % COMPARE_SERIES_PALETTE.length] },
            areaStyle: { opacity: 0.12 },
          })),
        },
      ],
    };
  });

  addSelectedSite(): void {
    const id = Number(this.pickerSiteId());
    if (!id) return;
    this.store.toggleCompare(id);
    this.pickerSiteId.set('');
  }

  compareTopThree(): void {
    const top = [...this.store.sites()]
      .sort((a, b) => (b.total_score ?? -1) - (a.total_score ?? -1))
      .slice(0, 3);
    this.store.clearCompare();
    for (const site of top) {
      this.store.toggleCompare(site.site_id);
    }
  }

  isBestNumeric(
    site: SiteSummary,
    getter: (s: SiteSummary) => number | null | undefined,
    mode: 'max' | 'min'
  ): boolean {
    const sites = this.store.compareSites();
    if (sites.length < 2) return false;
    const vals = sites
      .map((s) => getter(s))
      .filter((v): v is number => v !== null && v !== undefined && !Number.isNaN(v));
    if (vals.length < 2) return false;
    const best = mode === 'max' ? Math.max(...vals) : Math.min(...vals);
    const val = getter(site);
    return val === best;
  }

  inspectOnMap(siteId: number): void {
    void this.store.selectSite(siteId);
    void this.router.navigate(['/map']);
  }

  capacityMw(areaSqm: number): number {
    return estimateCapacityMw(areaSqm);
  }

  formatCoords(lat: number, lng: number): string {
    return formatCoordinates(lat, lng);
  }
}
