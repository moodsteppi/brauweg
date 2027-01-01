import { PerspectiveCamera } from 'three';
/**
 * Gemeinsame Kamera der Kulissen. Gerechnet wird in „Zeilen“ und „Spalten“ eines 390 breiten Handybilds: Horizont auf Zeile 150, Auge 2,58 hoch,
 * also Zeile = 150 + 700 · (2,58 − Höhe) / Abstand. Die Unterkante der Bühne (`.sg-regalbuehne`) liegt auf Zeile 575,5.
 */
export const H = 2.58, F = 700, HORIZONT = 150, UNTEN = 575.5;
const s = (window as unknown as { schalter: { breit?: boolean; teile?: boolean } }).schalter;
/** Breite, Zeilen über und unter der Bühnenkante: Handy 100 cqw breit, PC 2676 / 1024 davon. Die beweglichen Teile ragen am Handy über den Rand, am PC sieht man sie dort ganz. */
export const BILD = s.breit ? { b: 1248, oben: 702, unten: 117 } : { b: s.teile ? 450 : 390, oben: 663, unten: 273 };
export function kamera(): PerspectiveCamera {
  const k = new PerspectiveCamera((2 * Math.atan(422 / F) * 180) / Math.PI, 390 / 844, 0.1, 400);
  k.position.set(0, H, 0); k.setViewOffset(390, 844, (390 - BILD.b) / 2, 422 - HORIZONT - (BILD.oben - UNTEN), BILD.b, BILD.oben + BILD.unten); k.updateProjectionMatrix(); k.updateMatrixWorld();
  return k;
}
/** Wo in der Welt Bildspalte px im Abstand d liegt. */
export const X = (px: number, d: number): number => ((px - 195) * d) / F;
