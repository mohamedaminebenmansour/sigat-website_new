import { Component, ViewEncapsulation, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { map } from 'rxjs';
import { MockDataService } from '../../core/services/mock-data.service';
import { PageHeroComponent } from '../../shared/components/page-hero.component';
import { HxRevealDirective } from '../../shared/hydro/hx-reveal.directive';
import { HxWaveEdgeComponent } from '../../shared/hydro/hx-wave-edge.component';
import { ExpertiseScopeComponent } from './components/expertise-scope.component';
import { TRADES } from './expertise-detail.data';

/**
 * EXPERTISE DETAIL — one trade (/expertise/:slug), fully translated (xd_* + exp_* keys).
 *  1. Hero: the trade's field photo; its lower edge is the glass pipe (the page's only joint).
 *  2. Scope: the trade's works as branches on a main that fills on scroll (white → foam).
 *  3. Specialties (owner's brief) + materials (hydraulics only): foam.
 *  4. Method: how the work is executed, step by step, under the surface (navy).
 *  5. On site: SIGAT projects of this kind + the other trades (navy), wave up into
 *  6. CTA on light water #eaf5fd (= LAST_SECTION_COLOR for /expertise/:slug) → footer.
 * Unknown slugs go back to /expertise.
 */
@Component({
  selector: 'app-expertise-detail',
  standalone: true,
  encapsulation: ViewEncapsulation.None,
  styleUrl: './expertise-detail.css',
  imports: [RouterLink, TranslatePipe, PageHeroComponent, HxRevealDirective, HxWaveEdgeComponent, ExpertiseScopeComponent],
  template: `
    @if (x(); as e) {
      <app-page-hero [photo]="e.image ?? 'assets/media/gallery/20231229-pipeline'" [crumb]="e.titleKey!"
        parent="/expertise" parentLabel="nav_expertise" kicker="xd_kicker" [title]="e.titleKey!" [sub]="e.descriptionKey!"
        fillBelow="#ffffff" [phase]="1.3">
        <a routerLink="/contact" [queryParams]="{ type: 'client' }" class="hx-btn hx-btn--primary">{{ 'xd_cta_btn' | translate }}</a>
        <a routerLink="/expertise" class="hx-btn hx-btn--ghost"><i class="fa-solid fa-arrow-left xd-back" aria-hidden="true"></i> {{ 'xd_back' | translate }}</a>
      </app-page-hero>

      <section class="pg xd-scope xd-scope--foam">
        <div class="hx-container xd-scope__grid">
          <header class="hx-head hx-reveal xd-scope__head" hxReveal>
            <p class="hx-eyebrow">{{ 'xd_scope_kicker' | translate }}</p>
            <h2 class="hx-h2 hx-display">{{ 'xd_scope_title' | translate }}</h2>
            <p class="hx-lead hx-lead--dark">{{ 'xd_' + t().key + '_intro' | translate }}</p>
          </header>
          <app-expertise-scope [items]="e.detailKeys ?? []" [icons]="t().icons" />
        </div>
      </section>

      <section class="pg pg--foam xd-specs" [class.xd-sink]="!t().materials">
        <div class="hx-container">
          <header class="hx-head hx-reveal" hxReveal>
            <p class="hx-eyebrow">{{ 'xd_specs_kicker' | translate }}</p>
            <h2 class="hx-h2 hx-display">{{ 'xd_specs_title' | translate }}</h2>
          </header>
          <div class="pg-grid xd-specs__grid">
            @for (sp of t().specs; track sp.k; let i = $index) {
              <article class="pg-card xd-spec hx-reveal" hxReveal [style.--d]="i * 0.1 + 's'">
                <span class="xd-spec__icon" aria-hidden="true"><i class="fa-solid {{ sp.icon }}"></i></span>
                <h3>{{ 'xd_sp_' + sp.k + '_t' | translate }}</h3>
                <p>{{ 'xd_sp_' + sp.k + '_d' | translate }}</p>
                <ul class="xd-spec__list">
                  @for (n of range(sp.n); track n) { <li>{{ 'xd_sp_' + sp.k + '_l' + n | translate }}</li> }
                </ul>
              </article>
            }
          </div>
        </div>
        @if (!t().materials) { <app-hx-wave-edge color="#0a3d73" /> }
      </section>

      @if (t().materials; as mats) {
        <section class="pg pg--foam xd-sink">
          <div class="hx-container">
            <header class="hx-head hx-reveal" hxReveal>
              <p class="hx-eyebrow">{{ 'xd_mat_kicker' | translate }}</p>
              <h2 class="hx-h2 hx-display">{{ 'xd_mat_title' | translate }}</h2>
            </header>
            <div class="pg-grid">
              @for (m of mats; track m.k) {
                <div class="pg-card xd-mat xd-mat--{{ m.k }} hx-reveal" hxReveal>
                  <span class="xd-mat__bore" aria-hidden="true"><i></i></span>
                  <h3>{{ 'xd_mat_' + m.k + '_t' | translate }}</h3>
                  <p>{{ 'xd_mat_' + m.k + '_d' | translate }}</p>
                  <p class="xd-mat__use"><b>{{ 'xd_mat_use' | translate }}</b> {{ 'xd_mat_' + m.k + '_u' | translate }}</p>
                </div>
              }
            </div>
          </div>
          <app-hx-wave-edge color="#0a3d73" />
        </section>
      }

      <section class="pg pg--navy xd-method">
        <div class="hx-container">
          <header class="hx-head hx-reveal" hxReveal>
            <p class="hx-eyebrow hx-eyebrow--light">{{ 'xd_method_kicker' | translate }}</p>
            <h2 class="hx-h2 hx-display">{{ 'xd_method_title' | translate }}</h2>
          </header>
          <ol class="pg-steps">
            @for (n of steps(); track n) {
              <li class="hx-reveal" hxReveal>
                <b>{{ 'xd_' + t().key + '_s' + n + '_t' | translate }}</b>
                <span>{{ 'xd_' + t().key + '_s' + n + '_d' | translate }}</span>
              </li>
            }
          </ol>

          @if (projects().length) {
            <header class="hx-head hx-head--split xd-proj__head hx-reveal" hxReveal>
              <div>
                <p class="hx-eyebrow hx-eyebrow--light">{{ 'xd_proj_kicker' | translate }}</p>
                <h2 class="hx-h2 hx-display">{{ 'xd_proj_title' | translate }}</h2>
              </div>
              <a routerLink="/projects" class="hx-link hx-link--light">{{ 'xd_proj_all' | translate }} <i class="fa-solid fa-arrow-right xd-fwd" aria-hidden="true"></i></a>
            </header>
            <div class="xd-proj">
              @for (p of projects(); track p.id) {
                <a class="xd-proj__card hx-reveal" hxReveal [routerLink]="['/projects', p.id]">
                  <img [src]="p.media?.cover ?? p.imageUrl" alt="" loading="lazy" decoding="async" />
                  <span class="xd-proj__body">
                    <span class="xd-proj__chip">{{ 'pj_work_' + (p.work ?? 'supply') | translate }} · {{ p.year }}</span>
                    <span class="xd-proj__title hx-display">{{ p.title }}</span>
                    <span class="xd-proj__loc"><i class="fa-solid fa-location-dot" aria-hidden="true"></i> {{ p.location }}</span>
                  </span>
                </a>
              }
            </div>
          }

          <nav class="xd-other" [attr.aria-label]="'xd_other_title' | translate">
            <p class="hx-eyebrow hx-eyebrow--light">{{ 'xd_other_title' | translate }}</p>
            <div class="xd-other__list">
              @for (o of others(); track o.id) {
                <a [routerLink]="['/expertise', o.slug]" class="xd-other__link">
                  <i [class]="o.iconClass" aria-hidden="true"></i><span>{{ o.titleKey! | translate }}</span>
                  <i class="fa-solid fa-arrow-right xd-fwd" aria-hidden="true"></i>
                </a>
              }
            </div>
          </nav>
        </div>
        <app-hx-wave-edge color="#eaf5fd" />
      </section>

      <section class="pg cr-spont">
        <div class="hx-container">
          <div class="pg-cta">
            <div>
              <h2 class="hx-display">{{ 'xd_cta_title' | translate }}</h2>
              <p>{{ 'xd_cta_text' | translate }}</p>
            </div>
            <a routerLink="/contact" [queryParams]="{ type: 'client' }" class="hx-btn hx-btn--primary">{{ 'xd_cta_btn' | translate }}</a>
          </div>
        </div>
      </section>
    }
  `
})
export class ExpertiseDetailComponent {
  private readonly data = inject(MockDataService);
  private readonly router = inject(Router);
  private readonly slug = toSignal(inject(ActivatedRoute).paramMap.pipe(map(p => p.get('slug') ?? '')), { initialValue: '' });

  readonly x = computed(() => {
    const e = this.data.getExpertise().find(v => v.slug === this.slug());
    if (!e && this.slug()) queueMicrotask(() => this.router.navigateByUrl('/expertise', { replaceUrl: true }));
    return e;
  });
  readonly t = computed(() => TRADES[this.slug()] ?? TRADES['hydraulic']);
  range(n: number): number[] { return Array.from({ length: n }, (_, i) => i + 1); }
  readonly steps = computed(() => Array.from({ length: this.t().steps }, (_, i) => i + 1));
  readonly projects = computed(() =>
    this.data.getProjects().filter(p => !p.isOffice && p.work && this.t().works.includes(p.work)));
  readonly others = computed(() => this.data.getExpertise().filter(v => v.slug !== this.slug()));
}
