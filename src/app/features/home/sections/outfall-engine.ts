/**
 * OUTFALL — a PE100 gravity main discharging into a pool, drawn to be read by a hydraulic engineer.
 *
 * Scale: g = 1650 px/s² ⇒ 1 m = g / 9.81 ≈ 168 px. The pipe size follows that scale (d1000 desktop, d500 phones).
 *
 * In the pipe (opaque PE: the water is only seen through the mouth):
 *   the main is laid at S = 1 %; Manning (n = 0.009, PE) gives the normal depth yn for the discharge Q,
 *   the critical depth yc solves Q²·T / (g·A³) = 1.
 *   Subcritical approach (yn ≥ yc): free overfall controlled by yc, brink depth yb = 0.75·yc (circular end-depth ratio).
 *   Supercritical approach (yn < yc, the usual case at 1 %): the drawdown cannot travel upstream; the brink depth
 *   stays close to yn, yb ≈ yn·F² / (F² + 0.4).   Brink velocity Vb = Q / A(yb).
 * The jet: the brink cross-section (a circular segment, depth yb, top width T) is carried along the trajectory;
 *   every point is a projectile leaving along the invert (1 % down): x = x0 − Vb·τ, y = y0 + Vb·S·τ + ½·g·τ².
 *   Continuity: the section area shrinks as A(τ) = A_b·V_b / |v(τ)| (thickness ∝ ratio^0.65, width ∝ ratio^0.35),
 *   so the jet leaving the mouth IS the water seen in the mouth. Surface disturbances are carried with the water
 *   (functions of the exit time t − τ) and grow with the fall (Ervine & Falvey); the lower jet aerates.
 * The plunge: momentum flux per second dimples the surface, a churned collar of white water hugs the jet at its real
 *   entry width, an air sheath is dragged down along the jet into a bubble plume (Clanet & Lasheras, ≈ 0.55 × depth),
 *   bubbles rise at terminal speed ∝ √r and burst into foam drifting on the surface outflow; splash crown mostly forward.
 * Layout: the outlet is placed so that the jet (from this physics, not a fudge) lands under the CTA button
 *   without crossing the copy; hovering the CTA opens the flow (Q × 1.45) and the jet reaches further.
 */
import { GRAVITY, WaveSurface, clamp, drawWater, rand } from '../../../shared/hydro/hydro-physics';

const G = GRAVITY;
const PX = G / 9.81;                 // px per metre
const N_MANNING = 0.009;             // PE100, clean bore
const SLOPE = 0.01;                  // 1 % fall of the main
const OPEN = 1.45;                   // CTA hover: flow factor

interface Drop { x: number; y: number; vx: number; vy: number; r: number; }
interface Bub { x: number; y: number; vx: number; vy: number; r: number; ph: number; age: number; }
interface Foam { x: number; vx: number; r: number; life: number; max: number; }
interface Mark { te: number; z: number; k: number; len: number; }
interface Ring { x: number; r: number; v: number; a: number; }
export interface Box { x: number; y: number; w: number; h: number; }
/** hydraulic state in px units */
interface Hyd { yb: number; vb: number; vy0: number; yUp: number; pts: Array<[number, number]>; half: number; }
interface Slice { bx: number; by: number; nx: number; ny: number; sd: number; sz: number; vx: number; vy: number; }
type P = [number, number];

/** area of a circular segment of depth y in a pipe of diameter D */
const segA = (y: number, D: number) => { const th = 2 * Math.acos(clamp(1 - 2 * y / D, -1, 1)); return D * D / 8 * (th - Math.sin(th)); };
/** top width of the water surface at depth y */
const segT = (y: number, D: number) => 2 * Math.sqrt(Math.max(0, y * (D - y)));
/** wetted perimeter */
const segP = (y: number, D: number) => D * Math.acos(clamp(1 - 2 * y / D, -1, 1));
/** bisection of a monotone f on [a, b] for f = target */
const solve = (f: (y: number) => number, target: number, a: number, b: number, rising: boolean) => {
  for (let i = 0; i < 40; i++) { const m = (a + b) / 2; ((f(m) < target) === rising) ? a = m : b = m; }
  return (a + b) / 2;
};
const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const polyArea = (p: P[]) => { let a = 0; for (let i = 0; i < p.length; i++) { const j = (i + 1) % p.length; a += p[i][0] * p[j][1] - p[j][0] * p[i][1]; } return a; };

/**
 * PE100 SDR 17 main + outlet fitting, real dimensions (mm). collet = PE100 stub end, butt-fused; bride = loose
 * galvanised-steel backing flange drilled EN 1092-1 PN10 (collar always inside the bolt circle so the studs pass).
 * Free discharge end: nothing mates with it, so no gasket and no bolts.
 */
const FIT_L = { d: 1000, q0: 1.0, collar: 1050, collarT: 70, flange: 1175, pcd: 1110, bolts: 28, hole: 42, flangeT: 65, spigot: 600, bead: 25, beadH: 10 };  // DN1000 PN10, M39
const FIT_S = { d: 500, q0: 0.16, collar: 580, collarT: 45, flange: 670, pcd: 620, bolts: 20, hole: 26, flangeT: 46, spigot: 380, bead: 16, beadH: 7 };     // DN500 PN10, M24
type Fit = typeof FIT_L;
/** three-quarter view: end faces are ellipses with rx = FORE · r (oblique projection: screen x = x + FORE·z) */
const FORE = 0.32;
/** fixed speckle pattern of the hot-dip galvanising (spangle) on the flange face */
const SPANGLE = Array.from({ length: 46 }, (_, i) => ({ a: i * 2.39996, f: 0.62 + 0.36 * ((i * 0.618034) % 1), l: i % 3 === 0 }));

export class OutfallEngine {
  private ctx: CanvasRenderingContext2D;
  private W = 1; private H = 1; private dpr = 1; private narrow = false;
  readonly wave = new WaveSurface({ columns: 220, speed: 300, stiffness: 7, damping: 1.4 });
  // geometry
  private fit: Fit = FIT_L;
  private R = 60; private Ri = 50; private Rc = 75; private Rf = 88; private ox = 0; private oy = 0; private yP = 0;
  private avoid: Box[] = []; private target: Box | null = null;
  // hydraulics
  private flow = 0; private target_ = 1;
  private h: Hyd = { yb: 1, vb: 1, vy0: 0, yUp: 1, pts: [], half: 1 };
  private fall = 0.5; private xi = 0; private hw = 6; private vxi = 0; private vyi = 0;
  // life
  private t = 0;
  private drops: Drop[] = []; private spray: Drop[] = []; private bubs: Bub[] = []; private foam: Foam[] = []; private marks: Mark[] = []; private rings: Ring[] = [];
  private shed = 0; private markClock = 0; private sprayClock = 0; private bubClock = 0; private lipClock = 0.6; private ringClock = 0;

  constructor(private canvas: HTMLCanvasElement, private reduced: boolean) {
    this.ctx = canvas.getContext('2d')!;
    this.wave.swell = 2.6;
    if (reduced) this.flow = 1;
  }

  /** more or less flow (the CTA "opens the valve") */
  setDemand(open: boolean) { this.target_ = open ? OPEN : 1; }

  resize(w: number, h: number) {
    this.W = w; this.H = h; this.narrow = w < 768;
    this.dpr = Math.min(1.75, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(w * this.dpr); this.canvas.height = Math.round(h * this.dpr);
    this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px';
    this.fit = this.narrow ? FIT_S : FIT_L;
    this.R = this.fit.d / 2000 * PX;                          // true size at the gravity scale
    this.Ri = this.R * (1 - 2 / 17);                          // SDR 17: wall = OD / 17
    this.Rc = this.R * this.fit.collar / this.fit.d;
    this.Rf = this.R * this.fit.flange / this.fit.d;
    this.wave.resize(w);
    this.place();
  }

  /** the copy to keep clear and the CTA the jet must land under, in canvas px */
  layout(avoid: Box[], target: Box | null) { this.avoid = avoid; this.target = target; this.place(); }

  /* ------------------------------------------------------------------ hydraulics */
  /** Manning normal depth, critical depth, brink depth and velocity for a flow factor, returned in px */
  private hyd(f: number): Hyd {
    const D = this.fit.d / 1000 * (1 - 2 / 17), Q = this.fit.q0 * Math.max(0.05, f), g = 9.81;
    const manning = (y: number) => { const A = segA(y, D); return A / N_MANNING * Math.pow(A / segP(y, D), 2 / 3) * Math.sqrt(SLOPE); };
    const yn = solve(manning, Q, D * 0.005, D * 0.93, true);
    const yc = solve(y => Q * Q * segT(y, D) / (g * Math.pow(segA(y, D), 3)), 1, D * 0.005, D * 0.97, false);
    const An = segA(yn, D), F = (Q / An) / Math.sqrt(g * An / Math.max(1e-6, segT(yn, D)));
    const sub = yn >= yc;
    const yb = sub ? 0.75 * yc : yn * F * F / (F * F + 0.4);
    const vb = Q / segA(yb, D);
    const Ri = this.Ri, ybp = yb * PX;
    // brink section outline (z lateral, e height above the invert), parametrised by the angle from the invert
    const phi0 = Math.acos(clamp(1 - ybp / Ri, -1, 1)), pts: Array<[number, number]> = [];
    for (let i = 0; i <= 48; i++) { const p = -phi0 + 2 * phi0 * i / 48; pts.push([Ri * Math.sin(p), Ri * (1 - Math.cos(p))]); }
    return { yb: ybp, vb: vb * PX, vy0: vb * PX * SLOPE, yUp: (sub ? yc : yn) * PX, pts, half: segT(ybp, 2 * Ri) / 2 };
  }

  /** the brink section τ seconds after leaving the lip: centre of the invert, unit normal (free-surface side), scales */
  private slice(h: Hyd, ox: number, y0: number, tau: number): Slice {
    const vx = -h.vb, vy = h.vy0 + G * tau, v = Math.hypot(vx, vy), r = Math.hypot(h.vb, h.vy0) / v;
    return { bx: ox + vx * tau, by: y0 + h.vy0 * tau + 0.5 * G * tau * tau, nx: -vy / v, ny: vx / v, sd: Math.pow(r, 0.65), sz: Math.pow(r, 0.35), vx, vy };
  }
  private pt(s: Slice, z: number, e: number): P { return [s.bx + s.nx * e * s.sd + FORE * z * s.sz, s.by + s.ny * e * s.sd]; }
  /** silhouette of the projected section: the points furthest along ± the normal */
  private ext(h: Hyd, s: Slice) {
    let up = h.pts[0], lo = h.pts[0], pu = -1e9, pl = 1e9;
    for (const q of h.pts) { const p = q[1] * s.sd + FORE * q[0] * s.sz * s.nx; if (p > pu) { pu = p; up = q; } if (p < pl) { pl = p; lo = q; } }
    return { up: this.pt(s, up[0], up[1]), lo: this.pt(s, lo[0], lo[1]) };
  }
  /** a point inside the section: zf ∈ [−1, 1] across, kf ∈ [0, 1] from the invert to the free surface */
  private inner(s: Slice, zf: number, kf: number): P {
    const h = this.h, z = zf * h.half, Ri = this.Ri, c = Math.sqrt(Math.max(0, Ri * Ri - z * z));
    const eb = Ri - c, et = Math.min(h.yb, Ri + c);
    return this.pt(s, z, eb + kf * (et - eb));
  }
  private tLand(h: Hyd, y0: number) { return (-h.vy0 + Math.sqrt(h.vy0 * h.vy0 + 2 * G * Math.max(1, this.yP - y0))) / G; }

  /** place the outlet: the jet must land under the CTA button and neither the pipe nor the jet may cross the copy */
  private place() {
    const { W, H, R, Ri, Rf, narrow: n } = this;
    this.yP = H * (n ? 0.74 : 0.83);
    const rest = this.hyd(1), open = this.hyd(OPEN);
    const tg = this.target ?? { x: W * 0.25, y: 0, w: W * 0.2, h: 0 };
    const want = H * (n ? 0.38 : 0.3), m = 10;
    const hit = (b: Box) => this.avoid.some(a => b.x < a.x + a.w + m && b.x + b.w > a.x - m && b.y < a.y + a.h + m && b.y + b.h > a.y - m);
    let best: { ox: number; oy: number } | null = null, score = 1e9;
    // rest landing point along the button, right part first (opening the flow carries the jet further left)
    for (const fr of [0.7, 0.6, 0.5, 0.4, 0.3, 0.2]) {
      if (best) break;
      const xT = tg.x + tg.w * fr;
      for (let ox = Math.max(W * 0.3, xT + R); ox <= W - 2.4 * R; ox += 4) {
        const tau = (ox - xT) / rest.vb, y0 = this.yP - (rest.vy0 * tau + 0.5 * G * tau * tau), oy = y0 - Ri;
        if (oy - Rf < H * 0.08) break;                                // further right only climbs higher
        if (this.yP - y0 < H * 0.12) continue;
        if (hit({ x: ox - FORE * Rf, y: oy - Rf, w: W, h: 2 * Rf })) continue;
        let clear = true;
        for (const h of [rest, open]) {
          const tl = this.tLand(h, y0);
          for (let k = 1; k <= 14 && clear; k++) {
            const s = this.slice(h, ox, y0, tl * k / 14), e = this.ext(h, s);
            const x0 = Math.min(e.up[0], e.lo[0]), y1 = Math.min(e.up[1], e.lo[1]);
            if (hit({ x: x0, y: y1, w: Math.abs(e.up[0] - e.lo[0]), h: Math.abs(e.up[1] - e.lo[1]) })) clear = false;
          }
        }
        if (!clear) continue;
        const sc = Math.abs((this.yP - y0) - want);
        if (sc < score) { score = sc; best = { ox, oy }; }
      }
    }
    if (best) { this.ox = best.ox; this.oy = best.oy; }
    else { this.ox = W * (n ? 0.7 : 0.74); this.oy = H * (n ? 0.3 : 0.42); }
    this.hydraulics();
  }

  private hydraulics() {
    this.h = this.hyd(this.flow);
    const y0 = this.oy + this.Ri;
    this.fall = this.tLand(this.h, y0);
    const s = this.slice(this.h, this.ox, y0, this.fall), e = this.ext(this.h, s);
    this.xi = (e.up[0] + e.lo[0]) / 2; this.hw = Math.max(4, Math.abs(e.up[0] - e.lo[0]) / 2);
    this.vxi = s.vx; this.vyi = s.vy;
  }

  /** advected roughness: a function of the parcel's exit time u = t − τ, growing with the fall */
  private rough(tau: number, side: number) {
    const u = this.t - tau, s = tau / this.fall;
    const amp = this.h.yb * Math.hypot(this.h.vb, this.h.vy0) / Math.hypot(this.h.vb, this.h.vy0 + G * tau) * (0.02 + 0.12 * s * s) * (0.6 + 0.4 * this.flow);
    return amp * (Math.sin(u * 19 + side * 2.1) * 0.55 + Math.sin(u * 37 + side * 0.7) * 0.3 + Math.sin(u * 71 + side * 4.4) * 0.15);
  }

  private surfaceY = (x: number) => this.yP + this.wave.offsetAt(x);

  /* ------------------------------------------------------------------ frame */
  frame(dt: number) {
    dt = Math.min(dt, 1 / 30);
    if (dt > 0) {
      this.t += dt;
      this.flow += (this.target_ - this.flow) * Math.min(1, dt * 0.8);   // valve opened slowly (no surge)
      this.hydraulics();
      this.simulate(dt);
    }
    this.draw();
  }

  private simulate(dt: number) {
    const { flow, wave, hw } = this;
    wave.step(dt);
    if (flow < 0.03) return;
    const vi = Math.hypot(this.vxi, this.vyi), y0 = this.oy + this.Ri;
    // momentum flux of the jet pushes the surface down over its real entry width; the plume boils up downstream
    wave.splash(this.xi, this.vyi * flow * dt * 0.9, Math.max(12, hw * 1.4));
    wave.splash(this.xi - hw * 2.2, -this.vyi * flow * dt * 0.28, hw * 2.5);
    if (Math.random() < dt * 3) wave.splash(this.xi + rand(-hw, hw), rand(40, 110) * flow, rand(8, 16));

    this.ringClock -= dt;
    if (this.ringClock <= 0) { this.ringClock = rand(0.16, 0.32); this.rings.push({ x: this.xi + rand(-hw, hw) * 0.5, r: hw * 0.8, v: rand(55, 75), a: 0.5 * flow }); }
    for (const r of this.rings) { r.r += r.v * dt; r.a -= dt * 0.22; r.v *= Math.exp(-dt * 0.35); }
    this.rings = this.rings.filter(r => r.a > 0.01);
    // streak marks carried by the water (stretch as the jet accelerates)
    this.markClock -= dt;
    if (this.markClock <= 0) { this.markClock = rand(0.03, 0.07); this.marks.push({ te: this.t, z: rand(-0.85, 0.85), k: rand(0.2, 0.95), len: rand(0.012, 0.03) }); }
    this.marks = this.marks.filter(m => this.t - m.te < this.fall + m.len);

    // break-up: ligaments and drops leave the roughened silhouette in the lower half of the fall
    this.shed -= dt;
    while (this.shed <= 0 && this.drops.length < 260) {
      this.shed += 0.012 / flow;
      const tau = this.fall * rand(0.45, 0.97), k = Math.random() < 0.6 ? 1 : -1;
      const s = this.slice(this.h, this.ox, y0, tau), e = this.ext(this.h, s), p = k > 0 ? e.up : e.lo;
      const push = rand(15, 70) * k;
      this.drops.push({ x: p[0], y: p[1], vx: s.vx + s.nx * push + rand(-15, 15), vy: s.vy + s.ny * push, r: rand(0.9, 2.6) * (0.7 + 0.3 * flow) });
    }
    // a thin film runs down the collar face below the lip and drips off its bottom edge (low-velocity part of the profile)
    this.lipClock -= dt;
    if (this.lipClock <= 0) { this.lipClock = rand(0.25, 0.7); this.drops.push({ x: this.ox - this.R * 0.05, y: this.oy + this.Rc, vx: -rand(5, 25), vy: rand(10, 40), r: rand(1.6, 2.6) }); }

    // splash crown at the plunge: thrown up, mostly forward (the jet's horizontal momentum)
    this.sprayClock -= dt;
    while (this.sprayClock <= 0 && this.spray.length < 220) {
      this.sprayClock += 0.01 / flow;
      const up = rand(0.12, 0.42) * vi;
      this.spray.push({ x: this.xi + rand(-hw, hw), y: this.surfaceY(this.xi) - 2, vx: (Math.random() < 0.72 ? -1 : 0.6) * rand(0.05, 0.28) * vi, vy: -up, r: rand(0.8, 2.4) });
    }

    // air entrainment: bubbles enter over the entry width along the jet direction, decelerate as a submerged jet
    this.bubClock -= dt;
    const depth = this.H - this.yP, kDecay = (this.vyi / Math.max(40, depth * 0.55));     // penetration ≈ 0.55 × pool depth
    while (this.bubClock <= 0 && this.bubs.length < 380) {
      this.bubClock += 0.006 / flow;
      const s = rand(0.35, 0.8), r = Math.random() < 0.12 ? rand(3.5, 6.5) : rand(0.8, 3);
      this.bubs.push({ x: this.xi + rand(-hw, hw) * 0.8, y: this.surfaceY(this.xi) + rand(2, 10), vx: this.vxi * s, vy: this.vyi * s, r, ph: rand(0, 6.28), age: 0 });
    }
    for (const b of this.bubs) {
      b.age += dt;
      const decay = Math.exp(-kDecay * dt);
      b.vx *= decay; b.vy *= decay;
      const rise = clamp(14 * Math.sqrt(b.r), 18, 48);               // terminal rise ≈ 0.1–0.28 m/s
      b.x += (b.vx + Math.sin(b.ph + b.age * 9) * 18 * (1 - Math.exp(-b.age * 3))) * dt;
      b.y += (b.vy - rise) * dt;
      b.ph += dt * 3;
    }
    const keep: Bub[] = [];
    for (const b of this.bubs) {
      if (b.y <= this.surfaceY(b.x) + 1 && b.age > 0.15) {          // burst → foam
        if (this.foam.length < 240 && Math.random() < 0.6) this.foam.push({ x: b.x, vx: 0, r: b.r * rand(1, 1.8), life: 0, max: rand(1.8, 4.5) });
      } else if (b.age < 6) keep.push(b);
    }
    this.bubs = keep;
    // foam rides the radial surface outflow away from the plunge and decays
    for (const f of this.foam) {
      const d = f.x - this.xi, dir = Math.sign(d) || -1;
      f.vx += (dir * 70 * Math.exp(-Math.abs(d) / 220) - f.vx * 0.9) * dt;
      f.x += f.vx * dt; f.life += dt;
    }
    this.foam = this.foam.filter(f => f.life < f.max);
    // ballistic drops (jet drops + splash) — on reaching the water they make their own small splash
    for (const list of [this.drops, this.spray]) {
      for (const d of list) { d.vy += G * dt; d.x += d.vx * dt; d.y += d.vy * dt; }
    }
    const land = (d: Drop) => {
      if (d.y < this.surfaceY(d.x)) return true;
      wave.splash(d.x, d.vy * d.r * 0.025, 5 + d.r * 2);
      if (d.r > 1.3 && this.rings.length < 90) this.rings.push({ x: d.x, r: d.r, v: rand(35, 55), a: 0.4 });
      if (d.r > 1.6 && this.bubs.length < 380) this.bubs.push({ x: d.x, y: this.surfaceY(d.x) + 3, vx: 0, vy: 20, r: d.r * 0.5, ph: 0, age: 0.1 });
      return false;
    };
    this.drops = this.drops.filter(d => d.x > -20 && land(d));
    this.spray = this.spray.filter(d => d.x > -20 && land(d));
  }

  /* ------------------------------------------------------------------ drawing */
  private draw() {
    const g = this.ctx, { W, H } = this;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    this.drawPipeBody(g);
    this.drawJet(g);             // water seen in the mouth + the jet: one body of water
    this.drawDrops(g, this.drops);
    // pool (deep colour = the colour the footer takes over)
    drawWater(g, this.wave, this.yP, W, H, { surface: 'rgba(120,205,250,0.78)', body: 'rgba(22,112,200,0.9)', deep: '#0b4c91' }, { shafts: !this.narrow });
    this.drawReflection(g);
    this.drawRings(g);
    this.drawGlints(g);
    this.drawPlume(g);
    this.drawBubbles(g);
    this.drawFoam(g);
    this.drawEntry(g);
    this.drawDrops(g, this.spray);
    this.drawMist(g);
  }

  /** the pipe mirrored in the pool: a weak (Fresnel) reflection that fades with distance from the surface.
   *  The jet is not mirrored — the surface under it is too churned to give a clean image. */
  private drawReflection(g: CanvasRenderingContext2D) {
    const { yP, W } = this, band = Math.min(this.H - yP, (yP - (this.oy - this.Rf)) * 0.9);
    if (band <= 4) return;
    g.save();
    g.beginPath(); g.rect(Math.max(this.xi + 60, this.ox - this.Rf), yP + 3, W, band); g.clip();
    g.globalAlpha = 0.12;
    g.translate(0, 2 * yP + 4 + Math.sin(this.t * 1.3) * 1.5); g.scale(1, -1);
    this.drawPipeBody(g);
    g.restore();
  }

  /** rings spreading on the surface, seen at a grazing angle (flattened ellipses) */
  private drawRings(g: CanvasRenderingContext2D) {
    for (const r of this.rings) {
      const y = this.surfaceY(r.x) + 1;
      g.strokeStyle = `rgba(240,250,255,${r.a})`; g.lineWidth = 1.2;
      g.beginPath(); g.ellipse(r.x, y, r.r, Math.max(1, r.r * 0.11), 0, 0, 7); g.stroke();
    }
  }

  /** sun glints: specular sparkles where a wave facet faces the light */
  private drawGlints(g: CanvasRenderingContext2D) {
    g.fillStyle = '#ffffff';
    for (let i = 0; i < 34; i++) {
      const x = ((i * 0.6180339 * this.W) + this.t * (8 + (i % 5) * 4)) % this.W;
      const a = Math.pow(Math.max(0, Math.sin(this.t * (1.6 + (i % 7) * 0.3) + i * 2.3)), 10);
      if (a < 0.05) continue;
      g.globalAlpha = a * 0.9;
      g.fillRect(x - 4, this.surfaceY(x) + 2 + (i % 4) * 5, 8, 1.4);
    }
    g.globalAlpha = 1;
  }

  /** black PE100 shading of a cylinder of radius r (light from above) */
  private peShade(g: CanvasRenderingContext2D, r: number) {
    const { oy } = this, b = g.createLinearGradient(0, oy - r, 0, oy + r);
    b.addColorStop(0, '#0e1318'); b.addColorStop(0.2, '#3d4955'); b.addColorStop(0.32, '#1f2730');
    b.addColorStop(0.8, '#0a0d11'); b.addColorStop(1, '#161c22');
    return b;
  }

  /** path of a cylinder side from x0 to x1, closed by its far end outline (right half-ellipse) */
  private cylSide(g: CanvasRenderingContext2D, x0: number, x1: number, r: number) {
    const { oy } = this;
    g.beginPath(); g.moveTo(x0, oy - r); g.lineTo(x1, oy - r);
    g.ellipse(x1, oy, FORE * r, r, 0, -Math.PI / 2, Math.PI / 2); g.lineTo(x0, oy + r); g.closePath();
  }

  /** the main and its outlet fitting: PE100 pipe (blue stripes), butt-fusion bead, stub end (collet), loose backing flange (bride) */
  private drawPipeBody(g: CanvasRenderingContext2D) {
    const { ox, oy, R, Ri, Rc, Rf, W, fit } = this, s = R / (fit.d / 2), e = FORE;
    const xf = ox + fit.collarT * s;                         // collar back = flange face
    const xb = xf + fit.flangeT * s;                         // flange back
    const xw = ox + fit.spigot * s;                          // butt-fusion weld stub ↔ pipe
    // pipe and stub spigot (same OD and SDR)
    g.fillStyle = this.peShade(g, R); g.fillRect(ox, oy - R, W - ox + 4, 2 * R);
    // blue co-extruded stripes = potable-water PE (two of the four visible); the moulded stub end is plain black
    g.strokeStyle = '#2f8fe0'; g.lineWidth = Math.max(2, R * 0.045);
    for (const f of [-0.55, 0.42]) { g.beginPath(); g.moveTo(xw + fit.bead * s, oy + f * R); g.lineTo(W + 4, oy + f * R); g.stroke(); }
    // butt-fusion bead: the double roll squeezed out of the joint, proud of the OD, split by its centre notch
    const bw = Math.max(3, fit.bead * s), bh = Math.max(1.5, fit.beadH * s);
    g.fillStyle = this.peShade(g, R + bh);
    g.beginPath(); g.roundRect(xw - bw / 2, oy - R - bh, bw, 2 * (R + bh), bw / 2); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.75)'; g.lineWidth = Math.max(1, bw * 0.14);
    g.beginPath(); g.moveTo(xw, oy - R - bh); g.lineTo(xw, oy + R + bh); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(xw - bw / 2 + 1, oy - R - bh * 0.6, bw - 2, R * 0.12);
    // electrofusion coupler further up the main (thicker band, orange terminal pin)
    const cx = ox + R * 4.2;
    if (cx < W - R * 0.5) {
      g.fillStyle = '#1b2229'; g.fillRect(cx, oy - R * 1.05, R * 0.4, R * 2.1);
      g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(cx, oy - R * 1.05, R * 0.4, R * 0.35);
      g.fillStyle = '#ff7a1a'; g.fillRect(cx + R * 0.15, oy - R * 1.2, R * 0.1, R * 0.18);
    }
    // shadow the flange throws on the spigot
    const sh = g.createLinearGradient(xb, 0, xb + R * 0.5, 0);
    sh.addColorStop(0, 'rgba(0,0,0,0.45)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = sh; g.fillRect(xb, oy - R, R * 0.5, 2 * R);

    // ---- bride: loose galvanised backing flange
    this.cylSide(g, xf, xb, Rf);
    const gs = g.createLinearGradient(0, oy - Rf, 0, oy + Rf);
    gs.addColorStop(0, '#eef1f3'); gs.addColorStop(0.22, '#c3c9ce'); gs.addColorStop(0.55, '#8c959c'); gs.addColorStop(1, '#565e65');
    g.fillStyle = gs; g.fill();
    g.beginPath(); g.ellipse(xf, oy, e * Rf, Rf, 0, 0, Math.PI * 2);
    const gf = g.createLinearGradient(xf - e * Rf, oy - Rf, xf + e * Rf, oy + Rf);
    gf.addColorStop(0, '#e2e6e9'); gf.addColorStop(0.5, '#b4bbc1'); gf.addColorStop(1, '#7d868d');
    g.fillStyle = gf; g.fill();
    g.save(); g.clip();
    for (const p of SPANGLE) {                                 // zinc spangle
      const r = p.f * Rf;
      g.fillStyle = p.l ? 'rgba(255,255,255,0.22)' : 'rgba(60,70,78,0.12)';
      g.beginPath(); g.ellipse(xf + e * r * Math.cos(p.a), oy + r * Math.sin(p.a), e * Rf * 0.09, Rf * 0.06, 0, 0, 7); g.fill();
    }
    g.restore();
    g.lineWidth = 1.2;                                         // edge break: lit above, shaded below
    g.strokeStyle = 'rgba(255,255,255,0.6)'; g.beginPath(); g.ellipse(xf, oy, e * Rf, Rf, 0, Math.PI * 0.95, Math.PI * 1.75); g.stroke();
    g.strokeStyle = 'rgba(30,36,42,0.55)'; g.beginPath(); g.ellipse(xf, oy, e * Rf, Rf, 0, Math.PI * 0.05, Math.PI * 0.75); g.stroke();
    // bolt holes on the PCD, straddling the centrelines (EN 1092-1); empty — open discharge end
    const Rp = fit.pcd / 2 * s, rh = Math.max(1.4, fit.hole / 2 * s);
    for (let i = 0; i < fit.bolts; i++) {
      const th = (i + 0.5) * Math.PI * 2 / fit.bolts, hx = xf + e * Rp * Math.cos(th), hy = oy + Rp * Math.sin(th);
      g.fillStyle = '#272e34'; g.beginPath(); g.ellipse(hx, hy, e * rh, rh, 0, 0, 7); g.fill();
      g.fillStyle = '#59626a'; g.beginPath(); g.ellipse(hx + e * rh * 0.45, hy, e * rh * 0.55, rh * 0.92, 0, 0, 7); g.fill();   // the hole's bore wall
      g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 0.8;
      g.beginPath(); g.ellipse(hx, hy, e * rh, rh, 0, Math.PI * 0.1, Math.PI * 0.9); g.stroke();
    }
    // contact shadow of the collar on the ring face
    g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = Math.max(1.5, R * 0.04);
    g.beginPath(); g.ellipse(xf, oy, e * Rc * 1.03, Rc * 1.03, 0, 0, Math.PI * 2); g.stroke();

    // ---- collet: PE100 stub-end collar
    this.cylSide(g, ox, xf, Rc);
    g.fillStyle = this.peShade(g, Rc); g.fill();
    g.beginPath(); g.ellipse(ox, oy, e * Rc, Rc, 0, 0, Math.PI * 2);
    const gc = g.createLinearGradient(ox - e * Rc, oy - Rc, ox + e * Rc, oy + Rc);
    gc.addColorStop(0, '#323c45'); gc.addColorStop(1, '#161b20');
    g.fillStyle = gc; g.fill();
    // serrated sealing face: concentric grooves between the bore and the collar edge
    for (let k = 0; k < 4; k++) {
      const r = Ri + (Rc - Ri) * (0.22 + k * 0.15);
      g.lineWidth = 1;
      g.strokeStyle = 'rgba(0,0,0,0.55)'; g.beginPath(); g.ellipse(ox, oy, e * r, r, 0, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.07)'; g.beginPath(); g.ellipse(ox + 0.6, oy + 0.6, e * r, r, 0, 0, Math.PI * 2); g.stroke();
    }
    g.beginPath(); g.ellipse(ox, oy, e * Rc, Rc, 0, Math.PI * 0.55, Math.PI * 1.45);
    g.strokeStyle = 'rgba(255,255,255,0.3)'; g.lineWidth = 1.6; g.stroke();
    // bore: the opaque pipe's dark interior
    const bore = g.createLinearGradient(ox - e * Ri, 0, ox + e * Ri, 0);
    bore.addColorStop(0, '#030507'); bore.addColorStop(1, '#141b22');
    g.beginPath(); g.ellipse(ox, oy, e * Ri, Ri, 0, 0, Math.PI * 2); g.fillStyle = bore; g.fill();
  }

  /**
   * One body of water. Through the mouth: the flow inside the pipe, seen obliquely (sections further in are
   * darker and their surface rises from yb at the lip toward the approach depth). Then the same brink section
   * carried along the trajectory (continuity), filled with the same paint, so the jet visibly IS that water.
   */
  private drawJet(g: CanvasRenderingContext2D) {
    if (this.flow < 0.03) return;
    const h = this.h, { ox, oy, Ri } = this, y0 = oy + Ri;
    const n = 48, lo: P[] = [], up: P[] = [];
    let tEnd = this.fall;
    for (let i = 0; i <= n; i++) {
      const tau = (i / n) * this.fall * 1.05, s = this.slice(h, ox, y0, tau), e = this.ext(h, s);
      const ra = i ? this.rough(tau, 0) : 0, rb = i ? this.rough(tau, 1) : 0;
      const pu: P = [e.up[0] + s.nx * rb, e.up[1] + s.ny * rb], pl: P = [e.lo[0] - s.nx * ra, e.lo[1] - s.ny * ra];
      const su = this.surfaceY(pu[0]) + 1, sl = this.surfaceY(pl[0]) + 1;
      if (pu[1] > su || pl[1] > sl) { tEnd = tau; up.push([pu[0], Math.min(pu[1], su)]); lo.push([pl[0], Math.min(pl[1], sl)]); break; }
      up.push(pu); lo.push(pl);
    }
    // paint (shared by the mouth water and the jet): the same blue water from the pipe to the pool; it only
    // lightens a little as the jet thins (shorter optical path) — aeration is laid on top, in the lower fall only
    const body = g.createLinearGradient(ox, y0, this.xi, this.yP);
    body.addColorStop(0, 'rgba(34,128,220,0.95)'); body.addColorStop(0.6, 'rgba(52,146,232,0.93)'); body.addColorStop(1, 'rgba(84,170,240,0.92)');
    const air = g.createLinearGradient(ox, y0, this.xi, this.yP);
    air.addColorStop(0, 'rgba(255,255,255,0)'); air.addColorStop(0.5, 'rgba(255,255,255,0)');
    air.addColorStop(0.82, 'rgba(240,249,255,0.45)'); air.addColorStop(1, 'rgba(250,253,255,0.85)');

    // ---- inside the mouth: deeper sections first (painter's order), clipped to the bore
    g.save();
    g.beginPath(); g.ellipse(ox, oy, FORE * Ri, Ri, 0, 0, Math.PI * 2); g.clip();
    const dMax = 2.6 * Ri;
    for (let j = 8; j >= 0; j--) {
      const d = dMax * j / 8, yd = h.yb + (h.yUp - h.yb) * (1 - Math.exp(-d / (2 * h.yUp)));
      const phi0 = Math.acos(clamp(1 - yd / Ri, -1, 1));
      g.beginPath();
      for (let i = 0; i <= 14; i++) { const p = -phi0 + 2 * phi0 * i / 14; const x = ox + d + FORE * Ri * Math.sin(p), y = y0 - Ri * (1 - Math.cos(p)); i ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.closePath(); g.fillStyle = body; g.fill();
      if (j) { g.fillStyle = `rgba(2,10,22,${0.5 * j / 8})`; g.fill(); }          // less light reaches further in
    }
    g.restore();

    // ---- the jet: silhouette of the travelling section + the section at the lip (same orientation → union)
    const jet: P[] = [...up, ...lo.slice().reverse()];
    const sign = Math.sign(polyArea(jet)) || 1;
    const s0 = this.slice(h, ox, y0, 0);
    let cap: P[] = h.pts.map(q => this.pt(s0, q[0], q[1]));
    if (Math.sign(polyArea(cap)) !== sign) cap = cap.reverse();
    const path = () => {
      g.beginPath();
      for (const poly of [jet, cap]) { poly.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); }
    };
    path(); g.fillStyle = body; g.fill();
    g.save(); path(); g.clip();
    const chain = (f: number) => { g.beginPath(); for (let i = 0; i < up.length; i++) { const x = up[i][0] + (lo[i][0] - up[i][0]) * f, y = up[i][1] + (lo[i][1] - up[i][1]) * f; i ? g.lineTo(x, y) : g.moveTo(x, y); } };
    g.lineCap = 'round'; g.lineJoin = 'round';
    // the edges of a water column look darker (grazing rays are refracted away / totally reflected)
    g.strokeStyle = 'rgba(8,62,140,0.55)'; g.lineWidth = Math.max(3, h.yb * 0.16);
    chain(0); g.stroke(); chain(1); g.stroke();
    // the thick, glassy core refracts darker; a specular streak runs along the lit upper side
    g.strokeStyle = 'rgba(12,84,170,0.28)'; g.lineWidth = Math.max(2, h.yb * 0.3); chain(0.55); g.stroke();
    g.strokeStyle = 'rgba(235,248,255,0.55)'; g.lineWidth = Math.max(1.2, h.yb * 0.05); chain(0.22); g.stroke();
    // aeration: the jet whitens only in its lower fall, as turbulence entrains air
    path(); g.fillStyle = air; g.fill();
    // streaks advected with the water (each spans exit times [te, te+len] → it stretches as it accelerates)
    for (const m of this.marks) {
      const t0 = this.t - m.te, t1 = Math.max(0, t0 - m.len * (1 + t0 * 3));
      if (t0 <= 0) continue;
      g.beginPath();
      for (let j = 0; j <= 4; j++) {
        const tau = t1 + (Math.min(t0, tEnd) - t1) * j / 4, a = this.inner(this.slice(h, ox, y0, tau), m.z, m.k);
        j ? g.lineTo(a[0], a[1]) : g.moveTo(a[0], a[1]);
      }
      g.strokeStyle = `rgba(255,255,255,${0.3 + 0.45 * Math.min(1, t0 / this.fall)})`; g.lineWidth = 1.2; g.stroke();
    }
    // aeration: white flecks travelling with the flow in the lower fall
    for (let i = 0; i < 46; i++) {
      const tau = ((i * 0.618 + this.t * 1.7) % 1) * tEnd;
      if (tau < this.fall * 0.4) continue;
      const s = this.slice(h, ox, y0, tau), a = this.inner(s, ((i * 0.73) % 2) - 1, (i * 0.37) % 1);
      g.fillStyle = `rgba(255,255,255,${0.25 + 0.5 * tau / this.fall})`;
      g.beginPath(); g.ellipse(a[0], a[1], 1.6 + 2 * tau / this.fall, 1, Math.atan2(s.vy, s.vx), 0, 7); g.fill();
    }
    g.restore();
    // free surface leaving the lip (the chord of the brink section) and the jet's edges
    const c0 = this.pt(s0, -h.half, h.yb), c1 = this.pt(s0, h.half, h.yb);
    g.strokeStyle = 'rgba(225,245,255,0.75)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(c0[0], c0[1]); g.lineTo(c1[0], c1[1]); g.stroke();
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 1.5; g.beginPath(); up.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke();
    g.strokeStyle = 'rgba(230,245,255,0.45)'; g.lineWidth = 1; g.beginPath(); lo.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke();
  }

  /** drops drawn with their motion blur (a 1/90 s streak along the velocity) */
  private drawDrops(g: CanvasRenderingContext2D, list: Drop[]) {
    g.lineCap = 'round';
    for (const d of list) {
      const bl = 1 / 90;
      g.strokeStyle = 'rgba(225,242,255,0.85)'; g.lineWidth = d.r * 1.6;
      g.beginPath(); g.moveTo(d.x - d.vx * bl, d.y - d.vy * bl); g.lineTo(d.x, d.y); g.stroke();
    }
  }

  /** under water: the air sheath dragged down by the jet (its real entry width), opening into the bubble plume */
  private drawPlume(g: CanvasRenderingContext2D) {
    if (this.flow < 0.03) return;
    const depth = (this.H - this.yP) * 0.55, ang = Math.atan2(this.vyi, this.vxi), hw = this.hw;
    const s = this.surfaceY(this.xi);
    g.save();
    g.translate(this.xi, s); g.rotate(ang - Math.PI / 2);
    const L = depth / Math.max(0.3, Math.sin(ang)), wdt = Math.max(hw * 2.2, L * 0.28) * (0.9 + 0.1 * Math.sin(this.t * 7));
    const gr = g.createLinearGradient(0, 0, 0, L);
    gr.addColorStop(0, `rgba(240,250,255,${0.75 * this.flow})`); gr.addColorStop(0.18, `rgba(225,243,255,${0.45 * this.flow})`);
    gr.addColorStop(0.55, `rgba(200,232,255,${0.2 * this.flow})`); gr.addColorStop(1, 'rgba(200,232,255,0)');
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(-hw, 0); g.quadraticCurveTo(-wdt, L * 0.6, 0, L); g.quadraticCurveTo(wdt, L * 0.6, hw, 0); g.closePath(); g.fill();
    g.restore();
  }

  /**
   * At the surface: the churned collar of white water hugging the jet over its real entry width (more on the
   * downstream side, where the jet's horizontal momentum carries it), flickering as air pockets break.
   */
  private drawEntry(g: CanvasRenderingContext2D) {
    if (this.flow < 0.03) return;
    const { xi, hw, flow } = this, s = this.surfaceY(xi), f30 = Math.floor(this.t * 24);
    const wg = g.createRadialGradient(xi - hw * 0.6, s, 0, xi - hw * 0.6, s, hw * 3.2);
    wg.addColorStop(0, `rgba(255,255,255,${0.7 * flow})`); wg.addColorStop(0.45, `rgba(240,250,255,${0.35 * flow})`); wg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = wg; g.beginPath(); g.ellipse(xi - hw * 0.6, s + 1, hw * 3.2, Math.max(4, hw * 0.45), 0, 0, 7); g.fill();
    for (let i = 0; i < 34; i++) {
      const a = hash(i * 7.1 + f30 * 0.37), b = hash(i * 3.3 + f30 * 1.13), c = hash(i * 1.7 + f30 * 2.9);
      const x = xi + (a * 2 - 1) * hw * 1.5 - b * hw * 1.4, y = this.surfaceY(x) - c * hw * 0.55;
      const r = (1.5 + b * 3.5) * (0.6 + 0.4 * flow) * Math.min(1.6, hw / 8);
      g.fillStyle = `rgba(255,255,255,${(0.35 + 0.5 * c) * flow})`;
      g.beginPath(); g.ellipse(x, y, r * 1.3, r, 0, 0, 7); g.fill();
    }
  }

  private drawBubbles(g: CanvasRenderingContext2D) {
    for (const b of this.bubs) {
      const a = Math.min(1, b.age * 4) * 0.8;
      g.strokeStyle = `rgba(235,248,255,${a})`; g.lineWidth = b.r > 3 ? 1.2 : 0.9;
      g.beginPath(); g.ellipse(b.x, b.y, b.r * (1 + Math.sin(b.ph) * 0.08 * (b.r > 3 ? 2 : 0)), b.r, 0, 0, 7); g.stroke();
      if (b.r > 1.6) { g.fillStyle = `rgba(255,255,255,${a})`; g.beginPath(); g.arc(b.x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.28, 0, 7); g.fill(); }
    }
  }

  private drawFoam(g: CanvasRenderingContext2D) {
    for (const f of this.foam) {
      const a = Math.min(1, f.life * 3) * (1 - f.life / f.max);
      const y = this.surfaceY(f.x);
      g.fillStyle = `rgba(255,255,255,${0.8 * a})`;
      g.beginPath(); g.ellipse(f.x, y - 0.5, f.r * 1.6, f.r * 0.55, 0, 0, 7); g.fill();
    }
  }

  private drawMist(g: CanvasRenderingContext2D) {
    if (this.flow < 0.03) return;
    const s = this.surfaceY(this.xi), m = g.createRadialGradient(this.xi - 10, s - 18, 0, this.xi - 10, s - 18, 90);
    m.addColorStop(0, `rgba(255,255,255,${0.18 * this.flow})`); m.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = m; g.fillRect(this.xi - 110, s - 110, 220, 120);
  }

  /** a tap on the pool */
  poke(x: number, y: number) { if (Math.abs(y - this.yP) < 70) this.wave.splash(x, 420, 30); }
}
