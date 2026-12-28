import { Component } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

/** Mission and vision, centred, each under a glass water drop (same glass as Home's value droplets). */
@Component({
  selector: 'app-mission-vision',
  standalone: true,
  imports: [TranslatePipe],
  template: `
    <section class="mv">
      <div class="hx-container mv__grid">
        @for (m of items; track m.key) {
          <article class="mv__card">
            <span class="mv__drop" aria-hidden="true"><i class="fa-solid {{ m.icon }}"></i></span>
            <h2 class="hx-display">{{ 'about_' + m.key + '_title' | translate }}</h2>
            <p>{{ 'about_' + m.key + '_text' | translate }}</p>
          </article>
        }
      </div>
    </section>
  `
})
export class MissionVisionComponent {
  readonly items = [{ key: 'mission', icon: 'fa-bullseye' }, { key: 'vision', icon: 'fa-binoculars' }];
}
