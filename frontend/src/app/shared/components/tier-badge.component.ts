import { ChangeDetectionStrategy, Component, Input, computed } from '@angular/core';
import { SuitabilityCategory, SuitabilityTier } from '../../core/models/site.model';
import { getSuitabilityTier, getTierLabel } from '../../core/utils/score.utils';

@Component({
  selector: 'app-tier-badge',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span
      class="si-tier-badge"
      [class.si-tier-badge--excellent]="tier === 'excellent'"
      [class.si-tier-badge--good]="tier === 'good'"
      [class.si-tier-badge--fair]="tier === 'fair'"
      [class.si-tier-badge--poor]="tier === 'poor'"
      [class.si-tier-badge--unscored]="tier === 'unscored'"
      [attr.aria-label]="'Suitability: ' + label"
    >
      <span class="glyph" aria-hidden="true">{{ glyph }}</span>
      <span>{{ text }}</span>
    </span>
  `,
  styles: [
    `
      .glyph {
        font-size: 9px;
        line-height: 1;
      }
    `,
  ],
})
export class TierBadgeComponent {
  @Input() score: number | null | undefined = null;
  @Input() category: SuitabilityCategory | null | undefined = null;
  @Input() showScore = false;

  get tier(): SuitabilityTier {
    return getSuitabilityTier(this.score);
  }

  get label(): string {
    return getTierLabel(this.category, this.score);
  }

  get glyph(): string {
    switch (this.tier) {
      case 'excellent':
        return '◆';
      case 'good':
        return '●';
      case 'fair':
        return '▲';
      case 'poor':
        return '■';
      default:
        return '○';
    }
  }

  get text(): string {
    if (this.showScore && this.score !== null && this.score !== undefined) {
      return `${this.score.toFixed(1)} · ${this.label}`;
    }
    return this.label;
  }
}
