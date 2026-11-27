import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from './icon.component';

@Component({
  selector: 'app-toast-container',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="toast-stack" role="region" aria-live="polite" aria-label="Notifications">
      @for (toast of toastService.toasts(); track toast.id) {
        <div
          class="toast-item"
          [class.toast-success]="toast.tone === 'success'"
          [class.toast-error]="toast.tone === 'error'"
          [class.toast-warning]="toast.tone === 'warning'"
        >
          <span class="toast-dot" aria-hidden="true"></span>
          <div class="toast-content">
            <div class="toast-title">{{ toast.title }}</div>
            @if (toast.detail) {
              <div class="toast-detail">{{ toast.detail }}</div>
            }
          </div>
          <button
            type="button"
            class="toast-close"
            (click)="toastService.dismiss(toast.id)"
            aria-label="Dismiss notification"
          >
            <app-icon name="close" [size]="14" />
          </button>
        </div>
      }
    </div>
  `,
  styles: [
    `
      .toast-stack {
        position: fixed;
        right: var(--si-space-4);
        bottom: var(--si-space-4);
        z-index: var(--si-z-toast);
        display: flex;
        flex-direction: column;
        gap: var(--si-space-2);
        max-width: min(360px, calc(100vw - 32px));
        pointer-events: none;
      }
      .toast-item {
        pointer-events: auto;
        display: flex;
        align-items: flex-start;
        gap: 10px;
        padding: 12px 14px;
        border-radius: var(--si-radius-lg);
        background: var(--si-bg-dark);
        color: var(--si-text-on-dark);
        border: 1px solid rgba(255, 255, 255, 0.14);
        box-shadow: var(--si-shadow-float);
      }
      .toast-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        margin-top: 6px;
        flex-shrink: 0;
        background: var(--si-lime);
      }
      .toast-error .toast-dot {
        background: #fca5a5;
      }
      .toast-warning .toast-dot {
        background: #f3c46b;
      }
      .toast-content {
        flex: 1;
        min-width: 0;
      }
      .toast-title {
        font-size: var(--si-text-sm);
        font-weight: var(--si-weight-semibold);
      }
      .toast-detail {
        font-size: var(--si-text-xs);
        color: var(--si-text-on-dark-muted);
        margin-top: 2px;
      }
      .toast-close {
        background: transparent;
        border: none;
        color: var(--si-text-on-dark-muted);
        cursor: pointer;
        padding: 4px;
        display: grid;
        place-items: center;
        border-radius: var(--si-radius-xs);
      }
      .toast-close:hover {
        color: #ffffff;
        background: rgba(255, 255, 255, 0.08);
      }
    `,
  ],
})
export class ToastContainerComponent {
  readonly toastService = inject(ToastService);
}
