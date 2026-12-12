import { Injectable } from '@angular/core';
import { TranslateLoader, TranslationObject } from '@ngx-translate/core';
import { Observable, from } from 'rxjs';

/**
 * Translations are bundled as lazy JS chunks (one per language) instead of being fetched as
 * /assets/i18n/*.json. Chunk names carry a content hash, so a release can never be shown with an
 * older translation file still sitting in the visitor's browser cache (that left raw keys on screen).
 * Only the chosen language is downloaded; the initial bundle is unchanged.
 */
@Injectable()
export class BundledTranslateLoader implements TranslateLoader {
  getTranslation(lang: string): Observable<TranslationObject> {
    const load = (): Promise<{ default: TranslationObject }> => {
      switch (lang) {
        case 'en': return import('../../../assets/i18n/en.json');
        case 'ar': return import('../../../assets/i18n/ar.json');
        case 'zh': return import('../../../assets/i18n/zh.json');
        default: return import('../../../assets/i18n/fr.json');
      }
    };
    return from(load().then(m => m.default));
  }
}
