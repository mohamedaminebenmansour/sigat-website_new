/**
 * Leaflet's stylesheet is built as its own file (`leaflet.css`, see angular.json
 * `"inject": false`) so it stays out of the initial bundle. The map loads it once,
 * the first time a map is about to be shown, and waits for it before drawing.
 */
let pending: Promise<void> | null = null;

export function loadLeafletCss(): Promise<void> {
  if (pending) return pending;
  if (typeof document === 'undefined') return Promise.resolve();
  pending = new Promise<void>((resolve) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'leaflet.css'; // relative to <base href>, so it also works on GitHub Pages
    link.onload = () => resolve();
    link.onerror = () => resolve(); // draw the map anyway rather than leave a blank box
    document.head.appendChild(link);
  });
  return pending;
}
