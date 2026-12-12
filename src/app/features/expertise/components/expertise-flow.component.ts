import {
  AfterViewInit, Component, ElementRef, OnDestroy, QueryList, ViewChild, ViewChildren, inject, input
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Expertise } from '../../../core/models/expertise.model';
import { HydroTicker } from '../../../shared/hydro/hydro-ticker.service';
import { PipeRun, prepCanvas } from '../../../shared/hydro/pipe-flow';

interface Sample { x: number; y: number; s: number; }

const V_MAX = 420;   // px/s ≈ 2.5 m/s: fastest filling front
const Q_CARD = 42;   // px/s of line velocity drawn off by each wet card

/**
 * EXPERTISE FLOW — the trades as a pipeline.
 *
 * Cards are staggered (zig-zag on tablet/desktop, straight on phones). A glass
 * pipe is routed through them with smooth S-bends measured from the real card
 * positions and drawn by the shared PipeRun engine (real water: Beer–Lambert body,
 * turbulent profile, meniscus front). Scrolling sets where the front should be; the
 * front gets there at a finite filling speed (≤ V_MAX, accelerating like a column).
 * Every wet card draws Q_CARD off the line, so the velocity steps down after each
 * card (continuity) and the tail beyond the last wet card stands still.
 */
@Component({
  selector: 'app-expertise-flow',
  standalone: true,
  imports: [RouterLink, TranslatePipe],
  template: `
    <div #box class="xf">
      <canvas #cv class="xf__cv" aria-hidden="true"></canvas>

      <ol class="xf__list">
        @for (e of items(); track e.id; let i = $index) {
          <li #card class="xf__card">
            <span class="xf__tile" aria-hidden="true">
              <span class="xf__tile-water"><svg viewBox="0 0 120 12" preserveAspectRatio="none"><path d="M0 6 C20 0 40 0 60 6 S100 12 120 6 V12 H0Z" /></svg></span>
              <i [class]="e.iconClass"></i>
            </span>
            <div class="xf__body">
              <h3 class="hx-display">{{ e.titleKey! | translate }}</h3>
              <p>{{ e.descriptionKey! | translate }}</p>
              <ul>
                @for (k of e.detailKeys ?? []; track k) { <li>{{ k | translate }}</li> }
              </ul>
              <a class="hx-link" [routerLink]="['/expertise', e.slug]">
                {{ 'xp_more' | translate }} <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
              </a>
            </div>
            @if (e.image) {
              <figure class="xf__photo">
                <img [src]="e.image + '-768.webp'" [srcset]="e.image + '-768.webp 768w, ' + e.image + '-1280.webp 1280w'"
                     sizes="(min-width: 900px) 300px, 90vw" [alt]="e.titleKey! | translate" loading="lazy" decoding="async" />
                <figcaption><span>{{ (i + 1).toString().padStart(2, '0') }}</span> {{ 'xf_photo' | translate }}</figcaption>
              </figure>
            }
          </li>
        }
      </ol>
    </div>
  `
})
export class ExpertiseFlowComponent implements AfterViewInit, OnDestroy {
  private readonly ticker = inject(HydroTicker);
  readonly items = input.required<Expertise[]>();
  @ViewChild('box', { static: true }) box!: ElementRef<HTMLElement>;
  @ViewChild('cv', { static: true }) cv!: ElementRef<HTMLCanvasElement>;
  @ViewChildren('card') cards!: QueryList<ElementRef<HTMLElement>>;

  private samples: Sample[] = [];
  private anchorsY: number[] = [];
  private anchorsS: number[] = [];
  private key = '';
  private front = 0;     // water-front arclength
  private vf = 0;        // front speed
  private run?: PipeRun;
  private W = 0;
  private off?: () => void;

  ngAfterViewInit(): void {
    this.off = this.ticker.register(this.box.nativeElement, dt => this.tick(dt));
  }

  ngOnDestroy(): void {
    this.off?.();
  }

  /** Route the pipe through every card (S-bends with vertical tangents). */
  private layout(): void {
    const box = this.box.nativeElement.getBoundingClientRect();
    const rects = this.cards.map(c => c.nativeElement.getBoundingClientRect());
    const key = rects.map(r => `${Math.round(r.left - box.left)},${Math.round(r.top - box.top)},${Math.round(r.height)}`).join('|') + box.width;
    if (key === this.key || !rects.length) return;
    this.key = key;
    const rtl = document.documentElement.dir === 'rtl';
    const gut = 26;
    const pts = rects.map(r => ({
      x: rtl ? r.right - box.left + gut : r.left - box.left - gut,
      y: r.top - box.top + Math.min(64, r.height / 2)
    }));
    this.anchorsY = pts.map(p => p.y);
    const start = { x: pts[0].x, y: 0 };
    const end = { x: pts[pts.length - 1].x, y: box.height };
    const all = [start, ...pts, end];

    // Cubic S-bends; sample them for arclength lookups.
    const samples: Sample[] = [{ x: start.x, y: start.y, s: 0 }];
    for (let i = 1; i < all.length; i++) {
      const a = all[i - 1], b = all[i];
      const my = (b.y - a.y) / 2;
      const c1 = { x: a.x, y: a.y + my }, c2 = { x: b.x, y: b.y - my };
      for (let k = 1; k <= 24; k++) {
        const t = k / 24, u = 1 - t;
        const x = u * u * u * a.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * b.x;
        const y = u * u * u * a.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * b.y;
        const p = samples[samples.length - 1];
        samples.push({ x, y, s: p.s + Math.hypot(x - p.x, y - p.y) });
      }
    }
    this.samples = samples;
    this.W = box.width;
    const run = new PipeRun(samples, { r: 5.5, wall: 2.6 });
    // the run resamples the path: map each card's anchor to its arclength
    this.anchorsS = this.anchorsY.map(y => samples.find(p => p.y >= y - 0.5)?.s ?? run.len);
    run.u = s => {
      let n = 0;
      for (const a of this.anchorsS) if (a >= s && a <= this.front) n++;
      return Math.max(0, this.vf) + n * Q_CARD;
    };
    run.step(0, this.front);
    this.run = run;
  }

  private tick(dt: number): void {
    this.layout();
    const run = this.run;
    if (!run || !this.samples.length) return;
    const box = this.box.nativeElement.getBoundingClientRect();
    // Water front sits at 62 % of the viewport height (where the eye reads).
    const frontY = window.innerHeight * 0.62 - box.top;
    // First sample below the front line (the path only ever moves downward).
    let i = this.samples.findIndex(p => p.y > frontY);
    if (i < 0) i = this.samples.length - 1;
    const target = frontY <= 0 ? 0 : this.samples[Math.max(0, i - 1)].s;
    if (dt > 0) {
      // the front chases the target at a finite filling speed (a column accelerating, not a jump)
      const want = Math.max(-V_MAX, Math.min(V_MAX, (target - this.front) * 4));
      this.vf += (want - this.vf) * Math.min(1, dt * 5);
      this.front = Math.max(0, Math.min(run.len, this.front + this.vf * dt));
    } else { this.front = target; this.vf = 0; }
    run.step(dt, this.front);

    // draw only the visible slice of the (tall) section
    const top = Math.max(0, -box.top - 24), bot = Math.min(box.height, window.innerHeight - box.top + 24);
    const cv = this.cv.nativeElement;
    if (bot <= top) return;
    cv.style.transform = `translateY(${top.toFixed(0)}px)`;
    const ctx = prepCanvas(cv, this.W, Math.ceil(bot - top), 1.75);
    if (!ctx) return;
    ctx.translate(0, -top);
    run.draw(ctx);

    const fy = run.at(this.front).y;
    this.cards.forEach((c, k) => c.nativeElement.classList.toggle('is-wet', this.front > 4 && fy >= this.anchorsY[k] - 2));
  }
}
