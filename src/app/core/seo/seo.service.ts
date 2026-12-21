import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Meta, Title } from '@angular/platform-browser';
import { NavigationEnd, Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { filter } from 'rxjs';
import type { Project } from '../models/project.model';

/** The one public address (https + www); http and the bare domain 301 here (public/.htaccess). */
export const SITE_ORIGIN = 'https://www.sigatbusiness.com';

/** Site languages and their hreflang codes. French is the default (no ?lang in its address). */
export const SEO_LANGS = [
  { code: 'fr', hreflang: 'fr' },
  { code: 'en', hreflang: 'en' },
  { code: 'ar', hreflang: 'ar' },
  { code: 'zh', hreflang: 'zh-Hans' },
] as const;

/** Public address of a page in a language: /home is served at the root, ?lang= for en/ar/zh. */
export function pageUrl(path: string, lang: string): string {
  const p = path === '/' || path === '/home' ? '/' : path;
  return SITE_ORIGIN + p + (lang && lang !== 'fr' ? `?lang=${lang}` : '');
}

const PAGES = ['home', 'about', 'expertise', 'projects', 'hse', 'partnerships', 'careers', 'legal', 'contact', 'media'];

/**
 * Per-page <title>, meta description and Open Graph tags, in the active language.
 * Keys: seo_<page>_t / seo_<page>_d (fr/en/ar/zh.json). Unknown pages fall back to home.
 * Call `init()` once (main layout).
 */
@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly router = inject(Router);
  private readonly i18n = inject(TranslateService);
  private readonly doc = inject(DOCUMENT);
  /** Project list, loaded lazily the first time a /projects/:id page is opened (keeps it out of the initial bundle). */
  private projects?: Project[];
  private started = false;

  init(destroyRef: DestroyRef): void {
    if (this.started) return;
    this.started = true;
    this.router.events.pipe(filter(e => e instanceof NavigationEnd), takeUntilDestroyed(destroyRef)).subscribe(() => this.apply());
    this.i18n.onLangChange.pipe(takeUntilDestroyed(destroyRef)).subscribe(() => this.apply());
    this.apply();
  }

  private apply(): void {
    const seg = this.router.url.split(/[?#]/)[0].split('/')[1] || 'home';
    const page = PAGES.includes(seg) ? seg : 'home';
    const path = this.router.url.split(/[?#]/)[0];
    const lang = this.i18n.getCurrentLang() ?? 'fr';
    // the home page lives at the domain root; each language has its own address (?lang=en, French has none)
    const url = pageUrl(path, lang);
    this.setLink('canonical', url);
    for (const l of SEO_LANGS) this.setLink('alternate', pageUrl(path, l.code), l.hreflang);
    this.setLink('alternate', pageUrl(path, 'fr'), 'x-default');
    this.meta.updateTag({ property: 'og:url', content: url });
    // one trade (/expertise/:slug): its own title + description (exp_<slug>_title / _desc)
    const trade = page === 'expertise' ? path.split('/')[2]?.replace(/-/g, '_') : '';
    // one project (/projects/:id): its name + the kind of works, described by its overview
    const id = page === 'projects' ? Number(path.split('/')[2]) : NaN;
    if (id && !this.projects) {
      import('../services/mock-data.service').then(m => { this.projects = new m.MockDataService().getProjects(); this.apply(); });
      return;
    }
    const project = id ? this.projects?.find(p => p.id === id) : undefined;
    const [tk, dk] = trade ? [`exp_${trade}_title`, `exp_${trade}_desc`]
      : project ? [`pj_work_${project.work ?? 'supply'}`, project.content?.overviewKey ?? 'seo_projects_d']
      : [`seo_${page}_t`, `seo_${page}_d`];
    this.i18n.get([tk, dk, 'seo_trade_suffix']).subscribe(tr => {
      const where = project?.governorate ? `${project.title}, ${project.governorate}` : project?.title;
      const t = project ? `${where} – ${tr[tk]}` : trade ? `${tr[tk]} – ${tr['seo_trade_suffix']}` : tr[tk], d = tr[dk];
      const full = page === 'home' || /SIGAT/.test(t) ? t : `${t} | SIGAT`;
      this.title.setTitle(full);
      this.meta.updateTag({ name: 'description', content: d });
      this.meta.updateTag({ property: 'og:title', content: full });
      this.meta.updateTag({ property: 'og:description', content: d });
      this.meta.updateTag({ property: 'og:locale', content: lang === 'ar' ? 'ar_TN' : lang === 'en' ? 'en_US' : lang === 'zh' ? 'zh_CN' : 'fr_TN' });
    });
  }

  /**
   * <link rel="canonical"> tells Google which address is the real one for this page;
   * <link rel="alternate" hreflang> lists the same page in the other languages.
   */
  private setLink(rel: 'canonical' | 'alternate', url: string, hreflang?: string): void {
    const sel = hreflang ? `link[rel="alternate"][hreflang="${hreflang}"]` : `link[rel="${rel}"]`;
    let link = this.doc.head.querySelector<HTMLLinkElement>(sel);
    if (!link) {
      link = this.doc.createElement('link');
      link.rel = rel;
      if (hreflang) link.hreflang = hreflang;
      this.doc.head.appendChild(link);
    }
    link.href = url;
  }
}
