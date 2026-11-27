import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  DEFAULT_WEIGHTS,
  FACTOR_KEYS,
  FACTOR_META,
  FactorKey,
  Weights,
} from '../../core/models/site.model';
import { SolarStoreService } from '../../core/services/solar-store.service';
import { ToastService } from '../../core/services/toast.service';
import {
  areWeightsValid,
  computeWeightedTotal,
  normalizePercentages,
} from '../../core/utils/score.utils';
import { IconComponent } from '../../shared/components/icon.component';
import { StatePanelComponent } from '../../shared/components/state-panel.component';
import { TierBadgeComponent } from '../../shared/components/tier-badge.component';

const FACTOR_BAR_COLORS: Record<FactorKey, string> = {
  solar: '#B85D0B',
  area: '#126B47',
  grid: '#11786B',
  slope: '#1D5FA8',
  infrastructure: '#6D594A',
};

@Component({
  selector: 'app-scoring-page',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent, StatePanelComponent, TierBadgeComponent],
  templateUrl: './scoring-page.component.html',
  styleUrl: './scoring-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ScoringPageComponent {
  readonly store = inject(SolarStoreService);
  private readonly toast = inject(ToastService);

  readonly factorKeys = FACTOR_KEYS;
  readonly factorMeta = FACTOR_META;
  readonly factorColors = FACTOR_BAR_COLORS;

  readonly draftPct = signal<Record<FactorKey, number>>({
    solar: 35,
    area: 25,
    grid: 20,
    slope: 15,
    infrastructure: 5,
  });

  readonly autoBalance = signal(false);
  readonly submitting = signal(false);
  readonly confirmPersistOpen = signal(false);
  readonly feedbackMessage = signal<string | null>(null);
  readonly feedbackTone = signal<'success' | 'error'>('success');

  readonly draftWeights = computed<Weights>(() => {
    const d = this.draftPct();
    return {
      solar: Math.round((d.solar / 100) * 10000) / 10000,
      area: Math.round((d.area / 100) * 10000) / 10000,
      grid: Math.round((d.grid / 100) * 10000) / 10000,
      slope: Math.round((d.slope / 100) * 10000) / 10000,
      infrastructure: Math.round((d.infrastructure / 100) * 10000) / 10000,
    };
  });

  readonly totalPercent = computed(() => {
    const d = this.draftPct();
    return Math.round(FACTOR_KEYS.reduce((acc, k) => acc + d[k], 0) * 10) / 10;
  });

  readonly isValidTotal = computed(() => areWeightsValid(this.draftWeights()));

  readonly hasUnsavedChanges = computed(() => {
    const saved = this.store.savedWeights();
    const draft = this.draftWeights();
    return FACTOR_KEYS.some((k) => Math.abs(saved[k] - draft[k]) > 0.001);
  });

  readonly allocationSegments = computed(() => {
    const d = this.draftPct();
    const denom = Math.max(this.totalPercent(), 100);
    return FACTOR_KEYS.map((key) => ({
      key,
      label: FACTOR_META[key].shortLabel,
      pct: d[key],
      widthPct: Math.max(0, (d[key] / denom) * 100),
      color: FACTOR_BAR_COLORS[key],
    }));
  });

  readonly simulatedImpact = computed(() => {
    const sites = this.store.sites();
    if (!sites.length) {
      return { mean: null, excellent: 0, deltaMean: null, topFive: [] };
    }
    const weights = this.draftWeights();
    if (!this.isValidTotal()) {
      return { mean: null, excellent: 0, deltaMean: null, topFive: [] };
    }

    const savedMean =
      sites.reduce((acc, s) => acc + (s.total_score ?? 0), 0) / sites.length;

    const rescored = sites
      .map((s) => ({
        site: s,
        newScore: computeWeightedTotal(s, weights),
      }))
      .sort((a, b) => b.newScore - a.newScore || a.site.site_id - b.site.site_id);

    const newMean =
      rescored.reduce((acc, item) => acc + item.newScore, 0) / rescored.length;
    const excellent = rescored.filter((item) => item.newScore >= 80).length;

    return {
      mean: newMean,
      deltaMean: newMean - savedMean,
      excellent,
      topFive: rescored.slice(0, 5),
    };
  });

  constructor() {
    effect(() => {
      const active = this.store.activeWeights();
      const preview = this.store.previewMode();
      this.draftPct.set({
        solar: Math.round(active.solar * 100),
        area: Math.round(active.area * 100),
        grid: Math.round(active.grid * 100),
        slope: Math.round(active.slope * 100),
        infrastructure: Math.round(active.infrastructure * 100),
      });
      if (!preview && this.feedbackTone() === 'success') {
        this.feedbackMessage.set(null);
      }
    });
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.confirmPersistOpen()) {
      this.confirmPersistOpen.set(false);
    }
  }

  onWeightChange(key: FactorKey, rawVal: number | string): void {
    const num = Math.max(0, Math.min(100, Math.round(Number(rawVal) || 0)));
    const curr = { ...this.draftPct() };

    if (!this.autoBalance()) {
      curr[key] = num;
      this.draftPct.set(curr);
      return;
    }

    const others = FACTOR_KEYS.filter((k) => k !== key);
    const remaining = 100 - num;
    const othersSum = others.reduce((acc, k) => acc + curr[k], 0);
    const next = { ...curr, [key]: num };

    if (othersSum <= 0) {
      const base = Math.floor(remaining / others.length);
      let rem = remaining - base * others.length;
      for (const k of others) {
        next[k] = base + (rem-- > 0 ? 1 : 0);
      }
    } else {
      let assigned = 0;
      for (let i = 0; i < others.length; i++) {
        const ok = others[i];
        if (i === others.length - 1) {
          next[ok] = Math.max(0, remaining - assigned);
        } else {
          const share = Math.round((curr[ok] / othersSum) * remaining);
          next[ok] = share;
          assigned += share;
        }
      }
    }
    this.draftPct.set(next);
  }

  normalizeTo100(): void {
    this.draftPct.set(normalizePercentages(this.draftPct()));
  }

  resetDefaults(): void {
    const def = this.store.defaultWeights() ?? DEFAULT_WEIGHTS;
    this.draftPct.set({
      solar: Math.round(def.solar * 100),
      area: Math.round(def.area * 100),
      grid: Math.round(def.grid * 100),
      slope: Math.round(def.slope * 100),
      infrastructure: Math.round(def.infrastructure * 100),
    });
    this.feedbackMessage.set(null);
  }

  async previewScores(): Promise<void> {
    if (!this.isValidTotal()) return;
    this.submitting.set(true);
    this.feedbackMessage.set(null);
    const res = await this.store.runAnalysis(this.draftWeights(), false);
    this.submitting.set(false);

    if (res.ok) {
      this.feedbackTone.set('success');
      this.feedbackMessage.set(
        'Simulation active across Overview, Map Explorer, and Site Registry. Saved scores remain unchanged.'
      );
      this.toast.show('info', 'Simulation active', 'Explore updated rankings without saving.');
    } else {
      this.feedbackTone.set('error');
      this.feedbackMessage.set(res.message ?? 'Preview calculation failed.');
    }
  }

  requestSave(): void {
    if (!this.isValidTotal()) return;
    this.confirmPersistOpen.set(true);
  }

  async confirmSave(): Promise<void> {
    this.confirmPersistOpen.set(false);
    this.submitting.set(true);
    this.feedbackMessage.set(null);
    const res = await this.store.runAnalysis(this.draftWeights(), true);
    this.submitting.set(false);

    if (res.ok) {
      this.feedbackTone.set('success');
      this.feedbackMessage.set('Scoring weights saved and all portfolio site scores recalculated.');
    } else {
      this.feedbackTone.set('error');
      this.feedbackMessage.set(res.message ?? 'Failed to save scoring weights.');
    }
  }

  savedPercent(key: FactorKey): number {
    return Math.round(this.store.savedWeights()[key] * 100);
  }

  deltaFromSaved(key: FactorKey): number {
    return this.draftPct()[key] - this.savedPercent(key);
  }
}
