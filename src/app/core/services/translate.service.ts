import { Injectable } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import type { SupportedLang } from '../navigation/navigation.model';

@Injectable({
  providedIn: 'root'
})
export class AppTranslateService {
  constructor(private translate: TranslateService) {
    // The default language ('fr') is set via provideTranslateService config.
    // Switch to it explicitly and set HTML attributes.
    // ?lang=ar in the URL wins (shareable), then the visitor's last choice, then French
    const lang = AppTranslateService.initialLang();
    this.translate.use(lang);
    this.setHtmlAttributes(lang);
  }

  private static initialLang(): SupportedLang {
    const ok = (v: string | null): v is SupportedLang => v === 'fr' || v === 'en' || v === 'ar' || v === 'zh';
    if (typeof window === 'undefined') return 'fr';
    const q = new URLSearchParams(window.location.search).get('lang');
    if (ok(q)) return q;
    try { const saved = localStorage.getItem('sigat-lang'); if (ok(saved)) return saved; } catch { /* storage blocked */ }
    return 'fr';
  }

  /**
   * Switch the active language and update HTML attributes for RTL/LTR support.
   * @param lang Language code: 'fr', 'en', 'ar' or 'zh'
   */
  switchLanguage(lang: SupportedLang): void {
    this.translate.use(lang);
    this.setHtmlAttributes(lang);
    try { localStorage.setItem('sigat-lang', lang); } catch { /* storage blocked: the choice lasts for this visit */ }
  }

  /**
   * Get the current active language as a plain string.
   */
  getCurrentLang(): string {
    return this.translate.getCurrentLang() ?? 'fr';
  }

  /**
   * Set dir and lang attributes on the <html> element.
   * Arabic uses RTL; French, English and Chinese use LTR.
   */
  private setHtmlAttributes(lang: string): void {
    const htmlElement = document.documentElement;

    if (lang === 'ar') {
      htmlElement.dir = 'rtl';
      htmlElement.lang = 'ar';
    } else {
      htmlElement.dir = 'ltr';
      htmlElement.lang = lang === 'zh' ? 'zh-Hans' : lang; // 'fr', 'en' or Simplified Chinese
    }
  }
}
