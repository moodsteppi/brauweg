/**
 * Bot-Würfe: zielt mit der Bahnvorschau (ballBahn) auf die Tasche oder die
 * stehen gebliebenen Kegel und streut je nach Stufe. Ohne Rapier und ohne
 * Uhr; der Zufall hängt nur an der Sicht (Wurfnummer und Sitz), damit ein
 * Bot aus derselben Lage immer gleich wirft.
 */
import { ankunft, BAHN_LAENGE, GRENZE, KEGEL, type WurfEingabe } from './bahn.js';
import { VOLL } from './wertung.js';
import { spareZiel } from './partie.js';

export type BotStufe = 'anfaenger' | 'standard' | 'experte' | 'genie';

/** Streuung je Stufe: Richtung (1/10000), Kraft, Drall. */
const STREUUNG: Record<BotStufe, { r: number; k: number; d: number }> = {
  anfaenger: { r: 75, k: 160, d: 260 },
  standard: { r: 38, k: 90, d: 140 },
  experte: { r: 20, k: 50, d: 80 },
  genie: { r: 9, k: 30, d: 40 },
};

export function zufall(saat: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < saat.length; i++) h = Math.imul(h ^ saat.charCodeAt(i), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function normal(r: () => number): number {
  // Summe von drei Gleichverteilungen: glockenförmig, ohne log/sqrt-Feinheiten.
  return (r() + r() + r() - 1.5) * 2;
}
// „+ 0“ macht aus −0 eine 0: Sonst überlebt der Wurf die JSON-Runde des Spielstands nicht gleich.
const klemme = (n: number, max: number, min = -max) => Math.max(min, Math.min(max, Math.round(n))) + 0;

/** Richtung, mit der die Kugel bei Kegel 1 an `zielX` ankommt (Bisektion über die Vorschau). */
export function richtungFuer(x: number, kraft: number, drall: number, zielX: number): number {
  let lo: number = -GRENZE.richtung, hi: number = GRENZE.richtung;
  for (let k = 0; k < 24; k++) {
    const m = Math.round((lo + hi) / 2);
    const a = ankunft({ x, richtung: m, kraft, drall });
    // Rinne: zu weit nach außen gezielt, von der Seite her zurücknehmen.
    if (a === null ? m > 0 : a > zielX) hi = m; else lo = m;
    if (hi - lo <= 1) break;
  }
  return Math.round((lo + hi) / 2);
}

/** Der Wurf eines Bots, rein aus dem, was die Sicht zeigt. */
export function botWurf(stehend: number, wurfNr: number, sitz: number, stufe: BotStufe = 'standard'): WurfEingabe {
  const r = zufall(`kegeln:${wurfNr}:${sitz}:${stehend}`);
  const s = STREUUNG[stufe];
  // Jeder Bot hat seine Hand: gerade Sitze werfen den Haken von rechts.
  const links = sitz % 2 === 1;
  let soll: WurfEingabe;
  if (stehend === VOLL) {
    const drall = links ? 520 : -520;
    const x = links ? -240 : 240;
    const kraft = 560;
    // Die Tasche: knapp neben Kegel 1, auf der Seite, von der der Haken kommt.
    const zielX = links ? -0.065 : 0.065;
    soll = { x, kraft, drall, richtung: richtungFuer(x, kraft, drall, zielX) };
  } else {
    const ziel = spareZiel(stehend) ?? KEGEL[0]!;
    // Spare gerade und schnell, aus der Gegenecke für die Seitenkegel.
    const x = klemme(-Math.sign(ziel.x) * Math.min(260, Math.abs(ziel.x) * 600), GRENZE.x);
    const kraft = 780;
    const tief = -ziel.z / BAHN_LAENGE;
    soll = { x, kraft, drall: 0, richtung: richtungFuer(x, kraft, 0, x / 1000 + (ziel.x - x / 1000) / tief) };
  }
  return {
    x: soll.x,
    richtung: klemme(soll.richtung + normal(r) * s.r, GRENZE.richtung),
    kraft: klemme(soll.kraft + normal(r) * s.k, GRENZE.kraft, 0),
    drall: klemme(soll.drall + normal(r) * s.d, GRENZE.drall),
  };
}
