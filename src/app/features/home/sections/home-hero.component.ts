import { AfterViewInit, Component, ElementRef, OnDestroy, QueryList, ViewChild, ViewChildren, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { HydroTicker } from '../../../shared/hydro/hydro-ticker.service';
import {
  Bubbles, Droplets, GRAVITY, WaveSurface, clamp, drawWater, fitCanvas, lerp, rand, smooth
} from '../../../shared/hydro/hydro-physics';

/**
 * CHAPTER 01 — LA SOURCE
 * Sticky hero: a gallery of SIGAT's own sites (short silent clips and photos, `SLIDES`) sits behind a live
 * water surface. A slide changes by a DROP: it falls under gravity, and where it hits the water the next
 * picture opens as a circle from the impact. Thumbnails, captions, pause, swipe; "Voir le film" plays the
 * full film with sound in a dialog. Only the current clip and the next one are loaded. Scrolling
 * raises the water level until the headline is submerged and the second
 * message appears "underwater", flowing seamlessly into the next chapter.
 * Pointer: move across the surface to make waves, click/tap to drop water.
 */
interface Slide { id: string; title: string; text: string; clip?: string; film?: string; }
const HERO = 'assets/media/hero/';
/** clips are cut from the owner's films; no close-ups of visitors */
const SLIDES: readonly Slide[] = [
  { id: 'khalfallah', title: 'hx_proj_1_title', text: 'hx_gal_1', clip: 'loop-khalfallah.mp4', film: 'sigat-film-720.mp4' },
  { id: 'station', title: 'hx_proj_1_title', text: 'hx_gal_2' },
  { id: 'hajeb', title: 'hx_proj_2_title', text: 'hx_gal_3', clip: 'loop-hajeb.mp4', film: 'film-hajeb-720.mp4' },
  { id: 'equipe', title: 'hx_proj_1_title', text: 'hx_gal_4' },
  { id: 'visite', title: 'hx_proj_1_title', text: 'hx_gal_5', clip: 'loop-visite.mp4', film: 'film-visite-720.mp4' },
];
const PHOTO_TIME = 7;              // s a photo stays (a clip stays for its own length)
const DROP_H = 330;                // px the slide-changing drop falls

@Component({
  selector: 'app-home-hero',
  standalone: true,
  imports: [RouterLink, TranslatePipe],
  template: `
    <section #track class="hx-hero" id="ch-source" data-chapter="01">
      <div #stage class="hx-hero__stage"
           (pointermove)="onMove($event)" (pointerdown)="onDown($event)" (pointerleave)="lastPtr = null" (pointerup)="onUp($event)">
        <div class="hg" aria-hidden="true">
          @for (s of slides; track s.id; let i = $index) {
            @if (loaded().has(i)) {
              <div class="hg__s" [class.is-cur]="i === cur()" [class.is-prev]="i === prev()" [style.--x]="hitX + 'px'" [style.--y]="hitY + 'px'">
                <img class="hx-hero__video" [src]="hero + 'gal-' + s.id + '-1280.webp'" [attr.srcset]="srcset(s)" sizes="100vw" alt="" decoding="async" [attr.fetchpriority]="i ? null : 'high'" />
                @if (s.clip && motion) {
                  <video #clip class="hx-hero__video" [attr.data-i]="i" [muted]="true" loop playsinline preload="auto" [src]="hero + s.clip"></video>
                }
              </div>
            }
          }
        </div>
        <div class="hx-hero__shade" aria-hidden="true"></div>

        <div class="hx-hero__copy">
          <p class="hx-eyebrow hx-eyebrow--light">{{ 'hx_hero_eyebrow' | translate }}</p>
          <h1 class="hx-hero__title hx-display">
            <span>{{ 'hx_hero_title_1' | translate }}</span>
            <span class="hx-hero__title-accent">{{ 'hx_hero_title_2' | translate }}</span>
          </h1>
          <p class="hx-hero__sub">{{ 'hx_hero_sub' | translate }}</p>
          <div class="hx-hero__ctas">
            <a routerLink="/contact" [queryParams]="{ type: 'client' }" class="hx-btn hx-btn--primary">
              {{ 'hx_hero_cta_primary' | translate }} <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
            </a>
            <a routerLink="/projects" fragment="projects-list" class="hx-btn hx-btn--ghost">{{ 'hx_hero_cta_secondary' | translate }}</a>
          </div>
        </div>

        <canvas #cv class="hx-hero__water" aria-hidden="true"></canvas>

        <div class="hx-hero__deep" aria-live="off">
          <p class="hx-eyebrow hx-eyebrow--light">{{ 'hx_hero_deep_kicker' | translate }}</p>
          <h2 class="hx-display">{{ 'hx_hero_deep_title' | translate }}</h2>
          <p>{{ 'hx_hero_deep_text' | translate }}</p>
        </div>

        <div class="hg-bar" role="group" [attr.aria-label]="'hx_gal_label' | translate">
          <div class="hg-cap">
            <p><b>{{ slides[cur()].title | translate }}</b><span>{{ slides[cur()].text | translate }}</span></p>
            @if (slides[cur()].film) {
              <button type="button" class="hg-film" (click)="openFilm()"><i class="fa-solid fa-play" aria-hidden="true"></i> {{ 'hx_gal_film' | translate }}</button>
            }
          </div>
          <div class="hg-nav">
            @for (s of slides; track s.id; let i = $index) {
              <button type="button" class="hg-th" [class.is-on]="i === cur()" [attr.aria-current]="i === cur() ? 'true' : null"
                      [attr.aria-label]="(s.title | translate) + ' : ' + (s.text | translate)" (click)="go(i)">
                <img [src]="hero + 'gal-' + s.id + '-320.webp'" alt="" decoding="async" />
                @if (s.clip) { <i class="fa-solid fa-play" aria-hidden="true"></i> }
                <span class="hg-th__p" aria-hidden="true"></span>
              </button>
            }
            @if (motion) {
              <button type="button" class="hg-pause" (click)="toggle()" [attr.aria-label]="(paused() ? 'hx_gal_play' : 'hx_gal_pause') | translate">
                <i class="fa-solid" [class.fa-pause]="!paused()" [class.fa-play]="paused()" aria-hidden="true"></i>
              </button>
            }
          </div>
        </div>

        <dialog #dlg class="hg-dlg" (close)="filmClosed()" (click)="$event.target === dlg && dlg.close()" [attr.aria-label]="slides[cur()].title | translate">
          @if (film(); as f) { <video [src]="hero + f" controls autoplay playsinline></video> }
          <button type="button" class="hg-dlg__x" (click)="dlg.close()" [attr.aria-label]="'media_close' | translate"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
        </dialog>

        <div class="hx-hero__cue" aria-hidden="true">
          <span class="hx-hero__hint">{{ 'hx_hero_hint' | translate }}</span>
          <span class="hx-hero__drop"></span>
          <span>{{ 'hx_hero_cue' | translate }}</span>
        </div>
      </div>
    </section>
  `
})
export class HomeHeroComponent implements AfterViewInit, OnDestroy {
  readonly ticker = inject(HydroTicker);
  @ViewChild('track', { static: true }) track!: ElementRef<HTMLElement>;
  @ViewChild('stage', { static: true }) stage!: ElementRef<HTMLElement>;
  @ViewChild('cv', { static: true }) cv!: ElementRef<HTMLCanvasElement>;
  @ViewChild('dlg', { static: true }) dlg!: ElementRef<HTMLDialogElement>;
  @ViewChildren('clip') clips!: QueryList<ElementRef<HTMLVideoElement>>;

  readonly hero = HERO;
  readonly slides = SLIDES;
  readonly motion = !this.ticker.reducedMotion;
  readonly cur = signal(0);
  readonly prev = signal(-1);
  readonly paused = signal(false);
  readonly film = signal<string | null>(null);
  readonly loaded = signal<ReadonlySet<number>>(new Set([0]));
  hitX = 0;
  hitY = 0;
  private stay = 0;                // s spent on the current slide
  private falling: { to: number; t: number } | null = null;
  private down: { x: number; y: number } | null = null;

  private readonly wave = new WaveSurface({ columns: 140, speed: 360, stiffness: 9, damping: 1.1 });
  private readonly drops = new Droplets();
  private readonly bubbles = new Bubbles();
  private off?: () => void;
  private level = 0;
  private lastP = -1;
  private levelV = 0;
  private bubbleClock = 0;
  private w = 1;
  private h = 1;
  lastPtr: { x: number; y: number; t: number } | null = null;

  ngAfterViewInit(): void {
    this.wave.swell = 5;
    this.off = this.ticker.register(this.track.nativeElement, dt => this.tick(dt));
  }

  ngOnDestroy(): void {
    this.off?.();
  }

  srcset(s: Slide): string {
    const b = `${HERO}gal-${s.id}`;
    return `${b}-768.webp 768w, ${b}-1280.webp 1280w` + (s.clip ? '' : `, ${b}.webp 1620w`);
  }

  /** let a drop fall; the slide opens when it reaches the water */
  go(to: number, fall = DROP_H * 0.45): void {
    if (this.falling || to === this.cur()) return;
    this.load(to);
    if (!this.motion) { this.show(to); return; }
    this.hitX = this.w * rand(0.52, 0.72);
    const y = this.surfaceY(this.hitX);
    this.drops.spawn(this.hitX, y - fall, 0, 0, 6.5);
    this.falling = { to, t: Math.sqrt((2 * fall) / GRAVITY) };
  }

  private show(to: number): void {
    this.hitY = this.surfaceY(this.hitX);
    this.prev.set(this.cur());
    this.cur.set(to);
    this.stay = 0;
    this.load((to + 1) % SLIDES.length);
  }

  private load(i: number): void {
    if (!this.loaded().has(i)) this.loaded.update(s => new Set(s).add(i));
  }

  toggle(): void { this.paused.update(v => !v); }

  openFilm(): void { this.film.set(SLIDES[this.cur()].film ?? null); this.dlg.nativeElement.showModal(); }
  filmClosed(): void { this.film.set(null); }

  /** the slide show runs with the shared clock: pauses with it off screen, under water, or during the film */
  private gallery(dt: number, p: number): void {
    const hold = this.paused() || !!this.film() || p > 0.6;
    let clip: HTMLVideoElement | undefined;
    for (const { nativeElement: v } of this.clips) {
      const on = +v.dataset['i']! === this.cur();
      if (on) clip = v;
      if (on && !hold) { if (v.paused) { v.muted = true; v.play().catch(() => undefined); } }
      else if (!v.paused) v.pause();
    }
    if (this.falling && (this.falling.t -= dt) <= 0) { const { to } = this.falling; this.falling = null; this.show(to); }
    if (!hold) this.stay += dt;
    const T = clip?.duration || PHOTO_TIME;
    this.stage.nativeElement.style.setProperty('--t', clamp(this.stay / T, 0, 1).toFixed(3));
    if (this.stay > 1.5) this.load((this.cur() + 1) % SLIDES.length);
    if (!hold && !this.falling && this.stay > T - 0.7) this.go((this.cur() + 1) % SLIDES.length, DROP_H);
  }

  private progress(): number {
    const r = this.track.nativeElement.getBoundingClientRect();
    const span = r.height - window.innerHeight;
    return span > 0 ? clamp(-r.top / span, 0, 1) : 0;
  }

  private surfaceY = (x: number) => this.level + this.wave.offsetAt(x);

  private tick(dt: number): void {
    const { w, h, ctx } = fitCanvas(this.cv.nativeElement);
    this.w = w; this.h = h;
    this.wave.resize(w);

    const p = this.progress();
    // only touch the style when the scroll actually moved (a custom-property write = style recalc)
    if (Math.abs(p - this.lastP) > 0.0004) { this.lastP = p; this.stage.nativeElement.style.setProperty('--p', p.toFixed(4)); }

    // Target level: 76% of the screen → above the top (fully submerged).
    const target = lerp(h * 0.76, -h * 0.14, smooth(clamp(p * 1.15, 0, 1)));
    if (!this.level) this.level = target;
    const prev = this.level;
    // Water level follows the scroll with a little inertia (mass).
    this.level += (target - this.level) * Math.min(1, dt * 7 || 1);
    const v = dt > 0 ? (this.level - prev) / dt : 0;
    const accel = v - this.levelV;
    this.levelV = v;
    // A container that accelerates makes its water slosh against the walls.
    if (Math.abs(accel) > 4) {
      this.wave.splash(0, accel * 0.22, 90);
      this.wave.splash(w, -accel * 0.22, 90);
    }

    if (dt > 0) {
      this.gallery(dt, p);
      this.wave.step(dt);
      this.drops.step(dt, this.surfaceY, this.wave, h);
      this.bubbles.step(dt, this.surfaceY, this.wave);
      // Bubbles drift up through the submerged part of the scene.
      const depth = h - this.level;
      this.bubbleClock -= dt;
      if (depth > 120 && this.bubbleClock <= 0) {
        this.bubbleClock = rand(0.05, 0.22) * (h / Math.max(depth, 1));
        this.bubbles.spawn(rand(0, w), h + 8, rand(1.2, 4.2));
      }
    }

    ctx.clearRect(0, 0, w, h);
    drawWater(ctx, this.wave, this.level, w, h, {
      surface: 'rgba(92,182,245,0.50)',
      body: 'rgba(12,86,168,0.84)',
      deep: '#04294f'
    });
    this.bubbles.draw(ctx, 0.9);
    this.drops.draw(ctx);
  }

  private local(e: PointerEvent): { x: number; y: number } {
    const r = this.cv.nativeElement.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  onMove(e: PointerEvent): void {
    if (this.ticker.reducedMotion) return;
    const p = this.local(e);
    const now = performance.now();
    if (this.lastPtr) {
      const dt = Math.max(8, now - this.lastPtr.t) / 1000;
      const vy = (p.y - this.lastPtr.y) / dt;
      const vx = (p.x - this.lastPtr.x) / dt;
      const sy = this.surfaceY(p.x);
      // Crossing the surface pushes it; skimming along it leaves a wake.
      if (Math.abs(p.y - sy) < 36) {
        this.wave.splash(p.x, clamp(vy * 0.28, -260, 260) + Math.min(120, Math.abs(vx) * 0.05), 26);
        if (Math.abs(vx) + Math.abs(vy) > 1400 && Math.random() < 0.5) {
          this.drops.spawn(p.x, sy - 3, vx * 0.15, -rand(260, 520), rand(1.2, 2.6));
        }
      }
    }
    this.lastPtr = { x: p.x, y: p.y, t: now };
  }

  onUp(e: PointerEvent): void {
    const d = this.down; this.down = null;
    if (!d || e.pointerType === 'mouse') return;
    const dx = e.clientX - d.x;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(e.clientY - d.y) * 1.5) return;
    const fwd = (dx < 0) !== (document.documentElement.dir === 'rtl');
    this.go((this.cur() + (fwd ? 1 : SLIDES.length - 1)) % SLIDES.length);
  }

  onDown(e: PointerEvent): void {
    this.down = { x: e.clientX, y: e.clientY };
    if (this.ticker.reducedMotion) return;
    if ((e.target as HTMLElement).closest('a,button,dialog')) return;
    const p = this.local(e);
    if (p.y < this.surfaceY(p.x) - 10) {
      // Above water: release a drop that falls under gravity.
      this.drops.spawn(p.x, p.y, rand(-20, 20), 0, rand(3.6, 4.8));
    } else {
      // Under water: an air burst.
      for (let i = 0; i < 14; i++) this.bubbles.spawn(p.x + rand(-14, 14), p.y + rand(-10, 10), rand(1, 4.5));
    }
  }
}
