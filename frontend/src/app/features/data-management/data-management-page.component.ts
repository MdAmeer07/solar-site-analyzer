import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpEventType } from '@angular/common/http';
import { Router } from '@angular/router';
import { SiteApiService } from '../../core/services/site-api.service';
import { SolarStoreService, extractApiError } from '../../core/services/solar-store.service';
import { ToastService } from '../../core/services/toast.service';
import { SortColumn } from '../../core/models/site.model';
import { estimateCapacityMw, formatCoordinates } from '../../core/utils/score.utils';
import { IconComponent } from '../../shared/components/icon.component';
import { StatePanelComponent } from '../../shared/components/state-panel.component';
import { TierBadgeComponent } from '../../shared/components/tier-badge.component';

const REQUIRED_CSV_COLUMNS = [
  'site_id',
  'site_name',
  'latitude',
  'longitude',
  'area_sqm',
  'solar_irradiance_kwh',
  'grid_distance_km',
  'slope_degrees',
  'road_distance_km',
  'elevation_m',
  'land_type',
  'region',
];

const MAX_UPLOAD_BYTES = 2_000_000;

type ImportStep = 1 | 2 | 3 | 4 | 5;

function parseCsvHeader(line: string): string[] {
  const clean = line.replace(/^\uFEFF/, '');
  const fields: string[] = [];
  let curr = '';
  let inQuotes = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (ch === '"') {
      if (inQuotes && clean[i + 1] === '"') {
        curr += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(curr.trim());
      curr = '';
    } else {
      curr += ch;
    }
  }
  fields.push(curr.trim());
  return fields;
}

@Component({
  selector: 'app-data-management-page',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent, StatePanelComponent, TierBadgeComponent],
  templateUrl: './data-management-page.component.html',
  styleUrl: './data-management-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DataManagementPageComponent {
  readonly store = inject(SolarStoreService);
  private readonly api = inject(SiteApiService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  readonly requiredColumns = REQUIRED_CSV_COLUMNS;
  readonly schemaOpen = signal(false);

  readonly importStep = signal<ImportStep>(1);
  readonly importFailed = signal(false);
  readonly dragActive = signal(false);
  readonly selectedFile = signal<File | null>(null);
  readonly precheckPassed = signal(false);
  readonly precheckIssues = signal<string[]>([]);
  readonly previewRowCount = signal<number | null>(null);
  readonly uploadProgress = signal(0);
  readonly uploading = signal(false);
  readonly importResult = signal<{
    ok: boolean;
    message: string;
    processed?: number;
    inserted?: number;
    updated?: number;
    details?: string[];
  } | null>(null);

  readonly pageIndex = signal(0);
  readonly pageSize = signal(10);

  readonly pagedSites = computed(() => {
    const all = this.store.filteredSites();
    const size = this.pageSize();
    const maxPage = Math.max(0, Math.ceil(all.length / size) - 1);
    const safePage = Math.min(this.pageIndex(), maxPage);
    const start = safePage * size;
    return all.slice(start, start + size);
  });

  readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.store.filteredSites().length / this.pageSize()))
  );

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragActive.set(true);
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.dragActive.set(false);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragActive.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      void this.handleFileSelection(file);
    }
  }

  onFileInputChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) {
      void this.handleFileSelection(file);
    }
    input.value = '';
  }

  async handleFileSelection(file: File): Promise<void> {
    this.selectedFile.set(file);
    this.importResult.set(null);
    this.importFailed.set(false);
    this.uploadProgress.set(0);
    this.importStep.set(2);

    const issues: string[] = [];
    if (!file.name.toLowerCase().endsWith('.csv')) {
      issues.push('File extension must be .csv');
    }
    if (file.size === 0) {
      issues.push('Selected file is empty (0 bytes).');
    } else if (file.size > MAX_UPLOAD_BYTES) {
      issues.push(`File size (${(file.size / 1_000_000).toFixed(2)} MB) exceeds the 2.00 MB limit.`);
    }

    let rowCount: number | null = null;
    try {
      const text = await file.text();
      const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0);
      if (lines.length < 2) {
        issues.push('CSV must include a header row and at least one data row.');
      } else {
        const header = parseCsvHeader(lines[0]);
        const missing = REQUIRED_CSV_COLUMNS.filter((col) => !header.includes(col));
        if (missing.length > 0) {
          issues.push(`Missing required column(s): ${missing.join(', ')}`);
        }
        rowCount = lines.length - 1;
        if (rowCount > 10_000) {
          issues.push(`Row count (${rowCount}) exceeds the 10,000 row limit.`);
        }
      }
    } catch {
      issues.push('Unable to read file as UTF-8 text.');
    }

    this.previewRowCount.set(rowCount);
    this.precheckIssues.set(issues);
    this.precheckPassed.set(issues.length === 0);
    this.importFailed.set(issues.length > 0);
    this.importStep.set(issues.length === 0 ? 3 : 2);
  }

  confirmUpload(): void {
    const file = this.selectedFile();
    if (!file || !this.precheckPassed() || this.uploading()) return;

    this.uploading.set(true);
    this.importFailed.set(false);
    this.uploadProgress.set(10);
    this.importStep.set(4);

    this.api.uploadCsv(file, this.store.apiKey()).subscribe({
      next: (event) => {
        if (event.type === HttpEventType.UploadProgress && event.total) {
          this.uploadProgress.set(Math.round((event.loaded / event.total) * 100));
        } else if (event.type === HttpEventType.Response && event.body) {
          this.uploadProgress.set(100);
          this.uploading.set(false);
          this.importStep.set(5);
          const body = event.body;
          const msg = `Imported ${body.processed} rows (${body.inserted} new, ${body.updated} updated).`;
          this.importResult.set({
            ok: true,
            message: msg,
            processed: body.processed,
            inserted: body.inserted,
            updated: body.updated,
          });
          this.store.recordImportHistory({
            id: `${Date.now()}`,
            timestamp: new Date().toLocaleTimeString(),
            filename: file.name,
            status: 'success',
            processed: body.processed,
            inserted: body.inserted,
            updated: body.updated,
            message: msg,
          });
          this.toast.show('success', 'Dataset imported', msg);
          void this.store.loadPortfolio(false);
        }
      },
      error: (err) => {
        this.uploading.set(false);
        this.importFailed.set(true);
        this.importStep.set(4);
        const anyErr = err as { status?: number; error?: { error?: { details?: string[] } } };
        const message = extractApiError(err, 'Dataset upload failed.');
        const details = anyErr?.error?.error?.details ?? [];
        if (anyErr?.status === 401) {
          this.store.apiKeyModalOpen.set(true);
        }
        this.importResult.set({ ok: false, message, details });
        this.store.recordImportHistory({
          id: `${Date.now()}`,
          timestamp: new Date().toLocaleTimeString(),
          filename: file.name,
          status: 'error',
          message,
          details,
        });
        this.toast.show('error', 'Import rejected', message);
      },
    });
  }

  resetImport(): void {
    this.importStep.set(1);
    this.importFailed.set(false);
    this.selectedFile.set(null);
    this.precheckPassed.set(false);
    this.precheckIssues.set([]);
    this.previewRowCount.set(null);
    this.uploadProgress.set(0);
    this.importResult.set(null);
  }

  downloadTemplateCsv(): void {
    const header = REQUIRED_CSV_COLUMNS.join(',');
    const sample =
      '101,Sample Solar Site,11.0500,77.1200,55000,5.9,1.8,2.4,0.6,410,Wasteland,Tamil Nadu';
    const blob = new Blob([`${header}\n${sample}\n`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'solar_sites_template.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  setSearch(search: string): void {
    this.pageIndex.set(0);
    this.store.updateFilters({ search });
  }

  setRegion(region: string): void {
    this.pageIndex.set(0);
    this.store.updateFilters({ region });
  }

  setLandType(land_type: string): void {
    this.pageIndex.set(0);
    this.store.updateFilters({ land_type });
  }

  setTier(tier: 'all' | 'excellent' | 'good_plus' | 'fair_below'): void {
    this.pageIndex.set(0);
    this.store.updateFilters({ tier });
  }

  setMinScore(value: string): void {
    this.pageIndex.set(0);
    const num = value === '' ? null : Math.max(0, Math.min(100, Number(value)));
    this.store.updateFilters({ min_score: Number.isNaN(num as number) ? null : num });
  }

  setMaxScore(value: string): void {
    this.pageIndex.set(0);
    const num = value === '' ? null : Math.max(0, Math.min(100, Number(value)));
    this.store.updateFilters({ max_score: Number.isNaN(num as number) ? null : num });
  }

  sortBy(column: SortColumn): void {
    const curr = this.store.filters();
    if (curr.sort_by === column) {
      this.store.updateFilters({ order: curr.order === 'desc' ? 'asc' : 'desc' });
    } else {
      this.store.updateFilters({
        sort_by: column,
        order: column === 'site_name' ? 'asc' : 'desc',
      });
    }
  }

  ariaSort(column: SortColumn): 'ascending' | 'descending' | 'none' {
    const curr = this.store.filters();
    if (curr.sort_by !== column) return 'none';
    return curr.order === 'asc' ? 'ascending' : 'descending';
  }

  isSorted(column: SortColumn): boolean {
    return this.store.filters().sort_by === column;
  }

  setPageSize(size: number | string): void {
    this.pageSize.set(Number(size) || 10);
    this.pageIndex.set(0);
  }

  prevPage(): void {
    this.pageIndex.update((p) => Math.max(0, p - 1));
  }

  nextPage(): void {
    this.pageIndex.update((p) => Math.min(this.totalPages() - 1, p + 1));
  }

  inspectSite(siteId: number): void {
    void this.store.selectSite(siteId);
    void this.router.navigate(['/map']);
  }

  formatCoords(lat: number, lng: number): string {
    return formatCoordinates(lat, lng);
  }

  capacityMw(areaSqm: number): number {
    return estimateCapacityMw(areaSqm);
  }
}
