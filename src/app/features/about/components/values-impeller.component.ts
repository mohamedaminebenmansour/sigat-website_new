import {
  AfterViewInit, Component, ElementRef, OnDestroy, QueryList, ViewChild, ViewChildren, inject, input, signal
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { HydroTicker } from '../../../shared/hydro/hydro-ticker.service';
import { HxRevealDirective } from '../../../shared/hydro/hx-reveal.directive';
import { COMPANY_VALUES, CompanyValue } from './values.data';
import { IMPELLER_IMG_SCALE, IMPELLER_SRC, VORTEX_IMG_SCALE, VORTEX_SRC } from './impeller-art';
import { Path, Seg, buildPath, drawGlassPipe } from '../../../shared/hydraulics/hydraulics-core';

/* ======================================================================= TUNING
 * Speeds are in SECONDS PER REVOLUTION (bigger = slower). They follow a free
 * vortex: the further from the rotor, the slower the water turns (ω ∝ 1/r²).   */
/** impeller: one turn every N s */
export const IMPELLER_SPEED = 9;
/** outer water vortex (image + drawn current): one turn every N s, same direction */
export const VORTEX_SPEED = 15;
/** value droplets: one orbit every N s */
export const DROPLET_ORBIT_SPEED = 28;
/** droplet orbit radius, as a fraction of the stage's half-size */
export const ORBIT_RADIUS_PERCENT = 0.8;
/** impeller blade-tip radius, as a fraction of the stage's half-size */
export const IMPELLER_RADIUS_PERCENT = 0.56;
/** droplet radius, as a fraction of the stage's half-size */
export const DROPLET_SIZE_PERCENT = 0.17;
/** droplet drift speed while hovered (fraction of normal) */
export const HOVER_DRIFT = 0.12;
/* image layers + their measured scales: see impeller-art.ts (shared with the Home pump).
   For white-background PNGs set [blendWhite]="true". */

/** motor inertia (s): spin-up / coast-down when the Home float switch starts / stops the pump */
export const SPIN_UP = 0.7;
export const COAST_DOWN = 2.4;

/** +1 = CLOCKWISE. The artwork's blade tips hook clockwise, so it is drawn MIRRORED:
 *  its tips then trail the rotation — backward-curved blades, as on a real pump. */
const DIR = 1;
const MIRROR = ' scaleX(-1)';

/** the five values, in orbit order (clockwise from the top) */
const VALUE_IDS = ['environment', 'responsibility', 'sustainability', 'quality', 'safety'] as const;

/** static head / shut-off head: the pump only delivers once its head (∝ n²) beats it */
const H0 = 0.42;

const DEEP = '30,120,215';
const LIGHT = '225,246,255';
const TAU = Math.PI * 2;

/* ------------------------------------------------------------------ SVG fallback rotor (if the image fails) */
const R1 = 17, R2 = 60, K = 0.85;
function bladePath(): { d: string; edge: string } {
  const n = 22, left: string[] = [], right: string[] = [], edge: string[] = [];
  for (let j = 0; j <= n; j++) {
    const r = R1 + ((R2 - R1) * j) / n, th = -K * Math.log(r / R1), dth = -K / r;
    const tx = Math.cos(th) - r * dth * Math.sin(th), ty = Math.sin(th) + r * dth * Math.cos(th);
    const l = Math.hypot(tx, ty), nx = -ty / l, ny = tx / l, t = (8.5 - 3.3 * (j / n)) / 2;
    const cx = r * Math.cos(th), cy = r * Math.sin(th);
    left.push(`${(cx + nx * t).toFixed(2)} ${(cy + ny * t).toFixed(2)}`);
    right.push(`${(cx - nx * t).toFixed(2)} ${(cy - ny * t).toFixed(2)}`);
    edge.push(`${(cx + nx * t * 0.55).toFixed(2)} ${(cy + ny * t * 0.55).toFixed(2)}`);
  }
  const tr = ((8.5 - 3.3) / 2).toFixed(2);
  return { d: `M ${left.join(' L ')} A ${tr} ${tr} 0 0 1 ${right[right.length - 1]} L ${right.reverse().join(' L ')} Z`, edge: `M ${edge.join(' L ')}` };
}

interface Drop { x: number; y: number; vx: number; vy: number; age: number; life: number; r: number; }

/**
 * NOS VALEURS — a 5-blade impeller whipping the water into a tourbillon, with the five
 * values floating free in the outer current.
 *
 * Layers (back → front):
 *  1. back canvas — the pool and a drawn current (spiral streams, glints) turning with the vortex;
 *  2. vortex image — turns with the vortex (VORTEX_SPEED);
 *  3. fixed shadow, impeller image (IMPELLER_SPEED; SVG fallback), fixed glare;
 *  4. front canvas — spray thrown off the water ring;
 *  5. the droplets — real buttons, positioned (never rotated), so text and icons stay upright.
 * Every layer turns by a transform on one element (GPU-composited), driven by HydroTicker
 * (one shared requestAnimationFrame, paused off-screen, frozen for reduced motion).
 *
 * Droplets: each drifts along the orbit at its own pace with radial bobbing, a small vertical
 * bob and a scale pulse. Hover eases THAT droplet to HOVER_DRIFT; the ones behind queue up
 * rather than overlap (minimum angular gap), and a soft spring re-spaces them afterwards.
 * The radius is clamped so a droplet never reaches the blade tips, at any screen size.
 */
@Component({
  selector: 'app-values-impeller',
  standalone: true,
  imports: [TranslatePipe, HxRevealDirective],
  templateUrl: './values-impeller.component.html',
  styleUrl: './values-impeller.component.scss'
})
export class ValuesImpellerComponent implements AfterViewInit, OnDestroy {
  private readonly ticker = inject(HydroTicker);
  @ViewChild('sec', { static: true }) sec!: ElementRef<HTMLElement>;
  @ViewChild('stage', { static: true }) stage!: ElementRef<HTMLElement>;
  @ViewChild('back', { static: true }) back!: ElementRef<HTMLCanvasElement>;
  @ViewChild('front', { static: true }) front!: ElementRef<HTMLCanvasElement>;
  @ViewChild('rotor', { static: true }) rotor!: ElementRef<HTMLElement>;
  @ViewChild('vortex', { static: true }) vortex!: ElementRef<HTMLElement>;
  @ViewChildren('drop') dropEls!: QueryList<ElementRef<HTMLElement>>;
  @ViewChild('pipe', { static: true }) pipeCv!: ElementRef<HTMLCanvasElement>;

  readonly sectionId = input('values');
  /** Home: x of the logo's J as a fraction of the section width. The discharge leaves the
   *  water ring tangentially (left side: clockwise flow goes UP there) and rises in a glass
   *  pipe to the reservoir above. null = no pipe (About). */
  readonly riserX = input<number | null>(null);
  /** Home: motor contactor, driven by the reservoir's float switches. */
  readonly running = input(true);
  /** the images have white backgrounds (not transparent): blend them with multiply */
  readonly blendWhite = input(false);

  readonly impellerSrc = IMPELLER_SRC;
  readonly vortexSrc = VORTEX_SRC;
  readonly impellerFailed = signal(false);
  readonly vortexFailed = signal(false);

  readonly values: CompanyValue[] = VALUE_IDS.map(id => COMPANY_VALUES.find(v => v.id === id)!);
  readonly hover = signal(-1);
  readonly focus = signal(0);

  /* fallback rotor geometry */
  readonly blade = bladePath();
  readonly bladeAngles = [0, 72, 144, 216, 288];
  readonly brushed = Array.from({ length: 14 }, (_, i) => ({ r: 3.5 + i * 1.15, o: i % 2 ? 0.1 : 0.05, c: i % 2 ? '#fff' : '#33475c' }));

  private off?: () => void;
  private t = 0;
  private rot = 0;               // impeller angle (rad, screen; DIR sets the sense)
  private vrot = 0;              // vortex angle
  /** droplet state: travel angle φ (increases along the drift), drag, bob phases */
  private drops = VALUE_IDS.map((_, i) => ({
    phi: (i * TAU) / VALUE_IDS.length, drag: 1, f1: 0.5 + Math.random() * 0.35, f2: 0.8 + Math.random() * 0.5,
    p1: Math.random() * TAU, p2: Math.random() * TAU
  }));
  private spray: Drop[] = [];
  private sprayAcc = 0;
  private bands = Array.from({ length: 8 }, () => Math.random() * TAU);
  private size = { w: 0, h: 0 };
  /** machine: n = rotor speed / rated (inertia), q = delivered flow / rated, flowPh = ∫q dt */
  private n = 1;
  private q = 1;
  private flowPh = 0;
  private pipe?: Path;
  private pipeKey = '';

  ngAfterViewInit(): void {
    this.off = this.ticker.register(this.sec.nativeElement, dt => this.tick(dt));
  }

  ngOnDestroy(): void {
    this.off?.();
  }

  private fit(c: HTMLCanvasElement, w: number, h: number): CanvasRenderingContext2D {
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    }
    const ctx = c.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return ctx;
  }

  private tick(dt: number): void {
    const el = this.stage.nativeElement;
    const rect = el.getBoundingClientRect();
    const w = Math.max(1, rect.width), h = Math.max(1, rect.height);
    const B = (Math.min(w, h) / 2) * 0.96;                         // stage half-size used by every percentage
    const Rt = B * IMPELLER_RADIUS_PERCENT;
    const rd = B * DROPLET_SIZE_PERCENT, bob = B * 0.025;
    // never touch the blades: inner edge of a hovered (1.08×) droplet stays outside the tips
    const Ro = Math.max(B * ORBIT_RADIUS_PERCENT, Rt * 1.04 + rd * 1.08 + bob);
    if (w !== this.size.w || h !== this.size.h) {
      this.size = { w, h };
      el.style.setProperty('--imp', (2 * Rt * IMPELLER_IMG_SCALE).toFixed(1) + 'px');
      el.style.setProperty('--vtx', (2 * Rt * VORTEX_IMG_SCALE).toFixed(1) + 'px');
      el.style.setProperty('--rt', Rt.toFixed(1) + 'px');
      el.style.setProperty('--drop', (2 * rd).toFixed(1) + 'px');
    }

    this.t += dt;
    // motor: first-order spin-up / coast-down; affinity laws H ∝ n², delivery once H > H0
    const on = this.running() || this.ticker.reducedMotion;
    this.n = clamp(this.n + (on ? (1 - this.n) / SPIN_UP : -this.n / COAST_DOWN) * dt, 0, 1);
    const qT = Math.sqrt(Math.max(0, (this.n * this.n - H0) / (1 - H0)));
    this.q += (qT - this.q) * Math.min(1, dt * 5);
    this.flowPh += dt * this.q;
    // the water lags the rotor and keeps a slow swirl when it stops (the values stay legible)
    this.rot += (DIR * TAU * dt * this.n) / IMPELLER_SPEED;
    this.vrot += (DIR * TAU * dt * (0.2 + 0.8 * this.n)) / VORTEX_SPEED;
    this.rotor.nativeElement.style.transform = `rotate(${this.rot.toFixed(4)}rad)${MIRROR}`;
    this.vortex.nativeElement.style.transform = `rotate(${this.vrot.toFixed(4)}rad)${MIRROR}`;
    this.drawRiser(rect, Rt);

    const cx = w / 2, cy = h / 2;
    const back = this.fit(this.back.nativeElement, w, h);
    const front = this.fit(this.front.nativeElement, w, h);
    this.drawPool(back, cx, cy, Rt, B * 1.05, dt);
    this.drawCurrent(back, cx, cy, Rt, B * 1.05);
    this.drawSpray(front, cx, cy, Rt, B, dt);
    this.stepDrops(dt, cx, cy, Ro, rd, bob);
  }

  /* ================================================================ droplets */
  private stepDrops(dt: number, cx: number, cy: number, Ro: number, rd: number, bob: number): void {
    const N = this.drops.length, hov = this.hover(), spacing = TAU / N;
    const base = (TAU / DROPLET_ORBIT_SPEED) * (0.35 + 0.65 * this.n);
    const minGap = 2 * Math.asin(Math.min(1, (rd * 1.12) / Ro));     // chord ≥ 2.24 rd: never overlapping
    const gapAhead = (i: number) => ((((this.drops[(i + 1) % N].phi - this.drops[i].phi) % TAU) + TAU) % TAU);
    // speeds: own drag, plus a gentle spring that re-spaces the droplets after a hover
    const v = this.drops.map((d, i) => {
      d.drag += ((hov === i ? HOVER_DRIFT : 1) - d.drag) * Math.min(1, dt * 3);
      const spread = (gapAhead(i) - gapAhead((i + N - 1) % N)) / spacing;
      return base * d.drag * (1 + (hov === i ? 0 : 0.35 * clamp(spread, -1, 1)));
    });
    this.drops.forEach((d, i) => (d.phi += v[i] * dt));
    // queueing: a droplet cannot run into the one ahead of it
    for (let pass = 0; pass < N; pass++) {
      for (let i = 0; i < N; i++) {
        const g = gapAhead(i);
        if (g < minGap) this.drops[i].phi -= minGap - g;
      }
    }
    let best = 0, bestY = -Infinity;
    this.dropEls.forEach((ref, i) => {
      const d = this.drops[i];
      const a = DIR * d.phi - Math.PI / 2;                            // droplet 0 starts at the top
      const r = Ro + bob * Math.sin(this.t * d.f1 + d.p1);            // radial bobbing in the eddies
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r + bob * 0.5 * Math.sin(this.t * d.f2 + d.p2);
      if (y > bestY) { bestY = y; best = i; }
      const s = (hov === i ? 1.08 : 1) * (1 + 0.015 * Math.sin(this.t * d.f2 * 1.3 + d.p1));
      ref.nativeElement.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${s.toFixed(3)})`;
    });
    // readout: the hovered value, else the droplet passing lowest (next to the card)
    const f = hov >= 0 ? hov : best;
    if (f !== this.focus()) this.focus.set(f);
  }

  /* ================================================================ Home: discharge to the logo */
  /**
   * The glass rising main (Home only). It leaves the water ring tangentially on the LEFT —
   * where the clockwise flow is heading straight up — rises, takes a long-radius elbow,
   * runs under the heading and turns up into the logo's J in the section above.
   * Phones: a short riser that stops under the full-width heading.
   */
  private drawRiser(stage: DOMRect, Rt: number): void {
    const cv = this.pipeCv.nativeElement, feed = this.riserX();
    const sr = this.sec.nativeElement.getBoundingClientRect();
    if (feed === null) { if (cv.width) { cv.width = 0; cv.height = 0; } return; }
    const sw = sr.width, sh = sr.height, ox = stage.left - sr.left, oy = stage.top - sr.top;
    const pr = clamp(Rt * 0.075, 6, 12);
    const key = `${sw}x${sh}x${ox}x${oy}x${Rt}x${feed}`;
    if (key !== this.pipeKey) {
      this.pipeKey = key;
      const nx = ox + stage.width / 2 - Rt * 1.06;               // tangent point on the water ring
      const ny = oy + stage.height / 2;
      if (sw < 768) {
        this.pipe = buildPath(nx, ny, [['L', nx, oy + 6] as Seg]);
      } else {
        const rx = feed * sw, yRun = oy + 26, B = 36, d = rx < nx ? -1 : 1;
        this.pipe = Math.abs(rx - nx) < 2 * B
          ? buildPath(nx, ny, [['L', nx, -40] as Seg])
          : buildPath(nx, ny, [
              ['L', nx, yRun + B] as Seg, ['Q', nx, yRun, nx + d * B, yRun] as Seg,
              ['L', rx - d * B, yRun] as Seg, ['Q', rx, yRun, rx, yRun - B] as Seg,
              ['L', rx, -40] as Seg
            ]);
      }
    }
    const dpr = Math.min(1.25, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(sw * dpr) || cv.height !== Math.round(sh * dpr)) { cv.width = Math.round(sw * dpr); cv.height = Math.round(sh * dpr); }
    const ctx = cv.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, sw, sh);
    if (!this.pipe) return;
    drawGlassPipe(ctx, this.pipe, { r: pr, flow: 95, t: this.flowPh, rings: [60, 220, this.pipe.length - 44] });
    // glass bellmouth intake facing DOWN into the current: on the left of a clockwise
    // vortex the water is rising, so the mouth catches it head-on (smooth entry, low loss)
    const x0 = this.pipe.x[0], y0 = this.pipe.y[0], L = pr * 1.8, F = pr * 1.9;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x0 - pr, y0);
    ctx.quadraticCurveTo(x0 - pr, y0 + L * 0.7, x0 - F, y0 + L);
    ctx.lineTo(x0 + F, y0 + L);
    ctx.quadraticCurveTo(x0 + pr, y0 + L * 0.7, x0 + pr, y0);
    ctx.closePath();
    ctx.fillStyle = 'rgba(20,130,230,0.5)'; ctx.fill();
    ctx.strokeStyle = 'rgba(25,100,200,0.85)'; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x0, y0 + L, F, pr * 0.45, 0, 0, TAU);
    ctx.fillStyle = 'rgba(70,185,255,0.55)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.restore();
  }

  /* ================================================================ water (canvas) */
  /** Pool under the vortex + broad bands turning as a free vortex (ω ∝ 1/r², slower outward). */
  private drawPool(ctx: CanvasRenderingContext2D, cx: number, cy: number, Rt: number, rMax: number, dt: number): void {
    const g = ctx.createRadialGradient(cx, cy, Rt * 0.6, cx, cy, rMax);
    g.addColorStop(0, `rgba(${DEEP},0.26)`); g.addColorStop(0.45, `rgba(${DEEP},0.12)`); g.addColorStop(1, `rgba(${DEEP},0)`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, cx * 2, cy * 2);
    ctx.save();
    ctx.lineCap = 'round';
    const w0 = TAU / VORTEX_SPEED, r0 = Rt * 1.15;
    this.bands.forEach((a0, k) => {
      const r = r0 + ((rMax - r0) * (k + 0.5)) / this.bands.length;
      const a = (this.bands[k] = a0 + DIR * dt * w0 * (r0 / r) * (r0 / r));
      ctx.lineWidth = r * 0.05; ctx.strokeStyle = `rgba(${LIGHT},0.08)`;
      ctx.beginPath(); ctx.arc(cx, cy, r, a, a + 1.3); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, r, a + Math.PI, a + Math.PI + 0.9); ctx.stroke();
    });
    ctx.restore();
  }

  /**
   * The drawn current beyond the water image: seven spiral streams turning with the vortex.
   * Water thrown outward trails behind the rotation, so each stream sweeps back (against DIR)
   * as r grows; glints run outward along them. Batched by segment index (~40 strokes).
   */
  private drawCurrent(ctx: CanvasRenderingContext2D, cx: number, cy: number, Rt: number, rMax: number): void {
    const ARMS = 7, N = 22, r2 = Rt * 0.98;
    const lines: { x: number; y: number }[][] = [];
    for (let b = 0; b < ARMS; b++) {
      for (const [off, sw] of [[0, 1.5], [0.12, 1.75]] as const) {
        const a0 = this.vrot + (b * TAU) / ARMS + off, line: { x: number; y: number }[] = [];
        for (let j = 0; j <= N; j++) {
          const r = r2 + ((rMax - r2) * j) / N;
          const a = a0 - DIR * sw * (r * r - r2 * r2) / (rMax * rMax - r2 * r2);
          line.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
        }
        lines.push(line);
      }
    }
    ctx.save();
    ctx.lineCap = 'round';
    const u = Rt / 60;
    for (const pass of [0, 1]) {
      for (let j = 0; j < N; j++) {
        const s = j / N, path = new Path2D();
        for (const l of lines) { path.moveTo(l[j].x, l[j].y); path.lineTo(l[j + 1].x, l[j + 1].y); }
        const a = Math.sin(Math.PI * Math.min(1, s * 1.6 + 0.08)) * (1 - s);   // fades in past the image ring, out at the edge
        if (pass === 0) { ctx.lineWidth = u * (4 + 8 * s); ctx.strokeStyle = `rgba(${DEEP},${(0.24 * a).toFixed(3)})`; }
        else { ctx.lineWidth = u * (1.1 + 2 * s); ctx.strokeStyle = `rgba(${LIGHT},${(0.5 * a).toFixed(3)})`; }
        ctx.stroke(path);
      }
    }
    const glints = new Path2D();
    lines.forEach((l, k) => {
      for (let m = 0; m < 2; m++) {
        const s = ((this.t / VORTEX_SPEED) * 3 + m / 2 + k * 0.137) % 1;
        const p = l[Math.min(N, Math.round(s * N))], gr = u * (0.8 + 1.5 * s);
        glints.moveTo(p.x + gr, p.y); glints.arc(p.x, p.y, gr, 0, TAU);
      }
    });
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fill(glints);
    ctx.restore();
  }

  /** Spray: droplets leave the water ring with its speed (tangential) plus an outward kick,
   *  then fly straight with air drag (v ∝ e^(−t/0.9 s)), shrinking as they evaporate from view. */
  private drawSpray(ctx: CanvasRenderingContext2D, cx: number, cy: number, Rt: number, B: number, dt: number): void {
    const r0 = Rt * 1.08, vt = (TAU / VORTEX_SPEED) * r0;
    this.sprayAcc += dt * 18 * this.n;
    while (this.sprayAcc >= 1 && this.spray.length < 70) {
      this.sprayAcc -= 1;
      const a = Math.random() * TAU, kt = vt * (0.9 + Math.random() * 0.6), kr = B * (0.12 + Math.random() * 0.18);
      this.spray.push({
        x: cx + Math.cos(a) * r0, y: cy + Math.sin(a) * r0,
        vx: Math.cos(a) * kr - DIR * Math.sin(a) * kt, vy: Math.sin(a) * kr + DIR * Math.cos(a) * kt,
        age: 0, life: 1.3 + Math.random() * 1.2, r: (Rt / 60) * (0.7 + Math.random() * 1.5)
      });
    }
    if (this.sprayAcc > 1) this.sprayAcc = 1;
    const drag = Math.exp(-dt / 0.9), body = new Path2D(), shine = new Path2D();
    this.spray = this.spray.filter(d => {
      d.age += dt; d.vx *= drag; d.vy *= drag; d.x += d.vx * dt; d.y += d.vy * dt;
      if (d.age > d.life) return false;
      const r = d.r * (0.5 + 0.5 * (1 - d.age / d.life));
      body.moveTo(d.x + r, d.y); body.arc(d.x, d.y, r, 0, TAU);
      shine.moveTo(d.x - r * 0.3 + r * 0.35, d.y - r * 0.35); shine.arc(d.x - r * 0.3, d.y - r * 0.35, r * 0.35, 0, TAU);
      return true;
    });
    ctx.fillStyle = `rgba(${DEEP},0.42)`; ctx.fill(body);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 0.8; ctx.stroke(body);
    ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fill(shine);
  }
}

function clamp(v: number, a: number, b: number): number { return v < a ? a : v > b ? b : v; }
