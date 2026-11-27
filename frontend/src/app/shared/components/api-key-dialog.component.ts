import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  ViewChild,
  effect,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SolarStoreService } from '../../core/services/solar-store.service';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from './icon.component';

@Component({
  selector: 'app-api-key-dialog',
  standalone: true,
  imports: [FormsModule, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.apiKeyModalOpen()) {
      <div class="modal-backdrop" (click)="close()">
        <div
          class="modal-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="api-key-title"
          (click)="$event.stopPropagation()"
        >
          <div class="modal-header">
            <div>
              <span class="si-label">Write Authorization</span>
              <h2 id="api-key-title">Session API Key</h2>
            </div>
            <button
              type="button"
              class="si-btn si-btn-ghost si-btn-sm close-icon-btn"
              (click)="close()"
              aria-label="Close dialog"
            >
              <app-icon name="close" [size]="16" />
            </button>
          </div>
          <p class="modal-desc">
            When write protection is enabled on the server, saving scoring weights or importing CSV datasets requires an <code class="mono">X-API-Key</code> header. Stored in <code class="mono">sessionStorage</code> for this browser tab only.
          </p>
          <form (ngSubmit)="save()">
            <label class="field-label" for="api-key-input">API Key</label>
            <div class="input-wrap">
              <input
                #keyInput
                id="api-key-input"
                [type]="revealKey() ? 'text' : 'password'"
                class="si-input full-width"
                [(ngModel)]="draftKey"
                name="apiKey"
                placeholder="Enter X-API-Key value"
                autocomplete="off"
              />
              <button
                type="button"
                class="si-btn si-btn-ghost si-btn-xs reveal-btn"
                (click)="revealKey.set(!revealKey())"
              >
                {{ revealKey() ? 'Hide' : 'Show' }}
              </button>
            </div>
            <div class="modal-actions">
              @if (store.apiKey()) {
                <button type="button" class="si-btn si-btn-danger-ghost" (click)="clear()">
                  Clear Saved Key
                </button>
              }
              <span class="spacer"></span>
              <button type="button" class="si-btn si-btn-secondary" (click)="close()">Cancel</button>
              <button type="submit" class="si-btn si-btn-primary">Save Key</button>
            </div>
          </form>
        </div>
      </div>
    }
  `,
  styles: [
    `
      .modal-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(17, 28, 24, 0.56);
        display: grid;
        place-items: center;
        padding: var(--si-space-4);
        z-index: var(--si-z-modal);
      }
      .modal-dialog {
        width: 100%;
        max-width: 460px;
        background: var(--si-bg-surface);
        border: 1px solid var(--si-border-strong);
        border-radius: var(--si-radius-xl);
        box-shadow: var(--si-shadow-float);
        padding: var(--si-space-6);
      }
      .modal-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: var(--si-space-3);
      }
      .modal-header h2 {
        margin: 4px 0 0;
        font-size: var(--si-text-lg);
        font-weight: var(--si-weight-semibold);
      }
      .close-icon-btn {
        min-width: 36px;
        padding: 0;
      }
      .modal-desc {
        margin: var(--si-space-3) 0 var(--si-space-4);
        font-size: var(--si-text-sm);
        color: var(--si-text-secondary);
        line-height: 1.5;
      }
      .field-label {
        display: block;
        margin-bottom: 6px;
        font-size: var(--si-text-xs);
        font-weight: var(--si-weight-semibold);
      }
      .input-wrap {
        position: relative;
        display: flex;
        align-items: center;
      }
      .full-width {
        width: 100%;
        padding-right: 64px;
      }
      .reveal-btn {
        position: absolute;
        right: 4px;
      }
      .modal-actions {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-top: var(--si-space-5);
        flex-wrap: wrap;
      }
      .spacer {
        flex: 1;
      }
    `,
  ],
})
export class ApiKeyDialogComponent {
  readonly store = inject(SolarStoreService);
  private readonly toast = inject(ToastService);

  @ViewChild('keyInput') keyInput?: ElementRef<HTMLInputElement>;

  draftKey = this.store.apiKey();
  readonly revealKey = signal(false);

  constructor() {
    effect(() => {
      if (this.store.apiKeyModalOpen()) {
        this.draftKey = this.store.apiKey();
        this.revealKey.set(false);
        setTimeout(() => this.keyInput?.nativeElement.focus(), 20);
      }
    });
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.store.apiKeyModalOpen()) {
      this.close();
    }
  }

  save(): void {
    this.store.setApiKey(this.draftKey);
    this.store.apiKeyModalOpen.set(false);
    this.toast.show(
      'info',
      this.draftKey.trim() ? 'Session API key saved' : 'Session API key cleared'
    );
  }

  clear(): void {
    this.draftKey = '';
    this.store.setApiKey('');
    this.store.apiKeyModalOpen.set(false);
    this.toast.show('info', 'Session API key cleared');
  }

  close(): void {
    this.draftKey = this.store.apiKey();
    this.store.apiKeyModalOpen.set(false);
  }
}
