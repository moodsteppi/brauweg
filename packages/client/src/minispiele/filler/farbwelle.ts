/**
 * Der Farbwechsel als Welle (Niklas, 06.12.2026: „so ähnlich wie beim
 * kompletten Einnehmen von einem Bereich, der für andere abgeschnitten ist").
 *
 * Wer eine Farbe wählt, dessen ganzes Gebiet nimmt sie an. Bisher sprang es
 * in einem Bild um; jetzt läuft der Wechsel Ring für Ring von der Startecke
 * des Sitzes aus, die neu geschluckten Felder färben sich mit dem letzten
 * Ring. Das gilt für jeden Sitz, dessen Gebiet sich verfärbt hat — zu viert
 * also für alle, jeder von SEINER Ecke.
 *
 * Reine Darstellung zwischen zwei Sichten: Wem welches Feld gehört und
 * welche Farbe es hat, steht in beiden Sichten des Servers. Hier wird nur
 * entschieden, in welcher Reihenfolge das Brett vom alten zum neuen Bild
 * wechselt. Die Uhr ist dieselbe wie beim automatischen Ende
 * (`useWellenTakt` in abspiel.ts).
 */
import { spiegelFuer, spiegle } from './brettlage';
import type { FillerSicht } from './sicht';

/** So lange steht ein Ring, bevor der nächste kommt — bei kleinen Gebieten. */
export const FARBWELLE_JE_RING_MS = 45;
/**
 * Länger läuft die Welle nie, große Gebiete laufen schneller. Dazu kommt das
 * Überblenden der Feldfarbe (220 ms, `.fl-feld` in styles.css) am letzten
 * Ring — zusammen unter 600 ms, damit der Zug nicht träge wirkt.
 */
export const FARBWELLE_HOECHSTENS_MS = 360;

export function abstandJeRing(ringe: number): number {
  return Math.min(FARBWELLE_JE_RING_MS, FARBWELLE_HOECHSTENS_MS / Math.max(1, ringe));
}

export interface Farbwelle {
  /** Platz -> Ring (0 = sofort). Nur Felder, die sich verfärbt haben. */
  readonly ring: ReadonlyMap<number, number>;
  readonly ringe: number;
}

/**
 * Die Startecke eines Sitzes. Keine Regel, sondern die Umkehrung der
 * Spiegelung in brettlage.ts, die jede Startecke nach unten links bringt —
 * eine Spiegelung ist ihre eigene Umkehrung.
 */
function eckeVon(sitz: number, spalten: number, zeilen: number): number {
  return spiegle((zeilen - 1) * spalten, spiegelFuer(sitz), spalten, zeilen);
}

/**
 * Welche Felder in welchem Ring wechseln. Leer, wenn sich nichts verfärbt
 * hat (eine gesetzte Mauer, ein Serverfunk im selben Zug).
 */
export function farbwelle(vorher: FillerSicht, nachher: FillerSicht): Farbwelle {
  const { spalten, zeilen } = nachher;
  const ring = new Map<number, number>();
  if (vorher.spalten !== spalten || vorher.zeilen !== zeilen) return { ring, ringe: 0 };
  const plaetze = spalten * zeilen;
  const sitze = new Set<number>();
  for (let p = 0; p < plaetze; p++) {
    const b = nachher.besitzer[p];
    if (b === null || b === undefined) continue;
    if (vorher.feld[p] !== nachher.feld[p] || vorher.besitzer[p] !== b) sitze.add(b);
  }
  let ringe = 0;
  for (const sitz of sitze) {
    // Breitensuche über das ALTE Gebiet, von der Ecke aus: Die Welle folgt
    // der Form des Gebiets statt einer Diagonale über das Brett.
    const alt = (p: number): boolean => vorher.besitzer[p] === sitz && nachher.besitzer[p] === sitz;
    const abstand = new Array<number>(plaetze).fill(Number.POSITIVE_INFINITY);
    const ecke = eckeVon(sitz, spalten, zeilen);
    const schlange: number[] = [];
    if (alt(ecke)) {
      abstand[ecke] = 0;
      schlange.push(ecke);
    }
    for (let i = 0; i < schlange.length; i++) {
      const p = schlange[i]!;
      const x = p % spalten;
      for (const n of [p - spalten, p + spalten, x > 0 ? p - 1 : -1, x < spalten - 1 ? p + 1 : -1]) {
        if (n < 0 || n >= plaetze || !alt(n) || abstand[n]! <= abstand[p]! + 1) continue;
        abstand[n] = abstand[p]! + 1;
        schlange.push(n);
      }
    }
    const eckeX = ecke % spalten;
    const eckeY = Math.floor(ecke / spalten);
    const eigene: number[] = [];
    let weitester = 0;
    for (let p = 0; p < plaetze; p++) {
      if (!alt(p)) continue;
      // Ein Stück, das die Suche nicht erreicht (die Ecke selbst ging
      // verloren), läuft nach dem Abstand zur Ecke auf dem Raster mit.
      const a = Number.isFinite(abstand[p]!)
        ? abstand[p]!
        : Math.abs((p % spalten) - eckeX) + Math.abs(Math.floor(p / spalten) - eckeY);
      eigene.push(p);
      abstand[p] = a;
      weitester = Math.max(weitester, a);
    }
    for (const p of eigene) {
      if (vorher.feld[p] !== nachher.feld[p]) ring.set(p, abstand[p]!);
    }
    // Neu geschluckte Felder färben sich mit dem letzten Ring.
    for (let p = 0; p < plaetze; p++) {
      if (nachher.besitzer[p] === sitz && !alt(p)) ring.set(p, weitester);
    }
    ringe = Math.max(ringe, weitester + 1);
  }
  return { ring, ringe: ring.size === 0 ? 0 : ringe };
}

/**
 * Die neue Sicht, in der die Felder ab Ring `gezeigt` noch Farbe und Besitz
 * von vorher tragen. Alles andere — Punkte, Mauern, wer dran ist — bleibt,
 * wie der Server es geschickt hat.
 */
export function zurueckgefaerbt(
  nachher: FillerSicht,
  vorher: FillerSicht,
  welle: Farbwelle,
  gezeigt: number,
): FillerSicht {
  if (gezeigt >= welle.ringe) return nachher;
  const feld = [...nachher.feld];
  const besitzer = [...nachher.besitzer];
  for (const [p, r] of welle.ring) {
    if (r < gezeigt) continue;
    feld[p] = vorher.feld[p] ?? null;
    besitzer[p] = vorher.besitzer[p] ?? null;
  }
  return { ...nachher, feld, besitzer };
}
