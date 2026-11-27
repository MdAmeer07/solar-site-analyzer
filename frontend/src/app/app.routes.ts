import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'overview' },
  {
    path: 'overview',
    title: 'Overview · Solar Intelligence',
    loadComponent: () =>
      import('./features/overview/overview-page.component').then((m) => m.OverviewPageComponent),
  },
  {
    path: 'map',
    title: 'Map Explorer · Solar Intelligence',
    loadComponent: () =>
      import('./features/map-explorer/map-explorer-page.component').then(
        (m) => m.MapExplorerPageComponent
      ),
  },
  {
    path: 'analytics',
    title: 'Analytics · Solar Intelligence',
    loadComponent: () =>
      import('./features/analytics/analytics-page.component').then((m) => m.AnalyticsPageComponent),
  },
  {
    path: 'scoring',
    title: 'Scoring Configuration · Solar Intelligence',
    loadComponent: () =>
      import('./features/scoring/scoring-page.component').then((m) => m.ScoringPageComponent),
  },
  {
    path: 'data',
    title: 'Data Management · Solar Intelligence',
    loadComponent: () =>
      import('./features/data-management/data-management-page.component').then(
        (m) => m.DataManagementPageComponent
      ),
  },
  {
    path: 'compare',
    title: 'Site Comparison · Solar Intelligence',
    loadComponent: () =>
      import('./features/compare/compare-page.component').then((m) => m.ComparePageComponent),
  },
  { path: '**', redirectTo: 'overview' },
];
