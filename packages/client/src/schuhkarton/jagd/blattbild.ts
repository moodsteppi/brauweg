/**
 * Die Blätter der Liane im Bild: welche Haltung dazu gehört, und wohin die Kamera schaut. Wo jemand ist und wann das Blatt umkehrt, sagt allein der Kern (blattsprung.ts).
 * Nur Rechnen, kein three.js.
 */
import { blattdruck, BLAETTER, blattziel, LIANE, umkehr } from '@brauweg/schuhkarton-kern/jagd/blattsprung';
import type { Blattsprung, Lauffigur, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { BLATT, DT, MENSCH } from '@brauweg/schuhkarton-kern/jagd/werte';

import type { MenschZustandsname } from '../modelle/mensch';
import type { Blickziel } from './kamera';
import type { Zug } from './vorhersage';

/** So tief (m) geht ein Blatt nach einem gewöhnlichen Sprung. */
export const BLATTTIEFE = 0.44;
type Stand = Pick<Blattsprung, 'nr' | 'lage' | 'dauer'>;

/** `y`: So hoch sind die Füße im Bild. Daran hängt die Hocke, denn daran hängt auch das Blatt. */
export function blatthaltung(b: Stand, y: number): { name: MenschZustandsname; tempo: number } {
  const hier = BLAETTER[Math.min(b.nr, BLAETTER.length - 1)]!, tief = Math.max(0, (hier.y - y) / BLATTTIEFE);
  if (b.lage === 'federt') return { name: 'federt', tempo: tief };
  if (b.lage === 'schnellt') return { name: 'stoesst', tempo: 1 - tief };
  if (b.lage === 'rutscht') return { name: 'faellt', tempo: 0 };
  // Mit dem Gesicht zur Liane liegt ein Blatt der Seite 1, zur Wand hin, links; dorthin dreht sie sich. Oben auf dem Rand geht es geradeaus.
  return { name: 'schnellt', tempo: b.dauer * (b.nr >= BLAETTER.length ? 1 : hier.seite) };
}

/** So lange (s) vor der Landung ist der Ring schon da und kommt näher: Wer erst im Blatt damit anfinge, hätte keine Zeit, sich darauf einzustellen. */
const VORLAUF = 0.3;
/**
 * Der Taktring am Knopf, in Teilen von „bis zum Ende des Fensters“: Dort, wo er im Streifen liegt, sitzt der Druck (`TAKTE.federn`). `rest`: So viel ist seit dem letzten
 * gerechneten Takt vergangen.
 */
export function blattzug(f: Pick<Lauffigur, 'blatt'>, rest: number): Zug | null {
  const b = f.blatt;
  if (!b) return null;
  const fest = { folge: b.folge, patzer: b.patzer, spaet: b.spaet }, seit = b.seit + rest;
  if (b.lage === 'fliegt' && b.nr < BLAETTER.length) {
    // Wie das Blatt schwingen wird, steht schon fest: Die Wucht kommt vom Fall.
    const schnell = BLATT.feder.schnell * (1 + BLATT.feder.straffer * Math.min(b.folge, BLATT.feder.folge)), lang = umkehr({ schnell, wucht: (BLATT.feder.nimmt * (MENSCH.schwerkraft * b.dauer - b.hoch)) / schnell }) * BLATT.fenster.bis;
    const bis = seit - b.dauer;
    return { ...fest, lang, seit: bis, sitzt: false, schon: bis < -VORLAUF ? 'gut' : null };
  }
  if (b.lage !== 'federt') return { ...fest, lang: 1, seit: 0, sitzt: false, schon: 'gut' };
  const u = umkehr(b), lang = u * BLATT.fenster.bis;
  // Gezählt wird ein Druck erst im nächsten Takt. Grün ist der Knopf nur, solange er auch dann noch trifft, und er wird es einen Takt später als nötig: Rückt der
  // Server die Figur gerade um einen zurück, träfe der früheste Druck sonst knapp daneben.
  const trifft = (t: number): boolean => { const wie = blattdruck(b, t); return wie === 'gut' || wie === 'genau'; };
  return { ...fest, lang, seit, sitzt: b.hin === null && trifft(b.seit) && trifft(b.seit + DT), schon: b.hin !== null || seit > lang ? 'gut' : null };
}

/** Von außen schaut man auf die Wanne zu. Der Punkt liegt weit dahinter, so schwenkt das Bild beim Zickzack nicht. */
export const LIANENBLICK: Blickziel = { x: LIANE.x - 40, z: LIANE.z - 2, steiler: -0.14 };
/** Um diese Achse steht die Kamera, solange er in den Blättern ist: Er springt links und rechts davon, und sie fährt nur hinauf. */
const ACHSE = { x: LIANE.x + 0.85, z: LIANE.z } as const;
/** Die Kamera fährt mit den Blättern hinauf und nicht mit den Füßen: Beim Einsinken bliebe sonst kein Bild ruhig. */
export function lianenhoehe(f: Pick<Lauffigur, 'blatt'> & Punkt3): number {
  const b = f.blatt;
  if (!b) return f.y;
  const ziel = blattziel(b.nr).y;
  if (b.lage === 'federt' || b.lage === 'schnellt') return ziel;
  const u = Math.min(1, b.seit / Math.max(DT, b.dauer)), weich = u * u * (3 - 2 * u);
  return b.von.y + (ziel - b.von.y) * weich;
}
/** So schnell (je Sekunde) gleitet sie auf die Achse und danach zurück hinter die Figur. */
const HERUEBER = 3.2;
/** Worauf die Kamera des Menschen schaut: sonst auf ihn, in den Blättern auf die Liane daneben. Beim Wechsel springt nichts. */
export class Lianenkamera {
  private war: Punkt3 | null = null;
  private rest: Punkt3 = { x: 0, y: 0, z: 0 };
  private drin = false;
  neu(): void { this.war = null; this.drin = false; this.rest = { x: 0, y: 0, z: 0 }; }
  /** `figur`: `null`, wenn er in keinem Blatt ist oder gerade die Hand oder ein Film ihn führt. */
  bild(dt: number, ort: Punkt3, figur: Lauffigur | null): Punkt3 {
    const drin = figur !== null && figur.blatt !== null, soll = drin ? { ...ACHSE, y: lianenhoehe(figur) } : { x: ort.x, y: ort.y, z: ort.z };
    if (drin !== this.drin && this.war) this.rest = { x: this.war.x - soll.x, y: 0, z: this.war.z - soll.z };
    this.drin = drin;
    // In die Hand oder durch ein Loch: Da fängt sie neu an.
    if (Math.hypot(this.rest.x, this.rest.z) > 4) this.rest = { x: 0, y: 0, z: 0 };
    const k = Math.exp(-HERUEBER * dt);
    this.rest = { x: this.rest.x * k, y: 0, z: this.rest.z * k };
    this.war = { x: soll.x + this.rest.x, y: soll.y, z: soll.z + this.rest.z };
    return this.war;
  }
}
