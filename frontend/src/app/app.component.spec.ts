import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AppComponent } from './app.component';
import { SiteApiService } from './core/services/site-api.service';
import { DEFAULT_WEIGHTS } from './core/models/site.model';

describe('AppComponent', () => {
  const mockApi = {
    getHealth: () => of({ status: 'ok', database: 'up' }),
    getSites: () => of({ items: [], total: 0, limit: 500, offset: 0 }),
    getStatistics: () =>
      of({
        total_sites: 0,
        scored_sites: 0,
        average_score: null,
        median_score: null,
        min_score: null,
        max_score: null,
        std_dev: null,
        factor_averages: { solar: null, area: null, grid: null, slope: null, infrastructure: null },
        category_distribution: [],
        score_histogram: [],
        by_land_type: [],
        by_region: [],
        top_sites: [],
      }),
    getWeights: () => of({ weights: DEFAULT_WEIGHTS, defaults: DEFAULT_WEIGHTS }),
  };

  it('creates the Solar Intelligence application shell', async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideRouter([]), { provide: SiteApiService, useValue: mockApi }],
    }).compileComponents();

    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance).toBeTruthy();
    expect(compiled.textContent).toContain('SOLAR INTELLIGENCE');
  });

  it('enters error state cleanly when backend fails without fabricating zero metrics', async () => {
    const failingApi = {
      ...mockApi,
      getSites: () => throwError(() => ({ status: 0 })),
    };
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideRouter([]), { provide: SiteApiService, useValue: failingApi }],
    }).compileComponents();

    const fixture = TestBed.createComponent(AppComponent);
    await fixture.componentInstance.store.initialize();
    expect(fixture.componentInstance.store.loadState()).toBe('error');
    expect(fixture.componentInstance.store.sites().length).toBe(0);
    expect(fixture.componentInstance.store.connectionState()).toBe('offline');
  });
});
