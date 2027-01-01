/**
 * Die Fluchtfilme: Wer durch ein Gartentor ist, sieht, wie es dahinter weitergeht. Jeder Ausgang hat seine eigene Art zu fliehen, und sie fängt an dem Tor an, durch das man gelaufen ist (tor.ts).
 * Die Runde ist für ihn da schon vorbei, die Regeln wissen davon nichts, und nur er selbst sieht den Film.
 *
 * Nur Rechnen, ohne three.js: Aus den Sekunden seit dem Tor folgt, wo alle und alles ist und wo die Kamera steht. Zwischen zwei Einstellungen wird hart geschnitten.
 * Womit sie gebaut sind, steht in drehbuch.ts, die drei Filme aus dem Wildgarten in wild.ts, der auf der Kreatur in momo.ts. Die Requisiten baut requisiten.ts, abgespielt wird er wie die Sabotagen (sabotagefilm.ts).
 */
import { AUSGAENGE, FLIEGERWEG, OBERLICHT } from '@brauweg/schuhkarton-kern/jagd/arena';
import { AUTOTOR } from '@brauweg/schuhkarton-kern/jagd/autostrecke';
import { GARTENTORE, tormitte, UMRISS } from '@brauweg/schuhkarton-kern/jagd/grund';
import type { MenschId, Punkt, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { GRIFFHOEHE } from '../../../modelle/mensch/fluchthaltungen';
import { klemme, mische } from '../../../modelle/stil-haus';
import { aufWeg, richtung, tempo, type Stelle, type Wegpunkt } from '../../filmweg';
import { bodenhoehe, LICHTUNGEN, STRASSE } from '../umgebung';
import { BEUTELFILM, BEUTELMOMOFILM } from './beutel';
import { amBoden, aufgesessen, film, MENGE, mitfahrt, pendel, R, RUND, satz, STANGE, stelle, stufe, type Flucht, type Fluchtbild, type Fluchtmarke, type Teil } from './drehbuch';
import { FILTER_MIT_MOMO, MOMOFILME } from './momo';
import { abTor, type Torart, type Torzeug } from './tor';
import { EICHHORNFILM, FLUTFILM, MAEHERFILM } from './wild';
import { WURMFILM, WURMWEG } from './wurm';

export { MENGE, type Flucht, type Fluchtbild, type Fluchtmarke, type Requisit, type Teil } from './drehbuch';

/** Wo im Papierboot die Füße dessen sind, der darin sitzt: so weit hinter der Mitte und so hoch. */
const SITZT = { y: 0.16, z: 0.62 } as const;
const LAUB = ['#c98d3c', '#b5562f', '#8dab62', '#dba63c'] as const, WASSER = ['#6fb1d0', '#a9d6ea', '#ffffff'] as const, ERDE = ['#7a5a3c', '#96714c', '#5e4630'] as const, FLAUM = ['#fffdf6', '#f3eee0'] as const;
const nr = (art: string): number => AUSGAENGE.find((d) => d.art === art)!.nr;
const NORDTOR = tormitte(GARTENTORE.find((t) => t.achse === 'z')!), SPUR = STRASSE.z + 2.6;

// ---------------------------------------------------------------- Katzenklappe oder Autostrecke: im Spielzeugauto über die Straße

/** Am Ende der Autostrecke geht es unter der offenen Schranke hindurch und gleich nach links, zur Lücke gegenüber. */
const SCHRANKE: Punkt3 = { ...tormitte(AUTOTOR), y: 0 };
const AUTO: { schranke: Wegpunkt[]; strasse: Wegpunkt[]; wald: Wegpunkt[]; nachbar: Wegpunkt[] } = {
  schranke: [[-0.6, SCHRANKE.x - 2.4, 0, -12.3], [0.35, SCHRANKE.x - 0.1, 0, -14.4], [1, SCHRANKE.x - 1.6, 0, -18.4], [2, SCHRANKE.x - 7.6, 0, -21.4]],
  strasse: [[1, NORDTOR.x, 0, -19.6], [1.4, NORDTOR.x, 0, -22.6], [2.7, NORDTOR.x + 0.2, 0, -32.4], [4.4, NORDTOR.x + 0.6, 0, -45]],
  wald: [[3.8, NORDTOR.x + 0.6, 0, -43], [5.2, NORDTOR.x + 1.6, 0, -52.6], [6.2, NORDTOR.x + 1.9, 0, -59.4], [7.6, NORDTOR.x - 0.6, 0, -69]],
  // Er kommt gerade noch zum Stehen.
  nachbar: [[0.8, -20, 0, SPUR], [1.8, 6, 0, SPUR], [2.55, NORDTOR.x - 7.4, 0, SPUR], [2.9, NORDTOR.x - 7, 0, SPUR]],
};
/** Über den Bordstein hüpft es. */
const BORDE = [STRASSE.z + STRASSE.halb + 0.2, STRASSE.z - STRASSE.halb - 0.2];
const hopser = (z: number): number => BORDE.reduce((h, b) => { const u = (b + 0.5 - z) / 2.6; return h + (u > 0 && u < 1 ? 0.55 * 4 * u * (1 - u) : 0); }, 0);
const autoBei = (t: number): Punkt3 & { winkel: number; tempo: number } => {
  const weg = t < 1.4 ? AUTO.schranke : t < 4.2 ? AUTO.strasse : AUTO.wald, p = amBoden(aufWeg(weg, t));
  return { ...p, y: p.y + (t < 1.4 ? 0 : hopser(p.z)), winkel: richtung(weg, t), tempo: tempo(weg, t) };
};
const AUTOFILM = film(7, [
  { steht: 0.7, stuetzen: [
    { t: 0, ort: [SCHRANKE.x - 3.6, 0.9, -19.4], ziel: (t) => stelle(autoBei(t), 0.8), offen: 40 },
    { t: 0.4, ort: [SCHRANKE.x - 3.7, 0.95, -19.6], ziel: (t) => stelle(autoBei(t), 0.8), offen: 42 },
    { t: 0.7, ort: [SCHRANKE.x - 3.8, 1, -19.9], ziel: (t) => stelle(autoBei(t), 0.75), offen: 46 },
    { t: 1.39, ort: [SCHRANKE.x - 4, 1.2, -21.4], ziel: (t) => stelle(autoBei(t), 0.6), offen: 54 },
  ] },
  { steht: 2.9, stuetzen: [
    { t: 1.4, ort: [NORDTOR.x + 6.6, 1.1, -32], ziel: (t) => stelle(autoBei(t), 0.8), offen: 32 },
    { t: 2.2, ort: [NORDTOR.x + 6.6, 1.1, -33.4], ziel: (t) => stelle(autoBei(t), 0.8), offen: 38 },
    { t: 2.9, ort: [NORDTOR.x + 6.4, 1.2, -35], ziel: (t) => stelle(autoBei(t), 0.8), offen: 48 },
    { t: 4.19, ort: [NORDTOR.x + 5.8, 1.5, -38.4], ziel: (t) => stelle(autoBei(t), 0.8), offen: 44 },
  ] },
  // Durch die Gasse auf der Lichtung kommt es auf einen zu und fährt winkend dicht vorbei.
  { steht: 6, stuetzen: [
    { t: 4.2, ort: [NORDTOR.x + 3.9, 1.2, -56], ziel: (t) => stelle(autoBei(t), 0.8), offen: 26 },
    { t: 5, ort: [NORDTOR.x + 4.2, 1.2, -59], ziel: (t) => stelle(autoBei(t), 0.8), offen: 32 },
    { t: 5.8, ort: [NORDTOR.x + 4.4, 1.2, -61.8], ziel: (t) => stelle(autoBei(t), 0.8), offen: 42 },
    { t: 7, ort: [NORDTOR.x + 4.2, 1.4, -63], ziel: (t) => stelle(autoBei(t), 0.8), offen: 48 },
  ] },
], (t) => ({ figur: { ...autoBei(t), gier: 0, haltung: t > 4.7 ? 'winkt' : 'faehrt', tempo: 6 }, flitzer: autoBei(t), wagen: aufWeg(AUTO.nachbar, t), teile: {} }), [
  { um: 0.1, ort: SCHRANKE, klang: 'auto_springt' }, { um: 0.35, ort: SCHRANKE, klang: 'ausgang_offen', staerke: 0.5 }, { um: 0.5, ort: SCHRANKE, staub: 0.4 },
  { um: 1.45, ort: { x: NORDTOR.x, y: 0.4, z: -23 }, klang: 'auto_faehrt' }, { um: 2.2, ort: { x: NORDTOR.x - 9, y: 1, z: SPUR }, klang: 'stein_schabt', hoehe: 1.5 }, { um: 2.5, ort: { x: NORDTOR.x - 4.4, y: 0, z: SPUR }, staub: 0.8, beben: 0.25 },
  { um: 3.85, ort: { x: NORDTOR.x, y: 0.4, z: BORDE[1]! }, klang: 'auto_springt', hoehe: 1.15 }, { um: 5, ort: { x: NORDTOR.x + 1.6, y: 0.4, z: -52 }, klang: 'entkommen' },
]);

// ---------------------------------------------------------------- Fenster: auf einer Wildgans über den Wald

const GANS: { wald: Wegpunkt[]; fern: Wegpunkt[] } = {
  // Vom Tor nach Osten, nördlich an der Garage vorbei.
  wald: [[1.6, 86, 9, 5], [3.2, 101, 13, 12.5], [4.8, 118, 18, 18]],
  fern: [[4, 112, 23, 34], [5.6, 128, 26, 20], [8, 152, 32, -6]],
};
const gansBei = (t: number, i = 0): Teil => {
  const weg = t < 4.5 ? GANS.wald : GANS.fern, p = aufWeg(weg, t), gier = richtung(weg, t), seite = i === 0 ? 0 : t < 4.5 ? (i % 2 ? 1 : -1) : i;
  // Die anderen fliegen schräg dahinter, am Ende beide auf der Seite, auf der die Kamera nicht ist.
  return { x: p.x - Math.sin(gier) * 3.6 * Math.abs(seite) + Math.cos(gier) * 3.6 * seite, y: p.y + Math.sin(t * 5.2 + i) * 0.12 + 0.3 * Math.abs(seite), z: p.z - Math.cos(gier) * 3.6 * Math.abs(seite) - Math.sin(gier) * 3.6 * seite, gier, neigt: -0.1, rollt: Math.sin(t * 1.4 + i) * 0.1 };
};
const RUECKEN = 0.34;
const vorne = (weg: readonly Wegpunkt[], t: number, vor: number, seit: number, hoch: number): Stelle => { const p = aufWeg(weg, t), g = richtung(weg, t); return [p.x + Math.sin(g) * vor - Math.cos(g) * seit, p.y + hoch, p.z + Math.cos(g) * vor + Math.sin(g) * seit]; };
const GANSFILM = film(7.2, [
  // Vor ihr her, der Blick zurück: Das Haus wird kleiner.
  { steht: 3.4, stuetzen: mitfahrt(1.9, 4.5, [48, 44], (t, u) => vorne(GANS.wald, t, 4.8, 2.6 - u, 1.6), (t) => stelle(aufWeg(GANS.wald, t), 0.7)) },
  // Über den Wäldern; sie zieht davon, und er winkt zurück.
  { steht: 5.2, stuetzen: mitfahrt(4.5, 7.2, [52, 40], (t, u) => vorne(GANS.fern, t, 2.4 - 9 * u * u, 4.6 - 1.4 * u, 1 + 0.6 * u), (t) => stelle(aufWeg(GANS.fern, t), 0.8)) },
], (t) => {
  const g = gansBei(t), dreh = -1.2 * stufe(4.8, 5.1, t);
  return {
    figur: { ...aufgesessen(g, RUECKEN, 0), gier: g.gier! + dreh, neigt: g.neigt! * Math.cos(dreh), haltung: t > 4.8 ? 'winkt' : 'reitet', tempo: 0 },
    teile: { gans0: g, gans1: gansBei(t, 1), gans2: gansBei(t, 2) },
  };
}, [
  { um: 2.5, ort: { x: 95, y: 12, z: 9 }, klang: 'weggeweht', staerke: 0.6 }, { um: 4.7, ort: { x: 119, y: 24, z: 28 }, klang: 'ente_quietscht', hoehe: 0.55, staerke: 0.7 }, { um: 5, ort: { x: 122, y: 25, z: 25 }, klang: 'entkommen' },
]);

// ---------------------------------------------------------------- Bodenluke: aus dem Gully, das Auto der Nachbarn nimmt einen mit

const GULLY: Punkt3 = { x: 7, y: 0.07, z: STRASSE.z - 2 }, KOPF = 1.22, HECK = { x: -2.6, y: 2.27 } as const;
const MITFAHRT: { kommt: Wegpunkt[]; faehrt: Wegpunkt[] } = {
  kommt: [[1.7, -34, 0, SPUR], [2.8, -8, 0, SPUR], [3.6, GULLY.x + 1.4, 0, SPUR], [3.8, GULLY.x + 1.5, 0, SPUR]],
  faehrt: [[4.2, GULLY.x + 2, 0, SPUR], [5.4, GULLY.x + 11, 0, SPUR], [7.8, GULLY.x + 44, 0, SPUR]],
};
const gullywagen = (t: number): Punkt3 => aufWeg(t < 4.8 ? MITFAHRT.kommt : MITFAHRT.faehrt, t);
const gullytief = (t: number): number => (t < 1.75 ? mische(-1.35, -0.5, stufe(0.2, 0.6, t)) : mische(-0.5, 0.05, stufe(1.75, 2.15, t)));
function gullyfigur(t: number): NonNullable<Fluchtbild['figur']> {
  const steht: Punkt3 = { x: GULLY.x, y: gullytief(t), z: GULLY.z + 0.75 * stufe(1.75, 2.15, t) }, heck: Punkt3 = { x: gullywagen(t).x + HECK.x, y: HECK.y, z: SPUR }, u = klemme((t - 3.95) / 0.62);
  if (t < 2.2) return { ...steht, gier: 0.9, haltung: t < 1.75 ? 'spaeht' : 'springt', tempo: t < 1 ? stufe(0.75, 1, t) : 1 - 2 * stufe(1.1, 1.4, t) };
  if (u <= 0) return { ...steht, gier: -1.9, haltung: 'jubelt', tempo: 0 };
  return u < 1 ? { ...satz(steht, heck, 1.2, u), gier: mische(-1.9, -R, u), haltung: 'springt', tempo: 0 } : { ...heck, gier: -R, haltung: 'winkt', tempo: 0 };
}
const GULLYFILM = film(7.2, [
  { steht: 1, stuetzen: [
    { t: 0.5, ort: [GULLY.x + 2.7, 0.75, GULLY.z + 2.3], ziel: [GULLY.x, 0.45, GULLY.z], offen: 42 },
    { t: 2.19, ort: [GULLY.x + 2.4, 0.75, GULLY.z + 2.1], ziel: [GULLY.x, 0.65, GULLY.z + 0.1], offen: 42 },
  ] },
  // Vom Bordstein gegenüber: So sieht man das Heck, auf das er springt.
  { steht: 3.5, stuetzen: [
    { t: 2.2, ort: [GULLY.x - 4.4, 1.5, GULLY.z - 3.6], ziel: (t) => stelle(gullyfigur(t), 0.8), offen: 36 },
    { t: 3.8, ort: [GULLY.x - 4.6, 1.7, GULLY.z - 3.8], ziel: (t) => stelle(gullyfigur(t), 0.8), offen: 40 },
    { t: 4.79, ort: [GULLY.x - 4.8, 1.9, GULLY.z - 3.4], ziel: (t) => stelle(gullyfigur(t), 0.6), offen: 42 },
  ] },
  { steht: 5.6, stuetzen: mitfahrt(4.8, 7.2, [48, 42], (t, u) => [aufWeg(MITFAHRT.faehrt, t).x + HECK.x - 3.4 - 3.4 * u * u, 2.95 + 0.4 * u, SPUR - 0.9], (t) => [aufWeg(MITFAHRT.faehrt, t).x + HECK.x + 0.6, 2.85, SPUR]) },
], (t) => {
  const wagen = gullywagen(t), weg = stufe(1.6, 1.95, t);
  // Erst schaut er unter dem Deckel hervor, dann schiebt er ihn beiseite.
  const deckel: Teil = { x: GULLY.x + 1.7 * weg, y: mische(Math.max(GULLY.y + 0.02, gullytief(t) + KOPF), GULLY.y + 0.02, weg), z: GULLY.z - 0.9 * weg, rollt: 0.1 * Math.sin(t * 9) * (1 - weg) * stufe(0.2, 0.45, t) - 0.5 * Math.sin(Math.PI * weg) };
  return { figur: gullyfigur(t), wagen, teile: { gully: GULLY, deckel } };
}, [
  { um: 0.6, ort: GULLY, klang: 'deckel_schraubt' }, { um: 1.95, ort: GULLY, klang: 'dose_scheppert', staub: 0.4, beben: 0.1 }, { um: 3.05, ort: { x: GULLY.x - 4, y: 1, z: SPUR }, klang: 'stein_schabt', hoehe: 1.5 }, { um: 3.5, ort: { x: GULLY.x + 4, y: 0, z: SPUR }, staub: 0.7, beben: 0.2 },
  { um: 3.96, ort: GULLY, klang: 'sprung' }, { um: 4.57, ort: { x: GULLY.x - 1.3, y: 2.2, z: SPUR }, klang: 'blech_beult', staerke: 0.5, beben: 0.12 }, { um: 5, ort: { x: GULLY.x + 10, y: 2, z: SPUR }, klang: 'entkommen' },
]);

// ---------------------------------------------------------------- Lüftungsgitter: weggepustet, an einer Pusteblume davon

const BLUME: Punkt3 = { x: -21.4, y: 0, z: 36.6 }, GRIFF = GRIFFHOEHE + 0.15, PACKT = 2.35;
const PUSTE: { wiese: Wegpunkt[]; fern: Wegpunkt[] } = {
  wiese: [[1.1, -17.5, 9.6, 34], [2, -21.6, 5, 36], [PACKT, -22.6, 4.1, 36.4], [3.2, -24, 4.9, 37], [5, -27.6, 8.4, 38.4]],
  fern: [[4, -29, 10, 39], [5.4, -36, 13, 37], [8, -52, 21, 30]],
};
const pustet = (t: number): Punkt3 => aufWeg(t < 4.3 ? PUSTE.wiese : PUSTE.fern, t);
const PUSTEFILM = film(7.4, [
  { steht: 2.6, stuetzen: [
    { t: 1.4, ort: [-26, 3, 40.2], ziel: (t) => [mische(-21.8, pustet(t).x, stufe(1.4, 2.35, t)), mische(5.4, pustet(t).y + 0.9, stufe(1.4, 2.35, t)), mische(36.4, pustet(t).z, stufe(1.4, 2.35, t))], offen: 50 },
    { t: 2.6, ort: [-26.2, 3.2, 40.2], ziel: (t) => stelle(pustet(t), 1.1), offen: 40 },
    { t: 4.29, ort: [-27.6, 4.2, 41.6], ziel: (t) => stelle(pustet(t), 1.2), offen: 43 },
  ] },
  // Vor ihm her über den Wald; hinten wird das Haus klein.
  { steht: 5, stuetzen: mitfahrt(4.3, 7.4, [46, 38], (t, u) => { const p = pustet(t); return [p.x - 4.4 + 1.2 * u, p.y + 1.2 - 1.6 * u, p.z + 3 + 3 * u]; }, (t) => stelle(pustet(t), 1.3)) },
], (t) => {
  const p = pustet(t), haengt = t >= PACKT, pendelt = haengt ? Math.sin(t * 2.3) * 0.14 : 0, teile: Fluchtbild['teile'] = { pusteblume: BLUME };
  const frei: Punkt3 = { x: -22.62 + Math.sin(t * 1.3) * 0.2, y: 5.34 - 0.12 * (t - 1.4), z: 36.4 };
  teile.schirm = haengt ? { x: p.x, y: p.y + GRIFF, z: p.z, rollt: pendelt } : frei;
  for (let i = 0; i < MENGE.samen; i++) { const v = pustet(Math.max(t < 4.3 ? 1.6 : 4.3, t - 0.18 * i)), w = i * 2.4 + 0.6; teile[`samen${i}`] = { x: v.x + Math.sin(w + t * 0.4) * (1.6 + i * 0.35), y: v.y + 0.6 + Math.sin(t * 1.1 + w) * 0.4 + (i % 3) * 0.7 - 0.6, z: v.z + Math.cos(w + t * 0.4) * (1.6 + i * 0.3), rollt: Math.sin(t * 2 + w) * 0.3, gross: 0.62 }; }
  return { figur: { ...p, gier: haengt ? -R + Math.sin(t * 0.9) * 0.6 : -0.4, haltung: haengt ? 'haengt_dran' : 'faellt', tempo: 1 }, teile };
}, [
  { um: PACKT, ort: { x: -22.6, y: 5, z: 36.4 }, klang: 'versteck_laub', teile: { zahl: 12, farben: FLAUM, wucht: 0.5, gross: 0.14 } }, { um: 2.9, ort: { x: -23, y: 5, z: 36.4 }, klang: 'weggeweht', staerke: 0.5, hoehe: 1.3 }, { um: 4.9, ort: { x: -34, y: 11, z: 37 }, klang: 'entkommen' },
]);

// ---------------------------------------------------------------- Mauseloch: auf einer Maus durchs hohe Gras in den Wald

/** Die Wiese im Westen vor den ersten Bäumen; hier steht das hohe Gras. */
export const GRASFELD = { x: -20.6, z: 13, b: 7.4, t: 13 } as const;
const MAUS: { gras: Wegpunkt[]; wald: Wegpunkt[] } = {
  gras: [[0.9, -20.6, 0, 19], [1.4, -20.6, 0, 16], [2.6, -20.9, 0, 8.4], [4.4, -20.4, 0, -2.4]],
  wald: [[3.7, -19.4, 0, 0.6], [4.3, -22, 0, 3], [5.4, -28.6, 0, 4.4], [6.4, -34, 0, 5], [7.6, -39.6, 0, 4]],
};
const mausweg = (t: number): readonly Wegpunkt[] => (t < 4.2 ? MAUS.gras : MAUS.wald);
/** So weit hinter der Mitte und so hoch sitzt er auf: Weiter vorn verdeckten ihn die Ohren. */
const MAUSSITZ = { y: 0.73, z: 0.26 } as const;
/** Zwei große Sätze mitten im Gras: Sonst sähe man dort nur die Halme wackeln. */
const SAETZE = [[1.5, 2.05], [2.2, 2.75]] as const;
const mausAuf = (weg: readonly Wegpunkt[], t: number): Teil & { gier: number } => { const p = amBoden(aufWeg(weg, t)); return { ...p, y: p.y + Math.abs(Math.sin(t * 11)) * 0.16, gier: richtung(weg, t), neigt: Math.cos(t * 22) * 0.08 }; };
const mausBei = (t: number): Teil & { gier: number } => {
  const m = mausAuf(mausweg(t), t), s = SAETZE.find(([a, b]) => t > a && t < b), u = s ? (t - s[0]) / (s[1] - s[0]) : 0;
  return { ...m, y: m.y + 1.5 * 4 * u * (1 - u), neigt: m.neigt! + (s ? 0.5 * (u - 0.5) : 0) };
};
/** Der Blick geht die Sätze nur halb mit: So sieht man sie, und er bleibt im Bild. */
const mausblick = (t: number): Stelle => { const m = mausBei(t); return [m.x, 1.1 + 0.6 * m.y, m.z]; };
const MAUSFILM = film(7.2, [
  // Schräg von der Seite: Von vorn verdeckten ihn die Ohren.
  { steht: 2.6, stuetzen: [
    { t: 1.4, ort: [-16.2, 2.9, 13.6], ziel: mausblick, offen: 44 },
    { t: 2.7, ort: [-16.2, 2.4, 6.4], ziel: mausblick, offen: 48 },
    { t: 4.19, ort: [-17.6, 1.4, -0.6], ziel: (t) => stelle(mausBei(t), 0.9), offen: 54 },
  ] },
  // Am Waldrand: dicht vorbei und zwischen die Bäume. Die Kamera steht auf derselben Seite wie eben, sonst liefe sie auf einmal zurück.
  { steht: 5.3, stuetzen: [
    { t: 4.2, ort: [-25.8, 2.2, -1.6], ziel: (t) => stelle(mausBei(t), 0.8), offen: 40 },
    { t: 5.4, ort: [-28.8, 1.7, 0.6], ziel: (t) => stelle(mausBei(t), 0.9), offen: 50 },
    { t: 7.2, ort: [-31.4, 1.6, 1.4], ziel: (t) => stelle(mausBei(t), 1), offen: 40 },
  ] },
], (t) => {
  const m = mausBei(t), wo = (vor: number): Punkt => aufWeg(mausweg(t), t - vor);
  return { figur: { ...aufgesessen(m, MAUSSITZ.y, MAUSSITZ.z), gier: m.gier, neigt: m.neigt!, haltung: t > 4.9 && t < 6.6 ? 'winkt' : 'reitet', tempo: 0 }, teile: { maus: m, gras: { x: 0, y: 0, z: 0 } }, streift: [0, 0.22, 0.45, 0.75].map(wo) };
}, [
  { um: 1.55, ort: { x: -20.4, y: 0.5, z: 18 }, klang: 'versteck_laub' }, { um: 2.2, ort: { x: -20.4, y: 0.5, z: 15 }, klang: 'versteck_laub' }, { um: 2.9, ort: { x: -21, y: 0.5, z: 11 }, klang: 'versteck_laub' },
  { um: 3.5, ort: { x: -21, y: 0.5, z: 8 }, klang: 'versteck_laub' }, { um: 4.5, ort: { x: -24, y: 0.5, z: 7 }, klang: 'ente_quietscht', hoehe: 1.8, staerke: 0.6 }, { um: 4.9, ort: { x: -26, y: 1, z: 6 }, klang: 'entkommen' }, { um: 6.3, ort: { x: -35, y: 1, z: 1 }, klang: 'versteck_laub', teile: { zahl: 10, farben: LAUB, wucht: 0.6, gross: 0.2 } },
]);

// ---------------------------------------------------------------- Oberlicht: am Kleiderbügel die Leine entlang über die Straße

const DACHLUKE = AUSGAENGE.find((d) => d.art === 'oberlicht')!, SIMS: Punkt3 = { x: DACHLUKE.a.x, y: OBERLICHT + 0.05, z: -1.15 };
/** Von über dem Fenster bis an den Strommast auf der anderen Seite; in der Mitte hängt sie durch. */
export const LEINE = { von: { x: SIMS.x, y: 7.5, z: -0.9 }, nach: { x: 68.4, y: 6.9, z: STRASSE.z - STRASSE.halb - 4.6 }, tief: 0.9 } as const;
export const leineBei = (u: number): Punkt3 => ({ x: mische(LEINE.von.x, LEINE.nach.x, u), y: mische(LEINE.von.y, LEINE.nach.y, u) - LEINE.tief * 4 * u * (1 - u), z: mische(LEINE.von.z, LEINE.nach.z, u) });
/** So weit hängen Griff und Füße unter der Leine; die Haltung `haengt_dran` hat die Hände bei allen Figuren gleich hoch. */
const HAENGT = STANGE + GRIFFHOEHE, HAUFEN: Punkt3 = { x: 71.4, y: 0, z: -48.6 }, LOS = 4.45, WEICH = 5.05;
const FAHRT: Wegpunkt[] = [[1.2, 0.29, 0, 0], [2.6, 0.58, 0, 0], [LOS, 0.93, 0, 0], [5.4, 0.99, 0, 0]];
const LEINENWAGEN: Wegpunkt[] = [[1.4, 30, 0, SPUR], [3.2, 64, 0, SPUR], [5.2, 102, 0, SPUR]];
const rollt = (t: number): number => aufWeg(FAHRT, t).x;
const haengt = (t: number): Punkt3 => { const l = leineBei(rollt(t)); return { ...l, y: l.y - HAENGT }; };
const faellt = (t: number): Punkt3 => satz(haengt(LOS), { ...HAUFEN, y: 0.1 }, 0.5, klemme((t - LOS) / (WEICH - LOS)));
const LEINENFILM = film(7, [
  // Vor ihm her über die Straße, am Dach der Haltestelle vorbei; unter seinen Füßen fahren die Nachbarn durch.
  { steht: 3, stuetzen: mitfahrt(1.5, 4.1, [46, 44], (t, u) => { const p = haengt(t); return [p.x - 2.2 - 1.6 * u, p.y + 1.7 - 0.5 * u, p.z - 4.5 + 0.8 * u]; }, (t) => stelle(haengt(t), 0.9)) },
  { steht: 6, stuetzen: [
    { t: 4.1, ort: [HAUFEN.x + 4.8, 1.8, HAUFEN.z - 2.2], ziel: (t) => stelle(faellt(t), 0.8), offen: 30 },
    { t: 5.05, ort: [HAUFEN.x + 4.6, 1.6, HAUFEN.z - 2], ziel: (t) => stelle(faellt(t), 0.9), offen: 46 },
    { t: 7, ort: [HAUFEN.x + 4, 1.6, HAUFEN.z - 1.6], ziel: [HAUFEN.x, 1.2, HAUFEN.z], offen: 42 },
  ] },
], (t) => {
  const leine: Fluchtbild['teile'] = { leine: { x: 0, y: 0, z: 0 }, laub: { ...HAUFEN, gross: 1 + 0.12 * Math.exp(-klemme(t - WEICH, 0, 9) * 5) * Math.sin(klemme(t - WEICH, 0, 9) * 24) } }, weg = leineBei(rollt(t)), gier = Math.atan2(LEINE.nach.x - LEINE.von.x, LEINE.nach.z - LEINE.von.z);
  const neigt = Math.sin(t * 3.1) * 0.12 - 0.16;
  if (t < LOS) return { figur: { ...pendel(weg, neigt, gier), gier, neigt, haltung: 'haengt_dran', tempo: 0 }, wagen: aufWeg(LEINENWAGEN, t), teile: { ...leine, buegel: { ...weg, gier, neigt } } };
  const teile = { ...leine, buegel: { ...weg, gier, neigt: Math.sin(t * 9) * 0.4 * Math.exp(LOS - t) } };
  if (t < WEICH) return { figur: { ...faellt(t), gier, haltung: 'faellt', tempo: 0 }, teile };
  // Kurz ist er ganz weg, dann taucht er auf.
  return { figur: t < 5.45 ? null : { ...HAUFEN, y: mische(-0.5, 0.5, stufe(5.45, 5.7, t)), gier: 1.9, haltung: 'jubelt', tempo: 0 }, teile };
}, [
  { um: 1.95, ort: { x: 65, y: 5, z: -20 }, klang: 'seil_ratscht', hoehe: 1.1 }, { um: 3, ort: { x: 60, y: 1, z: SPUR }, klang: 'flitzer_faehrt', hoehe: 0.7 }, { um: 3.4, ort: { x: 66, y: 5, z: -32 }, klang: 'seil_ratscht', hoehe: 1.2 },
  { um: WEICH, ort: { ...HAUFEN, y: 0.8 }, klang: 'versteck_laub', beben: 0.3, staub: 0.5, teile: { zahl: 26, farben: LAUB, wucht: 1, gross: 0.24 } }, { um: 5.5, ort: { ...HAUFEN, y: 1 }, klang: 'versteck_laub', teile: { zahl: 14, farben: LAUB, wucht: 0.8, gross: 0.22 } }, { um: 5.7, ort: HAUFEN, klang: 'entkommen' },
]);

// ---------------------------------------------------------------- Abfluss: im Papierboot den Bach hinunter

const BOOT: { bach: Wegpunkt[]; fern: Wegpunkt[] } = {
  bach: [[0.9, 85.4, 0, 16.2], [1.5, 88.8, 0, 17], [2.3, 93.2, 0, 19.3], [3.2, 97.4, 0, 22.7], [4.4, 101.4, 0, 27.4]],
  fern: [[3.7, 103.6, 0, 31], [4.8, 108.4, 0, 37.2], [6.2, 115.2, 0, 42.4], [8.2, 126, 0, 49.4]],
};
const bootsweg = (t: number): readonly Wegpunkt[] => (t < 4.2 ? BOOT.bach : BOOT.fern);
const bootBei = (t: number): Teil & { gier: number } => { const weg = bootsweg(t), p = aufWeg(weg, t); return { ...p, y: p.y + 0.06 + Math.sin(t * 5.3) * 0.06, gier: richtung(weg, t) + Math.sin(t * 3.7) * 0.16, neigt: Math.sin(t * 5.3 + 1) * 0.1, rollt: Math.sin(t * 4.1) * 0.12 }; };
/** Am Anfang schaut sie noch an ihm vorbei zur Einfahrt, dann nur noch auf ihn. */
const bootsblick = (t: number): Stelle => { const b = bootBei(t), vorbei = 1 - stufe(1.7, 2.5, t); return [b.x - 3.4 * vorbei, b.y + 0.7 + 1.1 * vorbei, b.z]; };
const spritzer = (um: number, zahl: number, wucht: number): Fluchtmarke => ({ um, ort: { ...bootBei(um), y: 0.3 }, klang: 'bekleckst', staerke: 0.7, hoehe: 1.1, teile: { zahl, farben: WASSER, wucht, gross: 0.13 } });
const BOOTSFILM = film(7.2, [
  // Am Ufer neben ihm her, schräg von der Seite: Von vorn verdeckte ihn die Spitze. Sie fängt oben an und schaut über den Zaun: Dahinter liegt die Einfahrt mit dem Gully, aus dem er kam und der in den Bach läuft.
  { steht: 3, stuetzen: [
    { t: 1.5, ort: [95.5, 6.2, 11.6], ziel: bootsblick, offen: 44 },
    { t: 2.8, ort: [99.4, 2.6, 16.8], ziel: bootsblick, offen: 42 },
    { t: 4.19, ort: [105, 1.8, 24.6], ziel: bootsblick, offen: 50 },
  ] },
  { steht: 5.6, stuetzen: mitfahrt(4.2, 7.2, [46, 40], (t, u) => { const p = aufWeg(BOOT.fern, t - 0.72 - 0.4 * u); return [p.x, 2 + 0.5 * u, p.z]; }, (t) => stelle(bootBei(t), 0.9)) },
], (t) => {
  const b = bootBei(t), gier = b.gier, winkt = t > 4.6, um = stufe(4.6, 4.95, t);
  return {
    // Er sitzt hinter der Spitze und hält sich an ihr fest.
    figur: { ...aufgesessen(b, SITZT.y + 0.24 * um, SITZT.z), gier: gier + Math.PI * um, neigt: b.neigt! * Math.cos(Math.PI * um), haltung: winkt ? 'winkt' : 'faehrt', tempo: 0 },
    teile: { boot: b },
  };
}, [
  spritzer(1.6, 16, 0.9), spritzer(2.3, 10, 0.7), spritzer(3, 16, 0.9), spritzer(3.6, 12, 0.7), { um: 5, ort: bootBei(5), klang: 'entkommen' }, spritzer(5.6, 8, 0.5),
]);

// ---------------------------------------------------------------- Gegrabener Gang: ein Erdhügel wandert bis ans Lagerfeuer

const FEUER = LICHTUNGEN[0], AUSSTIEG: Punkt3 = { x: FEUER.x + 3.7, y: 0, z: FEUER.z + 1.1 }, PLATZT = 5.1;
const GANG: { wiese: Wegpunkt[]; lichtung: Wegpunkt[] } = {
  wiese: [[1, 83.6, 0, 9.4], [2.4, 90.2, 0, 8.2], [3.05, 90.6, 0, 8.3], [4.4, 97.6, 0, 10.8]],
  lichtung: [[3.2, FEUER.x + 14, 0, FEUER.z + 1.4], [4.2, FEUER.x + 8.4, 0, FEUER.z + 0.8], [4.95, AUSSTIEG.x, 0, AUSSTIEG.z], [5.1, AUSSTIEG.x, 0, AUSSTIEG.z]],
};
/** Mitten auf der Wiese schaut er einmal heraus, ehe er weitergräbt. */
const guckt = (t: number): number => stufe(2.3, 2.48, t) * (1 - stufe(3.1, 3.26, t));
const gangweg = (t: number): readonly Wegpunkt[] => (t < 3.7 ? GANG.wiese : GANG.lichtung);
const GRABFILM = film(7.6, [
  // Von Norden her: So zieht der Hügel hier wie auf der Lichtung nach links.
  { steht: 2.7, stuetzen: [
    { t: 1.5, ort: [93.2, 1, 5.2], ziel: (t) => stelle(aufWeg(GANG.wiese, t), 0.6), offen: 48 },
    { t: 2.7, ort: [93, 1, 5.4], ziel: (t) => stelle(aufWeg(GANG.wiese, t), 0.6), offen: 42 },
    { t: 3.69, ort: [93.4, 1.2, 5.2], ziel: (t) => stelle(aufWeg(GANG.wiese, t), 0.4), offen: 48 },
  ] },
  // Hinter der Stelle, an der er auftaucht, brennt schon das Feuer.
  { steht: 5.8, stuetzen: [
    { t: 3.7, ort: [FEUER.x + 8, 1.4, FEUER.z + 4], ziel: (t) => stelle(aufWeg(GANG.lichtung, t), 0.4), offen: 52 },
    { t: 5, ort: [FEUER.x + 7.4, 1.3, FEUER.z + 3.4], ziel: (t) => stelle(aufWeg(GANG.lichtung, t), 0.8), offen: 50 },
    { t: 7.6, ort: [FEUER.x + 6.7, 1.4, FEUER.z + 3], ziel: [AUSSTIEG.x - 0.6, 1, AUSSTIEG.z - 0.2], offen: 46 },
  ] },
], (t) => {
  const weg = gangweg(t), kopf = aufWeg(weg, t), an = t < 3.7 ? 1.2 : 3.2, teile: Fluchtbild['teile'] = {}, da = t >= PLATZT, raus = guckt(t);
  // Der erste Hügel ist der Kopf, die anderen bleiben liegen, wo er war, und sacken langsam zusammen.
  for (let i = 0; i < MENGE.huegel; i++) {
    if (i === 0) { teile.huegel0 = { ...kopf, gross: da ? 1.35 : 1.05 + Math.sin(t * 17) * 0.08 * (1 - raus), gier: 0 }; continue; }
    const schritt = 0.16, um = (Math.floor(t / schritt) - i + 1) * schritt;
    if (um < an) continue;
    const alt = t - um; teile[`huegel${i}`] = { ...aufWeg(weg, um), gross: (0.45 + 0.5 * stufe(0, 0.12, alt)) * (1 - 0.35 * stufe(0.5, 2, alt)), gier: um * 40 };
  }
  // Die Schaufel ragt heraus wie eine Haifischflosse.
  // Platzt der Hügel, fliegt sie heraus und bleibt daneben stecken.
  const flug = klemme((t - PLATZT) / 0.5), her = richtung(weg, Math.min(t, 4.9));
  teile.schaufel = da ? { ...satz({ ...aufWeg(weg, PLATZT), y: 0.34 }, { x: AUSSTIEG.x + 0.6, y: 0.25, z: AUSSTIEG.z - 0.95 }, 1.6, flug), neigt: -0.2 * flug, rollt: -0.12 * flug, gier: mische(her, 0.6, flug) } : { x: kopf.x - 0.75 * raus, y: 0.34 + Math.sin(t * 12) * 0.08 * (1 - raus), z: kopf.z - 0.3 * raus, gier: her, neigt: Math.sin(t * 9) * 0.22 * (1 - raus), rollt: 0.25 * raus };
  if (da) return { figur: { ...AUSSTIEG, y: mische(-1, 0.32, stufe(PLATZT, PLATZT + 0.2, t)) + 0.5 * Math.max(0, Math.sin(klemme((t - PLATZT) / 0.5) * Math.PI)), gier: 1.9, haltung: t < PLATZT + 0.45 ? 'springt' : 'jubelt', tempo: 0 }, teile };
  return { figur: raus > 0 && t < 3.7 ? { ...kopf, y: mische(-1.1, -0.12, raus), gier: 2.4, haltung: 'spaeht', tempo: Math.sin(t * 5.5) } : null, teile };
}, [
  { um: 1.6, ort: { x: 86.6, y: 0, z: 9 }, klang: 'broeckeln' }, { um: 2.35, ort: { x: 90.2, y: 0.3, z: 8.2 }, klang: 'broeckeln', hoehe: 1.3, staub: 0.3 }, { um: 3.2, ort: { x: 91.6, y: 0, z: 8.6 }, klang: 'broeckeln', hoehe: 1.15, staub: 0.3 }, { um: 3.9, ort: { ...AUSSTIEG, x: FEUER.x + 10 }, klang: 'broeckeln' },
  { um: PLATZT, ort: { ...AUSSTIEG, y: 0.4 }, klang: 'holz_bricht', staerke: 0.6, beben: 0.4, staub: 0.25, teile: { zahl: 24, farben: ERDE, wucht: 1.2, gross: 0.24 } }, { um: 5.5, ort: AUSSTIEG, klang: 'entkommen' },
]);

// ---------------------------------------------------------------- Toilette: auf einem Stück Seife den Rinnstein entlang

const RINNE = STRASSE.z + STRASSE.halb - 0.8, SEIFENHOEHE = 0.33;
const SEIFE: { rinne: Wegpunkt[]; quer: Wegpunkt[] } = {
  rinne: [[0.9, -14.2, 0.05, RINNE], [2.6, -2.4, 0.05, RINNE], [4.6, 11.4, 0.05, RINNE]],
  // Schräg über die Straße, mit einem Satz über den Bordstein, und auf der Wiese stellt er sich quer.
  quer: [[3.9, 14.6, 0.05, -31.6], [4.7, 20.2, 0.05, -36.4], [5.4, 24, 0, -43.6], [6, 26.3, 0, -50.4], [6.55, 27.2, 0, -54.4], [6.95, 27.4, 0, -55.4]],
};
const seifenweg = (t: number): readonly Wegpunkt[] => (t < 4.2 ? SEIFE.rinne : SEIFE.quer);
const seifeBei = (t: number): Teil & { gier: number } => {
  const weg = seifenweg(t), quer = t >= 4.2, p = amBoden(aufWeg(weg, t)), bremst = quer ? stufe(6.1, 6.6, t) : 0, ruhig = 1 - stufe(6.4, 6.9, t);
  return { ...p, y: p.y + (quer ? hopser(p.z) : 0) + Math.abs(Math.sin(t * 7)) * 0.05 * ruhig, gier: richtung(weg, t) + Math.sin(t * 4.3) * 0.14 * ruhig + 1.2 * bremst, neigt: (Math.sin(t * 6.1) * 0.05 - 0.05) * ruhig, rollt: Math.sin(t * 5.1) * 0.06 * ruhig };
};
/** Er steht quer darauf, die linke Schulter voran. */
const surfer = (t: number): NonNullable<Fluchtbild['figur']> => { const s = seifeBei(t); return { x: s.x, y: s.y + SEIFENHOEHE, z: s.z, gier: s.gier - R, haltung: t > 6.6 ? 'jubelt' : 'surft', tempo: 0 }; };
const SEIFENWAGEN: Wegpunkt[] = [[1.2, -21, 0, SPUR], [2.6, -9.6, 0, SPUR], [4.2, 1.6, 0, SPUR], [5, 7, 0, SPUR], [5.8, 9, 0, SPUR]];
const SCHAUM = ['#ffffff', '#fdfdf8', '#d3ecf3'] as const;
/** Der Schaum spritzt hinter ihm hoch: Vorn flögen ihm die Fetzen vors Gesicht. */
const schaeumt = (um: number, zahl: number, wucht: number): Fluchtmarke => ({ um, ort: { ...aufWeg(seifenweg(um), um - 0.22), y: 0.15 }, klang: 'bekleckst', staerke: 0.6, hoehe: 1.2, teile: { zahl, farben: SCHAUM, wucht, gross: 0.14 } });
/** Hinter ihm steigen Seifenblasen auf, eine nach der anderen, und platzen. */
function blasen(t: number, teile: Fluchtbild['teile']): void {
  const ab = t < 4.2 ? 0.9 : 3.9, lebt = 1.5;
  for (let i = 0; i < MENGE.blase; i++) {
    const u = (((t + (i * lebt) / MENGE.blase) % lebt) + lebt) % lebt / lebt, um = t - u * lebt;
    if (um < ab || u > 0.95) continue;
    const da = aufWeg(seifenweg(t), um), w = i * 2.4;
    teile[`blase${i}`] = { x: da.x + Math.sin(w + u * 3) * (0.35 + 0.5 * u), y: da.y + 0.3 + 1.9 * u, z: da.z + Math.cos(w + u * 2) * (0.35 + 0.5 * u), gross: Math.min(1, u * 5) * (0.6 + 0.35 * (i % 3)) };
  }
}
const SEIFENFILM = film(7.4, [
  // Vor ihm her, vom Gehweg aus: Hinter ihm kommt das Auto näher.
  { steht: 3, stuetzen: mitfahrt(1.15, 4.2, [46, 40], (t, u) => { const p = aufWeg(SEIFE.rinne, t); return [p.x + 4.2 - 1.2 * u, 1.35, RINNE + 3.1 + 0.3 * u]; }, (t) => { const p = surfer(t); return [p.x - 0.5, p.y + 0.55, p.z - 0.3]; }) },
  { steht: 6.9, stuetzen: [
    { t: 4.2, ort: [NORDTOR.x + 0.4, 1, -45.6], ziel: (t) => stelle(surfer(t), 0.6), offen: 22 },
    { t: 5, ort: [NORDTOR.x + 2, 1.05, -49], ziel: (t) => stelle(surfer(t), 0.6), offen: 32 },
    { t: 5.7, ort: [NORDTOR.x + 4.2, 1.15, -54.6], ziel: (t) => stelle(surfer(t), 0.6), offen: 38 },
    { t: 6.5, ort: [NORDTOR.x + 5, 1.25, -57.8], ziel: (t) => stelle(surfer(t), 0.6), offen: 42 },
    { t: 7.4, ort: [NORDTOR.x + 4.8, 1.3, -57.8], ziel: (t) => stelle(surfer(t), 0.65), offen: 38 },
  ] },
], (t) => {
  const s = seifeBei(t), teile: Fluchtbild['teile'] = { seife: s };
  if (t < 4.2) teile.schwall = { x: -26, y: -0.12, z: RINNE, gier: R, lang: s.x + 27.6 };
  blasen(t, teile);
  return { figur: surfer(t), wagen: aufWeg(SEIFENWAGEN, t), teile };
}, [
  schaeumt(1.7, 6, 0.4), schaeumt(2.5, 7, 0.4), { um: 2.9, ort: { x: -6, y: 1, z: SPUR }, klang: 'stein_schabt', hoehe: 1.6 }, schaeumt(3.4, 7, 0.4), { um: 5.05, ort: { x: 22, y: 0.4, z: BORDE[1]! }, klang: 'sprung' }, schaeumt(5.5, 18, 1), schaeumt(6.3, 26, 1.1), { um: 6.6, ort: seifeBei(6.6), klang: 'entkommen' },
]);

// ---------------------------------------------------------------- Loch im Garagentor: im Papierflugzeug über den Wald und in ein Vogelnest

/** Das Nest sitzt auf einem abgebrochenen Stamm auf der Lichtung im Osten; `y`: so hoch liegt sein Boden. */
export const NEST = { x: LICHTUNGEN[2].x - 2.8, y: 5.2, z: LICHTUNGEN[2].z - 0.4 } as const;
/** So fliegt er übers Haus davon, und so kommt er durch die Schneise auf das Nest zu. */
const KURS = 2.87, ANFLUG = R;
/** Über den Wipfeln dreht er ein Looping: hier unten, so weit im Halbmesser, von wann bis wann. */
const LOOPING = { x: 97, y: 21.5, z: 30, r: 3.1, von: 2.8, bis: 4.2, weiter: 2.2 } as const;
const voraus = ({ x, y, z }: Punkt3, kurs: number, vor: number, seit = 0, hoch = 0): Punkt3 => ({ x: x + Math.sin(kurs) * vor + Math.cos(kurs) * seit, y: y + hoch, z: z + Math.cos(kurs) * vor - Math.sin(kurs) * seit });
const LANDUNG = 5.98, FLIEGER: { tor: Wegpunkt[]; nest: Wegpunkt[] } = {
  // Nach Norden hinaus und gleich vom Haus weg, sonst streifte er dessen Dach.
  tor: [[-0.1, 73.2, 8.3, 19.3], [0.7, 73.6, 8.9, 10.3], [1.5, 75.4, 10.6, 1.3], [2.2, 79, 13, -6.1]],
  // Dicht über die Köpfe der Küken hinweg.
  nest: ([[4.4, -22, 6.4], [5.1, -11.4, 3.9], [5.55, -5, 2.6], [5.78, -1.6, 2.05], [LANDUNG, 0.55, 0.64], [6.3, 0.95, 0.56]] as const).map(([t, vor, hoch]): Wegpunkt => { const p = voraus(NEST, ANFLUG, vor, 0, hoch); return [t, p.x, p.y, p.z]; }),
};
/** So steil geht es dort nach oben: negativ, wie sich etwas mit der Nase nach oben neigt. */
const steigung = (weg: readonly Wegpunkt[], t: number): number => { const a = aufWeg(weg, t - 0.06), b = aufWeg(weg, t + 0.06); return -Math.atan2(b.y - a.y, Math.max(1e-3, Math.hypot(b.x - a.x, b.z - a.z))); };
const fliegerBei = (t: number): Teil & { gier: number; neigt: number } => {
  if (t < 2.2) return { ...aufWeg(FLIEGER.tor, t), gier: richtung(FLIEGER.tor, t), neigt: steigung(FLIEGER.tor, t), rollt: 0.16 * stufe(0.8, 1.7, t) };
  if (t < 4.4) {
    const { r, von, bis, weiter } = LOOPING, schnell = (RUND * r + weiter) / (bis - von), u = klemme((t - von) / (bis - von)), w = u * RUND;
    // Davor und danach geradeaus, dazwischen einmal herum; dabei kommt er ein Stück weiter, sonst sähe es aus wie an einer Schnur.
    return { ...voraus(LOOPING, KURS, schnell * (Math.min(0, t - von) + Math.max(0, t - bis)) + Math.sin(w) * r + u * weiter, 0, r * (1 - Math.cos(w))), gier: KURS, neigt: -w };
  }
  // Es plumpst ins Nest, federt nach und liegt dann mit der Nase auf dem Rand.
  const da = klemme((t - LANDUNG) / 0.3), federt = t < LANDUNG ? 0 : Math.exp(-(t - LANDUNG) * 4) * Math.sin((t - LANDUNG) * 15) * 0.1;
  return { ...aufWeg(FLIEGER.nest, t), gier: ANFLUG + 0.1 * da, neigt: mische(t < LANDUNG ? steigung(FLIEGER.nest, t) : 0.5, -0.1, da) + federt, rollt: 0.08 * da };
};
/** Die Küken sitzen hinten im Nest und schauen dorthin, wo er landet; `vor` und `seit` von der Mitte aus. */
const KUEKEN = [{ vor: -1.05, seit: -1.5, gross: 1 }, { vor: -1, seit: 1.5, gross: 0.92 }, { vor: -1.65, seit: 0.05, gross: 1.14 }] as const;
const FLIEGERFILM = film(7.5, [
  // Aus dem Loch heraus, auf einen zu und über den Zaun davon. Die Kamera steht über der Krone des Apfelbaums, nicht darin.
  { steht: 1.1, stuetzen: [
    { t: 0, ort: [79.4, 9.3, 4.9], ziel: (t) => stelle(fliegerBei(t), 0.6), offen: 26 },
    { t: 0.8, ort: [79.4, 9.4, 4.7], ziel: (t) => stelle(fliegerBei(t), 0.6), offen: 38 },
    { t: 1.3, ort: [79.4, 9.5, 4.4], ziel: (t) => stelle(fliegerBei(t), 0.6), offen: 48 },
    { t: 2.19, ort: [79.6, 9.7, 3.7], ziel: (t) => stelle(fliegerBei(t), 0.6), offen: 44 },
  ] },
  // Über den Wipfeln einmal kopfüber, dahinter das Haus.
  { steht: 3.1, stuetzen: mitfahrt(2.2, 4.4, [44, 50], (t, u) => stelle(voraus(LOOPING, KURS, mische(-5.4, 5.8, u), -7 - 2.4 * Math.sin(Math.PI * klemme(u * 1.15)), 1.6 + 1.6 * u)), (t) => { const p = fliegerBei(t); return [mische(LOOPING.x, p.x, 0.8), mische(LOOPING.y + LOOPING.r, p.y + 0.5, 0.72), mische(LOOPING.z, p.z, 0.8)]; }) },
  // Vom Rand des Nests aus: Er kommt durch die Schneise herunter, dicht über drei Köpfe hinweg.
  { steht: 7, stuetzen: [
    { t: 4.4, ort: stelle(voraus(NEST, ANFLUG, 5.6, 2.3, 2.7)), ziel: (t) => stelle(fliegerBei(t), 0.5), offen: 24 },
    { t: 5.3, ort: stelle(voraus(NEST, ANFLUG, 5.7, 2.2, 2.7)), ziel: (t) => stelle(fliegerBei(t), 0.5), offen: 30 },
    { t: 6, ort: stelle(voraus(NEST, ANFLUG, 5.9, 2, 2.6)), ziel: (t) => stelle(fliegerBei(t), 0.55), offen: 44 },
    { t: 7.5, ort: stelle(voraus(NEST, ANFLUG, 5.7, 1.4, 2.2)), ziel: (t) => stelle(fliegerBei(t), 0.8), offen: 34 },
  ] },
], (t) => {
  const f = fliegerBei(t), steht = t >= 6.75, teile: Fluchtbild['teile'] = { flieger: f };
  if (t >= 4.4) {
    teile.nest = { x: NEST.x, y: 0, z: NEST.z, gier: ANFLUG };
    // Sie ducken sich, wenn es über sie wegfliegt, und hüpfen danach vor Aufregung.
    KUEKEN.forEach(({ vor, seit, gross }, i) => { teile[`kueken${i}`] = { ...voraus(NEST, ANFLUG, vor, seit, -0.3 * stufe(5.35, 5.65, t) * (1 - stufe(6, 6.25, t)) + (t > 6.3 ? Math.abs(Math.sin((t + i * 0.23) * 6.5)) * 0.13 : 0)), gier: Math.atan2(-seit, 1.6 - vor) + ANFLUG, gross }; });
  }
  const sitzt = aufgesessen(f, 0, 0);
  return { figur: steht ? { ...sitzt, y: sitzt.y + 0.55 * Math.max(0, Math.sin(klemme((t - 6.75) / 0.36) * Math.PI)), gier: f.gier + 0.12, haltung: t < 7.1 ? 'springt' : 'jubelt', tempo: 0 } : { ...sitzt, gier: f.gier, neigt: f.neigt, haltung: t > 6.35 ? 'winkt' : 'faehrt', tempo: 6 }, teile };
}, [
  { um: 0.1, ort: { x: 73.2, y: 8.4, z: 18.3 }, klang: 'versteck_papier', staerke: 1 }, { um: 0.9, ort: { x: 74, y: 9.4, z: 7.3 }, klang: 'weggeweht', staerke: 0.8, hoehe: 1.1 },
  { um: 2.85, ort: { ...LOOPING }, klang: 'weggeweht', staerke: 0.8 }, { um: 3.55, ort: { ...LOOPING, y: LOOPING.y + 6 }, klang: 'weggeweht', staerke: 0.6, hoehe: 1.3 },
  { um: 5.2, ort: NEST, klang: 'ente_quietscht', hoehe: 1.7, staerke: 0.5 }, { um: LANDUNG, ort: NEST, klang: 'versteck_laub', beben: 0.3, teile: { zahl: 18, farben: FLAUM, wucht: 0.6, gross: 0.16 } },
  { um: 6.3, ort: NEST, klang: 'ente_quietscht', hoehe: 1.85, staerke: 0.6 }, { um: 6.55, ort: NEST, klang: 'ente_quietscht', hoehe: 1.6, staerke: 0.6 }, { um: 6.85, ort: NEST, klang: 'entkommen' },
]);

// ---------------------------------------------------------------- Alle zusammen

/** Was dem Auto passiert, wenn es nicht über die Autostrecke kam: alles ab der Straße. */
const ohneSchranke = (f: Flucht): Flucht => { const ab = f.schnitte[0]!, weg = f.stuetzen.filter((s) => s.t < ab).length; return { ...f, schnitte: f.schnitte.slice(1), stuetzen: f.stuetzen.slice(weg), steht: f.steht.slice(1).map((i) => i - weg), marken: f.marken.filter((m) => m.um >= ab) }; };
/** Durch diese Ausgänge kommt man in den Garten und dann durch eines seiner Tore: womit es dort losgeht und wie es weitergeht. */
const AM_TOR: Readonly<Record<string, readonly [Torart, Flucht]>> = {
  klappe: ['auto', ohneSchranke(AUTOFILM)], fenster: ['gans', GANSFILM], luke: ['gully', GULLYFILM], gitter: ['wind', PUSTEFILM], mauerloch: ['maus', MAUSFILM],
  oberlicht: ['leine', LEINENFILM], abfluss: ['boot', BOOTSFILM], grabung: ['grube', GRABFILM], toilette: ['seife', SEIFENFILM],
};
const ZEUG: Torzeug = { gans: { y: RUECKEN, z: 0 }, maus: MAUSSITZ, mausAuf, leine: { ...LEINE, bei: leineBei }, laub: LAUB, wasser: WASSER, erde: ERDE, flaum: FLAUM, schaum: SCHAUM };
/** Je Tor hundert Nummern weiter; ab 500 stehen die auf der Kreatur (momo.ts). */
const JE_TOR = 100;
/** Welcher Film läuft, wenn man durch `durchgang` aus dem Haus kam und dann durch `tor` hinaus. Weiß man das Tor nicht, ist es das zur Straße. */
export function fluchtweg(durchgang: number, tor: number | null): number {
  if (!Object.keys(AM_TOR).some((art) => nr(art) === durchgang) || tor === AUTOTOR.nr) return durchgang;
  return durchgang + JE_TOR * ((GARTENTORE.some((t) => t.nr === tor) ? tor! : GARTENTORE.find((t) => t.achse === 'z')!.nr) + 1);
}
/** Der Filter im Aquarium. Von dort geht es an keinem Gartentor vorbei. */
export const FILTERWEG = nr('filter');
/** Je Weg sein Film; der Schlüssel kommt aus `fluchtweg`, auf der Kreatur aus `momoweg` (momo.ts). */
export const FLUCHTEN: Readonly<Record<number, Flucht>> = {
  ...Object.fromEntries(Object.entries(AM_TOR).flatMap(([art, [wie, weiter]]) => GARTENTORE.map((t) => [fluchtweg(nr(art), t.nr), abTor(t.nr, wie, ZEUG, weiter)]))),
  // Über die Autostrecke geht es durch ihr eigenes Tor, und wer fliegt, reitet oder Boot fährt, kommt nie an eines.
  [nr('klappe')]: AUTOFILM, [FLIEGERWEG.nr]: FLIEGERFILM, [nr('eichhorn')]: EICHHORNFILM, [nr('maeher')]: MAEHERFILM, [nr('papierboot')]: FLUTFILM, ...MOMOFILME, [FILTERWEG]: BEUTELFILM, [FILTER_MIT_MOMO]: BEUTELMOMOFILM,
  [WURMWEG]: WURMFILM,
};
/** Was zwischen den beiden Bildern geschah. Wer mitten hinein kommt oder lange weg war, holt nichts nach. */
export const fluchtmarken = (weg: number, vorher: number, jetzt: number): readonly Fluchtmarke[] => (jetzt <= vorher || jetzt - vorher > 0.5 ? [] : FLUCHTEN[weg]!.marken.filter((m) => m.um > vorher && m.um <= jetzt));

/** Danach sitzt man am Lagerfeuer auf der Lichtung im Westen; dort sind auch alle, die es vor einem geschafft haben. */
export function amLagerfeuer(id: MenschId): Punkt3 & { gier: number } {
  const w = 1.1 + id * 0.62, x = FEUER.x + Math.sin(w) * 3.2, z = FEUER.z + Math.cos(w) * 3.2;
  return { ...amBoden({ x, y: 0, z }), gier: (w + Math.PI) % RUND };
}
