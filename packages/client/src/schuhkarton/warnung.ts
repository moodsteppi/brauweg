/** Vorwarnungen des Servers: der Anlauf der Hand und das Kippen. Bild, Text und Klang lesen sie hier. */
import type { Sicht } from '@brauweg/schuhkarton-kern/typen';

export interface Anlauf {
  art: 'moebel' | 'mensch' | 'wand' | 'pruefen';
  x: number;
  z: number;
  /** 0 = eben begonnen, 1 = sie packt zu. */
  anteil: number;
}
/** Wen es trifft. 'ich' ist auch das Versteck, in dem man gerade sitzt. */
export type Griffwarnung = 'ich' | 'versteck' | 'wand';

export function anlaufAus(s: Sicht): Anlauf | null {
  const a = s.teile['alien-hand']?.anlauf as Partial<Anlauf> | null | undefined;
  if (!a || typeof a.x !== 'number' || typeof a.z !== 'number' || !a.art) return null;
  return { art: a.art, x: a.x, z: a.z, anteil: Math.min(1, Math.max(0, a.anteil ?? 0)) };
}

/** Nur was die eigene Figur angeht: Für alles andere genügen Ring und Klang, sonst stünde dauernd Text im Bild. */
export function griffwarnung(s: Sicht): Griffwarnung | null {
  const a = anlaufAus(s), ich = s.menschen.find((m) => m.id === s.ich.mensch);
  if (!a || !ich || ich.ort !== 'haus') return null;
  if (a.art === 'wand') return 'wand';
  const ziel = s.teile['alien-hand']?.ziel;
  if (a.art === 'mensch') return ziel === ich.id ? 'ich' : null;
  const versteck = ich.geheim?.versteckIn ?? null;
  return versteck !== null && ziel === versteck ? 'versteck' : null;
}

/** Richtung, in die das Haus gleich kippt: 1 = die Seite mit großem x sinkt. */
export function kippwarnung(s: Sicht): -1 | 1 | null {
  const r = s.teile.kippen?.ankuendigung;
  return r === 1 || r === -1 ? r : null;
}
