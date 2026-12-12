import { Component, inject } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { MockDataService } from '../../../core/services/mock-data.service';
import { COMPANY_INFO } from '../../../core/company/company-info';
import { ProjectMapComponent } from '../../../shared/components/project-map/project-map.component';
import { HxRevealDirective } from '../../../shared/hydro/hx-reveal.directive';
import { COMPANY_STATS } from '../../media-showcase/data/company-stats.data';

/**
 * PRESENCE — head office + the governorates where SIGAT works (counted from the
 * project list), the real project map, and the company figures. Ends on #eaf5fd.
 */
@Component({
  selector: 'app-geographic-presence',
  standalone: true,
  imports: [TranslatePipe, ProjectMapComponent, HxRevealDirective],
  template: `
    <section class="pg gp" aria-labelledby="gp-title">
      <div class="hx-container">
        <header class="hx-head hx-reveal" hxReveal>
          <p class="hx-eyebrow">{{ 'about_geo_kicker' | translate }}</p>
          <h2 id="gp-title" class="hx-h2 hx-display">{{ 'about_geo_title' | translate }}</h2>
          <p class="hx-lead hx-lead--dark">{{ 'about_geo_subtitle' | translate }}</p>
        </header>

        <div class="gp__grid">
          <div class="gp__side hx-reveal" hxReveal>
            <div class="gp__hq">
              <i class="fa-solid fa-location-dot" aria-hidden="true"></i>
              <div>
                <p class="gp__label">{{ 'about_geo_headquarters' | translate }}</p>
                <p class="gp__addr">{{ address }}</p>
              </div>
            </div>
            <p class="gp__label gp__label--dark">{{ 'about_geo_regions_title' | translate }}</p>
            <ul class="gp__regions">
              @for (r of regions; track r.name) {
                <li><span>{{ r.name }}</span><b>{{ r.count }}</b><small>{{ (r.count > 1 ? 'about_geo_projects' : 'about_geo_project') | translate }}</small></li>
              }
            </ul>
          </div>
          <div class="gp__map hx-reveal" hxReveal>
            <app-project-map [projects]="entries" />
          </div>
        </div>

        <ul class="gp__stats">
          @for (s of stats; track s.labelKey) {
            <li><b>{{ fmt(s.value) }}<span>{{ s.suffix }}</span></b><small>{{ s.labelKey | translate }}</small></li>
          }
        </ul>
      </div>
    </section>
  `,
  styles: [`
    .gp { background: linear-gradient(180deg, #fff 0, #fff 40%, #eaf5fd 100%); }
    .gp__grid { display: grid; gap: 1.5rem; }
    @media (min-width: 1024px) { .gp__grid { grid-template-columns: minmax(0, 4fr) minmax(0, 7fr); align-items: stretch; } }
    .gp__hq { display: flex; gap: 1rem; align-items: flex-start; padding: 1.5rem; margin-bottom: 1.5rem; border-radius: 18px; color: #fff; background: linear-gradient(160deg, #0b4c91, #04294f); }
    .gp__hq > i { font-size: 1.4rem; color: var(--hx-orange, #ff7a1a); margin-top: .2rem; }
    .gp__label { font-size: .75rem; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: #9cdef9; }
    .gp__label--dark { color: var(--hx-blue, #1565c0); margin-bottom: .6rem; }
    .gp__addr { margin-top: .3rem; font-size: 1.05rem; font-weight: 600; }
    .gp__regions { display: grid; gap: .6rem; padding: 0; list-style: none; }
    .gp__regions li { display: flex; align-items: baseline; gap: .5rem; padding: .9rem 1.1rem; border-radius: 14px; background: #fff; border: 1px solid #dbe9f5; }
    .gp__regions span { flex: 1; font-weight: 600; color: var(--hx-ink, #04294f); }
    .gp__regions b { font: 700 1.3rem 'Sora', sans-serif; color: var(--hx-blue, #1565c0); }
    .gp__regions small { font-size: .8rem; color: var(--hx-muted, #5b7590); }
    .gp__map { min-height: 380px; border-radius: 18px; overflow: hidden; }
    .gp__stats { display: grid; grid-template-columns: repeat(2, 1fr); gap: 1rem; margin-top: 2.5rem; padding: 0; list-style: none; }
    @media (min-width: 768px) { .gp__stats { grid-template-columns: repeat(4, 1fr); } }
    .gp__stats li { display: grid; gap: .3rem; padding: 1.2rem; text-align: center; border-radius: 16px; background: rgba(255, 255, 255, .75); }
    .gp__stats b { font: 700 clamp(1.8rem, 3.4vw, 2.6rem) 'Sora', sans-serif; color: #0b4c91; }
    .gp__stats b span { color: var(--hx-orange, #ff7a1a); font-size: .6em; margin-inline-start: .15em; }
    .gp__stats small { font-size: .8rem; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--hx-muted, #5b7590); }
  `]
})
export class GeographicPresenceComponent {
  private readonly data = inject(MockDataService);
  readonly address = COMPANY_INFO.address;
  readonly entries = this.data.getProjectMapEntries();
  readonly stats = COMPANY_STATS;
  readonly regions = (() => {
    const m = new Map<string, number>();
    for (const p of this.data.getProjects()) if (!p.isOffice && p.governorate) m.set(p.governorate, (m.get(p.governorate) ?? 0) + 1);
    return [...m].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
  })();
  fmt(v: number): string { return v >= 1000 ? String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : String(v); }
}
