/**
 * Wie ein Bot im großen Aquarium schwimmt. Sein Wegenetz ist für Füße gemacht; im Wasser kennt es nur die Stelle hinter der unteren Wasserhaut (`TOR`) und die vier, an denen es etwas zu
 * tun gibt (`PLAETZE`): die drei Kisten und den Filter. Von einer zur anderen führt ihn das hier, Wegpunkt für Wegpunkt, denn Hindernisse gibt es nur zwei: das Riff mit der Höhle und den
 * Vorhang aus Quallen vor dem Filter. Dort wartet er, bis er eine Lücke sieht. Er weiß nur, was jedes Gerät auch ausrechnet.
 */
import { FILTERKASTEN, FILTERPLATZ, QUALLENFELD, RIFFHOEHLE, RIFFSIMS, UNTERWASSERKISTEN, WASSERHAUT, WRACK } from '../aquarium.js';
import { WASSER, quallenlage } from '../beckenleben.js';
import { inRiffhoehle } from '../beckenkoerper.js';
import type { Punkt, Punkt3 } from '../typen.js';
import { TAUCHEN } from '../werte.js';

const [INHOEHLE, AMWRACK, AUFSIMS] = UNTERWASSERKISTEN as readonly [Punkt3, Punkt3, Punkt3];
/** Gleich hinter der unteren Wasserhaut: Hier kommt er herein und geht er wieder hinaus. */
export const TOR: Punkt3 = { x: (WASSERHAUT.unten.x0 + WASSERHAUT.unten.x1) / 2, y: 0, z: WASSER.z0 + 0.65 };
/** An diesen Stellen arbeitet er, neben jeder Kiste und vor dem Filter. */
export const PLAETZE: readonly Punkt3[] = [
  { x: INHOEHLE.x + 0.9, y: INHOEHLE.y, z: INHOEHLE.z }, { x: AMWRACK.x, y: AMWRACK.y, z: AMWRACK.z - 0.8 }, { x: AUFSIMS.x + 0.9, y: AUFSIMS.y, z: AUFSIMS.z },
  FILTERPLATZ,
];
const SIMS = 2, FILTER = 3;
/** Vor dem Mund der Höhle, neben dem Sims und vor den Quallen. */
const MUND: Punkt3 = { x: RIFFHOEHLE.x1 + 1, y: 0.2, z: (RIFFHOEHLE.mund.z0 + RIFFHOEHLE.mund.z1) / 2 }, WARTE: Punkt3 = { x: FILTERPLATZ.x, y: PLAETZE[FILTER]!.y, z: QUALLENFELD.z0 - TAUCHEN.qualle.radius - 0.5 };
/** So weit rechts kommt er am Riff vorbei hinauf und hinab. */
const NEBEN = RIFFHOEHLE.x1 + 0.8;
const weit3 = (a: Punkt3, b: Punkt3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** Ist er dort? Waagerecht genauer als in der Höhe, denn er schwebt auf und ab. */
export const amPlatz = (f: Punkt3, p: Punkt3): boolean => Math.hypot(f.x - p.x, f.z - p.z) < 0.3 && Math.abs(f.y - p.y) < 0.4;
/** An welchem Platz er gerade ist; -1: an keinem. */
export const platzBei = (f: Punkt3): number => PLAETZE.findIndex((p) => amPlatz(f, p));
/** So lange (s) braucht er vom Tor bis dorthin und zurück. */
export const schwimmzeit = (p: Punkt3): number => 1.5 + (weit3(TOR, p) * 1.3) / TAUCHEN.tempo + (Math.max(0, p.y - TOR.y) * 0.5) / TAUCHEN.steigt;

/** Kommt er zwischen den Quallen hindurch, wenn er jetzt losschwimmt? */
function luecke(f: Punkt3, zeit: number): boolean {
  const hin = PLAETZE[FILTER]!, l = weit3(f, hin);
  for (let weg = 0; weg <= l; weg += 0.3) {
    const t = weg / (l || 1), x = f.x + (hin.x - f.x) * t, y = f.y + TAUCHEN.mitte + (hin.y - f.y) * t, z = f.z + (hin.z - f.z) * t;
    for (let nr = 0; nr < QUALLENFELD.anzahl; nr++) { const q = quallenlage(nr, zeit + weg / TAUCHEN.tempo); if (Math.hypot(q.x - x, q.y - y, q.z - z) < TAUCHEN.qualle.radius + 0.1) return false; }
  }
  return true;
}

/** Der nächste Wegpunkt dorthin. Vor den Quallen ist das die Stelle, an der er auf die Lücke wartet. */
function wegpunkt(f: Punkt3, ziel: Punkt3, zeit: number): Punkt3 {
  const nach = PLAETZE.indexOf(ziel), { z0, z1 } = QUALLENFELD, hoch = PLAETZE[FILTER]!.y;
  // Eben erst durch die untere Wasserhaut: geradeaus weiter. Böge er gleich ab, schöbe ihn der Rand der Scheibe wieder hinaus.
  if (ziel !== TOR && f.z < WASSER.z0 + 0.35 && f.y < WASSERHAUT.unten.y1 && Math.abs(f.x - TOR.x) < 1) return { x: f.x, y: f.y, z: TOR.z };
  // Aus der Höhle geht es nur durch ihren Mund, und hinein auch.
  if (inRiffhoehle(f)) return nach === 0 ? ziel : MUND;
  // Durch die Luke auf den Filter gesprungen: erst nach vorn herunter, sonst bliebe er darauf stehen.
  const k = FILTERKASTEN;
  if (f.y > k.y1 - 0.1 && f.z > k.z0 - 0.28 && f.x > k.x0 - 0.3 && f.x < k.x1 + 0.3) return { x: f.x, y: f.y, z: k.z0 - 0.5 };
  // Hinter den Quallen: erst wieder davor.
  if (f.z > z0 - 0.3 && f.z < z1 + 2 && f.x > QUALLENFELD.x0 - 0.5 && f.y > QUALLENFELD.y0 - 1.5) return (nach === FILTER ? ziel : f.z > z1 ? { ...f, y: 2 } : { ...WARTE, x: f.x });
  if (nach === FILTER) return f.y < hoch - 0.5 || Math.abs(f.x - WARTE.x) > 0.5 || f.z > z0 ? WARTE : luecke(f, zeit) ? ziel : WARTE;
  // Zum Sims erst quer hinüber, dann daneben hinauf und von oben darauf.
  if (nach === SIMS) return f.y > ziel.y - 0.1 ? ziel : Math.abs(f.x - NEBEN) > 0.6 ? { x: NEBEN, y: RIFFHOEHLE.dach + 0.6, z: f.z } : { x: NEBEN, y: ziel.y + 0.6, z: f.z };
  // Über dem Riff: erst daneben, dann hinab.
  if (f.x < RIFFHOEHLE.x1 + 0.5 && f.y > RIFFHOEHLE.hoch) return { x: NEBEN, y: f.y, z: f.z };
  // Zur Höhle erst vor ihren Mund.
  if (nach === 0) return Math.abs(f.z - MUND.z) < 0.35 && f.y < 0.6 ? ziel : MUND;
  return ziel;
}

/** Führt der gerade Weg über die Untertasse? Dann schwimmt er darüber hinweg, statt an ihrem Rand zu hängen. */
function ueberWrack(f: Punkt, p: Punkt): boolean {
  const dx = p.x - f.x, dz = p.z - f.z, q = dx * dx + dz * dz, t = q < 1e-9 ? 0 : Math.max(0, Math.min(1, ((WRACK.x - f.x) * dx + (WRACK.z - f.z) * dz) / q));
  return Math.hypot(f.x + dx * t - WRACK.x, f.z + dz * t - WRACK.z) < WRACK.r + 0.35;
}
/** Was er in diesem Takt mit Stick und Knopf tut, um dorthin zu kommen. */
export function schwimmstick(f: Punkt3, ziel: Punkt3, zeit: number): Punkt & { springen: boolean } {
  const punkt = wegpunkt(f, ziel, zeit), p = ueberWrack(f, punkt) ? { ...punkt, y: Math.max(punkt.y, WRACK.hoehe + 0.6) } : punkt, dx = p.x - f.x, dz = p.z - f.z, l = Math.hypot(dx, dz), t = Math.min(1, l / 0.5);
  return { x: l < 0.05 ? 0 : (dx / l) * t, z: l < 0.05 ? 0 : (dz / l) * t, springen: f.y < p.y - 0.06 };
}
/** Vor einem Griff im Wasser: waagerecht weg, und hinauf oder hinab, wo mehr Platz ist. */
export function weicheAus(f: Punkt3, vor: Punkt): Punkt & { springen: boolean } {
  const dx = f.x - vor.x, dz = f.z - vor.z, mitte = { x: (WASSER.x0 + WASSER.x1) / 2 - f.x, z: (WASSER.z0 + WASSER.z1) / 2 - f.z }, x = dx * 2 + mitte.x * 0.25, z = dz * 2 + mitte.z * 0.25, l = Math.hypot(x, z) || 1;
  return { x: x / l, z: z / l, springen: f.y < WASSER.y1 / 2 };
}
