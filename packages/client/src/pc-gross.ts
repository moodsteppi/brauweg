/**
 * PC-Zoom: Am PC waechst die Handyspalte mit der Fensterhoehe (`index.html`,
 * CSS-`zoom` auf `<html>`). Fuer fast alles ist das unsichtbar — Layout,
 * Prozent und rem wachsen einfach mit. Drei Dinge nicht, und dafuer gibt es
 * diese Datei:
 *
 *  1. Bildschirmeinheiten (`dvh`, `vw` …) wuerden mitwachsen und die Spalte
 *     ueber das Fenster hinausschieben. Im CSS teilt sie `pc-gross.postcss.ts`
 *     beim Bauen; in Inline-Styles hilft `vh()` unten.
 *  2. Was JS misst und dann als `px` wieder hinschreibt: `getBoundingClientRect`,
 *     `clientX` und `innerHeight` kommen in echten Bildschirmpixeln, ein
 *     gesetztes `left: 100px` landet aber bei 100 × Zoom. Solche Stellen
 *     teilen durch `pcZoom()`. Wer nur vergleicht (Treffer, Abstand), muss
 *     nichts tun — beide Seiten sind dann in derselben Einheit.
 *  3. Zeichenflaechen (`canvas`) bekommen im CSS den Gegen-Zoom und zeichnen
 *     damit in echter Aufloesung statt hochgezogen (styles.css,
 *     `html.pc-gross canvas`).
 */
export function pcZoom(): number {
  if (typeof document === 'undefined') return 1;
  const wert = parseFloat(document.documentElement.style.getPropertyValue('--pc-zoom'));
  return wert > 0 ? wert : 1;
}

/** Bildschirmeinheit als Inline-Style, die den PC-Zoom beruecksichtigt. */
export function vh(anteil: number, einheit: 'vh' | 'dvh' | 'svh' | 'vw' = 'dvh'): string {
  return `calc(${anteil}${einheit} / var(--pc-zoom, 1))`;
}

/**
 * `getBoundingClientRect` in Layout-Pixeln — fuer alles, was gemessen und
 * dann als `left`/`top`/`translate` wieder in den gezoomten Baum geschrieben
 * wird (Kartenfluege, Zuflug). Ohne Zoom genau das Original.
 */
export function rechteckImLayout(el: Element): DOMRect {
  const r = el.getBoundingClientRect();
  const z = pcZoom();
  return z === 1 ? r : new DOMRect(r.x / z, r.y / z, r.width / z, r.height / z);
}
