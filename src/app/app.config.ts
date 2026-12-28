import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { provideRouter, withInMemoryScrolling, withNavigationErrorHandler, withPreloading } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideTranslateService } from '@ngx-translate/core';
import { TranslateLoader } from '@ngx-translate/core';
import { BundledTranslateLoader } from './core/i18n/bundled-translate-loader';

import { PreloadPages, recoverNavigation } from './core/resilience/page-loading';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes, withInMemoryScrolling({ scrollPositionRestoration: 'enabled', anchorScrolling: 'enabled' }),
      withPreloading(PreloadPages), withNavigationErrorHandler(recoverNavigation)),
    provideHttpClient(),
    provideTranslateService({
      lang: 'fr',
      loader: { provide: TranslateLoader, useClass: BundledTranslateLoader }
    })
  ]
};
