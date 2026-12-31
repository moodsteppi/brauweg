/**
 * Reiten: wer auf die Kreatur steigt, wer wieder herunterkommt und wer mit ihr entkommt. Wie sie sich dabei bewegt, rechnet ritt.ts, und wo sie ohne Reiter hinläuft, kreatur.ts.
 *
 * Aktionen (gefragt über kreatur.ts): { art: 'tun' } neben der freien Kreatur: aufspringen. Darauf: absitzen, wenn sie steht oder läuft; vor einer Öffnung, durch die sie passt, stemmt sie die stattdessen auf,
 *   und durch das Loch im Rolltor springt sie sofort. Schlüssel und Werkzeug braucht das nicht: Sie zu befreien war Arbeit genug.
 * - Wer reitet, gehört ihr: Solange `Mensch.ritt` da ist, ist sie genau dort. Wer ihn herunterholt, nimmt ihm nur das, den Rest macht sie hier selbst (`fuehre`), wie beim Flitzer.
 * - Es reitet immer nur einer. Wollen zwei im selben Takt hinauf, ist der erste schneller.
 * - Greift die Hand daneben und nur nach ihr, fliegt er herunter (`wirfAb`, gerufen aus alien-hand.ts), hat sie genau ihn, läuft sie ohne ihn weiter.
 * - Hinaus heißt: sofort entkommen, ohne den Weg durch den Garten. Danach fliegt sie allein heim, und das Alien hört wieder alles.
 *
 * Schreibt: Mensch.ritt, welt.kreatur. Meldet: ritt, entkommen (rittTor in ritt.ts). Zahlen: RITT. Orte: RITTAUSGAENGE.
 */
import { flaecheUnter, freieSicht, istFrei } from './arena.js';
import { RITTAUSGAENGE, neuerRitt, rittTor, rittkoerper, schiebe, tierort } from './ritt.js';
import { wirkungBeimReiten } from './tun.js';
import { lochBei } from './tunnel.js';
import type { Kontext, Mensch, Punkt, Punkt3 } from './typen.js';
import { entkommen, loesen, menschVon, schleudere, versetze } from './welt.js';
import { MENSCH, RITT, STURZ } from './werte.js';

/** Neben ihr, am liebsten an der Seite; ist ringsum kein Platz, dort, wo sie ist. */
function daneben({ fest }: Kontext, f: Mensch): Punkt3 {
  const weit = RITT.radius + MENSCH.radius + 0.1;
  for (const grad of [90, -90, 120, -120, 60, -60, 150, -150, 180, 30, -30, 0]) {
    const w = f.winkel + (grad * Math.PI) / 180, p = { x: f.x + Math.sin(w) * weit, z: f.z + Math.cos(w) * weit }, boden = flaecheUnter(p.x, p.z, f.y + MENSCH.stufe, fest)?.y ?? 0;
    if (boden < f.y - MENSCH.stufe || !istFrei(p.x, boden, p.z, fest) || !freieSicht(f, p) || (boden < 0.05 && lochBei(p.x, p.z))) continue;
    return { ...p, y: boden };
  }
  return { x: f.x, y: f.y, z: f.z };
}

/** Der große Knopf. `true`: Er galt ihr. */
export function reitknopf(k: Kontext, f: Mensch): boolean {
  const { welt, welt: { kreatur: c } } = k, w = wirkungBeimReiten({ figur: f, kreatur: c, durchgaenge: welt.durchgaenge, flieger: welt.flieger });
  // Wer reitet, kommt an nichts anderes heran, auch wenn hier gerade gar nichts geht.
  if (!w) return f.ritt !== null;
  const ort = { x: c.x, y: c.y, z: c.z };
  if (w.art === 'reiten') {
    const platz = schiebe(c.x, c.y, c.z, RITT.stufe, rittkoerper(k.fest, welt.dinge, c)) ?? c, von = { x: f.x, y: f.y, z: f.z };
    loesen(f);
    Object.assign(f, { ritt: neuerRitt(von, { x: platz.x, y: c.y, z: platz.z }), zustand: 'reitet', winkel: Math.atan2(c.x - f.x, c.z - f.z), vx: 0, vz: 0, vy: 0, tempo: 0, amBoden: false, absprungY: c.y });
    Object.assign(c, { reiter: f.id, tempo: 0, flitzt: false, x: platz.x, z: platz.z });
    k.melde({ art: 'ritt', was: 'auf', mensch: f.id, wucht: 0, ...ort });
    return true;
  }
  if (w.art === 'absitzen') {
    versetze(f, daneben(k, f));
    c.reiter = null;
    k.melde({ art: 'ritt', was: 'ab', mensch: f.id, wucht: 0, ...ort });
    return true;
  }
  const r = f.ritt!, a = RITTAUSGAENGE[w.nr]!;
  Object.assign(r, { lage: 'stemmt', ausgang: a.nr, rest: w.stemmt ? RITT.stemmt.dauer : 0, dauer: w.stemmt ? RITT.stemmt.dauer : 0, tempo: 0 });
  Object.assign(f, { vx: 0, vz: 0, vy: 0, tempo: 0 });
  k.melde({ art: 'ritt', was: 'stemmt', mensch: f.id, wucht: 0, ...a.ort });
  return true;
}

/** Herunter mit ihm, in hohem Bogen von ihr weg. `weg`: In diese Richtung (Länge 1). */
export function wirfAb(k: Kontext, f: Mensch, weg: Punkt): void {
  const { vor, hoch, liegen } = RITT.wirftAb, r = f.ritt, wand = r && (r.nx || r.nz) ? { x: r.nx, z: r.nz } : null, hin = wand ?? weg;
  k.melde({ art: 'ritt', was: 'wirft', mensch: f.id, wucht: 0, x: f.x, y: f.y, z: f.z });
  schleudere(f, { x: hin.x * vor, y: hoch, z: hin.z * vor }, liegen);
  // Auch von ganz oben ist er danach nur kurz benommen: Das Abwerfen war die Strafe, nicht der Sturz.
  f.absprungY = Math.min(f.y, STURZ.ab - 0.5);
}

/** Einmal je Takt, solange jemand auf ihr sitzt. `reitet`: Sie ist dort, wo er ist. `verloren`: Er ist herunter. `draussen`: Sie hat ihn hinausgebracht und will heim. */
export function fuehre(k: Kontext): 'reitet' | 'verloren' | 'draussen' {
  const { welt, welt: { kreatur: c } } = k, f = c.reiter === null ? undefined : menschVon(welt, c.reiter);
  if (!f || f.ort !== 'haus' || !f.ritt) { c.reiter = null; return 'verloren'; }
  const { ritt: r } = f, { x, y, z } = tierort(f);
  Object.assign(c, { x, y, z, winkel: r.lage === 'steigt' ? c.winkel : f.winkel, tempo: r.lage === 'steigt' ? 0 : f.tempo, flitzt: false });
  if (r.lage !== 'stemmt' || r.rest > 0) return 'reitet';
  const a = RITTAUSGAENGE[r.ausgang!]!;
  c.reiter = null;
  // Wer eben noch zuging, geht auch jetzt auf: Entschieden hat es der Druck auf den Knopf.
  entkommen(k, f, rittTor(a.nr));
  Object.assign(c, { x: a.ort.x, y: Math.max(0, a.ort.y - 0.5), z: a.ort.z });
  return 'draussen';
}
