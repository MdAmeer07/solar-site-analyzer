import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import type { EChartsCoreOption } from 'echarts';
import {
  DEFAULT_FILTERS,
  FACTOR_KEYS,
  FACTOR_META,
  SiteFilterState,
} from '../../core/models/site.model';
import { SolarStoreService } from '../../core/services/solar-store.service';
import { CHART_THEME, CHART_TOOLTIP_STYLE } from '../../core/utils/chart-theme';
import {
  applySiteFilters,
  computeStatisticsFromSites,
} from '../../core/utils/filter.utils';
import { getCategoryColor, getTierColor } from '../../core/utils/score.utils';
import { EchartsBoxComponent } from '../../shared/components/echarts-box.component';
import { IconComponent } from '../../shared/components/icon.component';
import { StatePanelComponent } from '../../shared/components/state-panel.component';

@Component({
  selector: 'app-analytics-page',
  standalone: true,
  imports: [CommonModule, FormsModule, EchartsBoxComponent, IconComponent, StatePanelComponent],
  templateUrl: './analytics-page.component.html',
  styleUrl: './analytics-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AnalyticsPageComponent {
  readonly store = inject(SolarStoreService);
  private readonly router = inject(Router);

  readonly factorKeys = FACTOR_KEYS;
  readonly factorMeta = FACTOR_META;

  readonly localRegion = signal('');
  readonly localLandType = signal('');
  readonly localTier = signal<SiteFilterState['tier']>('all');

  readonly effectiveFilters = computed<SiteFilterState>(() => {
    const tier = this.localTier();
    let min_score: number | null = null;
    let max_score: number | null = null;
    if (tier === 'excellent') min_score = 80;
    else if (tier === 'good_plus') min_score = 60;
    else if (tier === 'fair_below') max_score = 59.99;

    return {
      ...DEFAULT_FILTERS,
      region: this.localRegion(),
      land_type: this.localLandType(),
      tier,
      min_score,
      max_score,
    };
  });

  readonly filteredSites = computed(() =>
    applySiteFilters(this.store.sites(), this.effectiveFilters())
  );

  readonly stats = computed(() => computeStatisticsFromSites(this.filteredSites()));

  readonly hasLocalFilters = computed(
    () => Boolean(this.localRegion() || this.localLandType() || this.localTier() !== 'all')
  );

  readonly categoryDonutOption = computed<EChartsCoreOption>(() => {
    const dist = this.stats().category_distribution.filter((d) => d.count > 0);
    return {
      tooltip: {
        trigger: 'item',
        ...CHART_TOOLTIP_STYLE,
        formatter: '{b}: <b>{c}</b> ({d}%)',
      },
      legend: {
        bottom: 0,
        icon: 'circle',
        itemWidth: 9,
        itemHeight: 9,
        textStyle: { color: CHART_THEME.textSecondary, fontSize: 11 },
      },
      series: [
        {
          type: 'pie',
          radius: ['50%', '72%'],
          center: ['50%', '44%'],
          avoidLabelOverlap: true,
          itemStyle: { borderColor: '#FFFFFF', borderWidth: 2 },
          label: { show: false },
          data: dist.map((d) => ({
            name: d.category,
            value: d.count,
            itemStyle: { color: getCategoryColor(d.category) },
          })),
        },
      ],
    };
  });

  readonly criteriaOption = computed<EChartsCoreOption>(() => {
    const avg = this.stats().factor_averages;
    const weights = this.store.activeWeights();
    return {
      grid: { left: 10, right: 12, top: 30, bottom: 8, containLabel: true },
      tooltip: {
        trigger: 'axis',
        ...CHART_TOOLTIP_STYLE,
      },
      legend: {
        top: 0,
        right: 4,
        textStyle: { color: CHART_THEME.textSecondary, fontSize: 11 },
      },
      xAxis: {
        type: 'category',
        data: FACTOR_KEYS.map((k) => FACTOR_META[k].shortLabel),
        axisLine: { lineStyle: { color: CHART_THEME.axisLine } },
        axisLabel: { color: CHART_THEME.textPrimary, fontSize: 11, interval: 0 },
      },
      yAxis: {
        type: 'value',
        min: 0,
        max: 100,
        splitLine: { lineStyle: { color: CHART_THEME.splitLine } },
        axisLabel: { color: CHART_THEME.textSecondary, fontSize: 11 },
      },
      series: [
        {
          name: 'Mean Sub-Score',
          type: 'bar',
          barMaxWidth: 22,
          data: FACTOR_KEYS.map((k) => avg[k] ?? 0),
          itemStyle: { color: CHART_THEME.primarySeries, borderRadius: [3, 3, 0, 0] },
        },
        {
          name: 'Weighted Contribution',
          type: 'bar',
          barMaxWidth: 22,
          data: FACTOR_KEYS.map((k) => Math.round((avg[k] ?? 0) * weights[k] * 100) / 100),
          itemStyle: { color: CHART_THEME.peakSeries, borderRadius: [3, 3, 0, 0] },
        },
      ],
    };
  });

  readonly histogramOption = computed<EChartsCoreOption>(() => {
    const bins = this.stats().score_histogram;
    return {
      grid: { left: 10, right: 12, top: 18, bottom: 8, containLabel: true },
      tooltip: {
        trigger: 'axis',
        ...CHART_TOOLTIP_STYLE,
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
        axisLabel: { color: CHART_THEME.textSecondary, fontSize: 11 },
      },
      series: [
        {
          name: 'Sites',
          type: 'bar',
          barMaxWidth: 26,
          data: bins.map((b) => ({
            value: b.count,
            itemStyle: {
              color: getTierColor(Number(b.range.split('-')[0])),
              borderRadius: [3, 3, 0, 0],
            },
          })),
        },
      ],
    };
  });

  readonly regionOption = computed<EChartsCoreOption>(() => {
    const rows = [...this.stats().by_region].reverse();
    return {
      grid: { left: 8, right: 16, top: 28, bottom: 8, containLabel: true },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        ...CHART_TOOLTIP_STYLE,
      },
      legend: {
        top: 0,
        right: 4,
        textStyle: { color: CHART_THEME.textSecondary, fontSize: 11 },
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
        data: rows.map((r) => `${r.region} (${r.count})`),
        axisLine: { lineStyle: { color: CHART_THEME.axisLine } },
        axisLabel: { color: CHART_THEME.textPrimary, fontSize: 11, width: 105, overflow: 'truncate' },
      },
      series: [
        {
          name: 'Average',
          type: 'bar',
          barMaxWidth: 13,
          data: rows.map((r) => r.average_score),
          itemStyle: { color: CHART_THEME.primarySeries, borderRadius: [0, 3, 3, 0] },
        },
        {
          name: 'Max',
          type: 'bar',
          barMaxWidth: 13,
          data: rows.map((r) => r.max_score),
          itemStyle: { color: CHART_THEME.peakSeries, borderRadius: [0, 3, 3, 0] },
        },
      ],
    };
  });

  readonly landTypeOption = computed<EChartsCoreOption>(() => {
    const rows = [...this.stats().by_land_type].reverse();
    return {
      grid: { left: 8, right: 18, top: 12, bottom: 8, containLabel: true },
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
        data: rows.map((r) => `${r.land_type} (${r.count})`),
        axisLine: { lineStyle: { color: CHART_THEME.axisLine } },
        axisLabel: { color: CHART_THEME.textPrimary, fontSize: 11, width: 120, overflow: 'truncate' },
      },
      series: [
        {
          name: 'Mean Suitability',
          type: 'bar',
          barMaxWidth: 16,
          data: rows.map((r) => ({
            value: r.average_score,
            itemStyle: { color: getTierColor(r.average_score), borderRadius: [0, 3, 3, 0] },
          })),
        },
      ],
    };
  });

  readonly topLeaderboardOption = computed<EChartsCoreOption>(() => {
    const top = [...this.stats().top_sites].reverse();
    return {
      grid: { left: 8, right: 18, top: 10, bottom: 8, containLabel: true },
      tooltip: {
        trigger: 'axis',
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
        data: top.map((s) => s.site_name),
        axisLine: { lineStyle: { color: CHART_THEME.axisLine } },
        axisLabel: { color: CHART_THEME.textPrimary, fontSize: 11, width: 125, overflow: 'truncate' },
      },
      series: [
        {
          name: 'Total Score',
          type: 'bar',
          barMaxWidth: 15,
          data: top.map((s) => ({
            value: s.total_score ?? 0,
            siteId: s.site_id,
            itemStyle: { color: getTierColor(s.total_score), borderRadius: [0, 3, 3, 0] },
          })),
        },
      ],
    };
  });

  exportSlice(format: 'csv' | 'json'): void {
    void this.store.exportFiltered(format, this.effectiveFilters());
  }

  clearLocalFilters(): void {
    this.localRegion.set('');
    this.localLandType.set('');
    this.localTier.set('all');
  }

  onLeaderboardClick(params: unknown): void {
    const data = (params as { data?: { siteId?: number } })?.data;
    if (data?.siteId) {
      void this.store.selectSite(data.siteId);
      void this.router.navigate(['/map']);
    }
  }
}
