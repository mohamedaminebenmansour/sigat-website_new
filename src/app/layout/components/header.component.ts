import { Component, ElementRef, HostListener, ViewChild, computed, inject, output, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { TranslatePipe } from '@ngx-translate/core';
import { AppTranslateService } from '../../core/services/translate.service';
import { NAV_LINKS, SUPPORTED_LANGUAGES } from '../../core/navigation/navigation.service';
import { SearchHit, SearchKind, SiteSearchService, norm } from '../../core/search/site-search.service';

/** Primary links shown in the bar; the rest live under "Plus" and in the mobile menu. */
const PRIMARY = ['/home', '/about', '/expertise', '/projects', '/contact'];
const MORE_ICON: Record<string, string> = { '/hse': 'fa-helmet-safety', '/partnerships': 'fa-handshake', '/careers': 'fa-user-plus', '/media': 'fa-photo-film' };

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, TranslatePipe],
  styles: [`
    .sky { background: linear-gradient(180deg, #1565d8 0%, #2f8de8 55%, #6cc0f5 100%); }
    .nl { position: relative; }
    .nl::after { content: ''; position: absolute; left: 12px; right: 12px; bottom: 4px; height: 2px; background: #fff;
                 transform: scaleX(0); transition: transform .25s; }
    .nl:hover::after, .nl.active::after, .nl[aria-expanded="true"]::after { transform: scaleX(1); }
  `],
  template: `
    <header class="sky fixed inset-x-0 top-0 z-50 overflow-visible shadow-lg shadow-blue-950/25 transition-[height] duration-300"
            [style.height.px]="isScrolled() ? 64 : 74">
      <div class="container relative mx-auto flex h-full items-center gap-6 px-4">
        <a routerLink="/home" aria-label="SIGAT" class="shrink-0 drop-shadow">
          <img src="assets/media/logo/sigatlogo-white-trim.png" alt="SIGAT — Société Internationale des Grands Travaux"
               class="block w-auto transition-[height] duration-300" [style.height.px]="isScrolled() ? 46 : 56" />
        </a>

        <nav class="ml-auto hidden items-center gap-1 lg:flex">
          @for (link of primary; track link.path) {
            <a [routerLink]="link.path" routerLinkActive="active"
               class="nl rounded-lg px-3 py-2 font-serif text-[16px] text-white">{{ link.label | translate }}</a>
          }
          <div class="hd-more-wrap">
            <button type="button" (click)="toggleMore()" [attr.aria-expanded]="moreOpen()" aria-haspopup="true"
                    class="nl rounded-lg px-3 py-2 font-serif text-[16px] text-white">
              {{ 'nav_more' | translate }} <i class="fa-solid fa-chevron-down hd-more__chev" [class.is-up]="moreOpen()" aria-hidden="true"></i>
            </button>
            <div class="hd-panel hd-more" [class.is-open]="moreOpen()" role="menu">
              @for (link of secondary; track link.path) {
                <a [routerLink]="link.path" routerLinkActive="is-active" (click)="moreOpen.set(false)" class="hd-more__link" role="menuitem" [tabindex]="moreOpen() ? 0 : -1">
                  <span class="hd-ico"><i class="fa-solid {{ moreIcon(link.path) }}" aria-hidden="true"></i></span>
                  <span class="hd-more__label">{{ link.label | translate }}</span>
                  <span class="hd-drop" aria-hidden="true"></span>
                </a>
              }
            </div>
          </div>
        </nav>

        <!-- site search + language -->
        <div class="hd-search hidden lg:flex" [class.is-focus]="focused()">
          <i class="fa-solid fa-magnifying-glass hd-search__ico" aria-hidden="true"></i>
          <input #box type="search" [placeholder]="'nav_search' | translate" [attr.aria-label]="'nav_search' | translate"
                 role="combobox" aria-autocomplete="list" [attr.aria-expanded]="open()" aria-controls="hd-results"
                 [attr.aria-activedescendant]="open() && active() >= 0 ? 'hd-r-' + active() : null"
                 [value]="query()" (input)="onSearch($event)" (keydown)="onKey($event)" (focus)="onFocus()" (blur)="onBlur()">
          @if (!query()) { <kbd class="hd-kbd" aria-hidden="true">/</kbd> }

          @if (open()) {
            <div id="hd-results" class="hd-panel hd-results is-open" role="listbox">
              @if (hits().length) {
                @for (g of groups(); track g.kind) {
                  <p class="hd-group">{{ 'search_' + g.kind | translate }}</p>
                  @for (h of g.items; track h.hit.path + h.hit.title) {
                    <a [id]="'hd-r-' + h.i" role="option" [attr.aria-selected]="h.i === active()" class="hd-hit" [class.is-active]="h.i === active()"
                       [routerLink]="h.hit.path" [queryParams]="h.hit.query ?? null" (mousedown)="$event.preventDefault()" (click)="pick(h.hit)" (mouseenter)="active.set(h.i)">
                      <span class="hd-ico"><i class="fa-solid {{ h.hit.icon }}" aria-hidden="true"></i></span>
                      <span class="hd-hit__txt">
                        <span class="hd-hit__t">@for (part of mark(h.hit.title); track $index) { @if (part.m) { <mark>{{ part.t }}</mark> } @else { {{ part.t }} } }</span>
                        @if (h.hit.sub) { <span class="hd-hit__s">{{ h.hit.sub }}</span> }
                      </span>
                      <i class="fa-solid fa-arrow-right hd-hit__go" aria-hidden="true"></i>
                    </a>
                  }
                }
                <p class="hd-hint" aria-hidden="true"><kbd>↑</kbd><kbd>↓</kbd> {{ 'search_hint_nav' | translate }} · <kbd>↵</kbd> {{ 'search_hint_open' | translate }} · <kbd>Esc</kbd></p>
              } @else {
                <div class="hd-none">
                  <p>{{ 'search_none' | translate }} « {{ query() }} »</p>
                  <a routerLink="/contact" (mousedown)="$event.preventDefault()" (click)="pick(null)" class="hd-none__cta">{{ 'search_none_cta' | translate }} <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a>
                </div>
              }
            </div>
          }
        </div>

        <div class="hd-lang-wrap hidden lg:block">
          <button type="button" class="hd-lang" (click)="toggleLang()" [attr.aria-expanded]="langOpen()" aria-haspopup="true" [attr.aria-label]="'nav_language' | translate">
            <i class="fa-solid fa-globe" aria-hidden="true"></i><span>{{ langLabel() }}</span><i class="fa-solid fa-chevron-down hd-more__chev" [class.is-up]="langOpen()" aria-hidden="true"></i>
          </button>
          <div class="hd-panel hd-langs" [class.is-open]="langOpen()" role="menu">
            @for (l of langNames; track l.code) {
              <button type="button" role="menuitemradio" [attr.aria-checked]="l.code === currentLang" class="hd-langs__opt" [class.is-on]="l.code === currentLang"
                      (click)="setLang(l.code)" [tabindex]="langOpen() ? 0 : -1" [attr.lang]="l.code" [attr.dir]="l.code === 'ar' ? 'rtl' : 'ltr'">
                <span class="hd-langs__code">{{ l.short }}</span><span class="hd-langs__name">{{ l.name }}</span>
                <i class="fa-solid fa-check hd-langs__ok" aria-hidden="true"></i>
              </button>
            }
          </div>
        </div>

        <button class="ml-auto rounded-lg p-2 text-white hover:bg-white/10 lg:hidden" (click)="toggleMobileMenu()" aria-label="Toggle menu">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
      </div>
    </header>
  `
})
export class HeaderComponent {
  readonly mobileMenuToggled = output<void>();
  readonly isScrolled = signal(false);
  readonly moreOpen = signal(false);
  readonly langOpen = signal(false);
  readonly langNames = [
    { code: 'fr' as const, short: 'FR', name: 'Français' },
    { code: 'en' as const, short: 'EN', name: 'English' },
    { code: 'ar' as const, short: 'عر', name: 'العربية' },
    { code: 'zh' as const, short: '中文', name: '简体中文' },
  ];
  readonly query = signal('');
  readonly focused = signal(false);
  readonly hits = signal<SearchHit[]>([]);
  readonly active = signal(-1);
  readonly open = computed(() => this.focused() && this.query().trim().length > 1);
  /** hits grouped by kind, each keeping its flat index for keyboard navigation */
  readonly groups = computed(() => {
    const out: { kind: SearchKind; items: { hit: SearchHit; i: number }[] }[] = [];
    this.hits().forEach((hit, i) => {
      let g = out.find(x => x.kind === hit.kind);
      if (!g) out.push(g = { kind: hit.kind, items: [] });
      g.items.push({ hit, i });
    });
    return out;
  });
  readonly primary = NAV_LINKS.filter(l => PRIMARY.includes(l.path));
  readonly secondary = NAV_LINKS.filter(l => !PRIMARY.includes(l.path));
  readonly languages = SUPPORTED_LANGUAGES;
  currentLang: string;
  @ViewChild('box') box?: ElementRef<HTMLInputElement>;

  private readonly router = inject(Router);
  private readonly search = inject(SiteSearchService);
  private readonly translateService = inject(AppTranslateService);

  constructor() {
    this.currentLang = this.translateService.getCurrentLang();
    // a panel never outlives the page it was opened on
    this.router.events.pipe(filter(e => e instanceof NavigationEnd), takeUntilDestroyed()).subscribe(() => this.closePanels());
  }

  langLabel(): string { return this.langNames.find(l => l.code === this.currentLang)?.short ?? 'FR'; }
  toggleMore(): void { const v = !this.moreOpen(); this.closePanels(); this.moreOpen.set(v); }
  toggleLang(): void { const v = !this.langOpen(); this.closePanels(); this.langOpen.set(v); }
  setLang(code: 'fr' | 'en' | 'ar' | 'zh'): void { this.translateService.switchLanguage(code); this.currentLang = code; this.closePanels(); }
  private closePanels(): void { this.moreOpen.set(false); this.langOpen.set(false); }
  onFocus(): void {
    this.closePanels();
    this.focused.set(true);
    // projects + expertise are fetched on first focus; re-run a query typed before they arrived
    this.search.load().then(() => { if (this.query().trim().length > 1) this.runSearch(this.query()); });
  }

  moreIcon(path: string): string { return MORE_ICON[path] ?? 'fa-circle'; }

  @HostListener('window:scroll', [])
  onWindowScroll(): void {
    this.isScrolled.set(window.scrollY > 24);
    if (this.moreOpen() || this.langOpen()) this.closePanels();   // scrolling away closes the menus
  }

  @HostListener('document:click', ['$event'])
  onDocClick(e: Event): void {
    const t = e.target as HTMLElement;
    if (!t.closest('.hd-more-wrap')) this.moreOpen.set(false);
    if (!t.closest('.hd-lang-wrap')) this.langOpen.set(false);
  }

  /** "/" focuses the search (unless typing in a field); Esc closes the "Plus" menu */
  @HostListener('document:keydown', ['$event'])
  onDocKey(e: KeyboardEvent): void {
    const tag = (e.target as HTMLElement).tagName;
    if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) && !(e.target as HTMLElement).isContentEditable) {
      e.preventDefault(); this.box?.nativeElement.focus();
    }
    if (e.key === 'Escape') this.closePanels();
  }

  onSearch(e: Event): void {
    this.runSearch((e.target as HTMLInputElement).value);
  }

  private runSearch(q: string): void {
    this.query.set(q);
    const hits = q.trim().length > 1 ? this.search.search(q) : [];
    this.hits.set(hits);
    this.active.set(hits.length ? 0 : -1);
  }

  onKey(e: KeyboardEvent): void {
    const n = this.hits().length;
    if (e.key === 'ArrowDown' && n) { e.preventDefault(); this.active.set((this.active() + 1) % n); }
    else if (e.key === 'ArrowUp' && n) { e.preventDefault(); this.active.set((this.active() - 1 + n) % n); }
    else if (e.key === 'Enter') { e.preventDefault(); const h = this.hits()[this.active()]; if (h) this.pick(h); }
    else if (e.key === 'Escape') { this.clear(); this.box?.nativeElement.blur(); }
  }

  pick(h: SearchHit | null): void {
    if (h) this.router.navigate([h.path], { queryParams: h.query ?? {} });
    this.clear();
    this.box?.nativeElement.blur();
  }

  onBlur(): void { setTimeout(() => this.focused.set(false), 120); }

  private clear(): void { this.query.set(''); this.hits.set([]); this.active.set(-1); if (this.box) this.box.nativeElement.value = ''; }

  /** split a title around the first query word it contains (accent-insensitive), for highlighting */
  mark(title: string): { t: string; m: boolean }[] {
    const n = norm(title);
    for (const w of norm(this.query()).split(/\s+/).filter(Boolean)) {
      const i = n.indexOf(w);
      if (i >= 0) return [{ t: title.slice(0, i), m: false }, { t: title.slice(i, i + w.length), m: true }, { t: title.slice(i + w.length), m: false }].filter(p => p.t);
    }
    return [{ t: title, m: false }];
  }


  toggleMobileMenu(): void { this.mobileMenuToggled.emit(); }
}
