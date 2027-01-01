/**
 * Wie die beiden Streiche im Bad ablaufen, wie ablauf.ts nur zum Rechnen: Am Wasserhahn dreht man dreimal, dann schießt das Wasser heraus. Am Regler der Heizung dreht
 * man einmal kräftig, sie gluckert, und erst wenn man längst weg ist, klopft es dreimal in den Rohren.
 */
import { HEIZREGLER, WASSERHAHN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { HAHN, HEIZUNG } from '@brauweg/schuhkarton-kern/jagd/badmoebel';
import { STREICH } from '@brauweg/schuhkarton-kern/jagd/werte';

import { klemme } from '../../../modelle/stil-haus';
import type { Marke } from './ablauf';

const stufe = (a: number, b: number, t: number): number => { const u = klemme((t - a) / (b - a)); return u * u * (3 - 2 * u); };
const HZ = STREICH.ablauf[WASSERHAHN]!, RZ = STREICH.ablauf[HEIZREGLER]!;

/** Dreimal greift er um und dreht je eine gute Vierteldrehung. */
export const HAHNDREH = { ab: [0.16, 0.5, 0.84], dreht: 0.26, weit: 1.7 } as const;
/** So weit ist das Rad gedreht (Bogenmaß). Bricht das Wasser durch, reißt es das Rad noch ein Stück mit, und solange es läuft, rüttelt es daran. */
export function hahnwinkel(t: number, laeuft: boolean, uhr: number): number {
  const gedreht = HAHNDREH.ab.reduce((w, ab) => w + HAHNDREH.weit * stufe(ab, ab + HAHNDREH.dreht, t), 0), reisst = t > HZ.trifft ? 4 * (1 - Math.exp(-(t - HZ.trifft) * 3)) : 0;
  return (laeuft && t < HZ.los ? 9 : gedreht + reisst) + (laeuft ? 0.08 * Math.sin(uhr * 37) : 0);
}

/** Der Regler der Heizung: zweimal rutscht die Hand ab, dann sitzt er am Anschlag. Danach dreht er sich langsam von selbst zurück. */
export const REGLERDREH = { ab: [0.12, 0.42], dreht: 0.24, weit: 1.5 } as const;
export const reglerwinkel = (t: number): number => REGLERDREH.ab.reduce((w, ab) => w + REGLERDREH.weit * stufe(ab, ab + REGLERDREH.dreht, t), 0) * (1 - stufe(RZ.trifft + 1, RZ.trifft + 5, t));
/** Wann es klopft (Sekunden seit dem Druck): einmal laut und danach noch zweimal. */
export const KLOPFT: readonly number[] = [RZ.trifft, ...STREICH.heizung.klopft.map((s) => RZ.trifft + s)];
/** Wie sehr es im Rohr arbeitet, 0 bis 1: Nach dem Dreh steigt der Druck, mit jedem Klopfen entlädt er sich. */
export function heizdruck(t: number): number {
  if (t < RZ.los || t > KLOPFT.at(-1)! + 1.2) return 0;
  const davor = KLOPFT.filter((k) => k <= t).at(-1), dampf = davor === undefined ? stufe(RZ.los, RZ.trifft, t) * 0.7 : Math.exp(-(t - davor) * 2.4);
  return klemme(dampf);
}

const TROPFEN = ['#6fb1d0', '#a9d6ea', '#ffffff'] as const, ROST = ['#c98f55', '#f6e3c8', '#8a6136'] as const;
const rad = { x: HAHN.griff.x, y: HAHN.griff.y, z: HAHN.griff.z }, strahl = { x: HAHN.strahl.x, y: 3.6, z: HAHN.strahl.z }, regler = HEIZUNG.regler;
/** An diesen Rippen klopft es, von vorn nach hinten. */
export const KLOPFORT = KLOPFT.map((_, i) => ({ x: HEIZUNG.x0 + 0.2, y: 1.1 + i * 1.3, z: HEIZUNG.z0 + 0.3 + i * 1.25 }));
const jeZeit = (marken: readonly Marke[]): readonly Marke[] => [...marken].sort((a, b) => a.um - b.um);
export const BADMARKEN: Readonly<Record<number, readonly Marke[]>> = {
  [WASSERHAHN]: jeZeit([
    ...HAHNDREH.ab.map((um, i): Marke => ({ um, ort: rad, klang: 'hahn_quietscht', staerke: 0.65 + 0.15 * i, hoehe: 0.94 + 0.08 * i })),
    { um: HZ.trifft, ort: strahl, klang: 'wasser_schiesst', beben: 0.3, teile: { zahl: 16, farben: TROPFEN, wucht: 0.6, gross: 0.2 } },
    ...[0.18, 0.4, 0.7, 1.1].map((ab): Marke => ({ um: HZ.trifft + ab, ort: strahl, teile: { zahl: 7, farben: TROPFEN, wucht: 0.42 - ab * 0.15, gross: 0.16 } })),
  ]),
  [HEIZREGLER]: jeZeit([
    ...REGLERDREH.ab.map((um, i): Marke => ({ um, ort: regler, klang: 'hahn_quietscht', staerke: 0.45 + 0.1 * i, hoehe: 0.72 })),
    { um: RZ.los + 0.12, ort: { x: HEIZUNG.x0 + 0.4, y: 1.4, z: HEIZUNG.z0 + 1.6 }, klang: 'heizung_gluckert' },
    ...KLOPFT.map((um, i): Marke => ({ um, ort: KLOPFORT[i]!, klang: 'heizung_klopft', staerke: 1 - 0.22 * i, hoehe: 1 + 0.07 * i, beben: 0.34 - 0.1 * i, staub: 0.4 - 0.1 * i, teile: { zahl: 5, farben: ROST, wucht: 0.3, gross: 0.12 } })),
  ]),
};
