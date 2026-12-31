/**
 * Die Fluchtfilme derer, die auf der Kreatur hinausreiten: Sie springt mit ihm aus genau der Öffnung, die sie aufgestemmt hat, spannt die Flügel auf, und dann geht es über Garten und Straße in den Abendhimmel. Am
 * Waldrand setzt sie ihn ab, und zum Abschied wird gekuschelt. Der Anfang ist an jeder Öffnung ein anderer, das Ende bei allen gleich.
 *
 * Nur Rechnen, wie ablauf.ts. Er sitzt dabei auf ihrem Rücken wie im Spiel (`Fluchtbild.tier`), gezeichnet wird sie von demselben Modell.
 */
import { RITTAUSGAENGE, type Rittausgang } from '@brauweg/schuhkarton-kern/jagd/ritt';
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { klemme, mische } from '../../../modelle/stil-haus';
import { insBild } from '../../ebene';
import { aufWeg, richtung, tempo, type Stelle, type Wegpunkt } from '../../filmweg';
import type { Haltung } from '../kreatur';
import { film, FLUCHTEN, mitfahrt, stufe, type Flucht, type Fluchtbild, type Fluchtmarke } from './ablauf';

/** Der Film durch Öffnung `nr` (RITTAUSGAENGE) hat unter den Fluchten die Nummer `RITTFLUCHT + nr`: Durchgänge gibt es bei Weitem nicht so viele. */
export const RITTFLUCHT = 80;
/** Von vorn über die Gärten, von hinten auf die Sonne zu, und die Landung. */
const VORN = 1.6, HINTEN = 3.6, WALD = 5.2, LANDET = 6.15, HERUNTER = 6.5, KUSCHELT = 7, ENDE = 8.8;
/** Hier setzt sie auf, und dorthin schaut dabei die Kamera: Genau dahinter steht die Sonne. */
const PLATZ = { x: 27, z: -57.2 } as const, KAMERA: Stelle = [32.8, 1.35, -53.6];
const zurSeite = ((): { x: number; z: number } => { const x = PLATZ.x - KAMERA[0], z = PLATZ.z - KAMERA[2], l = Math.hypot(x, z); return { x: z / l, z: -x / l }; })();
/** So weit von ihrer Mitte steht er beim Kuscheln; mit dem Gesicht ist er dann in ihrem Fell. */
const NEBEN = 0.74;
export const SONNE = { x: -128, y: 27, z: -130, gier: Math.atan2(PLATZ.x + 128, PLATZ.z + 130) } as const;

const WEGE: { vorn: Wegpunkt[]; hinten: Wegpunkt[]; wald: Wegpunkt[] } = {
  vorn: [[1.45, 22.4, 10.6, -4.4], [2.6, 27.5, 13.6, -17.5], [3.7, 32, 15.4, -30]],
  hinten: [[3.5, 58, 14.6, -32.4], [4.4, 47, 15.8, -36], [5.3, 36, 15, -39.6]],
  wald: [[5.1, 40.5, 7.6, -64.4], [5.6, 33.8, 3.5, -60.8], [6, 29, 0.5, -58.3], [LANDET, 27.9, 0, -57.7], [6.4, PLATZ.x, 0, PLATZ.z], [6.5, PLATZ.x, 0, PLATZ.z]],
};
const steigung = (weg: readonly Wegpunkt[], t: number): number => { const a = aufWeg(weg, t - 0.06), b = aufWeg(weg, t + 0.06); return -Math.atan2(b.y - a.y, Math.max(0.05, Math.hypot(b.x - a.x, b.z - a.z))); };

/** Aus der Öffnung heraus: erst ein Satz, ein Stück hinab, dann greifen die Flügel, und sie steigt zur Seite davon. */
function hinaus(a: Rittausgang): Wegpunkt[] {
  const o = insBild(a.ort), d = { x: -a.n.x, z: -a.n.z }, q = { x: d.z, z: -d.x }, unten = a.unten < 1, { ende, steigt } = SICHT[a.art], y = unten ? 0 : o.y - 0.75;
  const p = (t: number, vor: number, seit: number, hoch: number): Wegpunkt => [t, o.x + d.x * vor + q.x * seit, Math.max(0, hoch), o.z + d.z * vor + q.z * seit];
  return [p(-0.1, -2.2, 0, y), p(0.25, -0.5, 0, y), p(0.5, 0.9, 0, y + 0.25), p(0.85, 3, 0.1, unten ? 0.55 : y - 0.9), p(1.3, 5.6, ende * 0.28, unten ? 1.7 : y - 0.2), p(2, 9, ende, unten ? steigt : y + steigt)];
}
/** Von draußen schaut sie auf die Öffnung und dann den beiden nach. */
function draussen(a: Rittausgang): { ort: Stelle; ziel: Stelle } {
  const o = insBild(a.ort), d = { x: -a.n.x, z: -a.n.z }, q = { x: d.z, z: -d.x }, { vor, seit, hoch } = SICHT[a.art];
  return { ort: [o.x + d.x * vor + q.x * seit, hoch, o.z + d.z * vor + q.z * seit], ziel: [o.x, a.unten < 1 ? 0.9 : o.y, o.z] };
}
/** Je Öffnung, wo die Kamera draußen steht: so weit davor, daneben und so hoch. Und wohin sie davonfliegt: so weit zur Seite (`ende`) und so viel hinauf (`steigt`). So kommt den beiden nirgends eine Hecke oder ein Baum dazwischen. */
const SICHT: Readonly<Record<Rittausgang['art'], { vor: number; seit: number; hoch: number; ende: number; steigt: number }>> = {
  fenster: { vor: 9.5, seit: 3.4, hoch: 4.2, ende: 0, steigt: 5 }, blumenfenster: { vor: 8, seit: 3.4, hoch: 5.4, ende: 0, steigt: 5 }, torloch: { vor: 9.5, seit: -3.4, hoch: 4.2, ende: 0, steigt: 6.5 },
  mauerloch: { vor: 11, seit: 3.4, hoch: 4.2, ende: 4, steigt: 6.5 }, oberlicht: { vor: 9.5, seit: -3.4, hoch: 4.2, ende: -2.8, steigt: 6.5 },
};

const HERZEN = ['#f2829b', '#f7a8b8', '#ffd1dc'] as const, SPLITTER = ['#dfe9ee', '#c9dde6', '#a97f55'] as const, PUTZ = ['#cfc6b4', '#e8e0cf', '#a97f55'] as const;

function rittfilm(a: Rittausgang): Flucht {
  const los = hinaus(a), { ort, ziel } = draussen(a), o = insBild(a.ort), ausser = { x: o.x - a.n.x * 0.5, y: a.unten < 1 ? 0.8 : o.y, z: o.z - a.n.z * 0.5 };
  const weg = (t: number): readonly Wegpunkt[] => (t < VORN ? los : t < HINTEN ? WEGE.vorn : t < WALD ? WEGE.hinten : WEGE.wald);
  const tier = (t: number): NonNullable<Fluchtbild['tier']> => {
    const w = weg(t), p = aufWeg(w, t), dreht = stufe(HERUNTER, HERUNTER + 0.35, t), ab = Math.atan2(zurSeite.x, zurSeite.z), heran = richtung(w, Math.min(t, 6.2));
    const haltung: Haltung = t < 0.55 ? 'steht' : t < LANDET ? 'segelt' : t < KUSCHELT ? 'steht' : 'kuschelt', luft = haltung === 'segelt', schwankt = Math.sin(t * 2.6) * 0.07;
    return {
      ...p, y: p.y + (luft && t > VORN ? Math.sin(t * 5.2) * 0.1 : 0), winkel: heran + Math.atan2(Math.sin(ab - heran), Math.cos(ab - heran)) * dreht, haltung, tempo: t > 6.4 ? 0 : tempo(w, t), schreck: false, boden: t > WALD ? 0 : null,
      schaut: t < KUSCHELT ? null : { x: p.x + zurSeite.x * NEBEN, y: 0.9, z: p.z + zurSeite.z * NEBEN }, traegt: t < HERUNTER,
      flug: luft ? { neigt: klemme(steigung(w, t) * 0.7 + 0.5, 0, 1.2) - 0.5, rollt: t < VORN ? 0.3 * stufe(0.9, 1.5, t) : t < HINTEN ? schwankt : t < WALD ? -0.1 + schwankt : 0.12 * (1 - stufe(5.6, 6, t)) } : null,
    };
  };
  const figur = (t: number): NonNullable<Fluchtbild['figur']> => {
    const k = tier(t);
    if (t < HERUNTER) return { x: k.x, y: k.y + 0.55, z: k.z, gier: k.winkel, haltung: t < 0.55 ? 'auf_dem_tier' : t < LANDET ? 'segelt' : 'auf_dem_tier', tempo: t < 0.55 ? 6 : 0 };
    // Er springt neben sie, sie dreht sich zu ihm, und dann hat er sie im Arm.
    const u = klemme((t - HERUNTER) / 0.32), hin = { x: PLATZ.x + zurSeite.x * mische(0.1, NEBEN + 0.25, u), z: PLATZ.z + zurSeite.z * mische(0.1, NEBEN + 0.25, u) }, eng = stufe(6.9, 7.2, t) * 0.25;
    return { x: hin.x - zurSeite.x * eng, y: mische(0.55, 0, u) + 0.6 * 4 * u * (1 - u), z: hin.z - zurSeite.z * eng, gier: Math.atan2(-zurSeite.x, -zurSeite.z), haltung: u < 1 ? 'springt' : t < 6.95 ? 'jubelt' : 'kuschelt', tempo: 0 };
  };
  const an = (t: number, hoch = 0.7): Stelle => { const p = tier(t); return [p.x, p.y + hoch, p.z]; };
  const kracht: Fluchtmarke[] = a.art === 'torloch' ? [{ um: 0.3, ort: ausser, klang: 'blech_beult', staerke: 0.5, beben: 0.15 }]
    : [{ um: 0.3, ort: ausser, klang: a.art === 'mauerloch' ? 'broeckeln' : 'klappe', beben: 0.3, staub: 0.5, teile: { zahl: 16, farben: a.art === 'mauerloch' ? PUTZ : SPLITTER, wucht: 0.8, gross: 0.28 } }];
  return film(ENDE, [
    { steht: 0.85, stuetzen: [
      { t: 0, ort, ziel, offen: 38 },
      { t: 0.35, ort, ziel: (t) => { const p = an(t), u = stufe(0.3, 0.75, t); return [mische(ziel[0], p[0], u), mische(ziel[1], p[1], u), mische(ziel[2], p[2], u)]; }, offen: 42 },
      { t: 0.85, ort, ziel: an, offen: 48 },
      { t: VORN - 0.01, ort: [ort[0], ort[1] + 0.3, ort[2]], ziel: an, offen: 58 },
    ] },
    // Neben und vor den beiden her: unter ihnen der Garten, hinter ihnen das Haus.
    { steht: 2.7, stuetzen: mitfahrt(VORN, HINTEN, [50, 46], (t, u) => { const p = tier(t); return [p.x + mische(-2.6, 2.2, u), p.y + mische(1.5, 0.6, u), p.z - mische(4.6, 4.9, u)]; }, (t) => an(t, 0.55)) },
    // Von hinten auf die Sonne zu.
    { steht: 4.4, stuetzen: mitfahrt(HINTEN, WALD, [50, 54], (t, u) => { const p = tier(t), w = p.winkel + mische(0.32, -0.05, u); return [p.x - Math.sin(w) * 5.4, p.y + mische(0.9, 1.5, u), p.z - Math.cos(w) * 5.4]; }, (t) => an(t, 1)) },
    { steht: 7.8, stuetzen: [
      { t: WALD, ort: [KAMERA[0] + 0.5, KAMERA[1] + 0.25, KAMERA[2] + 0.4], ziel: an, offen: 40 },
      { t: LANDET, ort: [KAMERA[0] + 0.3, KAMERA[1] + 0.1, KAMERA[2] + 0.2], ziel: an, offen: 40 },
      { t: 7, ort: KAMERA, ziel: [PLATZ.x + zurSeite.x * 0.45, 0.85, PLATZ.z + zurSeite.z * 0.45], offen: 34 },
      { t: ENDE, ort: [mische(PLATZ.x, KAMERA[0], 0.8), 1.2, mische(PLATZ.z, KAMERA[2], 0.8)], ziel: [PLATZ.x + zurSeite.x * 0.5, 0.9, PLATZ.z + zurSeite.z * 0.5], offen: 32 },
    ] },
  ], (t) => ({ figur: figur(t), tier: tier(t), reitet: t < HERUNTER, abend: t < VORN ? 0.35 : t < HINTEN ? 0.75 : 1, teile: t < VORN ? {} : { abendsonne: SONNE } }), [
    { um: 0.08, ort: ausser, klang: 'kreatur_klettert', staerke: 0.8 }, ...kracht, { um: 0.6, ort: ausser, klang: 'kreatur_juchzt' }, { um: 0.95, ort: ausser, klang: 'kreatur_fluegel' }, { um: 1.4, ort: ausser, klang: 'kreatur_fluegel', staerke: 0.8 },
    ...[1.8, 2.5, 3.2].map((um): Fluchtmarke => ({ um, ort: punkt(WEGE.vorn, um), klang: 'kreatur_fluegel', staerke: 0.9 })), { um: 2.4, ort: punkt(WEGE.vorn, 2.4), klang: 'weggeweht', staerke: 0.5 },
    ...[3.8, 4.4, 5].map((um): Fluchtmarke => ({ um, ort: punkt(WEGE.hinten, um), klang: 'kreatur_fluegel', staerke: 0.8 })), { um: 4.1, ort: punkt(WEGE.hinten, 4.1), klang: 'kreatur_juchzt' },
    { um: LANDET, ort: { x: PLATZ.x + 0.8, y: 0, z: PLATZ.z - 0.4 }, klang: 'landung', staub: 0.45 }, { um: 6.85, ort: { ...PLATZ, y: 0.5 }, klang: 'sprung' },
    { um: 7.15, ort: { x: PLATZ.x + zurSeite.x * 0.5, y: 2, z: PLATZ.z + zurSeite.z * 0.5 }, klang: 'kreatur_fiept', teile: { zahl: 7, farben: HERZEN, wucht: 0.32, gross: 0.2 } }, { um: 7.35, ort: { ...PLATZ, y: 1 }, klang: 'entkommen' },
    { um: 8.1, ort: { x: PLATZ.x + zurSeite.x * 0.5, y: 2, z: PLATZ.z + zurSeite.z * 0.5 }, klang: 'kreatur_fiept', hoehe: 1.12, staerke: 0.7, teile: { zahl: 5, farben: HERZEN, wucht: 0.28, gross: 0.18 } },
  ]);
}
const punkt = (weg: readonly Wegpunkt[], t: number): Punkt3 => aufWeg(weg, t);

export const RITTFLUCHTEN: Readonly<Record<number, Flucht>> = Object.fromEntries(RITTAUSGAENGE.map((a) => [RITTFLUCHT + a.nr, rittfilm(a)]));
/** Zu Fuß und auf der Kreatur. */
export const ALLE_FLUCHTEN: Readonly<Record<number, Flucht>> = { ...FLUCHTEN, ...RITTFLUCHTEN };
