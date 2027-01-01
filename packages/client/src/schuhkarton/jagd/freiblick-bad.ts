/** Was im Bad, im Heizraum und im Spinnentunnel der Kamera im Weg stehen kann: ihre Wände und das Große darin. Gerechnet wird damit in freiblick.ts, von dort kommen auch die beiden Helfer. */
import { BAD, HEIZRAUM, WANNE } from '@brauweg/schuhkarton-kern/jagd/badezimmer';
import { AUSSENWAND, GARAGE, TUNNELLUKE, VERBINDUNG } from '@brauweg/schuhkarton-kern/jagd/grund';
import { BADTEILE, HEIZUNG, HEIZTUCH, KESSEL, KLO, TOEPFE, VORHANG, WASCHTISCH, type BadteilArt } from '@brauweg/schuhkarton-kern/jagd/badmoebel';
import { STADTEINGANG } from '@brauweg/schuhkarton-kern/jagd/stadt';
import type { Rechteck } from '@brauweg/schuhkarton-kern/jagd/typen';

import { tunneltiefe } from './ebene';
import type { Koerper } from './freiblick';

/** Die geflieste Wand unter dem Wannenrand. Wer durch das Loch darin nach Tropfstadt ist, zwischen dem und der Kamera steht höchstens sie, nie die ganze Wanne. */
export const WANNENFRONT = 'wannenfront';
/** So viel (m) größer als das Loch zählt es: Die Kamera geht dicht an seinem Rand vorbei und soll ihn dabei nicht auflösen. */
const LOCHLUFT = 0.14;

type Teil = Koerper['teile'][number];
type Um = (name: string, x0: number, x1: number, z0: number, z1: number, y1: number, teile: Koerper['teile'], y0?: number, geist?: boolean) => Koerper;
type Voll = (r: Rechteck, oben: number, unten?: number) => Teil;

/** Eine Wand quer zum Spinnentunnel, aus der es in ihn hineingeht: links und rechts davon ein Stück, und darüber der Sturz. `tiefer`: So viel liegt der Boden dort im Bild unter dem vom Haus. */
export function mitGang(voll: Voll, x: number, b: number, hoch: number, tiefer = 0, von = BAD.z0 - b, bis = BAD.z1 + b): Teil[] {
  const { z0, z1, hoch: sturz } = VERBINDUNG;
  return [voll({ x, z: (von + z0) / 2, b, t: z0 - von }, hoch, -tiefer), voll({ x, z: (z1 + bis) / 2, b, t: bis - z1 }, hoch, -tiefer), voll({ x, z: (z0 + z1) / 2, b, t: z1 - z0 }, hoch, sturz - tunneltiefe(x))];
}
/**
 * Der Heizraum und der Spinnentunnel (heizraum.ts und verbindung.ts). Was im Kern eine Wand ist, sind hier oft zwei Körper: einer für die Seite, die im Raum zu sehen ist, und einer für das
 * Gewölbe dahinter. Sie haben dieselben Teile und gehen deshalb zusammen weg. Im Tunnel bleibt nur eine Kante über dem Boden stehen, sonst schaute man daneben ins Hohle.
 */
function heizkoerper(um: Um, voll: Voll, { hoch, behang, innenAb, doppelt }: { hoch: number; behang: number; innenAb: number; doppelt: Teil }): Koerper[] {
  const h = HEIZRAUM, v = VERBINDUNG, mitte = (v.z0 + v.z1) / 2, kante = 0.05, z = (h.z1 + v.z0) / 2, t = v.z0 - h.z1;
  const nord = [[v.x0, TUNNELLUKE.von, 0], [TUNNELLUKE.von, TUNNELLUKE.bis, v.hoch], [TUNNELLUKE.bis, GARAGE.x0, 0]].map(([a, b, unten]) => voll({ x: (a! + b!) / 2, z, b: b! - a!, t }, hoch, unten));
  const sued = [voll({ x: (v.x0 + GARAGE.x0) / 2, z: v.z1 + AUSSENWAND / 2, b: GARAGE.x0 - v.x0, t: AUSSENWAND }, hoch, -1)];
  const west = mitGang(voll, v.x0 + AUSSENWAND / 2, AUSSENWAND, hoch, 0, BAD.z0 - AUSSENWAND, v.z1 + AUSSENWAND);
  return [
    um('heiz-nord', h.x0 - innenAb, h.x1 + innenAb, h.z0 - innenAb, h.z0 + behang, hoch, [doppelt]),
    // Die Wand zum Bad, mit dem Mundloch hinter der Heizung und allem, was im Heizraum an ihr hängt.
    um('heiz-west', v.x0 - 0.12, h.x0 + behang, h.z0 + 0.1, v.z1 + AUSSENWAND - 0.05, hoch, west),
    um('heiz-sued', h.x0 + 0.02, h.x1 - 0.02, h.z1 - behang, h.z1 + 0.08, hoch, nord),
    um('tunnel-nord', h.x0, h.x1, h.z1 + 0.08, mitte, hoch, nord, kante),
    um('tunnel-sued', h.x0, h.x1, mitte, v.z1 + 0.1, hoch, sued, kante),
    um('bad-kerbe', h.x0, BAD.x1, v.z1 + AUSSENWAND - 0.1, v.z1 + AUSSENWAND + behang, hoch, sued),
    um('kessel', KESSEL.x0 - 0.3, h.x1 - 0.02, h.z0 + 0.1, KESSEL.z1 + 0.4, KESSEL.hoch + 1, BADTEILE.filter((e) => e.art === 'kessel').map((e) => voll(e, e.y, e.y - (e.dicke ?? e.y))), 0.2, true),
  ];
}

export function badkoerper(um: Um, voll: Voll, { hoch, behang, d, innenAb, doppelt, doppeltHeiz }: { hoch: number; behang: number; d: number; innenAb: number; doppelt: Teil; doppeltHeiz: Teil }): Koerper[] {
  const b = BAD, kerbe = { x: VERBINDUNG.x0, z: VERBINDUNG.z1 + AUSSENWAND }, x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2, breit = b.x1 - b.x0, tief = b.z1 - b.z0;
  const teile = (...arten: BadteilArt[]): Teil[] => BADTEILE.filter((t) => arten.includes(t.art)).map((t) => voll(t, t.y, t.y - (t.dicke ?? t.y))), knapp = 0.02;
  /** Der Kasten um etwas endet an den Wänden: Sonst fehlte mit ihm ein Stück davon. */
  const ding = (name: string, x0: number, x1: number, z0: number, z1: number, y1: number, was: readonly Teil[], y0 = 0.2): Koerper =>
    um(name, Math.max(x0, b.x0 + knapp), Math.min(x1, b.x1 - knapp), Math.max(z0, b.z0 + knapp), Math.min(z1, b.z1 - knapp), y1, was, y0, true);
  return [
    um('bad-nord', b.x0 - innenAb, kerbe.x, b.z0 - innenAb, b.z0 + behang, hoch, [doppelt]),
    um('bad-west', b.x0 - d, b.x0 + 0.12, b.z0 + 0.1, b.z1 + d, hoch, [voll({ x: b.x0 - d / 4, z, b: d / 2, t: tief + d }, hoch)]),
    um('bad-ost', b.x1 - 0.12, b.x1 + d, kerbe.z + 0.1, b.z1 + d, hoch, [voll({ x: b.x1 + d / 4, z: (kerbe.z + b.z1 + d) / 2, b: d / 2, t: b.z1 + d - kerbe.z }, hoch)]),
    ...heizkoerper(um, voll, { hoch, behang, innenAb, doppelt: doppeltHeiz }),
    um('bad-sued', b.x0 - d, b.x1 + d, b.z1 - behang, b.z1 + d, hoch, [voll({ x, z: b.z1 + d / 4, b: breit + d, t: d / 2 }, hoch)]),
    // Die Wanne mit allem, was an ihr hängt. Was darauf oder darin schwimmt, gehört nicht dazu.
    ding('wanne', b.x0, WANNE.x1 + 0.6, WANNE.z0 - 0.6, b.z1, WANNE.rand + 0.4, teile('sims', 'wanne')),
    ding('vorhang', VORHANG.falten.x - VORHANG.falten.b / 2 - 0.3, VORHANG.falten.x + VORHANG.falten.b / 2 + 0.3, VORHANG.falten.z - 0.9, WANNE.z0 + 0.4, hoch, [voll(VORHANG.falten, 10, 0.3)]),
    ding('waschtisch', WASCHTISCH.x0, WASCHTISCH.x1 + 1.7, WASCHTISCH.z0 - 0.3, WASCHTISCH.z1 + 0.3, WASCHTISCH.platte + 3, teile('waschtisch', 'becken', 'lade')),
    ding('heizung', HEIZTUCH.x - HEIZTUCH.b / 2 - 0.2, kerbe.x - knapp, HEIZUNG.z0 - 0.7, HEIZTUCH.z + HEIZTUCH.t / 2 + 0.4, HEIZUNG.hoch + 1, teile('heizrippe')),
    um(WANNENFRONT, b.x0 + knapp, WANNE.x1 + 0.02, WANNE.z0 - 0.35, WANNE.z0 + 0.1, WANNE.rand - 0.02, ((e, h) => [[b.x0, e.x - h, 0], [e.x - h, e.x + h, e.h + LOCHLUFT], [e.x + h, WANNE.x1, 0]].map(([von, bis, unten]) => voll({ x: (von! + bis!) / 2, z: e.z, b: bis! - von!, t: 0.12 }, WANNE.rand, unten)))(STADTEINGANG, STADTEINGANG.b / 2 + LOCHLUFT)),
    ding('klo', KLO.x0 - 0.7, KLO.x1 + 0.7, KLO.z0 - 0.3, b.z1, KLO.kasten.y + 3, teile('klo', 'spuelkasten')),
    ding('topfpflanze', TOEPFE[0].x - 2.2, TOEPFE[0].x + 2.2, TOEPFE[0].z - 2, TOEPFE[0].z + 1.85, hoch, [voll({ ...TOEPFE[0], b: 1.8, t: 1.8 }, TOEPFE[0].krone)]),
    ding('topfpflanze-mittel', TOEPFE[1].x - 1.6, TOEPFE[1].x + 1.6, TOEPFE[1].z - 1.6, TOEPFE[1].z + 1.6, hoch, [voll({ ...TOEPFE[1], b: 1.4, t: 1.4 }, TOEPFE[1].krone)]),
  ];
}
