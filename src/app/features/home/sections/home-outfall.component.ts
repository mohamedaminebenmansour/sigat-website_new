import { AfterViewInit, Component, ElementRef, OnDestroy, ViewChild, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { HydroTicker } from '../../../shared/hydro/hydro-ticker.service';
import { Box, OutfallEngine } from './outfall-engine';

/**
 * HOME · LAST CHAPTER — the outfall: where SIGAT's water arrives.
 * A PE100 gravity main (pipe only, owner's request: no concrete) discharges as a free jet into the pool
 * (physics in outfall-engine.ts). The outlet is placed from the measured copy so the jet lands under
 * "start a project"; hovering / focusing it opens the flow further. The pool's deep colour (#0b4c91) goes to the footer.
 */
@Component({
  selector: 'app-home-outfall',
  standalone: true,
  imports: [RouterLink, TranslatePipe],
  template: `
    <section #sec class="ho" id="ch-outfall" data-chapter="06" aria-labelledby="ho-title">
      <div #copy class="ho__copy">
        <p class="hx-eyebrow">{{ 'hx_out_kicker' | translate }}</p>
        <h2 #ttl id="ho-title" class="hx-h2 hx-display">{{ 'hx_tap_title' | translate }}</h2>
        <p #lead class="ho__lead">{{ 'hx_tap_text' | translate }}</p>
        <div #ctas class="ho__ctas">
          <a #go routerLink="/contact" [queryParams]="{ type: 'client' }" class="hx-btn hx-btn--primary"
             (mouseenter)="demand(true)" (mouseleave)="demand(false)" (focus)="demand(true)" (blur)="demand(false)">
            {{ 'hx_tap_cta' | translate }} <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
          </a>
          <a routerLink="/partnerships" class="ho__ghost">{{ 'hx_tap_partner' | translate }}</a>
        </div>
      </div>
      <div class="ho__scene" (pointerdown)="poke($event)">
        <canvas #cv aria-hidden="true"></canvas>
      </div>
    </section>
  `
})
export class HomeOutfallComponent implements AfterViewInit, OnDestroy {
  private readonly ticker = inject(HydroTicker);
  @ViewChild('sec', { static: true }) sec!: ElementRef<HTMLElement>;
  @ViewChild('cv', { static: true }) cv!: ElementRef<HTMLCanvasElement>;
  @ViewChild('copy', { static: true }) copy!: ElementRef<HTMLElement>;
  @ViewChild('ttl', { static: true }) ttl!: ElementRef<HTMLElement>;
  @ViewChild('lead', { static: true }) lead!: ElementRef<HTMLElement>;
  @ViewChild('ctas', { static: true }) ctas!: ElementRef<HTMLElement>;
  @ViewChild('go', { static: true }) go!: ElementRef<HTMLElement>;
  private engine?: OutfallEngine;
  private off?: () => void;
  private ro?: ResizeObserver;

  ngAfterViewInit(): void {
    const cv = this.cv.nativeElement, box = cv.parentElement!;
    this.engine = new OutfallEngine(cv, this.ticker.reducedMotion);
    const fit = () => {
      this.engine?.resize(box.clientWidth, box.clientHeight);
      const c = cv.getBoundingClientRect();
      const rel = (el: HTMLElement): Box => { const r = el.getBoundingClientRect(); return { x: r.left - c.left, y: r.top - c.top, w: r.width, h: r.height }; };
      const btns = Array.from(this.ctas.nativeElement.children) as HTMLElement[];
      this.engine?.layout([rel(this.ttl.nativeElement), rel(this.lead.nativeElement), ...btns.map(rel)], rel(this.go.nativeElement));
    };
    fit();
    this.ro = new ResizeObserver(fit); this.ro.observe(box); this.ro.observe(this.copy.nativeElement);
    document.fonts?.ready.then(fit);
    this.off = this.ticker.register(this.sec.nativeElement, dt => this.engine?.frame(dt));
  }

  ngOnDestroy(): void { this.off?.(); this.ro?.disconnect(); }

  demand(open: boolean): void { this.engine?.setDemand(open); }

  poke(e: PointerEvent): void {
    const r = this.cv.nativeElement.getBoundingClientRect();
    this.engine?.poke(e.clientX - r.left, e.clientY - r.top);
  }
}
