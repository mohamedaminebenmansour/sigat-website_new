import {
  AfterViewInit, Component, ElementRef, OnDestroy, ViewChild, computed, inject, input, signal
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Expertise } from '../../../core/models/expertise.model';
import { HydroTicker } from '../../../shared/hydro/hydro-ticker.service';
import { PipeRun, ValveColumn, prepCanvas } from '../../../shared/hydro/pipe-flow';

/** Scene units (square scene, 600 × 600). */
const C = 300;            // centre
const RING = 228;         // ring-main radius
const TANK_HALF = 66;     // half the reservoir width: the ring stops at the reservoir wall
const BORE = 6.5;         // ring bore radius
const V_PIPE = 230;       // transfer velocity (scene px/s ≈ 1.4 m/s)
const LOW = 0.22;         // dead storage: a reservoir never drains below its outlet
const HIGH = 0.9;         // top water level (overflow below the roof)
const LIVE_K = 1.35;      // live volume of a reservoir, in lengths of the connecting pipe
const HOLD = 1.8;         // s a reservoir stays full before the next transfer (auto mode)

interface Transfer {
  from: number; to: number;
  run: PipeRun;           // the arc from the outlet of `from` to the inlet of `to` (water only)
  path: { x: number; y: number }[];
  col: ValveColumn;
  V: number;
  head: number; tail: number;
  remaining: number; delivered: number; live: number;
  closed: boolean; arrived: boolean;
}

/**
 * EXPERTISE HUB — "one source, three trades".
 *
 * Centre: the owner's tree-in-a-drop artwork, alive (it floats, light sweeps the glass, sap glows up the
 * roots, a few air bubbles rise in the tip). Around it the three trades are three reservoirs on one ring
 * main. The ring is empty: water only runs when one reservoir hands its live volume to the next. The outlet
 * valve opens (rigid column, V = Vs·tanh), the slug's front runs round the arc with a convex meniscus (the
 * "drop" leading the flow); the source falls to its dead-storage level while the receiver rises; once the
 * source is down, the tail (concave meniscus) follows the head into the receiver and the pipe is empty
 * again. Volume is conserved: remaining + in pipe + delivered = live volume.
 *
 * Reservoirs are buttons (keyboard + screen readers); the trade being filled is shown in the side panel.
 * Auto-cycles until the visitor picks one.
 */
@Component({
  selector: 'app-expertise-hub',
  standalone: true,
  imports: [RouterLink, TranslatePipe],
  template: `
    <div class="xh">
      <div #scene class="xh__scene" (pointerenter)="userActive = true">
        <canvas #pipes class="xh__pipes" aria-hidden="true"></canvas>

        <div class="xh__drop" aria-hidden="true">
          <span class="xh__drop-shadow"></span>
          <div class="xh__drop-float">
            <img src="assets/media/expertise/tree-drop.webp" alt="" width="460" height="627" decoding="async" />
            <span class="xh__drop-fx xh__drop-sap"></span>
            <span class="xh__drop-fx xh__drop-sheen"></span>
            <span class="xh__drop-fx xh__drop-air">
              @for (b of air; track $index) { <i [style.left.%]="b.x" [style.animation-delay.s]="b.d" [style.width.px]="b.r" [style.height.px]="b.r"></i> }
            </span>
          </div>
        </div>

        @for (n of nodes(); track n.slug; let i = $index) {
          <button type="button" class="xh__res" [class.is-on]="active() === i" [class.is-hit]="hit() === i"
                  [class.is-filling]="filling() === i"
                  [style.left.%]="n.x / 6" [style.top.%]="n.y / 6" (click)="select(i)"
                  [attr.aria-pressed]="active() === i" [attr.aria-label]="n.titleKey | translate">
            <span class="xh__tank">
              @if (n.image) { <span class="xh__tank-img" [style.background-image]="'url(' + n.image + '-768.webp)'"></span> }
              <span class="xh__tank-water"><svg viewBox="0 0 120 12" preserveAspectRatio="none"><path d="M0 6 C20 0 40 0 60 6 S100 12 120 6 V12 H0Z" /></svg></span>
              <span class="xh__tank-scale"></span>
              <span class="xh__tank-glare"></span>
              <i [class]="n.iconClass" aria-hidden="true"></i>
              <span class="xh__tank-lvl">0 %</span>
            </span>
            <span class="xh__res-ring" aria-hidden="true"></span>
            <span class="xh__res-label">
              <b>{{ ('exp_' + n.slug + '_short') | translate }}</b>
              <small>{{ ('exp_' + n.slug + '_plate') | translate }}</small>
            </span>
          </button>
        }
      </div>

      @if (current(); as e) {
        <article class="xh__panel" aria-live="polite">
          <p class="hx-eyebrow">{{ '0' + (active() + 1) }} / {{ '0' + items().length }}</p>
          <h3 class="hx-display">{{ e.titleKey! | translate }}</h3>
          <p class="xh__desc">{{ e.descriptionKey! | translate }}</p>
          <ul>
            @for (k of e.detailKeys ?? []; track k) { <li>{{ k | translate }}</li> }
          </ul>
          <a class="hx-link" [routerLink]="['/expertise', e.slug]">
            {{ 'xp_more' | translate }} <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
          </a>
          <p class="xh__hint">{{ 'xp_hub_hint' | translate }}</p>
        </article>
      }
    </div>
  `
})
export class ExpertiseHubComponent implements AfterViewInit, OnDestroy {
  private readonly ticker = inject(HydroTicker);
  readonly items = input.required<Expertise[]>();
  @ViewChild('scene', { static: true }) scene!: ElementRef<HTMLElement>;
  @ViewChild('pipes', { static: true }) pipes!: ElementRef<HTMLCanvasElement>;

  readonly active = signal(0);
  readonly hit = signal(-1);
  readonly filling = signal(-1);
  readonly current = computed(() => this.items()[this.active()]);
  userActive = false;

  /** air bubbles rising in the drop's glass tip (x in %, delay s, diameter px) */
  readonly air = [{ x: 44, d: 0, r: 4 }, { x: 52, d: 1.7, r: 3 }, { x: 47, d: 3.1, r: 5 }, { x: 56, d: 4.4, r: 3 }, { x: 41, d: 5.6, r: 3 }];

  /** Reservoirs evenly spaced on the ring, first one at the top-left. */
  readonly nodes = computed(() => {
    const n = this.items().length;
    return this.items().map((e, i) => {
      const a = -Math.PI / 2 - Math.PI / n + (i * 2 * Math.PI) / n;
      return { ...e, a, x: C + Math.cos(a) * RING, y: C + Math.sin(a) * RING };
    });
  });

  private off?: () => void;
  private levels: number[] = [];
  private full = 0;                       // the reservoir holding the live volume
  private tr?: Transfer;
  private queued = -1;
  private wait = 0;
  private glass: PipeRun[] = [];
  private builtW = 0;
  private layer?: HTMLCanvasElement;

  ngAfterViewInit(): void {
    this.levels = this.items().map((_, i) => (i === 0 ? HIGH : LOW));
    this.off = this.ticker.register(this.scene.nativeElement, dt => this.tick(dt));
  }

  ngOnDestroy(): void {
    this.off?.();
  }

  select(i: number): void {
    this.userActive = true;
    if (this.tr) { this.queued = i === this.tr.to ? -1 : i; return; }
    if (i === this.full) { this.active.set(i); return; }
    this.start(i);
  }

  // ------------------------------------------------------------ geometry
  /** points of the direct arc from reservoir i's wall to reservoir j's wall, in canvas px */
  private arc(i: number, j: number, k: number): { x: number; y: number }[] {
    const nodes = this.nodes(), n = nodes.length;
    const cw = (i + 1) % n === j;                       // neighbours: clockwise or back
    const gap = Math.asin(Math.min(0.9, TANK_HALF / RING));
    const a0 = nodes[i].a + (cw ? gap : -gap);
    let a1 = nodes[j].a + (cw ? -gap : gap);
    if (cw && a1 < a0) a1 += Math.PI * 2;
    if (!cw && a1 > a0) a1 -= Math.PI * 2;
    const steps = 60;
    return Array.from({ length: steps + 1 }, (_, s) => {
      const a = a0 + ((a1 - a0) * s) / steps;
      return { x: (C + Math.cos(a) * RING) * k, y: (C + Math.sin(a) * RING) * k };
    });
  }

  private build(W: number): void {
    const k = W / 600, n = this.nodes().length;
    this.glass = Array.from({ length: n }, (_, i) =>
      new PipeRun(this.arc(i, (i + 1) % n, k), { r: BORE * k, wall: 4.5 * k }));
    if (this.tr) {                                      // keep a running transfer through a resize
      const f = W / this.builtW, t = this.tr;
      t.path = this.arc(t.from, t.to, k);
      t.run = new PipeRun(t.path, { r: BORE * k, wall: 4.5 * k, glass: false, density: 1.4 });
      t.run.u = () => t.V;
      t.head *= f; t.tail *= f; t.remaining *= f; t.delivered *= f; t.live *= f;
      t.col.Vs = V_PIPE * k;
      t.run.step(0, t.head);
    }
    this.builtW = W;
  }

  /** open the outlet of the full reservoir towards reservoir j */
  private start(j: number): void {
    const W = this.builtW || this.scene.nativeElement.clientWidth;
    if (!W) return;
    const k = W / 600, from = this.full;
    const path = this.arc(from, j, k);
    const run = new PipeRun(path, { r: BORE * k, wall: 4.5 * k, glass: false, density: 1.4 });
    const col = new ValveColumn(V_PIPE * k, 0.5, 0.35);
    col.open = true;
    const t: Transfer = {
      from, to: j, run, path, col, V: 0, head: 0, tail: 0,
      remaining: 0, delivered: 0, live: run.len * LIVE_K, closed: false, arrived: false
    };
    t.remaining = t.live;
    run.u = () => t.V;
    this.tr = t;
    this.active.set(j);
    this.hit.set(-1);
  }

  // ------------------------------------------------------------ frame
  private tick(dt: number): void {
    const W = this.scene.nativeElement.clientWidth;
    if (!W) return;
    if (Math.abs(W - this.builtW) > 0.5 || this.glass.length !== this.nodes().length) this.build(W);

    if (dt <= 0) {                                      // reduced motion: no transfer, the choice is shown full
      if (this.tr || this.active() !== this.full) {
        this.full = this.tr?.to ?? this.active();
        this.tr = undefined;
      }
      this.levels = this.levels.map((_, i) => (i === this.full ? HIGH : LOW));
    } else {
      this.stepTransfer(dt);
    }
    this.paintLevels();
    this.draw(W);
  }

  private stepTransfer(dt: number): void {
    const t = this.tr;
    if (!t) {
      const n = this.items().length;
      this.wait += dt;
      if (this.queued >= 0 && this.queued !== this.full) { const q = this.queued; this.queued = -1; this.wait = 0; this.start(q); }
      else if (!this.userActive && this.wait > HOLD) { this.wait = 0; this.start((this.full + 1) % n); }
      return;
    }
    if (!t.closed) { t.col.step(dt); t.V = t.col.V; }  // after the source is down the slug coasts on
    const d = t.V * dt;
    if (!t.closed) {
      t.remaining -= d;
      if (t.remaining <= 0) { t.remaining = 0; t.closed = true; }
    } else {
      t.tail = Math.min(t.run.len, t.tail + d);
    }
    const reach = t.head + d;
    if (reach >= t.run.len) {
      t.delivered += reach - t.run.len;
      t.head = t.run.len;
      if (!t.arrived) { t.arrived = true; this.hit.set(t.to); this.filling.set(t.to); }
    } else t.head = reach;
    if (t.closed && t.tail >= t.run.len - 0.5) {       // pipe empty, receiver full
      t.delivered = t.live;
      this.full = t.to;
      this.tr = undefined;
      this.filling.set(-1);
      this.wait = 0;
    }
    t.run.step(dt, t.head);
    const span = HIGH - LOW;
    this.levels[t.from] = LOW + span * (t.remaining / t.live);
    this.levels[t.to] = LOW + span * Math.min(1, t.delivered / t.live);
    if (!this.tr) this.levels[t.to] = HIGH;
  }

  private paintLevels(): void {
    const els = this.scene.nativeElement.querySelectorAll<HTMLElement>('.xh__res');
    els.forEach((el, i) => {
      const l = this.levels[i] ?? LOW;
      el.style.setProperty('--lvl', (l * 100).toFixed(1) + '%');
      const r = el.querySelector('.xh__tank-lvl');
      if (r) r.textContent = Math.round(l * 100) + ' %';
    });
  }

  private draw(W: number): void {
    const cv = this.pipes.nativeElement;
    const ctx = prepCanvas(cv, W, W);
    if (!ctx) return;
    for (const g of this.glass) g.drawGlassTube(ctx);
    const t = this.tr;
    if (!t || t.head <= 0.5) { for (const g of this.glass) g.drawWater(ctx); return; }

    // the slug: water up to the head (convex meniscus), then cut away behind the tail (concave meniscus)
    const L = (this.layer ??= document.createElement('canvas'));
    if (L.width !== cv.width || L.height !== cv.height) { L.width = cv.width; L.height = cv.height; }
    const lc = L.getContext('2d');
    if (!lc) return;
    const dpr = cv.width / W;
    lc.setTransform(dpr, 0, 0, dpr, 0, 0);
    lc.clearRect(0, 0, W, W);
    t.run.drawWater(lc);
    if (t.tail > 0.5) {
      const p = new Path2D(), step = t.run.len / (t.path.length - 1);
      p.moveTo(t.path[0].x, t.path[0].y);
      const m = Math.min(t.path.length - 1, Math.floor(t.tail / step));
      for (let i = 1; i <= m; i++) p.lineTo(t.path[i].x, t.path[i].y);
      const at = t.run.at(t.tail);
      p.lineTo(at.x, at.y);
      lc.globalCompositeOperation = 'destination-out';
      lc.lineCap = 'round'; lc.lineJoin = 'round';
      lc.lineWidth = t.run.R * 2 + 2;
      lc.stroke(p);
      lc.globalCompositeOperation = 'source-over';
    }
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(L, 0, 0); ctx.restore();
    this.drawLeadDrop(ctx, t);
    for (const g of this.glass) g.drawWater(ctx);   // glass glints over the water
  }

  /**
   * The first water out of the valve is a drop: a bead with a round nose that fills the bore and pulls the
   * column behind it (the neck tapers into the slug). It rides the front at the column's speed, stretches a
   * little with it (inertia vs. surface tension), and slips into the receiving reservoir at the wall.
   */
  private drawLeadDrop(ctx: CanvasRenderingContext2D, t: Transfer): void {
    const R = t.run.R, len = t.run.len;
    const v = Math.min(1, t.V / (t.col.Vs || 1));
    // the drop runs just ahead of the column: it broke off the front when the valve kicked the water out
    const s = Math.min(len, t.head + R * (0.6 + 1.6 * v));
    const fade = Math.min(1, (len - s) / (1.2 * R)) * Math.min(1, t.head / (2 * R));
    if (fade <= 0.02 || t.closed && t.head >= len) return;
    const p = t.run.at(s);
    const r = R * 0.92;                                         // round head, just inside the glass
    const Lt = r * (2.5 + 0.7 * v);                             // stretched by its speed (inertia vs. surface tension)
    const ang = Math.atan2(p.ty, p.tx);
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(p.x, p.y); ctx.rotate(ang);
    // teardrop: round head at the front (x = 0), concave flanks closing to a point at the back (x = −Lt)
    const d = Lt - r, th = Math.acos(r / d);                    // tangent points from the tail onto the head circle
    const ax = -r - r * Math.cos(th), ay = r * Math.sin(th);
    const body = new Path2D();
    body.moveTo(-Lt, 0);
    body.quadraticCurveTo((-Lt + ax) / 2, -ay * 0.45, ax, -ay);
    body.arc(-r, 0, r, Math.PI + th, Math.PI - th);
    body.quadraticCurveTo((-Lt + ax) / 2, ay * 0.45, -Lt, 0);
    body.closePath();
    const g = ctx.createLinearGradient(0, -r, 0, r);              // lit from above (Beer–Lambert: thicker = deeper blue)
    g.addColorStop(0, 'rgba(173, 233, 253, .96)');
    g.addColorStop(0.45, 'rgba(79, 179, 255, .95)');
    g.addColorStop(1, 'rgba(21, 101, 192, .96)');
    ctx.fillStyle = g; ctx.fill(body);
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255, 255, 255, .85)'; ctx.stroke(body);
    // specular highlight on the nose and a caustic on the far side
    ctx.beginPath(); ctx.ellipse(-r * 0.95, -r * 0.42, r * 0.5, r * 0.22, -0.25, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, .9)'; ctx.fill();
    ctx.beginPath(); ctx.arc(-r * 0.55, r * 0.5, r * 0.16, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(220, 245, 255, .7)'; ctx.fill();
    ctx.restore();
  }
}
