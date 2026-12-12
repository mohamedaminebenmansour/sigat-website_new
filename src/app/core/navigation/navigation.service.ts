import { Injectable } from '@angular/core';
import { NavigationLink, LanguageOption, SupportedLang } from './navigation.model';

export const NAV_LINKS: NavigationLink[] = [
  { path: '/home', label: 'nav_home' },
  { path: '/expertise', label: 'nav_expertise' },
  { path: '/projects', label: 'nav_projects' },
  { path: '/hse', label: 'nav_hse' },
  { path: '/partnerships', label: 'nav_partnerships', isCta: true },
  { path: '/careers', label: 'nav_careers' },
  { path: '/media', label: 'nav_media' },
  { path: '/contact', label: 'nav_contact' }
];

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'fr', label: 'FR' },
  { code: 'en', label: 'EN' },
  { code: 'ar', label: 'عر' },
  { code: 'zh', label: '中文' }
];

@Injectable({ providedIn: 'root' })
export class NavigationService {
  readonly navLinks = NAV_LINKS;
  readonly languages = SUPPORTED_LANGUAGES;
}
