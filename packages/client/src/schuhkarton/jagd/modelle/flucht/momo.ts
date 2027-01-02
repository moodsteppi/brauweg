/**
 * Der Fluchtfilm auf der Kreatur: Sie springt mit ihm aus der Öffnung oder durch das Gartentor, spannt die Flügel auf und gleitet über Vorgarten und Straße in den Abend, dreht vor dem Mond ein Looping und landet am
 * Waldrand, wo er sie drückt. Nur der Anfang richtet sich nach dem Ausgang, ab der Straße ist es für alle derselbe Film. Womit er gebaut ist, steht in drehbuch.ts.
 */
import { AUSGAENGE } from '@brauweg/schuhkarton-kern/jagd/arena';
import { LOCH } from '@brauweg/schuhkarton-kern/jagd/fliegerplatz';
import { GARAGENTIEFE, UMRISS } from '@brauweg/schuhkarton-kern/jagd/grund';
import type { Punkt, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { klemme, mische } from '../../../modelle/stil-haus';
import { aufWeg, richtung, type Stelle, type Wegpunkt } from '../../filmweg';
import { bildhoehe } from '../../ebene';
import type { Pose } from '../kreatur';
import { LICHTUNGEN } from '../umgebung';
import { vomTor } from './tor';
import { amBoden, film, HUEFTE, mitfahrt, RUND, satz, stelle, stufe, type Flucht, type Fluchtbild, type Fluchtmarke, type Teil } from './drehbuch';

// ---------------------------------------------------------------- Wo es losgeht

/** `ort`: die Öffnung, gleich vor der Wand, dort setzt sie zum Sprung an. `hin`: nach draußen. `kamera`: so weit vor der Wand, zur Seite und über dem Ansatz. `hoch`: Dann fällt sie erst ein Stück. */
interface Anfang { ort: Punkt3; hin: Punkt; hoch: boolean; kamera: { vor: number; seit: number; hoch: number }; /** So weit zieht sie zur Seite: am nächsten Baum vorbei. */ zieht: number; /** Durch ein Loch nimmt sie ein paar Krümel in diesen Farben mit. */ kruemel?: readonly string[]; /** Hier ist nichts, worauf sie stehen könnte: Sie kommt schon im Flug heraus. */ frei?: true }
const vonNr = (art: string): Punkt3 => AUSGAENGE.find((d) => d.art === art)!.a;
const NORD: Punkt = { x: 0, z: -1 }, OST: Punkt = { x: 1, z: 0 };
const amTor = (nr: number): Anfang => { const { hin, ort } = vomTor(nr); return { ort: ort(0.9, 0), hin, hoch: false, kamera: { vor: 6.6, seit: -1.9, hoch: 1.4 }, zieht: -0.4 }; };
/** Hinaus geht es nur, wo schon offen ist (RITTAUSGAENGE in ritt.ts): Sie kommt einfach heraus, aufgestemmt wird nichts. */
const ANFAENGE = {
  // Vor dem Fenster läuft ein Rohr am Haus entlang; von dort springt sie, dahinter sähe man nur die halbe Kreatur.
  fenster: { ort: { x: UMRISS.x1 + 0.42, y: 6.8, z: vonNr('fenster').z }, hin: OST, hoch: true, kamera: { vor: 8, seit: 1.4, hoch: 0.5 }, zieht: 0.4 },
  torloch: { frei: true, kruemel: ['#4a5688', '#39426b', '#8a92b8'], ort: { x: LOCH.x, y: LOCH.y - GARAGENTIEFE - 0.9, z: LOCH.z - 1.9 }, hin: NORD, hoch: true, kamera: { vor: 7.6, seit: 1.8, hoch: 1.2 }, zieht: 0.4 },
  // Ein Stück vor der Wand: Im Loch selbst steckte sie zwischen den Ziegeln.
  mauerloch: { kruemel: ['#a5563f', '#c98a6c', '#cfc6b4'], ort: { x: vonNr('mauerloch').x, y: 0, z: UMRISS.z0 - 0.9 }, hin: NORD, hoch: false, kamera: { vor: 7.4, seit: 2.2, hoch: 1.5 }, zieht: 0.8 },
  oberlicht: { ort: { x: vonNr('oberlicht').x, y: 4.3, z: UMRISS.z0 - 0.1 }, hin: NORD, hoch: true, kamera: { vor: 6.8, seit: -1, hoch: 0.6 }, zieht: -0.2 },
  // Wer anderswo herauskommt, reitet durch den Garten und durch eines seiner Tore.
  tor0: amTor(0), tor1: amTor(1), tor2: amTor(2),
} satisfies Record<string, Anfang>;
type Ausgangsart = keyof typeof ANFAENGE;
const ARTEN = Object.keys(ANFAENGE) as Ausgangsart[];
/** Bis hierher zählen die Durchgänge, danach die Filme auf der Kreatur. */
const AB = 500;
/** Durch den Filter kam sie mit, und der Film dazu ist der vom Beutel (beutel.ts). */
export const FILTER_MIT_MOMO = AB + 60;
export const momoweg = (art: string | undefined): number => art === 'filter' ? FILTER_MIT_MOMO : AB + Math.max(0, ARTEN.includes(art as Ausgangsart) ? ARTEN.indexOf(art as Ausgangsart) : ARTEN.indexOf('tor1'));

/** Von `ort` aus: `vor` nach draußen, `seit` nach links, wenn man hinausschaut. */
const ab = ({ ort, hin }: Anfang, vor: number, seit: number, hoch: number): Stelle => [ort.x + hin.x * vor + hin.z * seit, ort.y + hoch, ort.z + hin.z * vor - hin.x * seit];
const SPRUNG = 0.42;
function hinaus(a: Anfang): Wegpunkt[] {
  const w = (t: number, vor: number, zieht: number, hoch: number): Wegpunkt => [t, ...ab(a, vor, a.zieht * zieht, hoch)];
  return a.hoch
    ? [w(-0.1, a.frei ? -0.5 : -1.3, 0, 0), w(0.28, 0, 0, 0), w(SPRUNG, 0.1, 0, -0.04), w(0.8, 1.7, 0.2, -0.5), w(1.1, 3, 0.5, -0.75), w(1.5, 4.6, 0.8, -0.45), w(2, 6.4, 1, 0.5)]
    : [w(-0.1, -0.9, 0, 0), w(0.28, 0, 0, 0), w(SPRUNG, 0.1, 0, 0), w(0.8, 1.6, 0.2, 1), w(1.1, 2.8, 0.5, 1.1), w(1.5, 4.2, 0.8, 1.3), w(2, 5.6, 1, 2.1)];
}

// ---------------------------------------------------------------- Über die Straße, um den Mond, an den Waldrand

const SCHNITT = { strasse: 1.8, mond: 3.4, wald: 5.2 } as const, DAUER = 8.2;
/** Dicht an der Laterne bei x = 41 vorbei und über die Drähte dahinter. */
const STRASSENFLUG: Wegpunkt[] = [[1.6, 40, 8.8, -13], [2.4, 37.6, 8.8, -27], [3, 36, 10.2, -37], [3.6, 34.8, 13.6, -46.5]];
/** Hier dreht sie das Looping: unten, Halbmesser, von wann bis wann, und so weit kommt sie dabei voran. */
const LOOPING = { x: 33, y: 17, z: -58, r: 2.2, von: 3.75, bis: 4.9, weiter: 2 } as const, KURS = Math.PI;
const LANDEPLATZ = amBoden({ x: LICHTUNGEN[1].x - 3.2, y: 0, z: LICHTUNGEN[1].z - 0.8 }), LANDET = 5.98, STEHT = 6.2, STEIGT_AB = 6.4, DRUECKT = 6.85;
const LANDUNG: Wegpunkt[] = [[5, LANDEPLATZ.x - 3.4, 5.4, LANDEPLATZ.z + 11.5], [5.5, LANDEPLATZ.x - 2, 2.7, LANDEPLATZ.z + 5.6], [LANDET, LANDEPLATZ.x - 0.3, LANDEPLATZ.y + 0.04, LANDEPLATZ.z + 0.7], [STEHT, LANDEPLATZ.x, LANDEPLATZ.y, LANDEPLATZ.z]];
/** So steht sie am Ende da: halb zur Kamera. */
const SCHLUSS = 2.45, KAMERA: Punkt3 = { x: LICHTUNGEN[1].x - 0.6, y: 1.15, z: LICHTUNGEN[1].z - 4.2 };

type Lage = Teil & { gier: number; neigt: number; rollt: number };
const steigung = (weg: readonly Wegpunkt[], t: number): number => { const p = aufWeg(weg, t - 0.06), q = aufWeg(weg, t + 0.06); return -Math.atan2(q.y - p.y, Math.max(0.2, Math.hypot(q.x - p.x, q.z - p.z))); };
function kreaturBei(a: Anfang, weg: readonly Wegpunkt[], t: number): Lage {
  if (t < SCHNITT.strasse) {
    const los = stufe(SPRUNG, SPRUNG + 0.25, t), geradeaus = Math.atan2(a.hin.x, a.hin.z);
    return { ...aufWeg(weg, t), gier: geradeaus, neigt: steigung(weg, t) * 0.3 * los + 0.12 * stufe(0.28, SPRUNG, t) * (1 - los), rollt: 0.16 * Math.sin((t - SPRUNG) * 3.4) * los };
  }
  if (t < SCHNITT.mond) return { ...aufWeg(STRASSENFLUG, t), gier: richtung(STRASSENFLUG, t), neigt: steigung(STRASSENFLUG, t) * 0.7, rollt: 0.26 * Math.sin((t - 1.9) * 3.1) };
  if (t < SCHNITT.wald) {
    const { r, von, bis, weiter } = LOOPING, schnell = (RUND * r + weiter) / (bis - von), u = klemme((t - von) / (bis - von)), w = u * RUND;
    const vor = schnell * 0.75 * (Math.min(0, t - von) + Math.max(0, t - bis)) + Math.sin(w) * r + u * weiter;
    return { x: LOOPING.x + Math.sin(KURS) * vor, y: LOOPING.y + r * (1 - Math.cos(w)), z: LOOPING.z + Math.cos(KURS) * vor, gier: KURS, neigt: -w, rollt: 0 };
  }
  // Vor dem Aufsetzen nimmt sie die Nase hoch, danach federt sie nach.
  const unten = stufe(5.75, STEHT, t), kommt = richtung(LANDUNG, Math.min(t, LANDET - 0.1));
  return { ...aufWeg(LANDUNG, t), gier: mische(kommt < 0 ? kommt + RUND : kommt, SCHLUSS, unten), neigt: mische(steigung(LANDUNG, Math.min(t, 5.7)) * 0.6, 0, unten) - 0.42 * Math.exp(-(((t - 5.86) / 0.14) ** 2)), rollt: 0.12 * Math.sin((t - 5.2) * 4) * (1 - unten) };
}
/** Flügel: erst angelegt, beim Sprung springen sie auf, und nach der Landung klappen sie wieder ein. */
function schwingen(t: number, los: number): { auf: number; schlag: number } {
  const u = klemme((t - los - 0.12) / 0.4), auf = (u < 1 ? 1 - (1 - u) ** 2 * Math.cos(u * 7) : 1) * (1 - stufe(6.05, 6.5, t));
  const schlaegt = stufe(0.95, 1.1, t) * (1 - stufe(2, 2.3, t)) + stufe(3.2, 3.4, t) * (1 - stufe(3.75, 3.9, t)) + stufe(4.8, 5, t) * (1 - stufe(5.95, 6.1, t));
  return { auf: Math.max(0, auf), schlag: mische(-0.12, 0.2 + 0.05 * Math.sin(t * 5), klemme(auf)) + 0.6 * schlaegt * Math.sin(t * 19) };
}
/** Wo seine Füße sind, wenn er ihr im Nacken sitzt. Bei jeder Neigung bleibt er dort, auch kopfüber. */
const NACKEN = { y: 0.6, z: 0.3 } as const;
function imNacken({ x, y, z, gier, neigt, rollt }: Lage): Punkt3 {
  const h = NACKEN.y + HUEFTE, seit = -h * Math.sin(rollt), auf = h * Math.cos(rollt), hoch = auf * Math.cos(neigt) + NACKEN.z * Math.sin(neigt), vor = auf * Math.sin(neigt) - NACKEN.z * Math.cos(neigt);
  return { x: x + seit * Math.cos(gier) + vor * Math.sin(gier), y: y + hoch - HUEFTE, z: z - seit * Math.sin(gier) + vor * Math.cos(gier) };
}
/** Neben ihrem Kopf, auf der Seite, von der aus man beide Gesichter sieht. */
const DANEBEN: Punkt3 = amBoden({ x: LANDEPLATZ.x + Math.cos(SCHLUSS) * 0.62 + Math.sin(SCHLUSS) * 0.02, y: 0, z: LANDEPLATZ.z - Math.sin(SCHLUSS) * 0.62 + Math.cos(SCHLUSS) * 0.02 }), ZU_IHR = SCHLUSS - 0.55;
function reiter(t: number, l: Lage): NonNullable<Fluchtbild['figur']> {
  const sitzt = imNacken(l);
  if (t < STEIGT_AB) return { ...sitzt, gier: l.gier, neigt: l.neigt, rollt: l.rollt, haltung: 'haelt_ohren', tempo: t < 0.5 ? 0 : t < 1.2 ? 1 : t > LOOPING.von && t < LOOPING.bis ? 1 : 0 };
  const u = klemme((t - STEIGT_AB) / (DRUECKT - STEIGT_AB));
  return { ...satz(sitzt, DANEBEN, 0.35, u), gier: mische(l.gier, ZU_IHR, u), haltung: u < 0.85 ? 'springt' : 'drueckt_sie', tempo: 0 };
}

const HERZEN = 7.05;
function bild(a: Anfang, weg: readonly Wegpunkt[], t: number): Fluchtbild {
  const l = kreaturBei(a, weg, t), figur = reiter(t, l), teile: Fluchtbild['teile'] = {}, luft = (a.frei || t > SPRUNG) && t < LANDET, drueckt = stufe(DRUECKT, DRUECKT + 0.3, t);
  if (t >= SCHNITT.mond && t < SCHNITT.wald) teile.mond = MOND;
  for (let i = 0; i < 4; i++) {
    const u = (t - HERZEN - i * 0.24) / 1.3;
    if (u > 0 && u < 1) teile[`herz${i}`] = { x: LANDEPLATZ.x + Math.sin(i * 2.3 + u * 3) * 0.28 + 0.15, y: LANDEPLATZ.y + 1.35 + u * 0.85, z: LANDEPLATZ.z - 0.1 + Math.cos(i * 1.9) * 0.2, gier: Math.atan2(KAMERA.x - LANDEPLATZ.x, KAMERA.z - LANDEPLATZ.z) + Math.sin(u * 5 + i) * 0.4, rollt: Math.sin(u * 6 + i) * 0.25, gross: Math.min(1, u * 5, (1 - u) * 4) * (0.8 + 0.25 * (i % 2)) };
  }
  const momo: Pose = {
    x: l.x, y: l.y, z: l.z, winkel: l.gier, haltung: luft ? 'schwebt' : 'steht', tempo: 0, schreck: false,
    schaut: t < SCHNITT.wald ? { x: l.x + Math.sin(l.gier) * 5, y: l.y + 0.6, z: l.z + Math.cos(l.gier) * 5 } : { ...KAMERA, y: 0.9 }, boden: luft ? null : t < SCHNITT.strasse ? a.ort.y - 0.02 : LANDEPLATZ.y - 0.02,
    film: { neigt: l.neigt, rollt: l.rollt + 0.1 * drueckt * Math.sin(t * 2.4), ...schwingen(t, a.frei ? -0.2 : SPRUNG), ohren: 0.8 * (1 - stufe(STEIGT_AB, STEIGT_AB + 0.3, t)) },
  };
  return { figur, momo, teile, abend: 1 };
}

// ---------------------------------------------------------------- Kamera und Klang

/** Von `p` aus: `vor` in Flugrichtung, `seit` nach links. */
const neben = (p: Punkt3, kurs: number, vor: number, seit: number, hoch: number): Stelle => [p.x + Math.sin(kurs) * vor + Math.cos(kurs) * seit, p.y + hoch, p.z + Math.cos(kurs) * vor - Math.sin(kurs) * seit];
const mitte: Punkt3 = { x: LOOPING.x, y: LOOPING.y + LOOPING.r, z: LOOPING.z - LOOPING.weiter / 2 };
/** So steht die Kamera beim Looping: schräg vor ihr, und der Mond genau dahinter. */
const VORM_MOND = { vor: 4.6, seit: -5.6, hoch: -2.1 } as const;
const MOND: Teil = (() => {
  const [x, y, z] = neben(mitte, KURS, VORM_MOND.vor + 0.6, VORM_MOND.seit, VORM_MOND.hoch - 0.2), fern = 9;
  return { x: mitte.x + (mitte.x - x) * fern, y: mitte.y + (mitte.y + 0.6 - y) * fern, z: mitte.z + (mitte.z - z) * fern, gier: Math.atan2(x - mitte.x, z - mitte.z), neigt: 0.3, gross: 21 };
})();

function momofilm(a: Anfang): Flucht {
  const weg = hinaus(a), bei = (t: number): Lage => kreaturBei(a, weg, t), 
    // Die Kamera rechnet in den Höhen der Regeln, und vor dem Rolltor liegen die höher als das Bild (ebene.ts); gezeigt wird die Kreatur aber dort, wo sie hier steht.
    kopf = (t: number, hoch = 0.75): Stelle => { const p = bei(t); return stelle(p, hoch + p.y - bildhoehe(p)); }, { vor, seit, hoch } = a.kamera;
  const laut = (um: number, m: Omit<Fluchtmarke, 'um' | 'ort'>): Fluchtmarke => { const { x, y, z } = bei(um); return { um, ort: { x, y: y + 0.4, z }, ...m }; };
  const schwinge = (um: number, staerke = 0.8): Fluchtmarke => laut(um, { klang: 'kreatur_fluegel', staerke });
  return film(DAUER, [
    // Von draußen auf die Öffnung: Sie springt auf einen zu.
    { steht: 1.2, stuetzen: [
      { t: 0, ort: ab(a, vor, seit, hoch), ziel: (t) => kopf(t, 0.7), offen: 28 },
      { t: SPRUNG, ort: ab(a, vor, seit, hoch), ziel: (t) => kopf(t, 0.75), offen: 32 },
      { t: 1.2, ort: ab(a, vor + 0.6, seit * 1.1, hoch), ziel: (t) => kopf(t), offen: 46 },
      { t: SCHNITT.strasse - 0.01, ort: ab(a, vor + 1.2, seit * 1.2, hoch), ziel: (t) => kopf(t), offen: 54 },
    ] },
    // Schräg vor ihr her und etwas darüber: beide Gesichter, darunter Vorgarten, Straße und Laternen.
    { steht: 2.6, stuetzen: mitfahrt(SCHNITT.strasse, SCHNITT.mond, [46, 42], (t, u) => neben(aufWeg(STRASSENFLUG, t), KURS, 4.4 - 0.5 * u, mische(2.2, -1.6, u), 1.7 - 0.5 * u), (t) => kopf(t, 0.7)) },
    { steht: 4.3, stuetzen: mitfahrt(SCHNITT.mond, SCHNITT.wald, [44, 46], (_, u) => neben(mitte, KURS, VORM_MOND.vor + 1.2 * u, VORM_MOND.seit, VORM_MOND.hoch - 0.4 * u), (t) => { const p = bei(t); return [mische(mitte.x, p.x, 0.75), mische(mitte.y, p.y + 0.5, 0.7), mische(mitte.z, p.z, 0.8)]; }) },
    // Am Waldrand kommt sie auf einen zu; dann bleibt die Kamera bei den beiden.
    { steht: 7.6, stuetzen: [
      { t: SCHNITT.wald, ort: [KAMERA.x + 0.4, 1.3, KAMERA.z - 1], ziel: (t) => kopf(t, 0.7), offen: 40 },
      { t: LANDET, ort: [KAMERA.x + 0.2, 1.2, KAMERA.z - 0.6], ziel: (t) => kopf(t, 0.7), offen: 44 },
      { t: DRUECKT, ort: stelle(KAMERA), ziel: (t) => kopf(t, 0.72), offen: 38 },
      { t: DAUER, ort: [KAMERA.x - 0.5, 1.1, KAMERA.z + 0.5], ziel: (t) => kopf(t, 0.78), offen: 36 },
    ] },
  ], (t) => bild(a, weg, t), [
    laut(0.12, { klang: 'kreatur_trippelt' }), laut(SPRUNG, { klang: 'sprung' }), ...(a.kruemel ? [{ um: SPRUNG, ort: { x: a.ort.x - a.hin.x * 0.5, y: a.ort.y + 0.8, z: a.ort.z - a.hin.z * 0.5 }, teile: { zahl: 8, farben: a.kruemel, wucht: 0.4, gross: 0.2 } }] : []), laut(SPRUNG + 0.06, { klang: 'kreatur_juchzt' }), laut(0.6, { klang: 'weggeweht', staerke: 0.8, beben: 0.1 }),
    schwinge(1.05), schwinge(1.4), laut(1.9, { klang: 'weggeweht', staerke: 0.6, hoehe: 0.85 }), laut(2.7, { klang: 'kreatur_fiept' }), schwinge(3.45, 0.7), laut(3.8, { klang: 'weggeweht', staerke: 0.8, hoehe: 1.15 }),
    laut(4.25, { klang: 'kreatur_juchzt', hoehe: 1.1 }), schwinge(5.3), schwinge(5.65), laut(LANDET, { klang: 'versteck_laub', beben: 0.12 }), { um: LANDET, ort: { x: LANDEPLATZ.x - Math.sin(SCHLUSS), y: LANDEPLATZ.y, z: LANDEPLATZ.z - Math.cos(SCHLUSS) }, staub: 0.35 }, laut(6.9, { klang: 'entkommen' }), laut(7.3, { klang: 'kreatur_fiept', hoehe: 1.1 }),
  ]);
}

/** Je Anfang ein Film; der Schlüssel ist `momoweg`. */
export const MOMOFILME: Readonly<Record<number, Flucht>> = Object.fromEntries(ARTEN.map((art) => [momoweg(art), momofilm(ANFAENGE[art])]));
/** Für die Prüfung: woher sie kommt und wohin es geht. */
export const MOMOWEGE = ARTEN.map((art) => { const { ort, hin } = ANFAENGE[art]; return { art: `momo ${art}`, nr: momoweg(art), a: { x: ort.x - hin.x, y: ort.y, z: ort.z - hin.z }, b: { x: ort.x + hin.x, y: ort.y, z: ort.z + hin.z } }; });
