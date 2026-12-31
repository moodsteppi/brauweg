/**
 * Die acht Fluchtfilme: Wer durch ein Gartentor ist, sieht noch einmal, wie er aus dem Haus kam und wie es danach weiterging. Jeder Ausgang hat seine eigene Art zu fliehen.
 * Die Runde ist für ihn da schon vorbei, die Regeln wissen davon nichts, und nur er selbst sieht den Film.
 *
 * Nur Rechnen, ohne three.js: Aus den Sekunden seit dem Tor folgt, wo alle und alles ist und wo die Kamera steht. Zwischen zwei Einstellungen wird hart geschnitten.
 * Die Requisiten baut requisiten.ts, abgespielt wird er wie die Sabotagen (sabotagefilm.ts).
 */
import { AUSGAENGE, OBERLICHT } from '@brauweg/schuhkarton-kern/jagd/arena';
import { GARTENTORE, tormitte } from '@brauweg/schuhkarton-kern/jagd/grund';
import type { MenschId, Punkt, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { MenschZustandsname } from '../../../modelle/mensch';
import { klemme, mische } from '../../../modelle/stil-haus';
import { aufWeg, richtung, tempo, type Stelle, type Stuetze, type Wegpunkt } from '../../filmweg';
import type { Klangname } from '../../klang/rezepte';
import { bodenhoehe, LICHTUNGEN, STRASSE } from '../umgebung';

/** Was nur in den Filmen vorkommt. Von manchem gibt es mehrere. */
export const MENGE = { samen: 6, huegel: 13, gans: 3 } as const;
export type Requisit = 'maus' | 'schirm' | 'pusteblume' | 'buegel' | 'leine' | 'deckel' | 'gully' | 'boot' | 'schwall' | 'schaufel' | 'laub' | 'gras' | `gans${number}` | `samen${number}` | `huegel${number}`;
export interface Teil extends Punkt3 { gier?: number; neigt?: number; rollt?: number; /** 1 = so groß wie gebaut. */ gross?: number; /** Nur längs z gestreckt. */ lang?: number }
export interface Fluchtbild {
  /** Der Entkommene; `null`: gerade nicht zu sehen. `neigt` und `rollt` um die Hüfte. */
  figur: (Punkt3 & { gier: number; neigt?: number; haltung: MenschZustandsname; tempo: number }) | null;
  /** Das Spielzeugauto; dann sitzt er darin. */
  flitzer?: (Punkt3 & { winkel: number; tempo: number }) | undefined;
  /** Das Auto der Nachbarn; ohne das fährt es, wie es immer fährt. */
  wagen?: Punkt | undefined;
  teile: Partial<Record<Requisit, Teil>>;
  /** Durch das hohe Gras läuft etwas: wo es jetzt ist und wo es eben war. Die Halme weichen aus und schwingen nach. */
  streift?: readonly Punkt[] | undefined;
}
/** Ein Augenblick, in dem etwas zu hören oder zu spüren ist. `staub` und `beben` von 0 bis 1; `teile`: So viele Fetzen in diesen Farben fliegen. */
export interface Fluchtmarke { um: number; ort: Punkt3; klang?: Klangname; staerke?: number; hoehe?: number; staub?: number; beben?: number; teile?: { zahl: number; farben: readonly string[]; wucht: number; gross: number } }
export interface Flucht {
  dauer: number;
  /** Zu diesen Zeiten springt die Kamera in die nächste Einstellung. */
  schnitte: readonly number[];
  stuetzen: readonly Stuetze[];
  /** Je Einstellung die Stütze, die als stehendes Bild gilt, wenn weniger Bewegung eingestellt ist. */
  steht: readonly number[];
  bild: (t: number) => Fluchtbild;
  marken: readonly Fluchtmarke[];
}

/** Wo im Papierboot die Füße dessen sind, der darin sitzt: so weit hinter der Mitte und so hoch. */
const SITZT = { y: 0.16, z: 0.62 } as const;
const RUND = Math.PI * 2, R = Math.PI / 2;
const stufe = (a: number, b: number, t: number): number => { const u = klemme((t - a) / (b - a)); return u * u * (3 - 2 * u); };
const stelle = ({ x, y, z }: Punkt3, hoch = 0): Stelle => [x, y + hoch, z];
/** Ein Satz von `a` nach `b`, `hoch` Meter über die gerade Linie. */
const satz = (a: Punkt3, b: Punkt3, hoch: number, u: number): Punkt3 => ({ x: mische(a.x, b.x, u), y: mische(a.y, b.y, u) + hoch * 4 * u * (1 - u), z: mische(a.z, b.z, u) });
/** Stellt es auf die Wiese: Hinten steigt sie an. */
const amBoden = (p: Punkt3): Punkt3 => ({ ...p, y: p.y + Math.max(0, bodenhoehe(p.x, p.z)) });
const LAUB = ['#c98d3c', '#b5562f', '#8dab62', '#dba63c'] as const, WASSER = ['#6fb1d0', '#a9d6ea', '#ffffff'] as const, ERDE = ['#7a5a3c', '#96714c', '#5e4630'] as const, FLAUM = ['#fffdf6', '#f3eee0'] as const;
const nr = (art: string): number => AUSGAENGE.find((d) => d.art === art)!.nr;
const NORDTOR = tormitte(GARTENTORE.find((t) => t.achse === 'z')!), SPUR = STRASSE.z + 2.6;

// ---------------------------------------------------------------- Katzenklappe: im Spielzeugauto über die Straße

const KLAPPE = AUSGAENGE.find((d) => d.art === 'klappe')!.b;
const AUTO: { klappe: Wegpunkt[]; strasse: Wegpunkt[]; wald: Wegpunkt[]; nachbar: Wegpunkt[] } = {
  klappe: [[-0.5, KLAPPE.x, 0, 5], [0.35, KLAPPE.x, 0, 0], [1, KLAPPE.x - 0.4, 0, -5.4], [2, KLAPPE.x - 2.6, 0, -13]],
  strasse: [[1, NORDTOR.x, 0, -16], [2.6, NORDTOR.x + 0.2, 0, -29], [4.6, NORDTOR.x + 0.6, 0, -48]],
  wald: [[3.6, NORDTOR.x + 0.6, 0, -42.6], [4.9, NORDTOR.x - 0.6, 0, -52], [5.9, NORDTOR.x - 4.4, 0, -60], [7.4, NORDTOR.x - 9, 0, -74]],
  nachbar: [[0.6, -22, 0, SPUR], [2, 4, 0, SPUR], [2.75, NORDTOR.x - 9.4, 0, SPUR], [3, NORDTOR.x - 9.2, 0, SPUR]],
};
/** Über den Bordstein hüpft es. */
const BORDE = [STRASSE.z + STRASSE.halb + 0.2, STRASSE.z - STRASSE.halb - 0.2];
const hopser = (z: number): number => BORDE.reduce((h, b) => { const u = (b + 0.5 - z) / 2.6; return h + (u > 0 && u < 1 ? 0.55 * 4 * u * (1 - u) : 0); }, 0);
const autoBei = (t: number): Punkt3 & { winkel: number; tempo: number } => {
  const weg = t < 1.6 ? AUTO.klappe : t < 4.2 ? AUTO.strasse : AUTO.wald, p = amBoden(aufWeg(weg, t));
  return { ...p, y: p.y + (t < 1.6 ? 0 : hopser(p.z)), winkel: richtung(weg, t), tempo: tempo(weg, t) };
};
const AUTOFILM: Flucht = {
  dauer: 6.8, schnitte: [1.6, 4.2], steht: [1, 3, 5],
  stuetzen: [
    { t: 0, ort: [KLAPPE.x - 4, 1.1, -6.4], ziel: (t) => stelle(autoBei(t), 0.6), offen: 56 },
    { t: 1.5, ort: [KLAPPE.x - 5, 1.3, -7.6], ziel: (t) => stelle(autoBei(t), 0.6), offen: 50 },
    { t: 1.6, ort: [NORDTOR.x + 6.6, 1.2, -44.4], ziel: (t) => stelle(autoBei(t), 0.9), offen: 48 },
    { t: 3, ort: [NORDTOR.x + 6, 1.3, -44], ziel: (t) => stelle(autoBei(t), 0.9), offen: 56 },
    { t: 4.19, ort: [NORDTOR.x + 5.4, 1.5, -44.6], ziel: (t) => stelle(autoBei(t), 0.8), offen: 58 },
    { t: 4.2, ort: [NORDTOR.x + 1.6, 1.5, -42.4], ziel: (t) => stelle(autoBei(t), 1.6), offen: 54 },
    { t: 6.8, ort: [NORDTOR.x + 1.2, 2.1, -45.4], ziel: (t) => stelle(autoBei(t), 2.6), offen: 46 },
  ],
  bild: (t) => ({ figur: { ...autoBei(t), gier: 0, haltung: t > 4.9 ? 'winkt' : 'faehrt', tempo: 6 }, flitzer: autoBei(t), wagen: aufWeg(AUTO.nachbar, t), teile: {} }),
  marken: [
    { um: 0.2, ort: KLAPPE, klang: 'klappe', staerke: 0.9 }, { um: 0.3, ort: KLAPPE, klang: 'auto_springt' }, { um: 0.5, ort: KLAPPE, staub: 0.4 },
    { um: 1.7, ort: { x: NORDTOR.x, y: 0.4, z: -24 }, klang: 'auto_faehrt' }, { um: 2.35, ort: { x: NORDTOR.x - 8, y: 1, z: SPUR }, klang: 'stein_schabt', hoehe: 1.5 }, { um: 2.7, ort: { x: NORDTOR.x - 6.4, y: 0, z: SPUR }, staub: 0.8, beben: 0.25 },
    { um: 3.6, ort: { x: NORDTOR.x, y: 0.4, z: BORDE[1]! }, klang: 'auto_springt', hoehe: 1.15 }, { um: 5, ort: { x: NORDTOR.x, y: 0.4, z: -52 }, klang: 'entkommen' },
  ],
};

// ---------------------------------------------------------------- Fenster: Sprung auf eine Wildgans, ab über den Wald

const FENSTER = AUSGAENGE.find((d) => d.art === 'fenster')!, BANK: Punkt3 = { x: FENSTER.a.x + 0.9, y: FENSTER.a.y, z: FENSTER.a.z };
const GANS: { haus: Wegpunkt[]; wald: Wegpunkt[]; fern: Wegpunkt[] } = {
  haus: [[-0.8, 73.4, 3, 9], [0.95, 71.6, 4.1, 25.4], [1.4, 72.4, 4, 29], [2.6, 78, 7, 38]],
  wald: [[1.4, 86, 11, 38], [3, 98, 13.6, 20], [4.9, 112, 17.5, -6]],
  fern: [[3.6, 116, 19, -8], [5, 125, 21.5, -24], [8.2, 150, 34, -72]],
};
const gansBei = (t: number, i = 0): Teil => {
  const weg = t < 1.95 ? GANS.haus : t < 4.4 ? GANS.wald : GANS.fern, p = aufWeg(weg, t), gier = richtung(weg, t), seite = i === 0 ? 0 : i % 2 ? 1 : -1;
  // Die anderen fliegen schräg dahinter.
  return { x: p.x - Math.sin(gier) * 3.4 * Math.abs(seite) + Math.cos(gier) * 3 * seite, y: p.y + Math.sin(t * 5.2 + i) * 0.12 + 0.3 * Math.abs(seite), z: p.z - Math.cos(gier) * 3.4 * Math.abs(seite) - Math.sin(gier) * 3 * seite, gier, neigt: -0.1, rollt: Math.sin(t * 1.4 + i) * 0.1 };
};
const AUFSITZEN = 0.95, RUECKEN = 0.34;
const GANSFILM: Flucht = {
  dauer: 7.2, schnitte: [1.95, 4.4], steht: [1, 3, 5],
  stuetzen: [
    { t: 0, ort: [77.4, 5.2, 32.4], ziel: [70.6, 4.9, 25.8], offen: 52 },
    { t: 1, ort: [77.8, 5, 31.6], ziel: [71.4, 4.8, 26.6], offen: 50 },
    { t: 1.94, ort: [78.4, 5, 30.6], ziel: (t) => stelle(aufWeg(GANS.haus, t), 0.6), offen: 56 },
    { t: 1.95, ort: [95.6, 12.4, 38], ziel: (t) => stelle(aufWeg(GANS.wald, t), 0.7), offen: 46 },
    { t: 3.1, ort: [104.4, 14.6, 21.6], ziel: (t) => stelle(aufWeg(GANS.wald, t), 0.7), offen: 44 },
    { t: 4.39, ort: [115, 17.2, 2], ziel: (t) => stelle(aufWeg(GANS.wald, t), 0.7), offen: 46 },
    { t: 4.4, ort: [117, 21, -5], ziel: (t) => stelle(aufWeg(GANS.fern, t), 0.9), offen: 50 },
    { t: 7.2, ort: [119, 23, -11], ziel: (t) => stelle(aufWeg(GANS.fern, t), 2.4), offen: 34 },
  ],
  bild: (t) => {
    const g = gansBei(t), sitzt = { x: g.x, y: g.y + RUECKEN, z: g.z }, u = klemme((t - 0.35) / (AUFSITZEN - 0.35)), p = t < AUFSITZEN ? satz(BANK, sitzt, 1.1, u) : sitzt;
    return {
      figur: { ...p, gier: t < 0.35 ? R : t < AUFSITZEN ? mische(R, g.gier!, u) : g.gier!, haltung: t < 0.35 ? 'steht' : t < AUFSITZEN ? 'springt' : t > 5.4 ? 'winkt' : 'reitet', tempo: 0 },
      teile: { gans0: g, ...(t < 1.95 ? {} : { gans1: gansBei(t, 1), gans2: gansBei(t, 2) }) },
    };
  },
  marken: [
    { um: 0.36, ort: BANK, klang: 'sprung' }, { um: 0.6, ort: BANK, klang: 'weggeweht', staerke: 0.7 }, { um: AUFSITZEN, ort: { x: 71.6, y: 4.4, z: 25.4 }, klang: 'versteck_stoff', beben: 0.12, teile: { zahl: 9, farben: FLAUM, wucht: 0.5, gross: 0.6 } },
    { um: 1.15, ort: { x: 72, y: 4.4, z: 27 }, klang: 'ente_quietscht', hoehe: 0.62 }, { um: 2.4, ort: { x: 92, y: 12, z: 30 }, klang: 'weggeweht', staerke: 0.6 }, { um: 4.7, ort: { x: 124, y: 21, z: -22 }, klang: 'ente_quietscht', hoehe: 0.55, staerke: 0.7 }, { um: 5, ort: { x: 124, y: 21, z: -22 }, klang: 'entkommen' },
  ],
};

// ---------------------------------------------------------------- Bodenluke: aus dem Gully, das Auto der Nachbarn nimmt einen mit

const GULLY: Punkt3 = { x: 7, y: 0.07, z: STRASSE.z - 2 }, KOPF = 1.06, HECK = { x: -2.75, y: 2.12 } as const;
const MITFAHRT: { kommt: Wegpunkt[]; faehrt: Wegpunkt[] } = {
  kommt: [[1.7, -34, 0, SPUR], [2.8, -8, 0, SPUR], [3.6, GULLY.x + 1.4, 0, SPUR], [3.8, GULLY.x + 1.5, 0, SPUR]],
  faehrt: [[4.2, GULLY.x + 4, 0, SPUR], [5.4, GULLY.x + 16, 0, SPUR], [7.8, GULLY.x + 62, 0, SPUR]],
};
const GULLYFILM: Flucht = {
  dauer: 7.2, schnitte: [2.2, 4.8], steht: [1, 3, 5],
  stuetzen: [
    { t: 0, ort: [GULLY.x + 3.6, 0.7, GULLY.z + 3], ziel: [GULLY.x, 0.35, GULLY.z], offen: 50 },
    { t: 2.19, ort: [GULLY.x + 2.7, 0.8, GULLY.z + 2.3], ziel: [GULLY.x, 0.55, GULLY.z], offen: 44 },
    { t: 2.2, ort: [GULLY.x + 8.4, 1.5, GULLY.z - 3.4], ziel: [GULLY.x - 2, 1.5, GULLY.z + 2], offen: 56 },
    { t: 3.7, ort: [GULLY.x + 7.6, 1.7, GULLY.z - 4], ziel: [GULLY.x, 1.6, GULLY.z + 2.6], offen: 54 },
    { t: 4.79, ort: [GULLY.x + 7.2, 1.9, GULLY.z - 4.2], ziel: [GULLY.x + 0.4, 1.9, GULLY.z + 3], offen: 52 },
    { t: 4.8, ort: [GULLY.x + 1.6, 2.7, SPUR - 0.9], ziel: (t) => [aufWeg(MITFAHRT.faehrt, t).x - 2, 2.5, SPUR], offen: 50 },
    { t: 7.2, ort: [GULLY.x + 6, 3, SPUR - 1.1], ziel: (t) => [aufWeg(MITFAHRT.faehrt, t).x - 2, 3.4, SPUR], offen: 32 },
  ],
  bild: (t) => {
    const wagen = aufWeg(t < 4.8 ? MITFAHRT.kommt : MITFAHRT.faehrt, t), heck: Punkt3 = { x: wagen.x + HECK.x, y: HECK.y, z: SPUR };
    const y = t < 1.75 ? mische(-1.35, -0.5, stufe(0.35, 0.8, t)) : mische(-0.5, 0.05, stufe(1.75, 2.15, t)), auf: Punkt3 = { x: GULLY.x, y, z: GULLY.z + 0.75 * stufe(1.75, 2.15, t) };
    // Erst schaut er unter dem Deckel hervor, dann schiebt er ihn beiseite.
    const weg = stufe(1.6, 1.95, t), deckel: Teil = { x: GULLY.x - 1.5 * weg, y: mische(Math.max(GULLY.y + 0.02, y + KOPF), GULLY.y + 0.02, weg), z: GULLY.z - 0.7 * weg, rollt: 0.1 * Math.sin(t * 9) * (1 - weg) * stufe(0.35, 0.6, t) + 0.5 * Math.sin(Math.PI * weg) };
    const u = klemme((t - 3.95) / 0.62), blick = t < 1 ? stufe(0.75, 1, t) : 1 - 2 * stufe(1.1, 1.4, t);
    return {
      figur: t < 2.2 ? { ...auf, gier: 0.9, haltung: t < 1.75 ? 'spaeht' : 'springt', tempo: blick }
        : u <= 0 ? { ...auf, y: 0.05, gier: -0.7, haltung: 'jubelt', tempo: 0 }
          : u < 1 ? { ...satz({ ...auf, y: 0.05 }, heck, 1.2, u), gier: mische(-0.7, -R, u), haltung: 'springt', tempo: 0 } : { ...heck, gier: -R, haltung: 'winkt', tempo: 0 },
      wagen, teile: { gully: GULLY, deckel },
    };
  },
  marken: [
    { um: 0.4, ort: GULLY, klang: 'deckel_schraubt' }, { um: 1.95, ort: GULLY, klang: 'dose_scheppert', staub: 0.4, beben: 0.1 }, { um: 3.05, ort: { x: GULLY.x - 4, y: 1, z: SPUR }, klang: 'stein_schabt', hoehe: 1.5 }, { um: 3.5, ort: { x: GULLY.x + 4, y: 0, z: SPUR }, staub: 0.7, beben: 0.2 },
    { um: 3.96, ort: GULLY, klang: 'sprung' }, { um: 4.57, ort: { x: GULLY.x - 1.3, y: 2.2, z: SPUR }, klang: 'blech_beult', staerke: 0.5, beben: 0.12 }, { um: 5, ort: { x: GULLY.x + 10, y: 2, z: SPUR }, klang: 'entkommen' },
  ],
};

// ---------------------------------------------------------------- Lüftungsgitter: hinausgepustet, an einer Pusteblume davon

const GITTER = AUSGAENGE.find((d) => d.art === 'gitter')!.b, BLUME: Punkt3 = { x: -21.4, y: 0, z: 36.6 }, GRIFF = 1.36, PACKT = 2.35;
const PUSTE: { haus: Wegpunkt[]; wiese: Wegpunkt[]; fern: Wegpunkt[] } = {
  haus: [[-0.3, 2.5, 0.5, GITTER.z], [0.3, -1.2, 0.7, GITTER.z], [0.9, -6, 3.4, 30.2], [1.9, -13, 5.6, 32]],
  wiese: [[1.1, -17.5, 9.6, 34], [2, -21.6, 5, 36], [PACKT, -22.6, 4.1, 36.4], [3.2, -24, 4.9, 37], [5, -27.6, 8.4, 38.4]],
  fern: [[4, -29, 9.4, 39], [5.4, -36, 12.4, 36], [8, -58, 21, 25]],
};
const pustet = (t: number): Punkt3 => aufWeg(t < 1.5 ? PUSTE.haus : t < 4.4 ? PUSTE.wiese : PUSTE.fern, t);
const PUSTEFILM: Flucht = {
  dauer: 7.4, schnitte: [1.5, 4.4], steht: [1, 4, 6],
  stuetzen: [
    { t: 0, ort: [-7.4, 1.2, 34.2], ziel: [-1.4, 1, 29.6], offen: 52 },
    { t: 0.8, ort: [-8, 1.4, 34.8], ziel: (t) => stelle(pustet(t), 0.4), offen: 54 },
    { t: 1.49, ort: [-8.4, 1.5, 35], ziel: (t) => stelle(pustet(t), 0.4), offen: 56 },
    { t: 1.5, ort: [-17.8, 2.1, 42.4], ziel: [-21.6, 5.2, 36.2], offen: 58 },
    { t: 2.7, ort: [-18.4, 2.3, 42], ziel: (t) => stelle(pustet(t), 0.9), offen: 54 },
    { t: 4.39, ort: [-19.6, 3, 42], ziel: (t) => stelle(pustet(t), 1.2), offen: 50 },
    { t: 4.4, ort: [-25.4, 9.6, 42.6], ziel: (t) => stelle(pustet(t), 1.4), offen: 54 },
    { t: 7.4, ort: [-27.6, 11.6, 42.8], ziel: (t) => stelle(pustet(t), 2.4), offen: 40 },
  ],
  bild: (t) => {
    const p = pustet(t), haengt = t >= PACKT, pendelt = haengt ? Math.sin(t * 2.3) * 0.14 : 0, teile: Fluchtbild['teile'] = t < 1.5 ? {} : { pusteblume: BLUME };
    if (t >= 1.5) {
      const frei: Punkt3 = { x: -22.7 + Math.sin(t * 1.3) * 0.2, y: 5.62 - 0.12 * (t - 1.5), z: 36.5 };
      teile.schirm = haengt ? { x: p.x, y: p.y + GRIFF, z: p.z, rollt: pendelt } : frei;
      for (let i = 0; i < MENGE.samen; i++) { const v = pustet(Math.max(t < 4.4 ? 1.6 : 4.4, t - 0.18 * i)), w = i * 2.4 + 0.6; teile[`samen${i}`] = { x: v.x + Math.sin(w + t * 0.4) * (1.6 + i * 0.35), y: v.y + 0.6 + Math.sin(t * 1.1 + w) * 0.4 + (i % 3) * 0.7 - 0.6, z: v.z + Math.cos(w + t * 0.4) * (1.6 + i * 0.3), rollt: Math.sin(t * 2 + w) * 0.3, gross: 0.62 }; }
    }
    return { figur: { ...p, gier: t < 1.5 ? -R : haengt ? -R + Math.sin(t * 0.9) * 0.6 : -0.4, neigt: t < 1.5 ? -t * 7.5 : 0, haltung: haengt ? 'haengt_dran' : t < 1.5 ? 'zappelt' : 'faellt', tempo: 1 }, teile };
  },
  marken: [
    { um: 0.12, ort: GITTER, klang: 'gitter' }, { um: 0.26, ort: GITTER, klang: 'weggeweht', staub: 1, beben: 0.35, teile: { zahl: 14, farben: FLAUM, wucht: 1.2, gross: 0.5 } }, { um: 0.45, ort: GITTER, staub: 0.8 },
    { um: PACKT, ort: { x: -22.6, y: 5, z: 36.4 }, klang: 'versteck_laub', teile: { zahl: 12, farben: FLAUM, wucht: 0.5, gross: 0.35 } }, { um: 2.9, ort: { x: -23, y: 5, z: 36.4 }, klang: 'weggeweht', staerke: 0.5, hoehe: 1.3 }, { um: 4.9, ort: { x: -34, y: 11, z: 37 }, klang: 'entkommen' },
  ],
};

// ---------------------------------------------------------------- Mauseloch: auf einer Maus durchs hohe Gras in den Wald

const LOCH = AUSGAENGE.find((d) => d.art === 'mauerloch')!.b;
/** Die Wiese im Westen vor den ersten Bäumen; hier steht das hohe Gras. */
export const GRASFELD = { x: -20.6, z: 13, b: 7.4, t: 13 } as const;
const MAUS: { haus: Wegpunkt[]; gras: Wegpunkt[]; wald: Wegpunkt[] } = {
  haus: [[-0.3, LOCH.x, 0, 4.4], [0.35, LOCH.x, 0, -0.4], [1, LOCH.x - 1, 0, -5], [2, LOCH.x - 6, 0, -10.6]],
  gras: [[0.9, -21, 0, 23], [2, -20.4, 0, 16.5], [2.9, -21.4, 0, 11], [4.8, -20.2, 0, 1.5]],
  wald: [[3.6, -19, 0, 9.4], [4.9, -25.4, 0, 6.2], [6.2, -34, 0, 1.4], [8, -47, 0, -6]],
};
const mausweg = (t: number): readonly Wegpunkt[] => (t < 1.5 ? MAUS.haus : t < 4.3 ? MAUS.gras : MAUS.wald);
const mausBei = (t: number): Teil & { gier: number } => { const weg = mausweg(t), p = amBoden(aufWeg(weg, t)), h = Math.abs(Math.sin(t * 11)); return { ...p, y: p.y + h * 0.16, gier: richtung(weg, t), neigt: Math.cos(t * 22) * 0.08 }; };
const MAUSFILM: Flucht = {
  dauer: 7.2, schnitte: [1.5, 4.3], steht: [1, 3, 6],
  stuetzen: [
    { t: 0, ort: [LOCH.x + 3.6, 0.8, -5.6], ziel: [LOCH.x, 0.6, -0.6], offen: 50 },
    { t: 0.7, ort: [LOCH.x + 3.2, 0.9, -6], ziel: (t) => stelle(mausBei(t), 0.6), offen: 54 },
    { t: 1.49, ort: [LOCH.x + 2.4, 1.1, -6.6], ziel: (t) => stelle(mausBei(t), 0.6), offen: 54 },
    { t: 1.5, ort: [-19.6, 2.3, 4.4], ziel: (t) => [-20.6, 0.9, aufWeg(MAUS.gras, t).z], offen: 50 },
    { t: 4.29, ort: [-19, 2.5, 2.4], ziel: (t) => [-20.6, 0.8, aufWeg(MAUS.gras, t).z], offen: 58 },
    { t: 4.3, ort: [-15.8, 1.9, 9.8], ziel: (t) => stelle(mausBei(t), 0.9), offen: 54 },
    { t: 5.6, ort: [-16.6, 2.1, 9.2], ziel: (t) => stelle(mausBei(t), 1.2), offen: 48 },
    { t: 7.2, ort: [-17.4, 2.4, 8.8], ziel: [-37, 3.4, -0.4], offen: 46 },
  ],
  bild: (t) => {
    const m = mausBei(t), wo = (vor: number): Punkt => aufWeg(mausweg(t), t - vor);
    return { figur: { x: m.x - Math.sin(m.gier) * 0.12, y: m.y + 0.42, z: m.z - Math.cos(m.gier) * 0.12, gier: m.gier, haltung: 'reitet', tempo: 0 }, teile: { maus: m, ...(t < 1.5 ? {} : { gras: { x: 0, y: 0, z: 0 } }) }, streift: t < 1.5 ? undefined : [0, 0.22, 0.45, 0.75].map(wo) };
  },
  marken: [
    { um: 0.1, ort: LOCH, klang: 'broeckeln' }, { um: 0.3, ort: LOCH, klang: 'ente_quietscht', hoehe: 1.9, staerke: 0.6, staub: 0.6 }, { um: 1.55, ort: { x: -20.4, y: 0.5, z: 18 }, klang: 'versteck_laub' }, { um: 2.2, ort: { x: -20.4, y: 0.5, z: 15 }, klang: 'versteck_laub' }, { um: 2.9, ort: { x: -21, y: 0.5, z: 11 }, klang: 'versteck_laub' },
    { um: 3.5, ort: { x: -21, y: 0.5, z: 8 }, klang: 'versteck_laub' }, { um: 4.5, ort: { x: -24, y: 0.5, z: 7 }, klang: 'ente_quietscht', hoehe: 1.8, staerke: 0.6 }, { um: 4.9, ort: { x: -26, y: 1, z: 6 }, klang: 'entkommen' }, { um: 6.3, ort: { x: -35, y: 1, z: 1 }, klang: 'versteck_laub', teile: { zahl: 10, farben: LAUB, wucht: 0.6, gross: 0.5 } },
  ],
};

// ---------------------------------------------------------------- Oberlicht: am Kleiderbügel die Leine entlang über die Straße

const DACHLUKE = AUSGAENGE.find((d) => d.art === 'oberlicht')!, SIMS: Punkt3 = { x: DACHLUKE.a.x, y: OBERLICHT + 0.05, z: -1.15 };
/** Von über dem Fenster bis an den Strommast auf der anderen Seite; in der Mitte hängt sie durch. */
export const LEINE = { von: { x: SIMS.x, y: 7.5, z: -0.9 }, nach: { x: 68.4, y: 6.9, z: STRASSE.z - STRASSE.halb - 4.6 }, tief: 0.9 } as const;
export const leineBei = (u: number): Punkt3 => ({ x: mische(LEINE.von.x, LEINE.nach.x, u), y: mische(LEINE.von.y, LEINE.nach.y, u) - LEINE.tief * 4 * u * (1 - u), z: mische(LEINE.von.z, LEINE.nach.z, u) });
/** So weit hängen die Füße unter der Leine. */
const HAENGT = 1.95, HAUFEN: Punkt3 = { x: 71.4, y: 0, z: -48.6 }, LOS = 4.55, WEICH = 5.15;
const FAHRT: Wegpunkt[] = [[0.75, 0.02, 0, 0], [1.9, 0.2, 0, 0], [3.4, 0.68, 0, 0], [LOS, 0.93, 0, 0], [5.4, 0.99, 0, 0]];
const LEINENWAGEN: Wegpunkt[] = [[1.6, 34, 0, SPUR], [3.4, 66, 0, SPUR], [5.4, 102, 0, SPUR]];
const haengt = (t: number): Punkt3 => { const l = leineBei(aufWeg(FAHRT, t).x); return { ...l, y: l.y - HAENGT }; };
const LEINENFILM: Flucht = {
  dauer: 7, schnitte: [1.9, 4.2], steht: [1, 3, 6],
  stuetzen: [
    { t: 0, ort: [66.4, 2.4, -8.6], ziel: [SIMS.x, 5.4, -1], offen: 52 },
    { t: 0.8, ort: [66.6, 2.2, -9], ziel: (t) => stelle(haengt(t), 1.1), offen: 50 },
    { t: 1.89, ort: [67, 2, -10], ziel: (t) => stelle(haengt(t), 1), offen: 58 },
    { t: 1.9, ort: [73.6, 2.2, -41.6], ziel: (t) => stelle(haengt(t), 0.8), offen: 48 },
    { t: 4.19, ort: [74.6, 2.6, -42.2], ziel: (t) => stelle(haengt(t), 0.7), offen: 56 },
    { t: 4.2, ort: [77, 1.6, -45], ziel: [69.8, 2.6, -46.4], offen: 56 },
    { t: 5.2, ort: [76.4, 1.5, -45.4], ziel: [HAUFEN.x, 1.1, HAUFEN.z], offen: 48 },
    { t: 7, ort: [75.8, 1.5, -45.6], ziel: [HAUFEN.x, 1.2, HAUFEN.z], offen: 42 },
  ],
  bild: (t) => {
    const leine: Fluchtbild['teile'] = { leine: { x: 0, y: 0, z: 0 }, laub: { ...HAUFEN, gross: 1 + 0.12 * Math.exp(-klemme(t - WEICH, 0, 9) * 5) * Math.sin(klemme(t - WEICH, 0, 9) * 24) } }, weg = leineBei(aufWeg(FAHRT, t).x), gier = Math.atan2(LEINE.nach.x - LEINE.von.x, LEINE.nach.z - LEINE.von.z);
    if (t < 0.75) { const u = stufe(0.2, 0.7, t); return { figur: { ...SIMS, y: mische(SIMS.y, haengt(0.75).y, stufe(0.55, 0.75, t)), gier, haltung: t < 0.3 ? 'steht' : 'haengt_dran', tempo: 0 }, teile: { ...leine, buegel: { ...weg, y: weg.y - 0.5 * (1 - u), gier } } }; }
    const schwingt = Math.sin(t * 3.1) * 0.12;
    if (t < LOS) return { figur: { ...haengt(t), gier, neigt: -0.16 + schwingt, haltung: 'haengt_dran', tempo: 0 }, wagen: aufWeg(LEINENWAGEN, t), teile: { ...leine, buegel: { ...weg, gier, neigt: schwingt * 0.6 } } };
    const teile = { ...leine, buegel: { ...weg, gier, neigt: Math.sin(t * 9) * 0.4 * Math.exp(LOS - t) } }, u = (t - LOS) / (WEICH - LOS);
    if (t < WEICH) return { figur: { ...satz(haengt(LOS), { ...HAUFEN, y: 0.1 }, 0.5, u), gier, haltung: 'faellt', tempo: 0 }, teile };
    // Kurz ist er ganz weg, dann taucht er auf.
    return { figur: t < 5.7 ? null : { ...HAUFEN, y: mische(-0.5, 0.5, stufe(5.7, 5.95, t)), gier: 0.9, haltung: 'jubelt', tempo: 0 }, teile };
  },
  marken: [
    { um: 0.4, ort: SIMS, klang: 'seil' }, { um: 0.8, ort: SIMS, klang: 'seil_ratscht' }, { um: 1.95, ort: { x: 65, y: 5, z: -20 }, klang: 'seil_ratscht', hoehe: 1.1 }, { um: 3, ort: { x: 60, y: 1, z: SPUR }, klang: 'flitzer_faehrt', hoehe: 0.7 }, { um: 3.4, ort: { x: 66, y: 5, z: -32 }, klang: 'seil_ratscht', hoehe: 1.2 },
    { um: WEICH, ort: { ...HAUFEN, y: 0.8 }, klang: 'versteck_laub', beben: 0.3, staub: 0.5, teile: { zahl: 26, farben: LAUB, wucht: 1, gross: 0.8 } }, { um: 5.75, ort: { ...HAUFEN, y: 1 }, klang: 'versteck_laub', teile: { zahl: 14, farben: LAUB, wucht: 0.8, gross: 0.7 } }, { um: 5.9, ort: HAUFEN, klang: 'entkommen' },
  ],
};

// ---------------------------------------------------------------- Abfluss: im Papierboot den Bach hinunter

const ROHR = AUSGAENGE.find((d) => d.art === 'abfluss')!.b;
const BOOT: { rohr: Wegpunkt[]; bach: Wegpunkt[]; fern: Wegpunkt[] } = {
  rohr: [[-0.2, 65.6, 0.35, ROHR.z], [0.4, 70, 0.5, ROHR.z], [0.95, 74, 0.05, ROHR.z + 0.2], [2, 81.6, 0.05, ROHR.z]],
  bach: [[0.9, 80, 0, 45.4], [1.7, 84.6, 0, 44.4], [2.3, 88, 0, 43.4], [3, 94, 0, 45.6], [3.7, 100, 0, 50], [4.7, 107, 0, 51.6]],
  fern: [[3.7, 107, 0, 51.6], [4.8, 115, 0, 50], [6.2, 124, 0, 53], [8.2, 134, 0, 58.5]],
};
const bootsweg = (t: number): readonly Wegpunkt[] => (t < 1.6 ? BOOT.rohr : t < 4.3 ? BOOT.bach : BOOT.fern);
const bootBei = (t: number): Teil & { gier: number } => { const weg = bootsweg(t), p = aufWeg(weg, t); return { ...p, y: p.y + 0.06 + Math.sin(t * 5.3) * 0.06, gier: richtung(weg, t) + Math.sin(t * 3.7) * 0.16, neigt: Math.sin(t * 5.3 + 1) * 0.1, rollt: Math.sin(t * 4.1) * 0.12 }; };
const spritzer = (um: number, zahl: number, wucht: number): Fluchtmarke => ({ um, ort: { ...bootBei(um), y: 0.3 }, klang: 'bekleckst', staerke: 0.7, hoehe: 1.1, teile: { zahl, farben: WASSER, wucht, gross: 0.55 } });
const BOOTSFILM: Flucht = {
  dauer: 7.2, schnitte: [1.6, 4.3], steht: [1, 4, 5],
  stuetzen: [
    { t: 0, ort: [76.4, 1.3, 40.4], ziel: [70, 0.8, 44.6], offen: 52 },
    { t: 0.8, ort: [77, 1.3, 40], ziel: (t) => stelle(bootBei(t), 0.7), offen: 54 },
    { t: 1.59, ort: [77.6, 1.4, 40], ziel: (t) => stelle(bootBei(t), 0.7), offen: 54 },
    { t: 1.6, ort: [97.6, 1.1, 52.4], ziel: (t) => stelle(bootBei(t), 0.6), offen: 40 },
    { t: 3.2, ort: [98, 1.3, 53], ziel: (t) => stelle(bootBei(t), 0.7), offen: 54 },
    { t: 4.29, ort: [98.4, 1.5, 53.6], ziel: (t) => stelle(bootBei(t), 0.7), offen: 56 },
    { t: 4.3, ort: [105.4, 2.4, 53.6], ziel: (t) => stelle(bootBei(t), 0.8), offen: 52 },
    { t: 7.2, ort: [107.4, 3, 53.4], ziel: (t) => stelle(bootBei(t), 2.2), offen: 36 },
  ],
  bild: (t) => {
    const b = bootBei(t), gier = b.gier, winkt = t > 5;
    return {
      // Er sitzt hinter der Spitze und hält sich an ihr fest.
      figur: { x: b.x - Math.sin(gier) * SITZT.z, y: b.y + SITZT.y, z: b.z - Math.cos(gier) * SITZT.z, gier: winkt ? gier + Math.PI * stufe(5, 5.35, t) : gier, neigt: b.neigt!, haltung: winkt ? 'winkt' : 'faehrt', tempo: 0 },
      teile: { boot: b, ...(t < 1.6 ? { schwall: { x: 69, y: 0.02, z: ROHR.z, gier: R, lang: Math.max(0.05, Math.min(13.6, b.x - 68.4)) } } : {}) },
    };
  },
  marken: [
    { um: 0.1, ort: ROHR, klang: 'rohr_platzt', beben: 0.3 }, { um: 0.28, ort: { ...ROHR, y: 0.7 }, teile: { zahl: 24, farben: WASSER, wucht: 1.3, gross: 0.7 } }, { um: 0.6, ort: { ...ROHR, x: 72, y: 0.4 }, klang: 'versteck_papier', teile: { zahl: 16, farben: WASSER, wucht: 1, gross: 0.6 } },
    spritzer(0.95, 14, 0.8), spritzer(2.3, 10, 0.7), spritzer(3, 16, 0.9), spritzer(3.6, 12, 0.7), { um: 5, ort: bootBei(5), klang: 'entkommen' }, spritzer(5.6, 8, 0.5),
  ],
};

// ---------------------------------------------------------------- Gegrabener Gang: ein Erdhügel wandert bis ans Lagerfeuer

const GRUBE = AUSGAENGE.find((d) => d.art === 'grabung')!.b, FEUER = LICHTUNGEN[0], AUSSTIEG: Punkt3 = { x: FEUER.x + 3.7, y: 0, z: FEUER.z + 1.1 }, PLATZT = 5.1;
const GANG: { garten: Wegpunkt[]; wiese: Wegpunkt[]; lichtung: Wegpunkt[] } = {
  garten: [[0, GRUBE.x + 0.6, 0, GRUBE.z], [0.9, 74.6, 0, 36], [2.4, 82.6, 0, 37.4]],
  wiese: [[1.4, 82.4, 0, 37.4], [2.6, 88, 0, 36], [4.4, 96, 0, 32.4]],
  lichtung: [[3.2, FEUER.x + 14, 0, FEUER.z + 1.4], [4.2, FEUER.x + 8.4, 0, FEUER.z + 0.6], [4.95, AUSSTIEG.x, 0, AUSSTIEG.z], [5.1, AUSSTIEG.x, 0, AUSSTIEG.z]],
};
const gangweg = (t: number): readonly Wegpunkt[] => (t < 1.8 ? GANG.garten : t < 3.7 ? GANG.wiese : GANG.lichtung);
const GRABFILM: Flucht = {
  dauer: 7.6, schnitte: [1.8, 3.7], steht: [1, 3, 5],
  stuetzen: [
    { t: 0, ort: [75.4, 1.5, 41], ziel: [GRUBE.x + 1, 0.3, GRUBE.z], offen: 52 },
    { t: 1, ort: [76.4, 1.5, 41], ziel: (t) => stelle(aufWeg(GANG.garten, t), 0.4), offen: 52 },
    { t: 1.79, ort: [77.4, 1.5, 41], ziel: (t) => stelle(aufWeg(GANG.garten, t), 0.4), offen: 54 },
    { t: 1.8, ort: [92.6, 1.3, 38.6], ziel: (t) => stelle(aufWeg(GANG.wiese, t), 0.4), offen: 50 },
    { t: 3.69, ort: [93.6, 1.5, 38.8], ziel: (t) => stelle(aufWeg(GANG.wiese, t), 0.4), offen: 54 },
    { t: 3.7, ort: [FEUER.x + 5.4, 1.5, FEUER.z + 6.6], ziel: [FEUER.x + 5.6, 0.5, FEUER.z + 0.6], offen: 54 },
    { t: 5.1, ort: [FEUER.x + 6, 1.4, FEUER.z + 6], ziel: [AUSSTIEG.x - 0.6, 0.7, AUSSTIEG.z - 0.4], offen: 50 },
    { t: 7.6, ort: [FEUER.x + 6.4, 1.6, FEUER.z + 5.8], ziel: [AUSSTIEG.x - 1.2, 1, AUSSTIEG.z - 0.6], offen: 50 },
  ],
  bild: (t) => {
    const weg = gangweg(t), kopf = aufWeg(weg, t), an = t < 1.8 ? 0 : t < 3.7 ? 1.4 : 3.2, teile: Fluchtbild['teile'] = {}, da = t >= PLATZT;
    // Der erste Hügel ist der Kopf, die anderen bleiben liegen, wo er war, und sacken langsam zusammen.
    for (let i = 0; i < MENGE.huegel; i++) {
      if (i === 0) { teile.huegel0 = { ...kopf, gross: da ? 1.35 : 1.05 + Math.sin(t * 17) * 0.08, gier: 0 }; continue; }
      const schritt = 0.16, um = (Math.floor(t / schritt) - i + 1) * schritt;
      if (um < an) continue;
      const alt = t - um; teile[`huegel${i}`] = { ...aufWeg(weg, um), gross: (0.45 + 0.5 * stufe(0, 0.12, alt)) * (1 - 0.35 * stufe(0.5, 2, alt)), gier: um * 40 };
    }
    // Die Schaufel ragt heraus wie eine Haifischflosse.
    teile.schaufel = da ? { x: AUSSTIEG.x + 0.85, y: 0.25, z: AUSSTIEG.z + 0.5, neigt: 0.18, rollt: -0.25 } : { ...kopf, y: 0.34 + Math.sin(t * 12) * 0.08, gier: richtung(weg, t), neigt: Math.sin(t * 9) * 0.22 };
    return { figur: da ? { ...AUSSTIEG, y: mische(-1, 0.32, stufe(PLATZT, PLATZT + 0.2, t)) + 0.5 * Math.max(0, Math.sin(klemme((t - PLATZT) / 0.5) * Math.PI)), gier: 0.75, haltung: t < PLATZT + 0.45 ? 'springt' : 'jubelt', tempo: 0 } : null, teile };
  },
  marken: [
    { um: 0.15, ort: GRUBE, klang: 'broeckeln', staub: 0.4 }, { um: 0.9, ort: { x: 74.6, y: 0, z: 36 }, klang: 'broeckeln', hoehe: 1.2 }, { um: 1.9, ort: { x: 84, y: 0, z: 37 }, klang: 'broeckeln' }, { um: 2.8, ort: { x: 89, y: 0, z: 36 }, klang: 'broeckeln', hoehe: 1.15 }, { um: 3.9, ort: { ...AUSSTIEG, x: FEUER.x + 10 }, klang: 'broeckeln' },
    { um: PLATZT, ort: { ...AUSSTIEG, y: 0.4 }, klang: 'holz_bricht', staerke: 0.6, beben: 0.4, staub: 0.7, teile: { zahl: 24, farben: ERDE, wucht: 1.2, gross: 0.8 } }, { um: 5.5, ort: AUSSTIEG, klang: 'entkommen' },
  ],
};

// ---------------------------------------------------------------- Alle zusammen

/** Je Ausgang sein Film; der Schlüssel ist die Nummer des Durchgangs. */
export const FLUCHTEN: Readonly<Record<number, Flucht>> = {
  [nr('klappe')]: AUTOFILM, [nr('fenster')]: GANSFILM, [nr('luke')]: GULLYFILM, [nr('gitter')]: PUSTEFILM,
  [nr('mauerloch')]: MAUSFILM, [nr('oberlicht')]: LEINENFILM, [nr('abfluss')]: BOOTSFILM, [nr('grabung')]: GRABFILM,
};
/** Was zwischen den beiden Bildern geschah. Wer mitten hinein kommt oder lange weg war, holt nichts nach. */
export const fluchtmarken = (weg: number, vorher: number, jetzt: number): readonly Fluchtmarke[] => (jetzt <= vorher || jetzt - vorher > 0.5 ? [] : FLUCHTEN[weg]!.marken.filter((m) => m.um > vorher && m.um <= jetzt));

/** Danach sitzt man am Lagerfeuer auf der Lichtung im Westen; dort sind auch alle, die es vor einem geschafft haben. */
export function amLagerfeuer(id: MenschId): Punkt3 & { gier: number } {
  const w = 1.1 + id * 0.62, x = FEUER.x + Math.sin(w) * 3.2, z = FEUER.z + Math.cos(w) * 3.2;
  return { ...amBoden({ x, y: 0, z }), gier: (w + Math.PI) % RUND };
}
