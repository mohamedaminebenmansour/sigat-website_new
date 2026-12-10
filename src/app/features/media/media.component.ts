import { Component, ElementRef, HostListener, OnDestroy, ViewChild, ViewEncapsulation, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { MediaService } from '../../core/media/media.service';
import { PageHeroComponent } from '../../shared/components/page-hero.component';
import { HxRevealDirective } from '../../shared/hydro/hx-reveal.directive';
import { HxWaveEdgeComponent } from '../../shared/hydro/hx-wave-edge.component';

/**
 * MEDIA — SIGAT's own film and field photos (no stock).
 *  1. Hero: valve-chamber photo; its lower edge is the glass pipe (the page's only joint), into deep water.
 *  2. Film (deep water #0b4c91 → #0a3d73): the Ouled Khalfallah film behind a bolted inspection window
 *     (flanged sight glass). preload="none": the 85 MB file loads only when played.
 *  3. Photos (wave up into foam #eef6fd → #eaf5fd): a mosaic; each photo surfaces as the water over it
 *     drains away (level surface sinking). Click = lightbox (← → Esc, focus kept, scroll locked).
 *  4. CTA on #eaf5fd = LAST_SECTION_COLOR['/media'] → footer.
 */
@Component({
  selector: 'app-media',
  standalone: true,
  encapsulation: ViewEncapsulation.None,
  imports: [RouterLink, TranslatePipe, PageHeroComponent, HxRevealDirective, HxWaveEdgeComponent],
  styleUrl: './media.component.css',
  template: `
    <app-page-hero photo="assets/media/gallery/20240428-station" crumb="nav_media" kicker="media_kicker" title="media_title" sub="media_subtitle"
      fillBelow="#0b4c91" [phase]="0.7" [short]="true" />

    <section class="md-film">
      <div class="hx-container md-film__grid">
        <header class="hx-head hx-reveal md-film__head" hxReveal>
          <p class="hx-eyebrow hx-eyebrow--light">{{ 'media_film_kicker' | translate }}</p>
          <h2 class="hx-h2 hx-display">{{ film.titleKey! | translate }}</h2>
          <p class="hx-lead">{{ film.descriptionKey! | translate }}</p>
          <p class="md-film__meta"><i class="fa-solid fa-clock" aria-hidden="true"></i> {{ film.duration }} · <a routerLink="/projects">{{ 'media_film_more' | translate }}</a></p>
        </header>
        <div class="md-window hx-reveal" hxReveal>
          @for (b of bolts; track $index) { <span class="md-window__bolt" aria-hidden="true" [style.left]="b[0]" [style.top]="b[1]"></span> }
          <div class="md-window__glass">
            <video #vid [poster]="film.poster" preload="none" playsinline [controls]="playing()" (play)="playing.set(true)"
                   [attr.aria-label]="film.titleKey! | translate">
              <source [src]="film.src" type="video/mp4" />
            </video>
            @if (!playing()) {
              <button type="button" class="md-window__play" (click)="play()" [attr.aria-label]="'media_play' | translate">
                <i class="fa-solid fa-play" aria-hidden="true"></i>
              </button>
            }
          </div>
        </div>
      </div>
      <app-hx-wave-edge color="#eef6fd" />
    </section>

    <section class="pg md-photos">
      <div class="hx-container">
        <header class="hx-head hx-reveal" hxReveal>
          <p class="hx-eyebrow">{{ 'media_photos_kicker' | translate }}</p>
          <h2 class="hx-h2 hx-display">{{ 'media_photos_title' | translate }}</h2>
          <p class="hx-lead hx-lead--dark">{{ 'media_photos_sub' | translate }}</p>
        </header>
        <ul class="md-grid">
          @for (p of photos; track p.id; let i = $index) {
            <li class="md-tile md-tile--{{ p.id }} hx-reveal" hxReveal [style.--d]="(i % 3) * 0.12 + 's'">
              <button type="button" (click)="open(i, $event)" [attr.aria-label]="(p.titleKey! | translate) + ' — ' + ('media_enlarge' | translate)">
                <img [src]="p.src + '-768.webp'" [attr.srcset]="p.src + '-768.webp 768w, ' + p.src + '-1280.webp 1280w'"
                     sizes="(min-width: 1024px) 40vw, 100vw" alt="" loading="lazy" decoding="async" />
                <span class="md-tile__water" aria-hidden="true"></span>
                <span class="md-tile__cap"><b>{{ p.titleKey! | translate }}</b><span>{{ p.descriptionKey! | translate }}</span></span>
                <span class="md-tile__zoom" aria-hidden="true"><i class="fa-solid fa-expand"></i></span>
              </button>
            </li>
          }
        </ul>
      </div>
    </section>

    <section class="pg cr-spont">
      <div class="hx-container">
        <div class="pg-cta">
          <div>
            <h2 class="hx-display">{{ 'media_cta_title' | translate }}</h2>
            <p>{{ 'media_cta_text' | translate }}</p>
          </div>
          <a routerLink="/contact" [queryParams]="{ type: 'partner' }" class="hx-btn hx-btn--primary">{{ 'media_cta_btn' | translate }}</a>
        </div>
      </div>
    </section>

    @if (cur() !== null) {
      <div class="md-lb" role="dialog" aria-modal="true" [attr.aria-label]="photos[cur()!].titleKey! | translate" (click)="close()">
        <figure class="md-lb__fig" (click)="$event.stopPropagation()">
          <img [src]="photos[cur()!].src + '-1280.webp'" [attr.srcset]="photos[cur()!].src + '-1280.webp 1280w, ' + photos[cur()!].src + '.webp 1920w'"
               sizes="90vw" [alt]="photos[cur()!].titleKey! | translate" />
          <figcaption><b>{{ photos[cur()!].titleKey! | translate }}</b> {{ photos[cur()!].descriptionKey! | translate }}
            <span class="md-lb__n">{{ cur()! + 1 }} / {{ photos.length }}</span></figcaption>
        </figure>
        <button #closeBtn type="button" class="md-lb__btn md-lb__close" (click)="close()" [attr.aria-label]="'media_close' | translate"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
        <button type="button" class="md-lb__btn md-lb__prev" (click)="step(-1, $event)" [attr.aria-label]="'media_prev' | translate"><i class="fa-solid fa-chevron-left" aria-hidden="true"></i></button>
        <button type="button" class="md-lb__btn md-lb__next" (click)="step(1, $event)" [attr.aria-label]="'media_next' | translate"><i class="fa-solid fa-chevron-right" aria-hidden="true"></i></button>
      </div>
    }
  `
})
export class MediaComponent implements OnDestroy {
  private readonly media = inject(MediaService);
  readonly film = this.media.getFilm();
  readonly photos = this.media.getPhotos();
  readonly playing = signal(false);
  /** bolt centres round the window flange (8 px in from the frame edge) */
  readonly bolts = [12.5, 37.5, 62.5, 87.5].flatMap(x => [[`calc(8px + (100% - 16px) * ${x / 100})`, '8px'], [`calc(8px + (100% - 16px) * ${x / 100})`, 'calc(100% - 8px)']])
    .concat([33.3, 66.6].flatMap(y => [['8px', `calc(8px + (100% - 16px) * ${y / 100})`], ['calc(100% - 8px)', `calc(8px + (100% - 16px) * ${y / 100})`]]));
  readonly cur = signal<number | null>(null);
  @ViewChild('vid') vid?: ElementRef<HTMLVideoElement>;
  @ViewChild('closeBtn') closeBtn?: ElementRef<HTMLButtonElement>;
  private opener?: HTMLElement;

  play(): void {
    this.playing.set(true);
    this.vid?.nativeElement.play().catch(() => { /* blocked: the native controls are shown */ });
  }

  open(i: number, e: Event): void {
    this.opener = e.currentTarget as HTMLElement;
    this.cur.set(i);
    document.body.style.overflow = 'hidden';
    setTimeout(() => this.closeBtn?.nativeElement.focus());
  }

  close(): void {
    if (this.cur() === null) return;
    this.cur.set(null);
    document.body.style.overflow = '';
    this.opener?.focus();
  }

  step(d: number, e?: Event): void {
    e?.stopPropagation();
    const n = this.photos.length;
    this.cur.update(c => c === null ? c : (c + d + n) % n);
  }

  @HostListener('document:keydown', ['$event'])
  onKey(e: KeyboardEvent): void {
    if (this.cur() === null) return;
    const rtl = document.documentElement.dir === 'rtl';
    if (e.key === 'Escape') this.close();
    else if (e.key === 'ArrowRight') this.step(rtl ? -1 : 1);
    else if (e.key === 'ArrowLeft') this.step(rtl ? 1 : -1);
    else if (e.key === 'Tab') {
      // keep focus inside the lightbox
      const f = Array.from(document.querySelectorAll<HTMLElement>('.md-lb button'));
      const i = f.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length]?.focus();
    }
  }

  ngOnDestroy(): void { document.body.style.overflow = ''; }
}
