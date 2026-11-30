/**
 * PIPE FLOW — water in a glass pipe, drawn on a 2D canvas with real pipe hydraulics.
 *
 * One `PipeRun` = one pipe (open or closed ring) given by its centreline in CSS px.
 *
 * Optics
 *  - Beer–Lambert: the light crosses a chord 2R·√(1−η²) of water, so the bore is darkest on the axis and
 *    pale at the walls (nested bands, transmittance e^(−α·chord)).
 *  - A water-filled glass cylinder is a lens: a specular streak on the side facing the light, a caustic
 *    (focused light) on the far side. Weak glass reflections on the outer wall.
 *
 * Flow
 *  - Fully developed turbulent profile (Re ~ 10⁵): u(r) = Umax·(1 − r/R)^(1/7), Umax = U·(n+1)(2n+1)/(2n²).
 *    Tracers are spread uniformly over the disc (y across the screen, z towards the viewer), move at the
 *    speed of THEIR radius and are drawn as motion-blurred streaks (length = u × shutter).
 *  - Turbulent radial mixing as a random walk with Elder's eddy diffusivity D = 0.067·u*·R, u* = U·√(f/8);
 *    the turbulence decays (τ ≈ 1.8 s) after the flow stops, then the water is still.
 *  - Continuity: the caller gives the mean velocity U(s) along the run (it steps down at every draw-off);
 *    a tracer is taken out with probability 1 − U(s₁)/U(s₀) where the flow slows and re-enters at the source.
 *  - Bubbles: buoyancy slip ≈ 0.2 m/s; the component across the pipe drives them to the crown, the component
 *    along it adds to (or fights) the flow.
 *  - Filling front: a material surface moving at the front speed V_f. Faster core fluid reaches it and is
 *    spread to the wall ("fountain flow"), where it lags behind. Air is entrained only when the front moves
 *    faster than ≈ 0.55·√(gD) (the air-clearing velocity of a pipe).
 *  - A stopping front rings: the meniscus is a damped oscillator kicked by the front's deceleration.
 *
 * Scale: g = 1650 px/s², i.e. 1 m ≈ 168 px (the site's gravity scale). Typical mains run at ~1 m/s ≈ 170 px/s.
 */

export interface Pt { x: number; y: number; }
export type PipeTheme = 'light' | 'dark';

export const G = 1650;                 // px/s²
const N_PROF = 7;                      // power-law exponent (Re ~ 1e5)
const UMAX = ((N_PROF + 1) * (2 * N_PROF + 1)) / (2 * N_PROF * N_PROF); // ≈ 1.224
const F_DARCY = 0.02;                  // smooth pipe, Re ~ 1e5
const U_STAR = Math.sqrt(F_DARCY / 8); // u*/U ≈ 0.05
const ELDER = 0.067;
const SHUTTER = 0.055;                 // s: streak length = u · shutter (motion blur)
const BUBBLE_SLIP = 34;                // px/s ≈ 0.2 m/s terminal rise of a ~2 mm bubble
const LIGHT = { x: -0.6, y: -0.8 };    // light from the upper left
const STEP = 3;                        // centreline resampling (px)

interface Tracer { s: number; y: number; z: number; bubble: boolean; size: number; life: number; }

interface Palette {
  glass: string; bore: string; rimOut: string; rimIn: string; glint: string;
  bands: string[]; spec: string; caustic: string; streakBack: string; streakFront: string; bubble: string; menisc: string;
}

const BANDS = 5;
function bandColours(shallow: [number, number, number], deep: [number, number, number], alpha: number): string[] {
  const out: string[] = [];
  const norm = 1 - Math.exp(-2.4);
  for (let k = 0; k < BANDS; k++) {
    const eta = 1 - (k + 0.5) / BANDS;                 // radial position of this band
    const chord = Math.sqrt(Math.max(0, 1 - eta * eta)); // relative path length through the water
    const a = (1 - Math.exp(-2.4 * chord)) / norm;      // Beer–Lambert absorption, 0..1
    const c = shallow.map((v, i) => Math.round(v + (deep[i] - v) * a));
    out.push(`rgba(${c[0]},${c[1]},${c[2]},${alpha})`);
  }
  return out;
}

const PALETTES: Record<PipeTheme, Palette> = {
  light: {
    glass: 'rgba(160,192,222,.55)', bore: 'rgba(246,251,255,.95)', rimOut: 'rgba(64,112,160,.5)', rimIn: 'rgba(130,172,210,.55)',
    glint: 'rgba(255,255,255,.95)', bands: bandColours([164, 225, 254], [20, 112, 212], 1),
    spec: 'rgba(255,255,255,.7)', caustic: 'rgba(205,242,255,.75)',
    streakBack: 'rgba(225,244,255,.32)', streakFront: 'rgba(255,255,255,.78)', bubble: 'rgba(255,255,255,.9)', menisc: 'rgba(235,249,255,.95)'
  },
  dark: {
    glass: 'rgba(170,210,250,.2)', bore: 'rgba(5,28,58,.6)', rimOut: 'rgba(170,215,255,.45)', rimIn: 'rgba(170,215,255,.22)',
    glint: 'rgba(255,255,255,.5)', bands: bandColours([150, 222, 255], [38, 138, 236], 1),
    spec: 'rgba(255,255,255,.55)', caustic: 'rgba(190,236,255,.6)',
    streakBack: 'rgba(210,238,255,.25)', streakFront: 'rgba(255,255,255,.7)', bubble: 'rgba(255,255,255,.85)', menisc: 'rgba(220,244,255,.9)'
  }
};

export interface PipeOpts {
  r: number;               // bore radius (px)
  wall?: number;           // glass wall (px)
  closed?: boolean;        // ring main
  theme?: PipeTheme;
  density?: number;        // tracer density multiplier
  glass?: boolean;         // draw the empty glass (default true)
}

export class PipeRun {
  readonly R: number;
  readonly wall: number;
  readonly closed: boolean;
  readonly len: number;
  private readonly ds: number;
  private readonly n: number;
  private readonly xs: Float32Array;
  private readonly ys: Float32Array;
  private readonly nx: Float32Array;   // normal (−t_y, t_x)
  private readonly ny: Float32Array;
  private readonly lk: Float32Array;   // n·L (which side faces the light), clamped −1..1
  private readonly pal: Palette;
  private readonly drawGlass: boolean;
  private readonly tracers: Tracer[] = [];
  private readonly foam: Tracer[] = [];
  private glassPath?: Path2D;
  private rimPaths: Path2D[] = [];

  /** wetted length from the entry (px). Closed runs are always full. */
  fill: number;
  /** front speed (px/s), smoothed */
  frontV = 0;
  /** mean velocity U(s) (px/s) — continuity is the caller's: step it down at every draw-off */
  u: (s: number) => number = () => 0;
  /** where a tracer re-enters (default: at the entry, spread over one step of flow) */
  respawn?: () => number;

  private turb = 0;              // decaying turbulence velocity scale (px/s)
  private wob = 0; private wobV = 0;
  private lastV = 0;

  constructor(pts: Pt[], o: PipeOpts) {
    this.R = o.r;
    this.wall = o.wall ?? Math.max(2, o.r * 0.38);
    this.closed = !!o.closed;
    this.pal = PALETTES[o.theme ?? 'light'];
    this.drawGlass = o.glass !== false;

    // resample the centreline at a uniform step (O(1) lookups by arclength)
    const P = this.closed ? [...pts, pts[0]] : pts;
    const cum = [0];
    for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y));
    const L = Math.max(1, cum[cum.length - 1]);
    const n = Math.max(2, Math.ceil(L / STEP) + 1);
    this.len = L; this.n = n; this.ds = L / (n - 1);
    this.xs = new Float32Array(n); this.ys = new Float32Array(n);
    let j = 0;
    for (let i = 0; i < n; i++) {
      const s = i * this.ds;
      while (j < P.length - 2 && cum[j + 1] < s) j++;
      const seg = Math.max(1e-6, cum[j + 1] - cum[j]);
      const f = Math.min(1, Math.max(0, (s - cum[j]) / seg));
      this.xs[i] = P[j].x + (P[j + 1].x - P[j].x) * f;
      this.ys[i] = P[j].y + (P[j + 1].y - P[j].y) * f;
    }
    this.nx = new Float32Array(n); this.ny = new Float32Array(n); this.lk = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = this.closed && i === 0 ? n - 2 : Math.max(0, i - 1);
      const b = this.closed && i === n - 1 ? 1 : Math.min(n - 1, i + 1);
      let tx = this.xs[b] - this.xs[a], ty = this.ys[b] - this.ys[a];
      const m = Math.hypot(tx, ty) || 1; tx /= m; ty /= m;
      this.nx[i] = -ty; this.ny[i] = tx;
      this.lk[i] = Math.max(-1, Math.min(1, (-ty * LIGHT.x + tx * LIGHT.y) * 1.5));
    }
    this.fill = this.closed ? L : 0;

    const count = Math.round(Math.min(280, Math.max(8, L * (this.R / 8) * 0.22 * (o.density ?? 1))));
    for (let i = 0; i < count; i++) this.tracers.push(this.newTracer(Math.random() * L, Math.random() < 0.045));
  }

  // ---------------------------------------------------------------- physics
  private newTracer(s: number, bubble: boolean): Tracer {
    let y = 0, z = 0;
    do { y = Math.random() * 2 - 1; z = Math.random() * 2 - 1; } while (y * y + z * z > 0.9);
    return { s, y, z, bubble, size: bubble ? 0.8 + Math.random() * 1.1 : 0, life: 1 };
  }

  private idx(s: number): number {
    const i = Math.round(s / this.ds);
    return i < 0 ? 0 : i >= this.n ? this.n - 1 : i;
  }

  private meanU(s: number): number {
    const U = this.u(s);
    if (this.closed || this.fill >= this.len - 0.5) return U;
    // the front is a material surface: the mean velocity there is the front speed
    const a = this.fill - 3 * this.R;
    if (s <= a) return U;
    const k = Math.min(1, (s - a) / (3 * this.R));
    return U + (this.frontV - U) * k * k * (3 - 2 * k);
  }

  /** Advance one frame. `fill` = new wetted length (open runs). */
  step(dt: number, fill?: number): void {
    if (fill !== undefined && !this.closed) {
      const f = Math.max(0, Math.min(this.len, fill));
      if (dt > 0) {
        const v = (f - this.fill) / dt;
        this.frontV += (v - this.frontV) * Math.min(1, dt * 12);
      } else this.frontV = 0;
      this.fill = f;
    }
    if (dt <= 0) return;

    // meniscus: damped oscillator (ω 16 rad/s, ζ 0.22) kicked by the front's deceleration
    const acc = (this.frontV - this.lastV) / dt;
    this.lastV = this.frontV;
    this.wobV += (-256 * this.wob - 2 * 0.22 * 16 * this.wobV - acc * 0.0009) * dt;
    this.wob = Math.max(-0.45, Math.min(0.45, this.wob + this.wobV * dt));

    // turbulence follows the flow up quickly and decays slowly once it stops
    const Uref = Math.max(Math.abs(this.u(Math.min(this.fill, this.len) * 0.3)), Math.abs(this.frontV));
    this.turb += (Uref - this.turb) * Math.min(1, dt * (Uref > this.turb ? 5 : 0.55));

    const D = ELDER * U_STAR * Math.max(this.turb, 6) * this.R;   // px²/s
    const walk = Math.sqrt(2 * D * dt) / this.R;                  // in units of R
    const full = this.closed || this.fill >= this.len - 0.5;
    const wet = this.fill;

    for (const p of this.tracers) {
      if (!full && p.s > wet) continue;                // still in the dry pipe
      const r = Math.min(0.999, Math.hypot(p.y, p.z));
      const U0 = this.meanU(p.s);
      let v = U0 * UMAX * Math.pow(1 - r, 1 / N_PROF);
      const i = this.idx(p.s);
      if (p.bubble) {
        // buoyancy: along the pipe (−t_y) and across it towards the crown (−n_y)
        v += BUBBLE_SLIP * this.nx[i];                 // t_y = −n_x  →  up·t = −t_y = n_x
        p.y += (-this.ny[i] * BUBBLE_SLIP * 0.35 / this.R) * dt;
      }
      const s0 = p.s;
      p.s += v * dt;
      p.y += walk * gauss(); p.z += walk * gauss();
      const rr = p.y * p.y + p.z * p.z;
      if (rr > 0.9) { const m = Math.sqrt(0.9 / rr); p.y *= m; p.z *= m; }

      // continuity: where the flow slows, part of the water leaves (draw-off) → re-enter at the source
      if (Math.abs(U0) > 1) {
        const U1 = this.meanU(p.s) * Math.sign(U0), A0 = Math.abs(U0);
        if (U1 < A0 && Math.random() < 1 - Math.max(0, U1) / A0) { this.reenter(p, dt); continue; }
      }

      if (this.closed) {
        p.s = ((p.s % this.len) + this.len) % this.len;
      } else if (full) {
        if (p.s > this.len) this.reenter(p, dt);       // discharges at the open end
        else if (p.s < 0) p.s += this.len;
      } else {
        const lim = wet - 0.25 * this.R;
        if (p.s > lim && v > 0 && s0 <= wet) {
          // fountain flow: fluid reaching the front is spread out to the wall
          p.s = lim;
          const k = 1 + 4 * dt; p.y *= k; p.z *= k;
          const q = p.y * p.y + p.z * p.z;
          if (q > 0.9) { const m = Math.sqrt(0.9 / q); p.y *= m; p.z *= m; }
        }
        if (p.s < 0) p.s += Math.max(1, wet);
      }
    }

    // air entrainment at a fast front: V_f > 0.55·√(gD)
    if (!full && wet > this.R * 2) {
      const vc = 0.55 * Math.sqrt(G * 2 * this.R);
      const excess = this.frontV - vc;
      if (excess > 0 && Math.random() < excess * dt * 0.25 && this.foam.length < 40) {
        const b = this.newTracer(wet - Math.random() * this.R, true);
        b.size = 0.6 + Math.random() * 1.2; b.life = 1;
        this.foam.push(b);
      }
    }
    for (let k = this.foam.length - 1; k >= 0; k--) {
      const b = this.foam[k];
      b.life -= dt * 0.7;
      const i = this.idx(b.s);
      b.s += (this.frontV * 0.75 + BUBBLE_SLIP * this.nx[i]) * dt;
      b.y += (-this.ny[i] * BUBBLE_SLIP * 0.5 / this.R) * dt;
      b.y = Math.max(-0.92, Math.min(0.92, b.y));
      if (b.life <= 0 || b.s > wet || b.s < 0) this.foam.splice(k, 1);
    }
  }

  private reenter(p: Tracer, dt: number): void {
    const q = this.newTracer(0, p.bubble);
    p.y = q.y; p.z = q.z;
    p.s = this.respawn ? this.respawn() : Math.random() * Math.max(1, Math.abs(this.u(0)) * dt);
    if (this.closed) p.s = ((p.s % this.len) + this.len) % this.len;
  }

  // ---------------------------------------------------------------- drawing
  /** trace the centreline (offset by k·R along the light-weighted normal) up to arclength `upto` */
  private trace(ctx: CanvasRenderingContext2D | Path2D, upto: number, off = 0, lightAware = false): void {
    const last = Math.min(this.n - 1, Math.floor(upto / this.ds));
    const ox = (i: number) => this.nx[i] * off * (lightAware ? this.lk[i] : 1);
    const oy = (i: number) => this.ny[i] * off * (lightAware ? this.lk[i] : 1);
    ctx.moveTo(this.xs[0] + ox(0), this.ys[0] + oy(0));
    for (let i = 1; i <= last; i++) ctx.lineTo(this.xs[i] + ox(i), this.ys[i] + oy(i));
    if (last < this.n - 1) {
      const f = upto / this.ds - last;
      if (f > 0) {
        const x = this.xs[last] + (this.xs[last + 1] - this.xs[last]) * f;
        const y = this.ys[last] + (this.ys[last + 1] - this.ys[last]) * f;
        ctx.lineTo(x + ox(last), y + oy(last));
      }
    } else if (this.closed) ctx.closePath();
  }

  private strokeTo(ctx: CanvasRenderingContext2D, upto: number, w: number, c: string, off = 0, light = false): void {
    ctx.beginPath(); this.trace(ctx, upto, off, light);
    ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke();
  }

  /** glass wall + empty bore (drawn once per frame from cached paths) */
  drawGlassTube(ctx: CanvasRenderingContext2D): void {
    if (!this.drawGlass) return;
    const P = this.pal, R = this.R, W = this.wall;
    if (!this.glassPath) {
      this.glassPath = new Path2D(); this.trace(this.glassPath, this.len);
      this.rimPaths = [-(R + W), R + W, -R, R].map(o => { const p = new Path2D(); this.trace(p, this.len, o); return p; });
    }
    ctx.lineCap = this.closed ? 'butt' : 'round'; ctx.lineJoin = 'round';
    ctx.lineWidth = 2 * (R + W); ctx.strokeStyle = P.glass; ctx.stroke(this.glassPath);
    ctx.lineWidth = 2 * R; ctx.strokeStyle = P.bore; ctx.stroke(this.glassPath);
    ctx.lineCap = 'butt';
    ctx.lineWidth = 1; ctx.strokeStyle = P.rimOut; ctx.stroke(this.rimPaths[0]); ctx.stroke(this.rimPaths[1]);
    ctx.lineWidth = 0.8; ctx.strokeStyle = P.rimIn; ctx.stroke(this.rimPaths[2]); ctx.stroke(this.rimPaths[3]);
  }

  /** water body, optics, tracers and front */
  drawWater(ctx: CanvasRenderingContext2D): void {
    const P = this.pal, R = this.R;
    const wet = this.closed ? this.len : this.fill;
    if (wet > 0.5) {
      ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
      // Beer–Lambert bands, outermost (palest) first
      for (let k = 0; k < BANDS; k++) this.strokeTo(ctx, wet, 2 * R * (1 - k / BANDS), P.bands[k]);
      const front = !this.closed && wet < this.len - 0.5;
      if (front) this.drawFront(ctx, wet);

      // lens optics: specular on the lit side, caustic on the far side
      ctx.lineCap = 'round';
      const sp = Math.max(0, wet - R * 0.8);
      this.strokeTo(ctx, sp, Math.max(1, R * 0.2), P.spec, 0.52 * R, true);
      this.strokeTo(ctx, sp, Math.max(0.8, R * 0.13), P.caustic, -0.58 * R, true);
      this.drawTracers(ctx, wet);
    }
    // glint on the outer glass (Fresnel: weak, only on the lit side)
    if (this.drawGlass) {
      ctx.lineCap = 'round';
      this.strokeTo(ctx, this.len, 1.2, P.glint, R + this.wall * 0.5, true);
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    this.drawGlassTube(ctx);
    this.drawWater(ctx);
  }

  private drawFront(ctx: CanvasRenderingContext2D, wet: number): void {
    const i = this.idx(wet), R = this.R, P = this.pal;
    const j = Math.min(this.n - 2, Math.floor(wet / this.ds)), f = Math.min(1, wet / this.ds - j);
    const x = this.xs[j] + (this.xs[j + 1] - this.xs[j]) * f;
    const y = this.ys[j] + (this.ys[j + 1] - this.ys[j]) * f;
    const rot = Math.atan2(-this.nx[i], this.ny[i]); // tangent direction (t = (n_y, −n_x))
    // advancing front bulges (dynamic contact angle), a resting one is flatter
    const bulge = (this.frontV > 5 ? 0.5 : this.frontV < -5 ? 0.18 : 0.32) * (1 + this.wob);
    for (let k = 0; k < BANDS; k++) {
      const e = 1 - k / BANDS;
      ctx.beginPath();
      ctx.ellipse(x, y, Math.max(0.5, bulge * R * e), R * e, rot, -Math.PI / 2, Math.PI / 2);
      ctx.fillStyle = P.bands[k]; ctx.fill();
    }
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(0.5, bulge * R), R * 0.98, rot, -Math.PI / 2, Math.PI / 2);
    ctx.lineWidth = 1.2; ctx.strokeStyle = P.menisc; ctx.stroke();
  }

  private drawTracers(ctx: CanvasRenderingContext2D, wet: number): void {
    const P = this.pal, R = this.R;
    const back = new Path2D(), front = new Path2D();
    const bubbles: Tracer[] = [];
    for (const p of this.tracers) {
      if (p.s > wet || p.s < 0) continue;
      if (p.bubble) { bubbles.push(p); continue; }
      const i = this.idx(p.s);
      const r = Math.min(0.999, Math.hypot(p.y, p.z));
      const v = this.meanU(p.s) * UMAX * Math.pow(1 - r, 1 / N_PROF);
      const L = Math.min(2.4 * R + 6, Math.abs(v) * SHUTTER);
      if (L < 0.6) {
        // still water: suspended specks
        const x = this.xs[i] + this.nx[i] * p.y * R, y = this.ys[i] + this.ny[i] * p.y * R;
        (p.z > 0 ? front : back).rect(x - 0.5, y - 0.5, 1.1, 1.1);
        continue;
      }
      const tx = this.ny[i], ty = -this.nx[i];
      const sg = v >= 0 ? 1 : -1;
      const x = this.xs[i] + this.nx[i] * p.y * R * 0.95, y = this.ys[i] + this.ny[i] * p.y * R * 0.95;
      const path = p.z > 0 ? front : back;
      path.moveTo(x, y); path.lineTo(x - tx * L * sg, y - ty * L * sg);
    }
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(0.8, R * 0.13); ctx.strokeStyle = P.streakBack; ctx.stroke(back);
    ctx.lineWidth = Math.max(1, R * 0.19); ctx.strokeStyle = P.streakFront; ctx.stroke(front);
    ctx.fillStyle = P.streakFront; ctx.fill(front);

    ctx.lineWidth = 0.9; ctx.strokeStyle = P.bubble;
    for (const b of [...bubbles, ...this.foam]) {
      if (b.s > wet) continue;
      const i = this.idx(b.s);
      const x = this.xs[i] + this.nx[i] * b.y * R * 0.9, y = this.ys[i] + this.ny[i] * b.y * R * 0.9;
      const rad = Math.max(0.7, b.size * Math.min(1.4, R / 6));
      ctx.globalAlpha = Math.min(1, b.life * 1.5);
      ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fill(); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** point and tangent at arclength s (for callers placing things on the pipe) */
  at(s: number): { x: number; y: number; tx: number; ty: number } {
    const i = this.idx(s);
    return { x: this.xs[i], y: this.ys[i], tx: this.ny[i], ty: -this.nx[i] };
  }
}

function gauss(): number {
  // cheap ~N(0,1): sum of uniforms (Irwin–Hall, n = 3, scaled)
  return (Math.random() + Math.random() + Math.random() - 1.5) * 2;
}

/**
 * Valve on a rigid water column (inelastic, L ≫ D):  (L/g)·dV/dt = H − (1 + K(a))·V²/2g.
 * With the gate's loss K(a) such that the steady velocity is Vs·φ(a) (quick-opening gate), the column
 * accelerates as V = Vt·tanh(t/τ), τ = L·Vs/(g·H). Closing throttles it back to Vt.
 */
export class ValveColumn {
  V = 0;
  a = 0;
  open = false;
  constructor(public Vs: number, public tau = 0.6, public stroke = 0.45) {}
  step(dt: number): void {
    if (dt <= 0) { this.a = this.open ? 1 : 0; this.V = this.Vs * this.a; return; }
    this.a = Math.max(0, Math.min(1, this.a + (this.open ? dt : -dt) / this.stroke));
    const Vt = this.Vs * (1 - (1 - this.a) * (1 - this.a));
    if (this.V < Vt) this.V += (this.Vs / this.tau) * (1 - (this.V * this.V) / (Vt * Vt || 1)) * dt;
    else this.V = Vt + (this.V - Vt) * Math.exp(-dt * 18);
    if (this.V < 0.05 && Vt === 0) this.V = 0;
  }
}

/**
 * Size a canvas to w×h CSS px (DPR-capped), reset its transform and clear it.
 */
export function prepCanvas(cv: HTMLCanvasElement, w: number, h: number, maxDpr = 2): CanvasRenderingContext2D | null {
  const dpr = Math.min(maxDpr, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
  const W = Math.max(1, Math.round(w * dpr)), H = Math.max(1, Math.round(h * dpr));
  if (cv.width !== W) { cv.width = W; cv.style.width = w + 'px'; }
  if (cv.height !== H) { cv.height = H; cv.style.height = h + 'px'; }
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return ctx;
}
