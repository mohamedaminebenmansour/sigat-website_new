import {
  AfterViewInit, Component, ElementRef, OnDestroy, QueryList, ViewChild, ViewChildren, inject, input
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { HydroTicker } from '../../../shared/hydro/hydro-ticker.service';
import { PipeRun, prepCanvas } from '../../../shared/hydro/pipe-flow';

const V_MAX = 420;   // px/s ≈ 2.5 m/s: fastest filling front
const Q_TAP = 38;    // px/s of main velocity drawn off by each open branch
const STRIP = 48;    // canvas width round the main (px)

/**
 * EXPERTISE SCOPE — one trade's scope of works as service connections on a main.
 *
 * A straight vertical glass main (shared PipeRun engine) runs down the inline-start
 * side of the list; each scope line hangs on a tee with a short branch and a gate valve.
 * Scrolling sets where the front should be (62 % of the viewport); the front gets there
 * at a finite filling speed. When it passes a tee the valve turns and the branch fills;
 * every open branch draws Q_TAP off the main, so the velocity steps down tee after tee
 * (continuity) and the dead end below the last open branch stands still.
 */
@Component({
  selector: 'app-expertise-scope',
  standalone: true,
  imports: [TranslatePipe],
  template: `
    <div #box class="xd-sc">
      <canvas #cv class="xd-sc__cv" aria-hidden="true"></canvas>
      <ol class="xd-sc__list">
        @for (k of items(); track k; let i = $index) {
          <li #row class="xd-sc__row">
            <span class="xd-sc__tee" aria-hidden="true"><i></i></span>
            <span class="xd-sc__valve" aria-hidden="true">
              <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4" /><circle cx="12" cy="12" r="2.4" class="hub" /></svg>
            </span>
            <div class="xd-sc__card">
              <span class="xd-sc__ico" aria-hidden="true"><i class="fa-solid {{ icons()[i] || 'fa-droplet' }}"></i></span>
              <span class="xd-sc__num">{{ (i + 1).toString().padStart(2, '0') }}</span>
              <h3>{{ k | translate }}</h3>
            </div>
          </li>
        }
      </ol>
    </div>
  `
})
export class ExpertiseScopeComponent implements AfterViewInit, OnDestroy {
  private readonly ticker = inject(HydroTicker);
  readonly items = input.required<string[]>();
  readonly icons = input<string[]>([]);
  @ViewChild('box', { static: true }) box!: ElementRef<HTMLElement>;
  @ViewChild('cv', { static: true }) cv!: ElementRef<HTMLCanvasElement>;
  @ViewChildren('row') rows!: QueryList<ElementRef<HTMLElement>>;

  private run?: PipeRun;
  private key = '';
  private taps: number[] = [];   // tee positions (arclength = y on a straight main)
  private front = 0;
  private vf = 0;
  private H = 0; private X = 0;
  private off?: () => void;

  ngAfterViewInit(): void {
    this.off = this.ticker.register(this.box.nativeElement, dt => this.tick(dt));
  }

  ngOnDestroy(): void { this.off?.(); }

  private layout(): void {
    const box = this.box.nativeElement.getBoundingClientRect();
    const rows = this.rows.map(r => r.nativeElement.getBoundingClientRect());
    const key = rows.map(r => Math.round(r.top - box.top)).join(',') + '|' + Math.round(box.width) + 'x' + Math.round(box.height);
    if (!rows.length || key === this.key) return;
    this.key = key;
    const rtl = document.documentElement.dir === 'rtl';
    const gut = parseFloat(getComputedStyle(this.box.nativeElement).getPropertyValue('--xd-main')) || 22;
    this.X = rtl ? box.width - gut : gut;
    // tees at the centre of each row's card
    this.taps = rows.map(r => r.top - box.top + r.height / 2);
    // the main ends just past the last tee in a blind flange (a capped dead end)
    this.H = Math.min(box.height, this.taps[this.taps.length - 1] + 26);
    const run = new PipeRun([{ x: this.X, y: 0 }, { x: this.X, y: this.H }], { r: 6, wall: 2.6 });
    run.u = s => {
      let n = 0;
      for (const t of this.taps) if (t >= s && t <= this.front) n++;
      return Math.max(0, this.vf) + n * Q_TAP;
    };
    this.front = Math.min(this.front, run.len);
    run.step(0, this.front);
    this.run = run;
  }

  private tick(dt: number): void {
    this.layout();
    const run = this.run;
    if (!run) return;
    const box = this.box.nativeElement.getBoundingClientRect();
    const target = Math.max(0, Math.min(run.len, window.innerHeight * 0.62 - box.top));
    if (dt > 0) {
      const want = Math.max(-V_MAX, Math.min(V_MAX, (target - this.front) * 4));
      this.vf += (want - this.vf) * Math.min(1, dt * 5);
      this.front = Math.max(0, Math.min(run.len, this.front + this.vf * dt));
    } else { this.front = target; this.vf = 0; }
    run.step(dt, this.front);

    const top = Math.max(0, -box.top - 24), bot = Math.min(this.H + 8, window.innerHeight - box.top + 24);
    if (bot > top) {
      const cv = this.cv.nativeElement;
      // only a narrow strip round the main is drawn
      const x0 = Math.round(this.X - STRIP / 2);
      cv.style.transform = `translate(${x0}px, ${top.toFixed(0)}px)`;
      const ctx = prepCanvas(cv, STRIP, Math.ceil(bot - top), 1.75);
      if (ctx) {
        ctx.translate(-x0, -top); run.draw(ctx);
        // blind flange + bolts
        ctx.fillStyle = '#2a73c9'; ctx.fillRect(this.X - 13, this.H - 1, 26, 6);
        ctx.fillStyle = '#c9d6e2'; ctx.fillRect(this.X - 10, this.H + 1, 3, 2); ctx.fillRect(this.X + 7, this.H + 1, 3, 2);
      }
    }
    this.rows.forEach((r, k) => r.nativeElement.classList.toggle('is-wet', this.front > 4 && this.front >= this.taps[k] - 2));
  }
}
