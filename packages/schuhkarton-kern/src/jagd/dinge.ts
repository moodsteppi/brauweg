/**
 * Dinge heben, abstellen und wegwehen. Darunter und darin versteckt man sich; das Alien muss sie bewegen, um jemanden zu finden. Kaputt
 * machen kann sie nur die Faust (schlag.ts).
 *
 * Aktionen: keine. Wann es geschieht, entscheidet alien-hand.ts (heben, wehen, stelleAb) und pflicht.ts (stelleAb, wenn es gehen muss).
 *   Etwas Schweres, über einem Loch im Boden losgelassen, liegt genau darauf und macht es zu, bis es jemand von unten wegstemmt (durchgang.ts) oder das Alien es wieder nimmt.
 * Schreibt: welt.dinge, alien.haelt, alien.griffPause, alien.wehtBis. Meldet: dingHoch, dingHin, dingWeg.
 * Der eigene Takt lässt nur Fliegendes landen. Zahlen: DINGWERTE, Maße: DINGMASS.
 */
import { DINGE, DINGMASS, dingPasst, freieSicht, imKarton, machtDicht, platzFuerDing } from './arena.js';
import { pause } from './alien-hand.js';
import { siehtMensch } from './sicht.js';
import { lochBei } from './tunnel.js';
import type { Aktion, DingStand, Kontext, Punkt, RegelteilFabrik, Teilsicht, Welt } from './typen.js';
import { DINGWERTE, FLITZER } from './werte.js';

const EPS = 1e-6;
export const dingweise = (nr: number): 'heben' | 'wehen' => DINGMASS[DINGE[nr]!.art].weise;

/**
 * Hier soll kein Ding hin. Wer gerade in der Luft oder an einer Kante hängt, steckte sonst in der Platte. Und wen das Alien sieht, den soll es
 * nicht aus Versehen wieder verstecken.
 */
const freizuhalten = (welt: Welt): Punkt[] => welt.menschen.filter((f) => f.ort === 'haus' && !imKarton(f) && !f.gang && f.zustand !== 'zappelt' && (f.y > 0.15 || siehtMensch(welt, f)));
/** Der Flitzer darf auch nicht darunter: Er käme nicht mehr heraus, ohne hindurchzufahren. Seine Mitte und vier Stellen am Rand reichen dafür. */
export const flitzerplatz = ({ flitzer: fl }: Welt): Punkt[] => (fl && fl.lage !== 'hand' ? [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]].map(([i, j]) => ({ x: fl.x + i! * FLITZER.radius, z: fl.z + j! * FLITZER.radius })) : []);
const ortVon = (d: DingStand): Punkt => ({ x: d.x, z: d.z });

/** In die Hand. Wer darunter war, steht ab jetzt im Licht, und wer darauf stand, fällt. */
export function hebe(k: Kontext, nr: number): void {
  const { welt } = k, d = welt.dinge[nr]!;
  d.lage = 'gehoben';
  d.von = ortVon(d);
  d.seit = welt.zeit;
  welt.alien.haelt = { nr, seit: welt.zeit };
  k.melde({ art: 'dingHoch', ding: nr, x: d.x, y: 0, z: d.z });
}

/** Lässt die Hand hier etwas los, das schwer genug ist: auf welches Loch im Boden legt es sich dann? Nicht, solange dort gerade jemand hindurchklettert. Auch das Gerät fragt danach: Es zeigt vorher, dass es passt. */
export function lochDarunter(nr: number, hand: Punkt, dinge: readonly DingStand[], gaenge: readonly (number | null)[] = [], leute: readonly Punkt[] = []): Punkt | null {
  const loch = machtDicht(nr) ? lochBei(hand.x, hand.z, DINGWERTE.aufsLoch) : null;
  return loch && !gaenge.includes(loch.nr) && dingPasst(nr, loch, dinge, leute, true) ? { x: loch.x, z: loch.z } : null;
}

/** Aus der Hand auf den Boden, so nah wie möglich an der Stelle darunter. Ohne Ding in der Hand geschieht nichts. */
export function stelleAb(k: Kontext): void {
  const { welt } = k, a = welt.alien;
  if (!a.haelt) return;
  const d = welt.dinge[a.haelt.nr]!, leute = [...freizuhalten(welt), ...flitzerplatz(welt)];
  const ort = lochDarunter(d.nr, a.hand, welt.dinge, welt.menschen.map((f) => f.gang?.nr ?? null), leute) ?? platzFuerDing(d.nr, a.hand, welt.dinge, leute) ?? d.von;
  d.lage = 'steht';
  d.von = { x: a.hand.x, z: a.hand.z };
  d.x = ort.x;
  d.z = ort.z;
  d.seit = welt.zeit;
  a.haelt = null;
  a.griffPause = Math.max(a.griffPause, pause(welt, DINGWERTE.abstellen));
  k.melde({ art: 'dingHin', ding: d.nr, x: d.x, y: 0, z: d.z });
}

/** Weg damit, ein paar Meter in irgendeine Richtung. Danach hat die Hand kurz Pause. */
export function wehe(k: Kontext, nr: number): void {
  const { welt } = k, a = welt.alien;
  fliege(k, nr);
  a.griffPause = Math.max(a.griffPause, pause(welt, DINGWERTE.wehen));
  a.wehtBis = welt.zeit + DINGWERTE.geste;
}
/** Es fliegt davon, geweht oder von unten weggestemmt. */
export function fliege(k: Kontext, nr: number): void {
  const { welt } = k, d = welt.dinge[nr]!, von = ortVon(d);
  k.melde({ art: 'dingWeg', ding: nr, x: d.x, y: 0, z: d.z });
  const ab = k.zufall() * 2 * Math.PI, { weite } = DINGWERTE, weit = weite.von + k.zufall() * (weite.bis - weite.von);
  // Es fliegt nicht gegen die nächste Wand und bleibt daran kleben: Die Richtung mit dem kürzesten Umweg gewinnt.
  let ziel: Punkt = von, wert = Infinity;
  for (let i = 0; i < 8; i++) {
    const w = ab + (i * Math.PI) / 4, soll = { x: von.x + Math.sin(w) * weit, z: von.z + Math.cos(w) * weit }, p = platzFuerDing(nr, soll, welt.dinge, flitzerplatz(welt));
    if (!p || !freieSicht(von, p)) continue;
    const umweg = Math.hypot(p.x - soll.x, p.z - soll.z) + (Math.hypot(p.x - von.x, p.z - von.z) < weite.von * 0.75 ? 10 : 0);
    if (umweg < wert) { wert = umweg; ziel = p; }
    if (umweg < 0.5) break;
  }
  d.lage = 'fliegt';
  d.von = von;
  d.x = ziel.x;
  d.z = ziel.z;
  d.seit = welt.zeit;
}

export const dinge: RegelteilFabrik = () => ({
  name: 'dinge',
  start(_k: Kontext): void {},
  schritt({ welt }: Kontext, _dt: number): void {
    for (const d of welt.dinge) if (d.lage === 'fliegt' && welt.zeit >= d.seit + DINGWERTE.flug - EPS) d.lage = 'steht';
  },
  handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
  sicht(_k: Kontext): Teilsicht | null { return null; },
});
