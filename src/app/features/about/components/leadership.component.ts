import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { HxRevealDirective } from '../../../shared/hydro/hx-reveal.directive';

/**
 * THE TEAM — SIGAT's own people on its own sites (no stock portraits).
 * A wide team photo (Ouled Khalfallah, at handover), how the team works
 * (three traits), and two field photos. The copy never states an age: it shows
 * a team that is trusted early, works with current tools and decides fast.
 */
@Component({
  selector: 'app-leadership',
  standalone: true,
  imports: [RouterLink, TranslatePipe, HxRevealDirective],
  template: `
    <section class="pg pg--foam tm" aria-labelledby="tm-title">
      <div class="hx-container">
        <header class="hx-head hx-head--split hx-reveal" hxReveal>
          <div>
            <p class="hx-eyebrow">{{ 'about_team_kicker' | translate }}</p>
            <h2 id="tm-title" class="hx-h2 hx-display">{{ 'about_leadership_title' | translate }}</h2>
            <p class="hx-lead hx-lead--dark">{{ 'about_leadership_subtitle' | translate }}</p>
          </div>
          <a routerLink="/careers" class="hx-link">{{ 'about_team_join' | translate }} <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a>
        </header>

        <figure class="tm__hero hx-reveal" hxReveal>
          <img src="assets/media/team/team-1280.webp"
               srcset="assets/media/team/team-768.webp 768w, assets/media/team/team-1280.webp 1280w, assets/media/team/team.webp 1620w"
               sizes="(min-width: 1280px) 1200px, 100vw" [alt]="'about_team_photo_alt' | translate" loading="lazy" decoding="async" />
          <figcaption>{{ 'about_team_photo_cap' | translate }}</figcaption>
        </figure>

        <div class="pg-grid tm__traits">
          @for (t of traits; track t.k; let i = $index) {
            <div class="pg-card hx-reveal" hxReveal [style.--d]="i * 0.1 + 's'">
              <i class="fa-solid {{ t.icon }}" aria-hidden="true"></i>
              <h3>{{ 'about_team_' + t.k + '_t' | translate }}</h3>
              <p>{{ 'about_team_' + t.k | translate }}</p>
            </div>
          }
        </div>

        <div class="tm__field">
          @for (f of field; track f.src) {
            <figure class="hx-reveal" hxReveal>
              <img [src]="f.src + '-768.webp'" [attr.srcset]="f.src + '-768.webp 768w, ' + f.src + '-1280.webp 1280w'"
                   sizes="(min-width: 768px) 50vw, 100vw" alt="" loading="lazy" decoding="async" />
              <figcaption>{{ f.cap | translate }}</figcaption>
            </figure>
          }
        </div>
      </div>
    </section>
  `,
  styles: [`
    .tm__hero { position: relative; margin: 0 0 1.5rem; overflow: hidden; border-radius: 22px; box-shadow: 0 30px 60px -40px rgba(4, 41, 79, .6); }
    .tm__hero img { display: block; width: 100%; aspect-ratio: 16 / 7; object-fit: cover; object-position: center 62%; }
    @media (max-width: 767px) { .tm__hero img { aspect-ratio: 4 / 3; } }
    .tm__hero figcaption, .tm__field figcaption { position: absolute; inset-inline: 0; bottom: 0; padding: 2rem 1.1rem .9rem; font-size: .85rem; color: #fff; background: linear-gradient(180deg, transparent, rgba(4, 41, 79, .85)); }
    .tm__traits { margin-bottom: 1.5rem; }
    .tm__field { display: grid; gap: 1rem; }
    @media (min-width: 768px) { .tm__field { grid-template-columns: 1fr 1fr; } }
    .tm__field figure { position: relative; margin: 0; overflow: hidden; border-radius: 18px; }
    .tm__field img { display: block; width: 100%; aspect-ratio: 4 / 3; object-fit: cover; }
  `]
})
export class LeadershipComponent {
  readonly traits = [
    { k: 'trust', icon: 'fa-key' },
    { k: 'tools', icon: 'fa-laptop-code' },
    { k: 'field', icon: 'fa-helmet-safety' },
  ];
  readonly field = [
    { src: 'assets/media/projects/aep-ouled-khalfallah/1', cap: 'about_team_field_1' },
    { src: 'assets/media/projects/aep-msalsel/7', cap: 'about_team_field_2' },
  ];
}
