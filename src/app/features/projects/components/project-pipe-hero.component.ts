import { AfterViewInit, Component, ElementRef, OnDestroy, ViewChild, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Project } from '../../../core/models/project.model';
import { HydroTicker } from '../../../shared/hydro/hydro-ticker.service';
import { Droplets, WaveSurface, clamp, drawWater, fitCanvas, rand } from '../../../shared/hydro/hydro-physics';

const T_RUN = 2.1;                 // s, the run through the pipe
const THETA = 0.84;                // rad, half-angle of the water on the invert (part-full pipe)
const JOINT = 1.5;                 // spacing of the butt-fusion beads, in pipe radii
const REST = 0.85;                 // rest level of the hero's water (fraction of its height)

/**
 * PROJECT HERO — you arrive at the project through the pipe.
 *
 * The visitor starts inside a part-full black PE main and runs with the water toward the daylight: the mouth
 * frames the project's site photo and grows until the photo fills the hero. True perspective of a cylinder
 * seen from its axis (a section at distance z has radius K/z), so the fusion beads rush past and the water
 * plane keeps a constant angle. Daylight enters by the mouth only and dies away up the pipe.
 * At the exit the water spreads into the hero's own pool (same WaveSurface as Home): it answers the pointer,
 * and its deep colour is the joint's `fillAbove`. Reduced motion: photo and still water, no run.
 */
@Component({
  selector: 'app-project-pipe-hero',
  standalone: true,
  imports: [RouterLink, TranslatePipe],
  template: `
    <section #host class="pd-hero" (pointermove)="onMove($event)" (pointerdown)="onDown($event)" (pointerleave)="last = null">
      <img #img class="pd-hero__img" [src]="cover()" [attr.srcset]="srcset()" sizes="100vw" [alt]="p().title" fetchpriority="high" decoding="async" />
      <div class="pd-hero__shade" aria-hidden="true"></div>
      <canvas #cv class="pd-hero__cv" aria-hidden="true"></canvas>
      <div class="hx-container pd-hero__copy">
        <a routerLink="/projects" class="pd-back"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> {{ 'project_back_all' | translate }}</a>
        <p class="pd-chip">{{ 'project_category_' + p().category | translate }} <span aria-hidden="true">·</span> <bdi>{{ period() }}</bdi></p>
        <h1 class="hx-display">{{ p().title }}</h1>
        <p class="pd-hero__loc"><i class="fa-solid fa-location-dot" aria-hidden="true"></i> {{ p().location }}</p>
      </div>
    </section>
  `
})
export class ProjectPipeHeroComponent implements AfterViewInit, OnDestroy {
  private readonly ticker = inject(HydroTicker);
  readonly p = input.required<Project>();
  readonly cover = computed(() => this.p().media?.cover ?? this.p().imageUrl);
  readonly srcset = computed(() => {
    const c = this.cover();
    if (!this.p().media || !c.endsWith('.webp')) return null;
    const b = c.slice(0, -5);
    return `${b}-768.webp 768w, ${b}-1280.webp 1280w, ${c} 1920w`;
  });
  readonly period = computed(() => {
    const p = this.p();
    return p.startDate && p.endDate && p.startDate !== p.endDate ? `${p.startDate} – ${p.endDate}` : p.year;
  });
  @ViewChild('host', { static: true }) host!: ElementRef<HTMLElement>;
  @ViewChild('cv', { static: true }) cv!: ElementRef<HTMLCanvasElement>;
  @ViewChild('img', { static: true }) img!: ElementRef<HTMLImageElement>;

  private readonly wave = new WaveSurface({ columns: 140, speed: 360, stiffness: 9, damping: 1.1 });
  private readonly drops = new Droplets();
  private off?: () => void;
  private t = 0;                   // time since the start of the run
  private out = false;             // the mouth has been passed
  private level = 0;
  last: { x: number; y: number; t: number } | null = null;

  ngAfterViewInit(): void {
    this.wave.swell = 4;
    if (this.ticker.reducedMotion) this.out = true;
    this.off = this.ticker.register(this.host.nativeElement, dt => this.tick(dt));
  }
  ngOnDestroy(): void { this.off?.(); }

  private surfaceY = (x: number) => this.level + this.wave.offsetAt(x);

  private tick(dt: number): void {
    // the clock starts once the photo is there to be reached (at most 1.2 s of waiting in the dark)
    const ready = this.img.nativeElement.complete || (this.t -= dt) < -1.2;
    if (ready && this.t < 0) this.t = 0;
    const { w, h, ctx } = fitCanvas(this.cv.nativeElement);
    this.wave.resize(w);
    if (!this.level) this.level = this.out ? h * REST : h + 30;
    ctx.clearRect(0, 0, w, h);

    if (!this.out && ready) this.t += dt;
    const e = clamp(this.t / T_RUN, 0, 1);
    if (e > 0.72 || this.out) {
      // the water that ran beside us spreads out in the pool
      this.level += (h * REST - this.level) * Math.min(1, dt * 3.2);
      if (dt <= 0) this.level = h * REST;
      if (dt > 0) { this.wave.step(dt); this.drops.step(dt, this.surfaceY, this.wave, h); }
      drawWater(ctx, this.wave, this.level, w, h, { surface: 'rgba(92,182,245,.55)', body: 'rgba(14,92,176,.88)', deep: '#0b4c91' }, { shafts: false });
      this.drops.draw(ctx);
    }
    if (!this.out) {
      this.tunnel(ctx, w, h, e);
      this.img.nativeElement.style.transform = `scale(${(1.14 - 0.14 * e * (2 - e)).toFixed(4)})`;
      if (e >= 1) {
        this.out = true;
        this.img.nativeElement.style.transform = '';
        this.wave.splash(w * 0.5, 420, w * 0.12);        // the last of the pipe's flow plunges in
        for (let i = 0; i < 12; i++) this.drops.spawn(w * 0.5 + rand(-w, w) * 0.1, this.level - 6, rand(-190, 190), -rand(240, 560), rand(1.4, 3.4));
      }
    }
  }

  /** the pipe seen from its axis; `e` = progress of the run (0 deep inside, 1 at the mouth) */
  private tunnel(ctx: CanvasRenderingContext2D, w: number, h: number, e: number): void {
    const cx = w * 0.5, cy = h * 0.46;
    const K = Math.hypot(w / 2, h * 0.54) * 1.04;            // section radius at distance 1
    const D0 = K / (Math.min(w, h) * 0.12);
    const s = e * e * (3 - 2 * e);                           // the water picks up speed, then eases out into the pool
    const D = 1 + (D0 - 1) * (1 - s);                        // distance to the mouth, in pipe radii
    const r0 = K / D;
    if (r0 >= K * 0.999) return;
    // daylight on the wall at a section of apparent radius r
    const lit = (r: number) => 1 / (1 + Math.pow(1.1 * (D - K / r), 2));
    const wall = (r: number) => {
      const l = lit(r) * 0.72;
      return `rgb(${Math.round(9 + 118 * l)},${Math.round(14 + 138 * l)},${Math.round(20 + 156 * l)})`;
    };
    const g = ctx.createRadialGradient(cx, cy, r0, cx, cy, K * 1.02);
    for (let i = 0; i <= 8; i++) { const f = Math.pow(i / 8, 2); g.addColorStop(f, wall(r0 + (K * 1.02 - r0) * f)); }
    ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.arc(cx, cy, r0, 0, Math.PI * 2, true);
    ctx.fillStyle = g; ctx.fill('evenodd');

    // butt-fusion beads: one inner bead at every pipe joint
    for (let z = D - JOINT; z > 0.7; z -= JOINT) {
      const r = K / z, l = lit(r);
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.lineWidth = r * 0.03; ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, r * 0.985, 0, Math.PI * 2);
      ctx.lineWidth = Math.max(0.8, r * 0.009); ctx.strokeStyle = `rgba(205,226,242,${(0.12 + 0.6 * l).toFixed(3)})`; ctx.stroke();
    }

    // lip of the pipe against the daylight
    ctx.beginPath(); ctx.arc(cx, cy, r0, 0, Math.PI * 2);
    ctx.lineWidth = Math.max(1.5, r0 * 0.022); ctx.strokeStyle = 'rgba(226,241,252,.75)'; ctx.stroke();

    // water on the invert: a level plane, so its edges are straight lines through the vanishing point
    const sn = Math.sin(THETA), cs = Math.cos(THETA), far = K * 3;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx - r0 * sn, cy + r0 * cs); ctx.lineTo(cx + r0 * sn, cy + r0 * cs);
    ctx.lineTo(cx + far * sn, cy + far * cs); ctx.lineTo(cx - far * sn, cy + far * cs); ctx.closePath();
    ctx.clip();
    const y0 = cy + r0 * cs, wg = ctx.createLinearGradient(0, y0, 0, Math.max(y0 + 40, h));
    wg.addColorStop(0, '#d9f3ff'); wg.addColorStop(0.14, '#7cc8f5'); wg.addColorStop(0.5, '#1c6fc0'); wg.addColorStop(1, '#0b3f7c');
    ctx.fillStyle = wg; ctx.fillRect(0, y0, w, h - y0 + 1);
    // ripples carried by the flow, slightly faster than we are
    ctx.lineCap = 'round';
    const run = (this.t * 1.1) % 0.34;
    for (let z = D - run; z > 0.45; z -= 0.34) {
      const y = cy + (K * cs) / z, half = (K * sn) / z, n = Math.round(z * 97);
      const a = lit(K / z) * 0.6 + 0.08;
      ctx.lineWidth = Math.max(0.7, 3.2 / z); ctx.strokeStyle = `rgba(235,249,255,${a.toFixed(3)})`;
      for (let k = 0; k < 3; k++) {
        const c = cx + half * (Math.sin(k * 2.3 + (n % 7)) * 0.7), L = half * (0.1 + 0.08 * ((n + k) % 3));
        ctx.beginPath(); ctx.moveTo(c - L, y); ctx.quadraticCurveTo(c, y - 5 / z, c + L, y); ctx.stroke();
      }
    }
    ctx.restore();
  }

  private local(e: PointerEvent): { x: number; y: number } {
    const r = this.cv.nativeElement.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  onMove(e: PointerEvent): void {
    if (this.ticker.reducedMotion || !this.out) return;
    const p = this.local(e), now = performance.now();
    if (this.last && Math.abs(p.y - this.surfaceY(p.x)) < 36) {
      const dt = Math.max(8, now - this.last.t) / 1000;
      this.wave.splash(p.x, clamp(((p.y - this.last.y) / dt) * 0.28, -260, 260) + Math.min(120, Math.abs((p.x - this.last.x) / dt) * 0.05), 26);
    }
    this.last = { x: p.x, y: p.y, t: now };
  }
  onDown(e: PointerEvent): void {
    if (this.ticker.reducedMotion || !this.out || (e.target as HTMLElement).closest('a')) return;
    const p = this.local(e);
    if (p.y < this.surfaceY(p.x) - 10) this.drops.spawn(p.x, p.y, rand(-20, 20), 0, rand(3.6, 4.8));
  }
}
