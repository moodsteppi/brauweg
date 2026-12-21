/**
 * PostCSS: Bildschirmeinheiten durch den PC-Zoom teilen.
 *
 * Am PC vergroessert `index.html` die ganze Oberflaeche mit CSS-`zoom` auf
 * `<html>` (siehe `src/pc-gross.ts`). `zoom` multipliziert aber JEDE Laenge,
 * auch `100dvh` — die Bildschirme waeren dann um den Faktor hoeher als das
 * Fenster. Deshalb wird hier beim Bauen jede Bildschirmeinheit in einen
 * Bruch umgeschrieben: `100dvh` → `calc(100dvh / var(--pc-zoom, 1))`. Ohne
 * Zoom (Handy, App, Tablet) ist die Variable nicht gesetzt, und der Bruch
 * teilt durch 1.
 *
 * Nur Deklarationen, keine Medienabfragen: Die messen weiter am echten
 * Fenster, und das war vor dem Zoom genauso.
 */
import type { Plugin } from 'postcss';

const EINHEIT = /(^|[^\w.-])(-?(?:\d+\.?\d*|\.\d+))(dvh|svh|lvh|vh|dvw|svw|lvw|vw|vmin|vmax)\b/g;

export function teileDurchZoom(wert: string): string {
  return wert.replace(EINHEIT, (_g, vor: string, zahl: string, einheit: string) =>
    `${vor}calc(${zahl}${einheit} / var(--pc-zoom, 1))`,
  );
}

export function pcGrossPostcss(): Plugin {
  return {
    postcssPlugin: 'brauweg-pc-gross',
    Declaration(decl) {
      // Schon umgeschrieben (HMR, zweiter Lauf): nicht doppelt teilen.
      if (decl.value.includes('--pc-zoom')) return;
      const neu = teileDurchZoom(decl.value);
      if (neu !== decl.value) decl.value = neu;
    },
  };
}
