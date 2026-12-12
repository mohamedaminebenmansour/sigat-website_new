import {
  AfterViewInit, Component, ElementRef, OnDestroy, ViewChild, computed, inject, input, signal
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Expertise } from '../../../core/models/expertise.model';
import { HydroTicker } from '../../../shared/hydro/hydro-ticker.service';
import { PipeRun, ValveColumn, prepCanvas } from '../../../shared/hydro/pipe-flow';

/** SVG scene units (viewBox 0 0 600 600). */
const C = 300;          // centre
const RING = 228;       // ring-main radius
const NODE = 50;        // node radius
const DROP_R = 74;      // radius of the drop's round body
const RING_BORE = 6.5;  // ring-main bore radius (scene units)
const SPOKE_BORE = 4.6; // spoke bore radius
const SPOKE_V = 240;    // steady spoke velocity (px/s ≈ 1.4 m/s; the ring then runs at ≤ ¼ of it)

/**
 * EXPERTISE HUB — "one source, every trade".
 *
 * A ring main (glass pipe, drawn by the shared PipeRun engine) links every trade; spokes feed it from the
 * glass drop at the centre. Selecting a trade opens that spoke's valve: the water column accelerates as a
 * rigid column (V = Vs·tanh(t/τ)), the previous spoke throttles shut. At the node the flow splits both ways
 * round the ring (Q/2 each) and, with the trades drawing water off all along it, slows linearly to a
 * stagnation point opposite the feed (continuity). The drop's free surface recoils and sloshes as a damped
 * oscillator (ω, ζ); the node ripples when the water that left the drop reaches it (∫V dt = spoke length).
 *
 * Nodes are real buttons (keyboard + screen readers); the selected trade's
 * content is shown in the side panel. Auto-cycles until the user interacts.
 */
@Component({
  selector: 'app-expertise-hub',
  standalone: true,
  imports: [RouterLink, TranslatePipe],
  template: `
    <div class="xh">
      <div #scene class="xh__scene" (pointerenter)="userActive = true">
        <canvas #pipes class="xh__pipes" aria-hidden="true"></canvas>
        <svg class="xh__svg" viewBox="0 0 600 600" aria-hidden="true">
          <defs>
            <clipPath id="xhDropClip"><path [attr.d]="dropPath" /></clipPath>
            <radialGradient id="xhDropGlass" cx="0.38" cy="0.55" r="0.7">
              <stop offset="0" stop-color="#ffffff" stop-opacity=".85" />
              <stop offset=".6" stop-color="#d6efff" stop-opacity=".55" />
              <stop offset="1" stop-color="#7cc4f4" stop-opacity=".7" />
            </radialGradient>
            <linearGradient id="xhWater" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stop-color="#5cc0ff" /><stop offset="1" stop-color="#0d5fb8" />
            </linearGradient>
          </defs>

          <!-- the source drop -->
          <path [attr.d]="dropPath" fill="url(#xhDropGlass)" />
          <g clip-path="url(#xhDropClip)">
            <path #waterPath fill="url(#xhWater)" opacity=".92" />
            <path #crestPath fill="none" stroke="#e8f7ff" stroke-width="2.5" />
            @for (b of bubbles; track $index) {
              <circle class="xh__bubble" [attr.r]="b.r" [attr.cx]="b.x" [attr.cy]="b.y" />
            }
          </g>
          <path [attr.d]="dropPath" fill="none" stroke="#1565c0" stroke-opacity=".55" stroke-width="2.5" />
          <path d="M268 262 C 258 290 252 318 258 342" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".75" />

        </svg>

        @for (n of nodes(); track n.slug; let i = $index) {
          <button type="button" class="xh__node" [class.is-on]="active() === i" [class.is-hit]="hit() === i"
                  [style.left.%]="n.x / 6" [style.top.%]="n.y / 6" (click)="select(i)"
                  [attr.aria-pressed]="active() === i" [attr.aria-label]="n.titleKey | translate">
            <span class="xh__node-ring" aria-hidden="true"></span>
            @if (n.image) { <span class="xh__node-img" aria-hidden="true" [style.background-image]="'url(' + n.image + '-768.webp)'"></span> }
            <i [class]="n.iconClass" aria-hidden="true"></i>
            <span class="xh__node-label">{{ ('exp_' + n.slug + '_short') | translate }}</span>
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
  @ViewChild('waterPath', { static: true }) waterPath!: ElementRef<SVGPathElement>;
  @ViewChild('crestPath', { static: true }) crestPath!: ElementRef<SVGPathElement>;
  @ViewChild('pipes', { static: true }) pipes!: ElementRef<HTMLCanvasElement>;

  readonly C = C;
  readonly RING = RING;
  readonly active = signal(0);
  readonly hit = signal(-1);
  readonly current = computed(() => this.items()[this.active()]);
  userActive = false;

  /** Teardrop: tip at the top, round body of radius DROP_R. */
  readonly dropPath =
    `M${C} ${C - 128} C ${C} ${C - 128} ${C - DROP_R} ${C - 40} ${C - DROP_R} ${C + 6} ` +
    `A ${DROP_R} ${DROP_R} 0 0 0 ${C + DROP_R} ${C + 6} C ${C + DROP_R} ${C - 40} ${C} ${C - 128} ${C} ${C - 128} Z`;

  /** Node geometry: evenly spaced on the ring, first one at the top-left. */
  readonly nodes = computed(() => {
    const n = this.items().length;
    return this.items().map((e, i) => {
      const a = -Math.PI / 2 - Math.PI / n + (i * 2 * Math.PI) / n;
      const ux = Math.cos(a), uy = Math.sin(a);
      return {
        ...e, a, ux, uy,
        x: C + ux * RING, y: C + uy * RING,
        sx: C + ux * (DROP_R + 6), sy: C + 6 + uy * (DROP_R + 6),
        ex: C + ux * (RING - NODE), ey: C + uy * (RING - NODE)
      };
    });
  });

  bubbles = Array.from({ length: 9 }, (_, i) => ({ x: C - 50 + (i * 97) % 100, y: C + 40 + (i * 37) % 40, r: 1.5 + (i % 3), v: 14 + (i % 4) * 6 }));

  private off?: () => void;
  private t = 0;
  private cycle = 0;
  // free-surface tilt (rad): damped oscillator θ'' = −ω²θ − 2ζωθ'
  private theta = 0;
  private omega = 0;
  private readonly W0 = 5.2;   // natural frequency (rad/s)
  private readonly ZETA = 0.09;
  // hydraulics: one valve column per spoke, the ring and spoke pipes (rebuilt on resize)
  private cols: ValveColumn[] = [];
  private travelled: number[] = [];
  private ring?: PipeRun;
  private spokes: PipeRun[] = [];
  private builtW = 0;

  ngAfterViewInit(): void {
    this.off = this.ticker.register(this.scene.nativeElement, dt => this.tick(dt));
    this.launch(0);
  }

  ngOnDestroy(): void {
    this.off?.();
  }

  select(i: number): void {
    this.userActive = true;
    if (i === this.active() && this.cols[i]?.open) return;
    this.active.set(i);
    this.launch(i);
  }

  /** Open spoke i's valve (the others close); the outflow kicks the drop's free surface (recoil). */
  private launch(i: number): void {
    const n = this.nodes()[i];
    if (!n) return;
    this.ensureCols();
    this.cols.forEach((c, k) => (c.open = k === i));
    this.travelled[i] = 0;
    this.omega += -n.ux * 1.6;
    this.hit.set(-1);
  }

  private ensureCols(): void {
    const n = this.items().length;
    while (this.cols.length < n) { this.cols.push(new ValveColumn(SPOKE_V, 0.55, 0.4)); this.travelled.push(0); }
  }

  /** Build the pipes in canvas px (scene width / 600 per unit). */
  private build(W: number): void {
    const k = W / 600, nodes = this.nodes();
    const pts = Array.from({ length: 180 }, (_, j) => {
      const a = -Math.PI / 2 + (j / 180) * Math.PI * 2;      // s grows clockwise from the top
      return { x: (C + Math.cos(a) * RING) * k, y: (C + Math.sin(a) * RING) * k };
    });
    const ring = new PipeRun(pts, { r: RING_BORE * k, wall: 4.5 * k, closed: true, density: 1.2 });
    const circ = ring.len, area = (SPOKE_BORE * SPOKE_BORE) / (RING_BORE * RING_BORE);
    const sNode = nodes.map(n => ((((n.a + Math.PI / 2) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) / (2 * Math.PI) * circ);
    // ring velocity: superpose every feed — Q/2 each way, decreasing linearly to 0 opposite the feed
    ring.u = s => {
      let u = 0;
      for (let i = 0; i < this.cols.length && i < sNode.length; i++) {
        const V = this.cols[i].V;
        if (V < 0.5) continue;
        let d = (s - sNode[i]) / circ;                      // fraction of the circumference, −½..½
        d -= Math.round(d);
        u += ((V * area) / 2) * (1 - Math.abs(d) * 2) * Math.sign(d || 1);
      }
      return u;
    };
    // water drawn off along the ring is replaced at the feeds
    ring.respawn = () => {
      const tot = this.cols.reduce((a, c) => a + c.V, 0);
      if (tot < 1) return Math.random() * circ;
      let r = Math.random() * tot, i = 0;
      while (i < this.cols.length - 1 && r > this.cols[i].V) { r -= this.cols[i].V; i++; }
      return sNode[i] + (Math.random() - 0.5) * 6;
    };
    this.ring = ring;
    this.spokes = nodes.map((n, i) => {
      const run = new PipeRun([{ x: n.sx * k, y: n.sy * k }, { x: n.ex * k, y: n.ey * k }], { r: SPOKE_BORE * k, wall: 3.4 * k, density: 1.6 });
      run.u = () => this.cols[i]?.V ?? 0;
      run.step(0, run.len);                                  // spokes are always primed (pressurised)
      return run;
    });
    this.builtW = W;
  }

  private tick(dt: number): void {
    this.t += dt;

    // Auto-cycle through trades until the visitor takes over.
    if (!this.userActive && dt > 0) {
      this.cycle += dt;
      if (this.cycle > 4.2) {
        this.cycle = 0;
        const next = (this.active() + 1) % this.items().length;
        this.active.set(next);
        this.launch(next);
      }
    }

    // Sloshing (semi-implicit Euler).
    if (dt > 0) {
      this.omega += (-this.W0 * this.W0 * this.theta - 2 * this.ZETA * this.W0 * this.omega) * dt;
      this.theta += this.omega * dt;
    }
    this.drawWater(dt);

    this.drawPipes(dt);
  }

  private drawPipes(dt: number): void {
    const W = this.scene.nativeElement.clientWidth;
    if (!W) return;
    this.ensureCols();
    if (Math.abs(W - this.builtW) > 0.5 || this.spokes.length !== this.nodes().length) this.build(W);
    this.cols.forEach((c, i) => {
      c.step(dt);
      // the water that left the drop when the valve opened reaches the node: ∫V dt = spoke length
      if (c.open && this.travelled[i] >= 0) {
        this.travelled[i] += c.V * (dt > 0 ? dt : 1e3);
        if (this.travelled[i] >= (this.spokes[i]?.len ?? 0)) { this.travelled[i] = -1; this.hit.set(i); }
      }
    });
    const ctx = prepCanvas(this.pipes.nativeElement, W, W);
    if (!ctx || !this.ring) return;
    this.ring.step(dt);
    for (const sp of this.spokes) sp.step(dt);
    for (const sp of this.spokes) sp.drawGlassTube(ctx);
    this.ring.draw(ctx);
    for (const sp of this.spokes) sp.drawWater(ctx);
  }

  private drawWater(dt: number): void {
    const level = C - 8;                       // rest level inside the drop
    const x0 = C - DROP_R - 4, x1 = C + DROP_R + 4;
    const slope = Math.tan(Math.max(-0.35, Math.min(0.35, this.theta)));
    let d = '';
    let crest = '';
    for (let x = x0; x <= x1; x += 6) {
      const y = level + (x - C) * slope + Math.sin(x * 0.09 - this.t * 3.1) * 1.6 + Math.sin(x * 0.045 + this.t * 1.7) * 1.2;
      d += (x === x0 ? 'M' : 'L') + x.toFixed(1) + ' ' + y.toFixed(1) + ' ';
      crest += (x === x0 ? 'M' : 'L') + x.toFixed(1) + ' ' + y.toFixed(1) + ' ';
    }
    d += `L${x1} ${C + DROP_R + 20} L${x0} ${C + DROP_R + 20} Z`;
    this.waterPath.nativeElement.setAttribute('d', d);
    this.crestPath.nativeElement.setAttribute('d', crest);

    // Bubbles: rise at terminal velocity, wobble, recycle at the surface.
    const els = this.scene.nativeElement.querySelectorAll<SVGCircleElement>('.xh__bubble');
    this.bubbles.forEach((b, i) => {
      b.y -= b.v * dt;
      if (b.y < level + 6) { b.y = C + DROP_R - 6; b.x = C - 48 + Math.random() * 96; }
      const el = els[i];
      if (el) {
        el.setAttribute('cx', (b.x + Math.sin(this.t * 3 + i) * 1.5).toFixed(1));
        el.setAttribute('cy', b.y.toFixed(1));
      }
    });
  }
}
