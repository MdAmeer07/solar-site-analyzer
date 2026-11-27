import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent } from './icon.component';

@Component({
  selector: 'app-state-panel',
  standalone: true,
  imports: [RouterLink, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (mode === 'loading') {
      <div class="loading-shell" role="status" aria-live="polite" aria-label="Loading solar site data">
        <div class="kpi-skeletons">
          @for (item of [1, 2, 3, 4]; track item) {
            <div class="si-surface skel-card">
              <div class="si-skeleton skel-line-sm"></div>
              <div class="si-skeleton skel-line-lg"></div>
              <div class="si-skeleton skel-line-md"></div>
            </div>
          }
        </div>
        <div class="panel-skeletons">
          <div class="si-surface skel-panel">
            <div class="si-skeleton skel-line-md"></div>
            <div class="si-skeleton skel-block"></div>
          </div>
          <div class="si-surface skel-panel">
            <div class="si-skeleton skel-line-md"></div>
            <div class="si-skeleton skel-block"></div>
          </div>
        </div>
      </div>
    } @else if (mode === 'error') {
      <div class="state-card state-card--error" role="alert">
        <div class="state-icon state-icon--error" aria-hidden="true">
          <app-icon name="warning" [size]="22" />
        </div>
        <div class="state-body">
          <span class="si-label state-tag--error">Service Unavailable</span>
          <h3>Unable to reach Solar Intelligence API</h3>
          <p class="state-desc">
            {{ message || 'Could not load portfolio data. Confirm the API server and database are running, then retry.' }}
          </p>
          <div class="state-meta">
            <span>Endpoint: <code class="mono">/api/sites</code></span>
            <span>Status: <strong class="mono">{{ connectionStatus }}</strong></span>
          </div>
          <div class="state-actions">
            <button type="button" class="si-btn si-btn-primary" (click)="retry.emit()">
              Retry Connection
            </button>
          </div>
        </div>
      </div>
    } @else if (mode === 'empty') {
      <div class="state-card state-card--empty" role="status">
        <div class="state-icon state-icon--empty" aria-hidden="true">
          <app-icon name="sun" [size]="22" />
        </div>
        <div class="state-body">
          <span class="si-label">Empty Portfolio</span>
          <h3>{{ emptyTitle }}</h3>
          <p class="state-desc">{{ emptyDescription }}</p>
          <div class="state-actions">
            @if (showImportAction) {
              <a routerLink="/data" class="si-btn si-btn-primary">Import Site Dataset</a>
            }
            @if (showClearFilterAction) {
              <button type="button" class="si-btn si-btn-secondary" (click)="clearFilters.emit()">
                Clear Active Filters
              </button>
            }
          </div>
        </div>
      </div>
    }
  `,
  styles: [
    `
      .loading-shell {
        display: flex;
        flex-direction: column;
        gap: var(--si-space-4);
      }
      .kpi-skeletons {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: var(--si-space-3);
      }
      .skel-card {
        padding: var(--si-space-4);
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .panel-skeletons {
        display: grid;
        grid-template-columns: 1.4fr 1fr;
        gap: var(--si-space-4);
      }
      .skel-panel {
        padding: var(--si-space-5);
        display: flex;
        flex-direction: column;
        gap: 14px;
      }
      .skel-line-sm {
        height: 12px;
        width: 42%;
      }
      .skel-line-md {
        height: 14px;
        width: 58%;
      }
      .skel-line-lg {
        height: 28px;
        width: 48%;
      }
      .skel-block {
        height: 240px;
        width: 100%;
      }

      .state-card {
        display: flex;
        align-items: flex-start;
        gap: var(--si-space-4);
        padding: var(--si-space-6);
        border-radius: var(--si-radius-lg);
        border: 1px solid var(--si-border);
        background: var(--si-bg-surface);
        box-shadow: var(--si-shadow-xs);
      }
      .state-card--error {
        border-color: var(--si-tier-poor-border);
        background: #fffafa;
      }
      .state-icon {
        flex-shrink: 0;
        width: 42px;
        height: 42px;
        border-radius: var(--si-radius-md);
        display: grid;
        place-items: center;
      }
      .state-icon--error {
        background: var(--si-error-bg);
        color: var(--si-error-text);
      }
      .state-icon--empty {
        background: var(--si-accent-soft);
        color: var(--si-accent-text);
      }
      .state-body h3 {
        margin: 4px 0 6px;
        font-size: var(--si-text-md);
        font-weight: var(--si-weight-semibold);
        color: var(--si-text-primary);
      }
      .state-tag--error {
        color: var(--si-error-text);
      }
      .state-desc {
        margin: 0;
        color: var(--si-text-secondary);
        font-size: var(--si-text-base);
        max-width: 62ch;
      }
      .state-meta {
        display: flex;
        flex-wrap: wrap;
        gap: 16px;
        margin-top: var(--si-space-3);
        font-size: var(--si-text-xs);
        color: var(--si-text-secondary);
      }
      .state-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        margin-top: var(--si-space-4);
      }

      @media (max-width: 960px) {
        .kpi-skeletons {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
        .panel-skeletons {
          grid-template-columns: 1fr;
        }
      }
      @media (max-width: 560px) {
        .kpi-skeletons {
          grid-template-columns: 1fr;
        }
        .state-card {
          flex-direction: column;
          padding: var(--si-space-5);
        }
      }
    `,
  ],
})
export class StatePanelComponent {
  @Input({ required: true }) mode: 'loading' | 'error' | 'empty' = 'loading';
  @Input() message: string | null = null;
  @Input() connectionStatus = 'offline';
  @Input() emptyTitle = 'No solar sites found in the portfolio';
  @Input() emptyDescription =
    'Import a CSV site dataset to evaluate solar irradiance, grid proximity, terrain slope, and site suitability scores.';
  @Input() showImportAction = true;
  @Input() showClearFilterAction = false;

  @Output() retry = new EventEmitter<void>();
  @Output() clearFilters = new EventEmitter<void>();
}
