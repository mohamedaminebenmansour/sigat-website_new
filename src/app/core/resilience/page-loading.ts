import { Injectable } from '@angular/core';
import { NavigationError, PreloadingStrategy, Route } from '@angular/router';
import { Observable, catchError, of, switchMap, timer } from 'rxjs';

/**
 * Every page is a separate file, downloaded when it is first opened. If the hosting fails at that moment
 * (502, lost connection) or a new version replaced the files while the visitor was on the site, the click did
 * nothing at all. Two protections:
 *  1. PreloadPages: once the first page is up, the other pages' files are fetched quietly in the background.
 *  2. recoverNavigation: if a page still cannot load, say so, wait for the server, then open the page afresh.
 */
@Injectable({ providedIn: 'root' })
export class PreloadPages implements PreloadingStrategy {
  preload(_: Route, load: () => Observable<unknown>): Observable<unknown> {
    const net = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (net?.saveData || /2g/.test(net?.effectiveType ?? '')) return of(null);
    return timer(2500).pipe(switchMap(() => load()), catchError(() => of(null)));
  }
}

const TEXT: Record<string, [string, string]> = {
  fr: ['Le serveur ne répond pas. Nouvelle tentative…', 'Page indisponible pour le moment. Réessayez dans quelques minutes.'],
  en: ['The server is not responding. Trying again…', 'This page is unavailable right now. Please try again in a few minutes.'],
  ar: ['الخادم لا يستجيب. جارٍ إعادة المحاولة…', 'الصفحة غير متاحة حالياً. يرجى إعادة المحاولة بعد بضع دقائق.'],
  zh: ['服务器没有响应，正在重试…', '页面暂时无法访问，请几分钟后再试。'],
};
const TRIES = 8;
const EVERY = 2500;                // ms between two attempts
const isFileError = (e: unknown) => /dynamically imported module|module script failed|Loading chunk|Failed to fetch|error loading/i.test(String((e as Error)?.message ?? e));
let attempt = 0;                   // a newer failed click cancels the older wait

function notice(which: 0 | 1 | null): void {
  let el = document.getElementById('net-note');
  if (which === null) { el?.remove(); return; }
  if (!el) {
    el = document.createElement('p');
    el.id = 'net-note'; el.className = 'net-note'; el.setAttribute('role', 'status');
    document.body.append(el);
  }
  el.textContent = (TEXT[document.documentElement.lang.slice(0, 2)] ?? TEXT['fr'])[which];
}

export function recoverNavigation(err: NavigationError): void {
  if (!isFileError(err.error)) { console.error(err.error); return; }
  const me = ++attempt;
  // the same page failed again right after a fresh load: do not loop
  const key = 'sigat-reload', last = (() => { try { return sessionStorage.getItem(key); } catch { return null; } })();
  const [lastUrl, lastAt] = (last ?? '|0').split('|');
  const looped = lastUrl === err.url && Date.now() - +lastAt < 30000;
  notice(looped ? 1 : 0);
  if (looped) { setTimeout(() => me === attempt && notice(null), 8000); return; }
  let n = 0;
  const probe = async (): Promise<void> => {
    if (me !== attempt) return;
    const ok = await fetch(err.url, { cache: 'no-store' }).then(r => r.ok, () => false);
    if (me !== attempt) return;
    if (ok) {
      try { sessionStorage.setItem(key, `${err.url}|${Date.now()}`); } catch { /* storage blocked */ }
      location.assign(err.url);
    } else if (++n < TRIES) setTimeout(probe, EVERY);
    else { notice(1); setTimeout(() => me === attempt && notice(null), 8000); }
  };
  void probe();
}

/** the visitor reached a page: forget any pending retry */
export function navigationDone(): void { attempt++; notice(null); }
