/** Wie schnell sich die Kamera mit Maus und Controller dreht, auf diesem Gerät gemerkt. Für den Finger gilt es nicht: Dort klebt das Bild am Daumen. */
import { useSyncExternalStore } from 'react';

const ABLAGE = 'schuhkarton-kameratempo';
/** Stufen des Reglers. Jede ist ein Viertel schneller als die davor. */
export const TEMPO = { von: 1, bis: 9, vorgabe: 5 } as const;

const hoerer = new Set<() => void>();
let stufe: number | null = null;

const gueltig = (n: number): number => (Number.isFinite(n) ? Math.min(TEMPO.bis, Math.max(TEMPO.von, Math.round(n))) : TEMPO.vorgabe);
export function holeTempo(): number {
  if (stufe === null) {
    let da: string | null = null;
    try { da = localStorage.getItem(ABLAGE); } catch { /* Ohne Ablage gilt die Voreinstellung. */ }
    stufe = da ? gueltig(Number(da)) : TEMPO.vorgabe;
  }
  return stufe;
}
export function setzeTempo(neu: number): void {
  stufe = gueltig(neu);
  try { localStorage.setItem(ABLAGE, String(stufe)); } catch { /* Dann gilt es bis zum Neuladen. */ }
  for (const h of hoerer) h();
}
/** Damit wird jede Drehung mit Maus oder Stick malgenommen; bei der Voreinstellung 1. */
export const tempoFaktor = (): number => 1.25 ** (holeTempo() - TEMPO.vorgabe);
export const useTempo = (): number => useSyncExternalStore((h) => { hoerer.add(h); return () => { hoerer.delete(h); }; }, holeTempo, () => TEMPO.vorgabe);
/** Nur für Tests. */
export const vergissTempo = (): void => { stufe = null; };
