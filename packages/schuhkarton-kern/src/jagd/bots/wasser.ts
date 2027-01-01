/**
 * Heraus aus der Badewanne. Im Wasser und auf den treibenden Booten hört das Wegenetz auf: Wer hineinfiel, stünde sonst bis zum Ende der Runde darin und
 * suchte in jedem Takt das ganze Haus nach einem Weg ab. Er schwimmt zum nächsten Halt am Rand, um das Schiff herum, und klettert dort hoch.
 */
import { WANNE } from '../badezimmer.js';
import { BADTEILE, imBecken, SCHIFF } from '../badmoebel.js';
import type { Lauffigur, Punkt } from '../typen.js';
import { MENSCH } from '../werte.js';
import { weit } from './gemeinsam.js';

/** So nah vor dem Halt schwimmt er geradeaus darauf zu. */
const DAVOR = 0.3;
interface Halt extends Punkt { /** Dorthin geht es zum Halt. */ hin: Punkt }
/** Alles, woran man aus dem Wasser kommt: die Stelle davor und die Richtung. */
const HALTE: readonly Halt[] = BADTEILE.filter((f) => f.griffig && imBecken(f.x, f.z)).map((f) => {
  // Die lange Seite liegt an der Wand, und davor ist die Mitte der Wanne.
  const quer = f.b > f.t, s = quer ? Math.sign(SCHIFF.z - f.z) : Math.sign(SCHIFF.x - f.x), ab = (quer ? f.t : f.b) / 2 + MENSCH.radius + 0.1;
  return quer ? { x: f.x, z: f.z + s * ab, hin: { x: 0, z: -s } } : { x: f.x + s * ab, z: f.z, hin: { x: -s, z: 0 } };
});

const LUFT = MENSCH.radius + 0.05;
/** Liegt das Schiff dazwischen? Die Boote zählen nicht: Über die klettert er hinweg. */
function amSchiffVorbei(a: Punkt, b: Punkt): boolean {
  let von = 0, bis = 1;
  for (const [p, d, mitte, halb] of [[a.x, b.x - a.x, SCHIFF.x, SCHIFF.b / 2 + LUFT], [a.z, b.z - a.z, SCHIFF.z, SCHIFF.t / 2 + LUFT]] as const) {
    if (Math.abs(d) < 1e-9) { if (Math.abs(p - mitte) >= halb) return true; continue; }
    const s = (mitte - halb - p) / d, t = (mitte + halb - p) / d;
    von = Math.max(von, Math.min(s, t));
    bis = Math.min(bis, Math.max(s, t));
  }
  return von >= bis;
}

/** Wohin er lenkt, solange er in der Wanne ist, ob er schwimmt, auf einem Boot steht oder schon am Halt hängt. `null`: Er ist nicht darin, dann gilt das Wegenetz. */
export function ausDerWanne(f: Lauffigur): Punkt | null {
  if (!f.schwimmt && (!imBecken(f.x, f.z) || f.gang || f.hochzug || f.y < 1 || f.y > WANNE.rand - 0.1)) return null;
  if (f.klettert) return { x: f.klettert.x, z: f.klettert.z };
  let ziel: Punkt | null = null, wert = Infinity;
  for (const h of HALTE) {
    const w = weit(h, f);
    if (w < DAVOR) return h.hin;
    if (w < wert && amSchiffVorbei(f, h)) { wert = w; ziel = h; }
  }
  // Hinter dem Schiff sieht er keinen: erst am näheren Ende daran vorbei.
  ziel ??= { x: SCHIFF.x + (f.x < SCHIFF.x ? -1 : 1) * (SCHIFF.b / 2 + 2 * LUFT + 0.2), z: f.z };
  const l = weit(ziel, f) || 1;
  return { x: (ziel.x - f.x) / l, z: (ziel.z - f.z) / l };
}
