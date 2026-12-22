import { Component, DestroyRef, inject, signal } from '@angular/core';
import { ViewportScroller } from '@angular/common';
import { SeoService } from '../core/seo/seo.service';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { HeaderComponent } from './components/header.component';
import { FooterComponent } from './components/footer.component';
import { MobileMenuComponent } from './components/mobile-menu.component';
import { HxFlowTransitionComponent } from '../shared/hydro/hx-flow-transition.component';

/**
 * Colour of each page's last section. The footer's glass pipe is drawn on
 * top of it, so the page flows straight into the footer water.
 */
const LAST_SECTION_COLOR: Record<string, string> = {
  '/home': '#0b4c91', // home ends in the outfall's pool
  '/about': '#eaf5fd', // about ends on the presence figures
  '/contact': '#eaf5fd', // contact ends on the map of the sites
  '/projects': '#eaf5fd', // projects end on the map too
  '/careers': '#eaf5fd', // careers ends on light water
  '/partnerships': '#eaf5fd', // partnerships too
  '/hse': '#eaf5fd', // HSE ends on light water
  '/legal': '#eaf5fd', // legal too
  '/media': '#eaf5fd' // media ends on light water
};

@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [RouterOutlet, HeaderComponent, FooterComponent, MobileMenuComponent, HxFlowTransitionComponent],
  template: `
    <div class="flex flex-col min-h-screen">
      <app-header (mobileMenuToggled)="toggleMobileMenu()" />
      <app-mobile-menu [isOpen]="mobileMenuOpen()" (close)="closeMobileMenu()" />
      <main class="flex-1">
        <router-outlet />
      </main>
      <app-footer [above]="footerAbove()" />
    </div>
    <!-- Water curtain played between pages (see hx-flow-transition). -->
    <app-hx-flow-transition />
  `
})
export class MainLayoutComponent {
  readonly mobileMenuOpen = signal(false);
  readonly footerAbove = signal('#ffffff');

  constructor() {
    inject(SeoService).init(inject(DestroyRef));
    inject(ViewportScroller).setOffset([0, 84]);          // #anchors land under the fixed header
    const router = inject(Router);
    const update = () => {
      const path = router.url.split(/[?#]/)[0];
      // project detail pages end on the dark call-to-action band
      const color = LAST_SECTION_COLOR[path]
        ?? (/^\/projects\/\d+$/.test(path) ? '#04294f' : /^\/expertise\/[^/]+$/.test(path) ? '#eaf5fd' : '#ffffff');
      this.footerAbove.set(color);
    };
    update();
    router.events.pipe(filter(e => e instanceof NavigationEnd), takeUntilDestroyed()).subscribe(update);
  }

  toggleMobileMenu(): void {
    this.mobileMenuOpen.update(value => !value);
  }

  closeMobileMenu(): void {
    this.mobileMenuOpen.set(false);
  }
}
