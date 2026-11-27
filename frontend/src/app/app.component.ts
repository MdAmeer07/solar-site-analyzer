import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { SolarStoreService } from './core/services/solar-store.service';
import { ApiKeyDialogComponent } from './shared/components/api-key-dialog.component';
import { IconComponent, SiIconName } from './shared/components/icon.component';
import { ToastContainerComponent } from './shared/components/toast-container.component';

interface NavItem {
  path: string;
  label: string;
  icon: SiIconName;
}

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    DecimalPipe,
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    ApiKeyDialogComponent,
    IconComponent,
    ToastContainerComponent,
  ],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppComponent implements OnInit {
  readonly store = inject(SolarStoreService);
  private readonly router = inject(Router);

  readonly mobileNavOpen = signal(false);
  readonly currentPath = signal('/overview');

  readonly navItems: NavItem[] = [
    { path: '/overview', label: 'Overview', icon: 'overview' },
    { path: '/map', label: 'Map Explorer', icon: 'map' },
    { path: '/analytics', label: 'Analytics', icon: 'analytics' },
    { path: '/scoring', label: 'Scoring Configuration', icon: 'scoring' },
    { path: '/data', label: 'Data Management', icon: 'data' },
    { path: '/compare', label: 'Site Comparison', icon: 'compare' },
  ];

  constructor() {
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((event) => {
        this.currentPath.set(event.urlAfterRedirects || event.url);
        this.mobileNavOpen.set(false);
      });
  }

  ngOnInit(): void {
    void this.store.initialize();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.mobileNavOpen()) {
      this.closeMobileNav();
    }
  }

  toggleMobileNav(): void {
    this.mobileNavOpen.update((v) => !v);
  }

  closeMobileNav(): void {
    this.mobileNavOpen.set(false);
  }

  get activeSectionLabel(): string {
    const match = this.navItems.find((item) => this.currentPath().startsWith(item.path));
    return match?.label ?? 'Overview';
  }

  get isMapRoute(): boolean {
    return this.currentPath().startsWith('/map');
  }

  get isOverviewRoute(): boolean {
    return this.currentPath().startsWith('/overview');
  }

  get weightsSummary(): string {
    const w = this.store.activeWeights();
    return [w.solar, w.area, w.grid, w.slope, w.infrastructure]
      .map((v) => Math.round(v * 100))
      .join('/');
  }
}
