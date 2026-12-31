/**
 * BroLegends: die gemalten Bilder für Fähigkeiten, Gegenstände, Elemente und Zustände (Bildbestellung,
 * docs/brolegends-bildbestellung.md). Tom malt sie selbst; `werkzeug/brolegends-bilder.sh` legt sie als WebP nach
 * `bilder/<gruppe>/<name>.webp`. Fehlt ein Bild, zeigt `Siegel` das gezeichnete Zeichen aus `Zeichen.tsx`.
 */

export type Bildgruppe = 'elemente' | 'faehigkeiten' | 'gegenstaende' | 'zustaende';

const DATEIEN = import.meta.glob('./bilder/**/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

/** Die Adresse eines gemalten Bilds, oder `null`, solange es noch nicht geliefert ist. */
export function bildUrl(gruppe: Bildgruppe, name: string): string | null {
  return DATEIEN[`./bilder/${gruppe}/${name}.webp`] ?? null;
}

/**
 * Die großen Bilder für Start, Laden und Ende (Bildbestellung 3, 14.12.2026), etwa `titel-hoch` oder `sieg`.
 * Sie liegen unter `bilder/kunst/` und sind nicht quadratisch; bis sie da sind, malt `Bildschirme.tsx` selbst.
 */
export function kunstUrl(name: string): string | null {
  return DATEIEN[`./bilder/kunst/${name}.webp`] ?? null;
}

/**
 * Die Bilder der Karte (18.12.2026, mit Higgsfield erzeugt): Kacheln für den Boden, das Runensiegel, die
 * Basisplatte und das Panorama. Sie liegen unter `bilder/karte/`; `werkzeug/brolegends-kartenbilder.py` baut sie
 * aus den Originalen. Die Bühne lädt sie über `buehne/kartenbilder.ts`.
 */
export function kartenUrl(name: string): string | null {
  return DATEIEN[`./bilder/karte/${name}.webp`] ?? null;
}

/**
 * Die Bilder für Effekte, Wesen und Vasallen (19.12.2026, mit Higgsfield erzeugt): Bögen mit Leuchtteilchen,
 * Brocken, Runensiegeln und kleinen Wesen, dazu Wappen, Stahl und Rinde. Sie liegen unter `bilder/effekte/`;
 * `werkzeug/brolegends-effektbilder.py` baut sie aus den Originalen. Welches Feld eines Bogens was zeigt, steht
 * in `buehne/effektbilder.ts`.
 */
export function effektUrl(name: string): string | null {
  return DATEIEN[`./bilder/effekte/${name}.webp`] ?? null;
}

/** Wie viele Bilder schon da sind — für die Bildbestellung und den Test. */
export const bilderDa = (): number => Object.keys(DATEIEN).length;
