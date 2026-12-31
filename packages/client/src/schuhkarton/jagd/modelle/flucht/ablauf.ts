/**
 * Die Fluchtfilme: Wer durch ein Gartentor ist, sieht noch einmal, wie er aus dem Haus kam und wie es danach weiterging. Jeder Ausgang hat seine eigene Art zu fliehen.
 * Die Runde ist für ihn da schon vorbei, die Regeln wissen davon nichts, und nur er selbst sieht den Film.
 *
 * Nur Rechnen, ohne three.js: Aus den Sekunden seit dem Tor folgt, wo alle und alles ist und wo die Kamera steht. Zwischen zwei Einstellungen wird hart geschnitten.
 * Die Requisiten baut requisiten.ts, abgespielt wird er wie die Sabotagen (sabotagefilm.ts).
 */
import { AUSGAENGE, FLIEGERWEG, OBERLICHT } from '@brauweg/schuhkarton-kern/jagd/arena';
import { GARTENTORE, tormitte, UMRISS } from '@brauweg/schuhkarton-kern/jagd/grund';
import type { MenschId, Punkt, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { MenschZustandsname } from '../../../modelle/mensch';
import { GRIFFHOEHE } from '../../../modelle/mensch/fluchthaltungen';
import { klemme, mische } from '../../../modelle/stil-haus';
import { aufWeg, richtung, tempo, type Stelle, type Stuetze, type Wegpunkt } from '../../filmweg';
import type { Klangname } from '../../klang/rezepte';
import type { Pose } from '../kreatur';
import { bodenhoehe, LICHTUNGEN, STRASSE } from '../umgebung';

/** Was nur in den Filmen vorkommt. Von manchem gibt es mehrere. */
export const MENGE = { samen: 6, huegel: 13, gans: 3, blase: 9, kueken: 3 } as const;
export type Requisit = 'maus' | 'schirm' | 'pusteblume' | 'buegel' | 'leine' | 'deckel' | 'gully' | 'boot' | 'seife' | 'schwall' | 'schaufel' | 'laub' | 'gras' | 'flieger' | 'nest' | 'abendsonne' | `gans${number}` | `samen${number}` | `huegel${number}` | `blase${number}` | `kueken${number}`;
export interface Teil extends Punkt3 { gier?: number; neigt?: number; rollt?: number; /** 1 = so groß wie gebaut. */ gross?: number; /** Nur längs z gestreckt. */ lang?: number }
export interface Fluchtbild {
  /** Der Entkommene; `null`: gerade nicht zu sehen. `neigt` und `rollt` um die Hüfte. */
  figur: (Punkt3 & { gier: number; neigt?: number; haltung: MenschZustandsname; tempo: number }) | null;
  /** Das Spielzeugauto; dann sitzt er darin. */
  flitzer?: (Punkt3 & { winkel: number; tempo: number }) | undefined;
  /** Das Auto der Nachbarn; ohne das fährt es, wie es immer fährt. */
  wagen?: Punkt | undefined;
  /** Die Kreatur (rittfilm.ts); `reitet`: Er sitzt auf ihr, wie im Spiel. */
  tier?: Pose | undefined;
  reitet?: boolean | undefined;
  /** So weit ist es schon Abend, 0 bis 1. */
  abend?: number | undefined;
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
/** Eine Einstellung. `steht` (s): So sieht sie als stehendes Bild aus, wenn weniger Bewegung eingestellt ist. */
interface Einstellung { stuetzen: readonly Stuetze[]; steht: number }
/** Setzt den Film aus seinen Einstellungen zusammen; geschnitten wird dort, wo die nächste anfängt. */
export function film(dauer: number, szenen: readonly Einstellung[], bild: Flucht['bild'], marken: readonly Fluchtmarke[]): Flucht {
  const stuetzen = szenen.flatMap((e) => e.stuetzen);
  return { dauer, schnitte: szenen.slice(1).map((e) => e.stuetzen[0]!.t), stuetzen, steht: szenen.map((e) => stuetzen.findIndex((s) => s.t >= e.steht - 1e-9)), bild, marken };
}
/** Die Kamera fährt neben etwas her: `ort` sagt, wo sie gerade ist, `offen` geht vom ersten zum zweiten Wert. Alle Stützen teilen sich ein Ziel, gerechnet wird es je Bild einmal. */
export function mitfahrt(von: number, bis: number, [offen, zuletzt]: readonly [number, number], ort: (t: number, u: number) => Stelle, ziel: (t: number) => Stelle): Stuetze[] {
  const n = Math.ceil((bis - von) / 0.12);
  let wann = NaN, wo: Stelle = [0, 0, 0];
  const einmal = (t: number): Stelle => { if (t !== wann) { wann = t; wo = ziel(t); } return wo; };
  return Array.from({ length: n + 1 }, (_, i) => { const u = i / n, t = von + (bis - 0.01 - von) * u; return { t, ort: ort(t, u), ziel: einmal, offen: mische(offen, zuletzt, u) }; });
}
export const stufe = (a: number, b: number, t: number): number => { const u = klemme((t - a) / (b - a)); return u * u * (3 - 2 * u); };
const stelle = ({ x, y, z }: Punkt3, hoch = 0): Stelle => [x, y + hoch, z];
/** Ein Satz von `a` nach `b`, `hoch` Meter über die gerade Linie. */
const satz = (a: Punkt3, b: Punkt3, hoch: number, u: number): Punkt3 => ({ x: mische(a.x, b.x, u), y: mische(a.y, b.y, u) + hoch * 4 * u * (1 - u), z: mische(a.z, b.z, u) });
/** Geneigt wird eine Figur um die Hüfte, so hoch über den Füßen (figuren.ts); ein Reittier dagegen um seinen eigenen Ort. */
const HUEFTE = 0.55;
/** Wo die Füße dessen sind, der aufsitzt: `y` hoch und `z` hinter der Mitte. Er geht jede Bewegung mit, als wäre er angewachsen, sonst rutschte er bei jedem Satz über den Rücken. */
function aufgesessen(auf: Teil, y: number, z: number): Punkt3 {
  const { gier = 0, neigt = 0, rollt = 0 } = auf, seit = -y * Math.sin(rollt), hoch = y * Math.cos(rollt) + HUEFTE, vor = hoch * Math.sin(neigt) - z * Math.cos(neigt);
  return { x: auf.x + Math.cos(gier) * seit + Math.sin(gier) * vor, y: auf.y + hoch * Math.cos(neigt) + z * Math.sin(neigt) - HUEFTE, z: auf.z - Math.sin(gier) * seit + Math.cos(gier) * vor };
}
/** Stellt es auf die Wiese: Hinten steigt sie an. */
const amBoden = (p: Punkt3): Punkt3 => ({ ...p, y: p.y + Math.max(0, bodenhoehe(p.x, p.z)) });
const LAUB = ['#c98d3c', '#b5562f', '#8dab62', '#dba63c'] as const, WASSER = ['#6fb1d0', '#a9d6ea', '#ffffff'] as const, ERDE = ['#7a5a3c', '#96714c', '#5e4630'] as const, FLAUM = ['#fffdf6', '#f3eee0'] as const;
const nr = (art: string): number => AUSGAENGE.find((d) => d.art === art)!.nr;
const NORDTOR = tormitte(GARTENTORE.find((t) => t.achse === 'z')!), SPUR = STRASSE.z + 2.6;

// ---------------------------------------------------------------- Katzenklappe: im Spielzeugauto über die Straße

const KLAPPE = AUSGAENGE.find((d) => d.art === 'klappe')!.b;
const AUTO: { klappe: Wegpunkt[]; strasse: Wegpunkt[]; wald: Wegpunkt[]; nachbar: Wegpunkt[] } = {
  klappe: [[-0.5, KLAPPE.x, 0, 5], [0.35, KLAPPE.x, 0, 0], [1, KLAPPE.x - 0.1, 0, -5], [2, KLAPPE.x - 0.5, 0, -12]],
  strasse: [[1, NORDTOR.x, 0, -19.6], [1.4, NORDTOR.x, 0, -22.6], [2.7, NORDTOR.x + 0.2, 0, -32.4], [4.4, NORDTOR.x + 0.6, 0, -45]],
  wald: [[3.8, NORDTOR.x + 0.6, 0, -43], [5.2, NORDTOR.x + 1.6, 0, -52.6], [6.2, NORDTOR.x + 1.9, 0, -59.4], [7.6, NORDTOR.x - 0.6, 0, -69]],
  // Er kommt gerade noch zum Stehen.
  nachbar: [[0.8, -20, 0, SPUR], [1.8, 6, 0, SPUR], [2.55, NORDTOR.x - 7.4, 0, SPUR], [2.9, NORDTOR.x - 7, 0, SPUR]],
};
/** Über den Bordstein hüpft es. */
const BORDE = [STRASSE.z + STRASSE.halb + 0.2, STRASSE.z - STRASSE.halb - 0.2];
const hopser = (z: number): number => BORDE.reduce((h, b) => { const u = (b + 0.5 - z) / 2.6; return h + (u > 0 && u < 1 ? 0.55 * 4 * u * (1 - u) : 0); }, 0);
const autoBei = (t: number): Punkt3 & { winkel: number; tempo: number } => {
  const weg = t < 1.4 ? AUTO.klappe : t < 4.2 ? AUTO.strasse : AUTO.wald, p = amBoden(aufWeg(weg, t));
  return { ...p, y: p.y + (t < 1.4 ? 0 : hopser(p.z)), winkel: richtung(weg, t), tempo: tempo(weg, t) };
};
const AUTOFILM = film(7, [
  { steht: 0.7, stuetzen: [
    { t: 0, ort: [KLAPPE.x + 2.6, 0.9, -5.4], ziel: [KLAPPE.x, 0.6, -0.8], offen: 44 },
    { t: 0.4, ort: [KLAPPE.x + 2.6, 0.95, -5.6], ziel: (t) => stelle(autoBei(t), 0.6), offen: 46 },
    { t: 0.7, ort: [KLAPPE.x + 2.6, 0.95, -5.8], ziel: (t) => stelle(autoBei(t), 0.7), offen: 50 },
    { t: 1.39, ort: [KLAPPE.x + 2.4, 1.2, -7], ziel: (t) => stelle(autoBei(t), 0.6), offen: 54 },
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
  { um: 0.2, ort: KLAPPE, klang: 'klappe', staerke: 0.9 }, { um: 0.3, ort: KLAPPE, klang: 'auto_springt' }, { um: 0.5, ort: KLAPPE, staub: 0.4 },
  { um: 1.45, ort: { x: NORDTOR.x, y: 0.4, z: -23 }, klang: 'auto_faehrt' }, { um: 2.2, ort: { x: NORDTOR.x - 9, y: 1, z: SPUR }, klang: 'stein_schabt', hoehe: 1.5 }, { um: 2.5, ort: { x: NORDTOR.x - 4.4, y: 0, z: SPUR }, staub: 0.8, beben: 0.25 },
  { um: 3.85, ort: { x: NORDTOR.x, y: 0.4, z: BORDE[1]! }, klang: 'auto_springt', hoehe: 1.15 }, { um: 5, ort: { x: NORDTOR.x + 1.6, y: 0.4, z: -52 }, klang: 'entkommen' },
]);

// ---------------------------------------------------------------- Fenster: Sprung auf eine Wildgans, ab über den Wald

const FENSTER = AUSGAENGE.find((d) => d.art === 'fenster')!, 
  /** Durch das Fenster ist er schon: Er steht auf dem Rohr, das davor am Haus entlangläuft (rohrloecher.ts). Auf dem Sims dahinter sähe man nur seine Füße. */
  BANK: Punkt3 = { x: UMRISS.x1 + 0.42, y: 6.8, z: FENSTER.a.z };
const GANS: { haus: Wegpunkt[]; wald: Wegpunkt[]; fern: Wegpunkt[] } = {
  // Über einem Obstbaum herein, unter dem Sims eine Kehre und wieder hinaus.
  haus: [[-0.6, 90, 14, 40], [0.35, 77.4, 9, 31], [0.8, 73, 5.6, 28.4], [1.15, 71.6, 4.5, 26.2], [1.55, 73.2, 5.1, 24.6], [2.3, 80.4, 8.4, 24.4], [3, 88, 11, 25]],
  wald: [[1.6, 79, 9, 37], [3.2, 94, 13, 46], [4.8, 111, 18, 52]],
  fern: [[4, 112, 23, 34], [5.6, 128, 26, 20], [8, 152, 32, -6]],
};
const gansBei = (t: number, i = 0): Teil => {
  const weg = t < 1.9 ? GANS.haus : t < 4.5 ? GANS.wald : GANS.fern, p = aufWeg(weg, t), gier = richtung(weg, t), seite = i === 0 ? 0 : t < 4.5 ? (i % 2 ? 1 : -1) : i, legt = t < 1.9 ? 0.55 * Math.exp(-(((t - 1.1) / 0.45) ** 2)) : 0;
  // Die anderen fliegen schräg dahinter, am Ende beide auf der Seite, auf der die Kamera nicht ist.
  return { x: p.x - Math.sin(gier) * 3.6 * Math.abs(seite) + Math.cos(gier) * 3.6 * seite, y: p.y + Math.sin(t * 5.2 + i) * 0.12 + 0.3 * Math.abs(seite), z: p.z - Math.cos(gier) * 3.6 * Math.abs(seite) - Math.sin(gier) * 3.6 * seite, gier, neigt: -0.1, rollt: legt + Math.sin(t * 1.4 + i) * 0.1 };
};
const AUFSITZEN = 1.15, SPRUNG = 0.6, RUECKEN = 0.34;
const vorne = (weg: readonly Wegpunkt[], t: number, vor: number, seit: number, hoch: number): Stelle => { const p = aufWeg(weg, t), g = richtung(weg, t); return [p.x + Math.sin(g) * vor - Math.cos(g) * seit, p.y + hoch, p.z + Math.cos(g) * vor + Math.sin(g) * seit]; };
/** Erst steht er vor dem Fenster, dann springt er, dann sitzt er auf. */
function gansreiter(t: number): Punkt3 {
  const sitzt = aufgesessen(gansBei(t), RUECKEN, 0);
  return t < AUFSITZEN ? satz(BANK, sitzt, 0.8, klemme((t - SPRUNG) / (AUFSITZEN - SPRUNG))) : sitzt;
}
const fensterfigur = (t: number, hoch: number): Stelle => stelle(gansreiter(t), hoch);
const GANSFILM = film(7.2, [
  // Zwischen den Obstbäumen hinauf zum Fenster: Sie kommt über einen hinweg, kehrt unter dem Sims um und fliegt wieder hinaus.
  { steht: 0.5, stuetzen: [
    { t: 0, ort: [76.2, 6, 26.8], ziel: [69, 7.1, 26], offen: 34 },
    { t: 0.6, ort: [76.3, 5.9, 26.7], ziel: (t) => fensterfigur(t, 0.6), offen: 38 },
    { t: 1.2, ort: [76.6, 5.8, 26.7], ziel: (t) => fensterfigur(t, 0.7), offen: 44 },
    { t: 1.89, ort: [77, 5.8, 27], ziel: (t) => fensterfigur(t, 0.7), offen: 56 },
  ] },
  // Vor ihr her, der Blick zurück: Das Haus wird kleiner.
  { steht: 3.4, stuetzen: mitfahrt(1.9, 4.5, [48, 44], (t, u) => vorne(GANS.wald, t, 4.8, 2.6 - u, 1.6), (t) => stelle(aufWeg(GANS.wald, t), 0.7)) },
  // Über den Wäldern; sie zieht davon, und er winkt zurück.
  { steht: 5.2, stuetzen: mitfahrt(4.5, 7.2, [52, 40], (t, u) => vorne(GANS.fern, t, 2.4 - 9 * u * u, 4.6 - 1.4 * u, 1 + 0.6 * u), (t) => stelle(aufWeg(GANS.fern, t), 0.8)) },
], (t) => {
  const g = gansBei(t), u = klemme((t - SPRUNG) / (AUFSITZEN - SPRUNG)), dreh = -1.2 * stufe(4.8, 5.1, t);
  return {
    figur: { ...gansreiter(t), gier: t < SPRUNG ? R : t < AUFSITZEN ? mische(R, g.gier!, u) : g.gier! + dreh, neigt: g.neigt! * u * Math.cos(dreh), haltung: t < 0.45 ? 'steht' : t < AUFSITZEN ? 'springt' : t > 4.8 ? 'winkt' : 'reitet', tempo: 0 },
    teile: { gans0: g, ...(t < 1.9 ? {} : { gans1: gansBei(t, 1), gans2: gansBei(t, 2) }) },
  };
}, [
  { um: 0.2, ort: { x: 76.4, y: 6.9, z: 23 }, klang: 'ente_quietscht', hoehe: 0.62 }, { um: SPRUNG, ort: BANK, klang: 'sprung' }, { um: 0.75, ort: BANK, klang: 'weggeweht', staerke: 0.7 }, { um: AUFSITZEN, ort: { x: 71.6, y: 4.6, z: 26 }, klang: 'versteck_stoff', beben: 0.12, teile: { zahl: 9, farben: FLAUM, wucht: 0.5, gross: 0.6 } },
  { um: 2.5, ort: { x: 88, y: 12, z: 42 }, klang: 'weggeweht', staerke: 0.6 }, { um: 4.7, ort: { x: 119, y: 24, z: 28 }, klang: 'ente_quietscht', hoehe: 0.55, staerke: 0.7 }, { um: 5, ort: { x: 122, y: 25, z: 25 }, klang: 'entkommen' },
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
    { t: 0, ort: [GULLY.x + 2.7, 0.75, GULLY.z + 2.3], ziel: [GULLY.x, 0.45, GULLY.z], offen: 42 },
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
  { um: 0.25, ort: GULLY, klang: 'deckel_schraubt' }, { um: 1.95, ort: GULLY, klang: 'dose_scheppert', staub: 0.4, beben: 0.1 }, { um: 3.05, ort: { x: GULLY.x - 4, y: 1, z: SPUR }, klang: 'stein_schabt', hoehe: 1.5 }, { um: 3.5, ort: { x: GULLY.x + 4, y: 0, z: SPUR }, staub: 0.7, beben: 0.2 },
  { um: 3.96, ort: GULLY, klang: 'sprung' }, { um: 4.57, ort: { x: GULLY.x - 1.3, y: 2.2, z: SPUR }, klang: 'blech_beult', staerke: 0.5, beben: 0.12 }, { um: 5, ort: { x: GULLY.x + 10, y: 2, z: SPUR }, klang: 'entkommen' },
]);

// ---------------------------------------------------------------- Lüftungsgitter: hinausgepustet, an einer Pusteblume davon

const GITTER = AUSGAENGE.find((d) => d.art === 'gitter')!.b, BLUME: Punkt3 = { x: -21.4, y: 0, z: 36.6 }, GRIFF = GRIFFHOEHE + 0.15, PACKT = 2.35;
const PUSTE: { haus: Wegpunkt[]; wiese: Wegpunkt[]; fern: Wegpunkt[] } = {
  haus: [[-0.3, 2.5, 0.5, GITTER.z], [0.3, -1.2, 0.7, GITTER.z], [0.8, -4, 2.2, 29.5], [1.9, -8.2, 4.5, 29.8]],
  wiese: [[1.1, -17.5, 9.6, 34], [2, -21.6, 5, 36], [PACKT, -22.6, 4.1, 36.4], [3.2, -24, 4.9, 37], [5, -27.6, 8.4, 38.4]],
  fern: [[4, -29, 10, 39], [5.4, -36, 13, 37], [8, -52, 21, 30]],
};
const pustet = (t: number): Punkt3 => aufWeg(t < 1.4 ? PUSTE.haus : t < 4.3 ? PUSTE.wiese : PUSTE.fern, t);
const PUSTEFILM = film(7.4, [
  // Er kommt auf einen zu geschossen. Die Kamera steht dicht am Zaun, denn auf der anderen Seite wächst ein Strauch, und schaut über das Rohr vom Klo hinweg.
  { steht: 0.7, stuetzen: [
    { t: 0, ort: [-8.4, 2.45, 31.1], ziel: [-1, 1, GITTER.z], offen: 36 },
    { t: 0.4, ort: [-8.5, 2.45, 31.1], ziel: (t) => stelle(pustet(t), 0.6), offen: 40 },
    { t: 0.8, ort: [-8.7, 2.4, 31.1], ziel: (t) => stelle(pustet(t), 0.5), offen: 46 },
    { t: 1.39, ort: [-9.1, 2.4, 31.1], ziel: (t) => stelle(pustet(t), 0.5), offen: 54 },
  ] },
  { steht: 2.6, stuetzen: [
    { t: 1.4, ort: [-26, 3, 40.2], ziel: (t) => [mische(-21.8, pustet(t).x, stufe(1.4, 2.35, t)), mische(5.4, pustet(t).y + 0.9, stufe(1.4, 2.35, t)), mische(36.4, pustet(t).z, stufe(1.4, 2.35, t))], offen: 50 },
    { t: 2.6, ort: [-26.2, 3.2, 40.2], ziel: (t) => stelle(pustet(t), 1.1), offen: 40 },
    { t: 4.29, ort: [-27.6, 4.2, 41.6], ziel: (t) => stelle(pustet(t), 1.2), offen: 43 },
  ] },
  // Vor ihm her über den Wald; hinten wird das Haus klein.
  { steht: 5, stuetzen: mitfahrt(4.3, 7.4, [46, 38], (t, u) => { const p = pustet(t); return [p.x - 4.4 + 1.2 * u, p.y + 1.2 - 1.6 * u, p.z + 3 + 3 * u]; }, (t) => stelle(pustet(t), 1.3)) },
], (t) => {
  const p = pustet(t), haengt = t >= PACKT, pendelt = haengt ? Math.sin(t * 2.3) * 0.14 : 0, teile: Fluchtbild['teile'] = t < 1.4 ? {} : { pusteblume: BLUME };
  if (t >= 1.4) {
    const frei: Punkt3 = { x: -22.62 + Math.sin(t * 1.3) * 0.2, y: 5.34 - 0.12 * (t - 1.4), z: 36.4 };
    teile.schirm = haengt ? { x: p.x, y: p.y + GRIFF, z: p.z, rollt: pendelt } : frei;
    for (let i = 0; i < MENGE.samen; i++) { const v = pustet(Math.max(t < 4.3 ? 1.6 : 4.3, t - 0.18 * i)), w = i * 2.4 + 0.6; teile[`samen${i}`] = { x: v.x + Math.sin(w + t * 0.4) * (1.6 + i * 0.35), y: v.y + 0.6 + Math.sin(t * 1.1 + w) * 0.4 + (i % 3) * 0.7 - 0.6, z: v.z + Math.cos(w + t * 0.4) * (1.6 + i * 0.3), rollt: Math.sin(t * 2 + w) * 0.3, gross: 0.62 }; }
  }
  return { figur: { ...p, gier: t < 1.4 ? -R : haengt ? -R + Math.sin(t * 0.9) * 0.6 : -0.4, neigt: t < 1.4 ? -t * 7.5 : 0, haltung: haengt ? 'haengt_dran' : t < 1.4 ? 'zappelt' : 'faellt', tempo: 1 }, teile };
}, [
  { um: 0.12, ort: GITTER, klang: 'gitter' }, { um: 0.26, ort: GITTER, klang: 'weggeweht', staub: 1, beben: 0.35, teile: { zahl: 14, farben: FLAUM, wucht: 1.2, gross: 0.5 } }, { um: 0.45, ort: GITTER, staub: 0.8 },
  { um: PACKT, ort: { x: -22.6, y: 5, z: 36.4 }, klang: 'versteck_laub', teile: { zahl: 12, farben: FLAUM, wucht: 0.5, gross: 0.35 } }, { um: 2.9, ort: { x: -23, y: 5, z: 36.4 }, klang: 'weggeweht', staerke: 0.5, hoehe: 1.3 }, { um: 4.9, ort: { x: -34, y: 11, z: 37 }, klang: 'entkommen' },
]);

// ---------------------------------------------------------------- Mauseloch: auf einer Maus durchs hohe Gras in den Wald

const LOCH = AUSGAENGE.find((d) => d.art === 'mauerloch')!.b;
/** Die Wiese im Westen vor den ersten Bäumen; hier steht das hohe Gras. */
export const GRASFELD = { x: -20.6, z: 13, b: 7.4, t: 13 } as const;
const MAUS: { haus: Wegpunkt[]; gras: Wegpunkt[]; wald: Wegpunkt[] } = {
  // Zwischen Topf und Hecke hindurch; auf der anderen Seite wächst ein Strauch.
  haus: [[-0.3, LOCH.x, 0, 4.4], [0.35, LOCH.x, 0, -0.4], [0.9, LOCH.x + 1.3, 0, -3.4], [1.5, LOCH.x + 2.1, 0, -6.2], [2.2, LOCH.x + 2.2, 0, -10]],
  gras: [[0.9, -20.6, 0, 19], [1.4, -20.6, 0, 16], [2.6, -20.9, 0, 8.4], [4.4, -20.4, 0, -2.4]],
  wald: [[3.7, -19.4, 0, 0.6], [4.3, -22, 0, 3], [5.4, -28.6, 0, 4.4], [6.4, -34, 0, 5], [7.6, -39.6, 0, 4]],
};
const mausweg = (t: number): readonly Wegpunkt[] => (t < 1.4 ? MAUS.haus : t < 4.2 ? MAUS.gras : MAUS.wald);
/** So weit hinter der Mitte und so hoch sitzt er auf: Weiter vorn verdeckten ihn die Ohren. */
const MAUSSITZ = { y: 0.73, z: 0.26 } as const;
/** Zwei große Sätze mitten im Gras: Sonst sähe man dort nur die Halme wackeln. */
const SAETZE = [[1.5, 2.05], [2.2, 2.75]] as const;
const mausBei = (t: number): Teil & { gier: number } => {
  const weg = mausweg(t), p = amBoden(aufWeg(weg, t)), h = Math.abs(Math.sin(t * 11)), s = SAETZE.find(([a, b]) => t > a && t < b), u = s ? (t - s[0]) / (s[1] - s[0]) : 0;
  return { ...p, y: p.y + h * 0.16 + 1.5 * 4 * u * (1 - u), gier: richtung(weg, t), neigt: Math.cos(t * 22) * 0.08 + (s ? 0.5 * (u - 0.5) : 0) };
};
/** Der Blick geht die Sätze nur halb mit: So sieht man sie, und er bleibt im Bild. */
const mausblick = (t: number): Stelle => { const m = mausBei(t); return [m.x, 1.1 + 0.6 * m.y, m.z]; };
const MAUSFILM = film(7.2, [
  { steht: 0.9, stuetzen: [
    { t: 0, ort: [LOCH.x - 2, 1, -3], ziel: [LOCH.x, 0.6, -0.8], offen: 52 },
    { t: 0.5, ort: [LOCH.x - 2.1, 1, -2.9], ziel: (t) => stelle(mausBei(t), 0.8), offen: 54 },
    { t: 1.39, ort: [LOCH.x - 2.2, 1.2, -2.7], ziel: (t) => stelle(mausBei(t), 0.9), offen: 44 },
  ] },
  // Schräg von der Seite: Von vorn verdeckten ihn die Ohren.
  { steht: 2.6, stuetzen: [
    { t: 1.4, ort: [-16.2, 2.9, 13.6], ziel: mausblick, offen: 44 },
    { t: 2.7, ort: [-16.2, 2.4, 6.4], ziel: mausblick, offen: 48 },
    { t: 4.19, ort: [-17.6, 1.4, -0.6], ziel: (t) => stelle(mausBei(t), 0.9), offen: 54 },
  ] },
  // Am Waldrand: dicht vorbei und zwischen die Bäume.
  { steht: 5.3, stuetzen: [
    { t: 4.2, ort: [-25.8, 2.2, 8], ziel: (t) => stelle(mausBei(t), 0.8), offen: 40 },
    { t: 5.4, ort: [-28.8, 1.7, 7.8], ziel: (t) => stelle(mausBei(t), 0.9), offen: 50 },
    { t: 7.2, ort: [-31.4, 1.6, 7.4], ziel: (t) => stelle(mausBei(t), 1), offen: 40 },
  ] },
], (t) => {
  const m = mausBei(t), wo = (vor: number): Punkt => aufWeg(mausweg(t), t - vor);
  return { figur: { ...aufgesessen(m, MAUSSITZ.y, MAUSSITZ.z), gier: m.gier, neigt: m.neigt!, haltung: t > 4.9 && t < 6.6 ? 'winkt' : 'reitet', tempo: 0 }, teile: { maus: m, ...(t < 1.4 ? {} : { gras: { x: 0, y: 0, z: 0 } }) }, streift: t < 1.4 ? undefined : [0, 0.22, 0.45, 0.75].map(wo) };
}, [
  { um: 0.1, ort: LOCH, klang: 'broeckeln' }, { um: 0.3, ort: LOCH, klang: 'ente_quietscht', hoehe: 1.9, staerke: 0.6, staub: 0.6 }, { um: 1.55, ort: { x: -20.4, y: 0.5, z: 18 }, klang: 'versteck_laub' }, { um: 2.2, ort: { x: -20.4, y: 0.5, z: 15 }, klang: 'versteck_laub' }, { um: 2.9, ort: { x: -21, y: 0.5, z: 11 }, klang: 'versteck_laub' },
  { um: 3.5, ort: { x: -21, y: 0.5, z: 8 }, klang: 'versteck_laub' }, { um: 4.5, ort: { x: -24, y: 0.5, z: 7 }, klang: 'ente_quietscht', hoehe: 1.8, staerke: 0.6 }, { um: 4.9, ort: { x: -26, y: 1, z: 6 }, klang: 'entkommen' }, { um: 6.3, ort: { x: -35, y: 1, z: 1 }, klang: 'versteck_laub', teile: { zahl: 10, farben: LAUB, wucht: 0.6, gross: 0.5 } },
]);

// ---------------------------------------------------------------- Oberlicht: am Kleiderbügel die Leine entlang über die Straße

const DACHLUKE = AUSGAENGE.find((d) => d.art === 'oberlicht')!, SIMS: Punkt3 = { x: DACHLUKE.a.x, y: OBERLICHT + 0.05, z: -1.15 };
/** Von über dem Fenster bis an den Strommast auf der anderen Seite; in der Mitte hängt sie durch. */
export const LEINE = { von: { x: SIMS.x, y: 7.5, z: -0.9 }, nach: { x: 68.4, y: 6.9, z: STRASSE.z - STRASSE.halb - 4.6 }, tief: 0.9 } as const;
export const leineBei = (u: number): Punkt3 => ({ x: mische(LEINE.von.x, LEINE.nach.x, u), y: mische(LEINE.von.y, LEINE.nach.y, u) - LEINE.tief * 4 * u * (1 - u), z: mische(LEINE.von.z, LEINE.nach.z, u) });
/** So weit hängen Griff und Füße unter der Leine; die Haltung `haengt_dran` hat die Hände bei allen Figuren gleich hoch. */
const STANGE = 0.6, HAENGT = STANGE + GRIFFHOEHE, HAUFEN: Punkt3 = { x: 71.4, y: 0, z: -48.6 }, LOS = 4.45, WEICH = 5.05;
const FAHRT: { haus: Wegpunkt[]; strasse: Wegpunkt[] } = {
  haus: [[0.75, 0.02, 0, 0], [1.3, 0.08, 0, 0], [2, 0.24, 0, 0]],
  strasse: [[1.2, 0.29, 0, 0], [2.6, 0.58, 0, 0], [LOS, 0.93, 0, 0], [5.4, 0.99, 0, 0]],
};
const LEINENWAGEN: Wegpunkt[] = [[1.4, 30, 0, SPUR], [3.2, 64, 0, SPUR], [5.2, 102, 0, SPUR]];
const rollt = (t: number): number => aufWeg(t < 1.5 ? FAHRT.haus : FAHRT.strasse, t).x;
const haengt = (t: number): Punkt3 => { const l = leineBei(rollt(t)); return { ...l, y: l.y - HAENGT }; };
/** Wie `haengt`, aber um `neigt` geschwungen: Figur und Bügel sind ein einziges Pendel an der Leine, sonst rutschten die Hände von der Stange. Gedreht wird die Figur um die Hüfte (figuren.ts). */
const pendelt = (t: number, neigt: number, gier: number): Punkt3 => { const l = leineBei(rollt(t)), lang = HAENGT - HUEFTE; return { x: l.x - Math.sin(gier) * Math.sin(neigt) * lang, y: l.y - Math.cos(neigt) * lang - HUEFTE, z: l.z - Math.cos(gier) * Math.sin(neigt) * lang }; };
const faellt = (t: number): Punkt3 => satz(haengt(LOS), { ...HAUFEN, y: 0.1 }, 0.5, klemme((t - LOS) / (WEICH - LOS)));
const LEINENFILM = film(7, [
  { steht: 0.9, stuetzen: [
    { t: 0, ort: [SIMS.x - 2.6, 4.9, -5.2], ziel: [SIMS.x, 5.3, -1.1], offen: 50 },
    { t: 0.7, ort: [SIMS.x - 2.7, 4.8, -5.2], ziel: (t) => stelle(haengt(t), 0.8), offen: 52 },
    { t: 1.49, ort: [SIMS.x - 3, 4.6, -5], ziel: (t) => stelle(haengt(t), 1), offen: 54 },
  ] },
  // Vor ihm her über die Straße, am Dach der Haltestelle vorbei; unter seinen Füßen fahren die Nachbarn durch.
  { steht: 3, stuetzen: mitfahrt(1.5, 4.1, [46, 44], (t, u) => { const p = haengt(t); return [p.x - 2.2 - 1.6 * u, p.y + 1.7 - 0.5 * u, p.z - 4.5 + 0.8 * u]; }, (t) => stelle(haengt(t), 0.9)) },
  { steht: 6, stuetzen: [
    { t: 4.1, ort: [HAUFEN.x + 4.8, 1.8, HAUFEN.z - 2.2], ziel: (t) => stelle(faellt(t), 0.8), offen: 30 },
    { t: 5.05, ort: [HAUFEN.x + 4.6, 1.6, HAUFEN.z - 2], ziel: (t) => stelle(faellt(t), 0.9), offen: 46 },
    { t: 7, ort: [HAUFEN.x + 4, 1.6, HAUFEN.z - 1.6], ziel: [HAUFEN.x, 1.2, HAUFEN.z], offen: 42 },
  ] },
], (t) => {
  const leine: Fluchtbild['teile'] = { leine: { x: 0, y: 0, z: 0 }, laub: { ...HAUFEN, gross: 1 + 0.12 * Math.exp(-klemme(t - WEICH, 0, 9) * 5) * Math.sin(klemme(t - WEICH, 0, 9) * 24) } }, weg = leineBei(rollt(t)), gier = Math.atan2(LEINE.nach.x - LEINE.von.x, LEINE.nach.z - LEINE.von.z);
  if (t < 0.75) { const u = stufe(0.2, 0.7, t), hin = haengt(0.75), v = stufe(0.4, 0.75, t); return { figur: { x: mische(SIMS.x, hin.x, v), y: mische(SIMS.y, hin.y, v), z: mische(SIMS.z, hin.z, v), gier, haltung: t < 0.3 ? 'steht' : 'haengt_dran', tempo: 0 }, teile: { ...leine, buegel: { ...weg, y: weg.y - 0.5 * (1 - u), gier } } }; }
  const neigt = (Math.sin(t * 3.1) * 0.12 - 0.16) * stufe(0.75, 1.1, t);
  if (t < LOS) return { figur: { ...pendelt(t, neigt, gier), gier, neigt, haltung: 'haengt_dran', tempo: 0 }, wagen: aufWeg(LEINENWAGEN, t), teile: { ...leine, buegel: { ...weg, gier, neigt } } };
  const teile = { ...leine, buegel: { ...weg, gier, neigt: Math.sin(t * 9) * 0.4 * Math.exp(LOS - t) } };
  if (t < WEICH) return { figur: { ...faellt(t), gier, haltung: 'faellt', tempo: 0 }, teile };
  // Kurz ist er ganz weg, dann taucht er auf.
  return { figur: t < 5.45 ? null : { ...HAUFEN, y: mische(-0.5, 0.5, stufe(5.45, 5.7, t)), gier: 1.9, haltung: 'jubelt', tempo: 0 }, teile };
}, [
  { um: 0.4, ort: SIMS, klang: 'seil' }, { um: 0.8, ort: SIMS, klang: 'seil_ratscht' }, { um: 1.95, ort: { x: 65, y: 5, z: -20 }, klang: 'seil_ratscht', hoehe: 1.1 }, { um: 3, ort: { x: 60, y: 1, z: SPUR }, klang: 'flitzer_faehrt', hoehe: 0.7 }, { um: 3.4, ort: { x: 66, y: 5, z: -32 }, klang: 'seil_ratscht', hoehe: 1.2 },
  { um: WEICH, ort: { ...HAUFEN, y: 0.8 }, klang: 'versteck_laub', beben: 0.3, staub: 0.5, teile: { zahl: 26, farben: LAUB, wucht: 1, gross: 0.8 } }, { um: 5.5, ort: { ...HAUFEN, y: 1 }, klang: 'versteck_laub', teile: { zahl: 14, farben: LAUB, wucht: 0.8, gross: 0.7 } }, { um: 5.7, ort: HAUFEN, klang: 'entkommen' },
]);

// ---------------------------------------------------------------- Abfluss: im Papierboot den Bach hinunter

const ROHR = AUSGAENGE.find((d) => d.art === 'abfluss')!.b;
const BOOT: { rohr: Wegpunkt[]; bach: Wegpunkt[]; fern: Wegpunkt[] } = {
  rohr: [[-0.2, 66, 0.35, ROHR.z], [0.5, 70, 0.5, ROHR.z], [1, 72.6, 0.05, ROHR.z + 0.1], [2, 78, 0.05, ROHR.z]],
  bach: [[0.9, 86, 0, 43.6], [1.5, 89.4, 0, 43.8], [2.3, 94, 0, 45.6], [3.2, 98.4, 0, 48.8], [4.4, 104, 0, 51]],
  fern: [[3.7, 105, 0, 51.6], [4.8, 112, 0, 50.4], [6.2, 120, 0, 51.4], [8.2, 131, 0, 56.6]],
};
const bootsweg = (t: number): readonly Wegpunkt[] => (t < 1.5 ? BOOT.rohr : t < 4.2 ? BOOT.bach : BOOT.fern);
const bootBei = (t: number): Teil & { gier: number } => { const weg = bootsweg(t), p = aufWeg(weg, t); return { ...p, y: p.y + 0.06 + Math.sin(t * 5.3) * 0.06, gier: richtung(weg, t) + Math.sin(t * 3.7) * 0.16, neigt: Math.sin(t * 5.3 + 1) * 0.1, rollt: Math.sin(t * 4.1) * 0.12 }; };
const spritzer = (um: number, zahl: number, wucht: number): Fluchtmarke => ({ um, ort: { ...bootBei(um), y: 0.3 }, klang: 'bekleckst', staerke: 0.7, hoehe: 1.1, teile: { zahl, farben: WASSER, wucht, gross: 0.55 } });
const BOOTSFILM = film(7.2, [
  { steht: 0.9, stuetzen: [
    { t: 0, ort: [ROHR.x + 3, 1, ROHR.z - 3.7], ziel: [ROHR.x + 0.4, 0.8, ROHR.z], offen: 50 },
    { t: 0.45, ort: [ROHR.x + 3, 1, ROHR.z - 3.7], ziel: (t) => stelle(bootBei(t), 0.7), offen: 52 },
    { t: 1.49, ort: [ROHR.x + 2.7, 1.2, ROHR.z - 3.5], ziel: (t) => stelle(bootBei(t), 0.7), offen: 54 },
  ] },
  // Am Ufer neben ihm her, schräg von der Seite: Von vorn verdeckte ihn die Spitze.
  { steht: 3, stuetzen: [
    { t: 1.5, ort: [93.4, 1.7, 50.2], ziel: (t) => stelle(bootBei(t), 0.7), offen: 36 },
    { t: 2.8, ort: [98, 1.6, 52.2], ziel: (t) => stelle(bootBei(t), 0.7), offen: 42 },
    { t: 4.19, ort: [103.6, 1.8, 54.4], ziel: (t) => stelle(bootBei(t), 0.7), offen: 50 },
  ] },
  { steht: 5.6, stuetzen: mitfahrt(4.2, 7.2, [46, 40], (t, u) => { const p = aufWeg(BOOT.fern, t - 0.72 - 0.4 * u); return [p.x, 2 + 0.5 * u, p.z]; }, (t) => stelle(bootBei(t), 0.9)) },
], (t) => {
  const b = bootBei(t), gier = b.gier, winkt = t > 4.6, um = stufe(4.6, 4.95, t);
  return {
    // Er sitzt hinter der Spitze und hält sich an ihr fest.
    figur: { ...aufgesessen(b, SITZT.y + 0.24 * um, SITZT.z), gier: gier + Math.PI * um, neigt: b.neigt! * Math.cos(Math.PI * um), haltung: winkt ? 'winkt' : 'faehrt', tempo: 0 },
    teile: { boot: b, ...(t < 1.5 ? { schwall: { x: 69, y: 0.02, z: ROHR.z, gier: R, lang: Math.max(0.05, Math.min(13.6, b.x - 68.4)) } } : {}) },
  };
}, [
  { um: 0.1, ort: ROHR, klang: 'rohr_platzt', beben: 0.3 }, { um: 0.28, ort: { ...ROHR, y: 0.7 }, teile: { zahl: 24, farben: WASSER, wucht: 1.3, gross: 0.7 } }, { um: 0.6, ort: { ...ROHR, x: 72, y: 0.4 }, klang: 'versteck_papier', teile: { zahl: 16, farben: WASSER, wucht: 1, gross: 0.6 } },
  spritzer(0.95, 14, 0.8), spritzer(2.3, 10, 0.7), spritzer(3, 16, 0.9), spritzer(3.6, 12, 0.7), { um: 5, ort: bootBei(5), klang: 'entkommen' }, spritzer(5.6, 8, 0.5),
]);

// ---------------------------------------------------------------- Gegrabener Gang: ein Erdhügel wandert bis ans Lagerfeuer

const GRUBE = AUSGAENGE.find((d) => d.art === 'grabung')!.b, FEUER = LICHTUNGEN[0], AUSSTIEG: Punkt3 = { x: FEUER.x + 3.7, y: 0, z: FEUER.z + 1.1 }, PLATZT = 5.1;
const GANG: { garten: Wegpunkt[]; wiese: Wegpunkt[]; lichtung: Wegpunkt[] } = {
  garten: [[0.7, GRUBE.x + 1.2, 0, GRUBE.z], [1.6, 74.6, 0, 36], [2.6, 80.6, 0, 37]],
  wiese: [[1, 82, 0, 37], [2.4, 88.6, 0, 35.8], [3.05, 89, 0, 35.7], [4.4, 96, 0, 32.8]],
  lichtung: [[3.2, FEUER.x + 14, 0, FEUER.z + 1.4], [4.2, FEUER.x + 8.4, 0, FEUER.z + 0.8], [4.95, AUSSTIEG.x, 0, AUSSTIEG.z], [5.1, AUSSTIEG.x, 0, AUSSTIEG.z]],
};
/** Zweimal schaut er heraus, ehe er weitergräbt: am Haus und mitten auf der Wiese. */
const GUCKT = [[-1, 0.62], [2.3, 3.1]] as const;
const guckt = (t: number): number => Math.max(...GUCKT.map(([a, b]) => stufe(a, a + 0.18, t) * (1 - stufe(b, b + 0.16, t))));
const gangweg = (t: number): readonly Wegpunkt[] => (t < 1.5 ? GANG.garten : t < 3.7 ? GANG.wiese : GANG.lichtung);
const GRABFILM = film(7.6, [
  { steht: 0, stuetzen: [
    { t: 0, ort: [GRUBE.x + 5.6, 1.5, GRUBE.z + 1.5], ziel: [GRUBE.x + 1.1, 0.6, GRUBE.z], offen: 34 },
    { t: 0.8, ort: [GRUBE.x + 5.8, 1.5, GRUBE.z + 1.5], ziel: (t) => stelle(aufWeg(GANG.garten, t), 0.5), offen: 38 },
    { t: 1.49, ort: [GRUBE.x + 6.8, 1.6, GRUBE.z + 1.5], ziel: (t) => stelle(aufWeg(GANG.garten, t), 0.4), offen: 46 },
  ] },
  { steht: 2.7, stuetzen: [
    { t: 1.5, ort: [91.6, 1, 38.8], ziel: (t) => stelle(aufWeg(GANG.wiese, t), 0.6), offen: 48 },
    { t: 2.7, ort: [91.4, 1, 38.6], ziel: (t) => stelle(aufWeg(GANG.wiese, t), 0.6), offen: 42 },
    { t: 3.69, ort: [91.8, 1.2, 38.8], ziel: (t) => stelle(aufWeg(GANG.wiese, t), 0.4), offen: 48 },
  ] },
  // Hinter der Stelle, an der er auftaucht, brennt schon das Feuer.
  { steht: 5.8, stuetzen: [
    { t: 3.7, ort: [FEUER.x + 8, 1.4, FEUER.z + 4], ziel: (t) => stelle(aufWeg(GANG.lichtung, t), 0.4), offen: 52 },
    { t: 5, ort: [FEUER.x + 7.4, 1.3, FEUER.z + 3.4], ziel: (t) => stelle(aufWeg(GANG.lichtung, t), 0.8), offen: 50 },
    { t: 7.6, ort: [FEUER.x + 6.7, 1.4, FEUER.z + 3], ziel: [AUSSTIEG.x - 0.6, 1, AUSSTIEG.z - 0.2], offen: 46 },
  ] },
], (t) => {
  const weg = gangweg(t), kopf = aufWeg(weg, t), an = t < 1.5 ? 0.7 : t < 3.7 ? 1.2 : 3.2, teile: Fluchtbild['teile'] = {}, da = t >= PLATZT, raus = guckt(t);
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
  return { figur: raus > 0 && t < 3.7 ? { ...kopf, y: mische(-1.1, -0.12, raus), gier: 0.75, haltung: 'spaeht', tempo: Math.sin(t * 5.5) } : null, teile };
}, [
  { um: 0.05, ort: GRUBE, klang: 'broeckeln', staub: 0.4 }, { um: 0.75, ort: { x: 72.4, y: 0, z: 35.6 }, klang: 'broeckeln', hoehe: 1.2, staub: 0.3 }, { um: 1.6, ort: { x: 85, y: 0, z: 36.6 }, klang: 'broeckeln' }, { um: 2.35, ort: { x: 88.6, y: 0.3, z: 35.8 }, klang: 'broeckeln', hoehe: 1.3, staub: 0.3 }, { um: 3.2, ort: { x: 90, y: 0, z: 35.4 }, klang: 'broeckeln', hoehe: 1.15, staub: 0.3 }, { um: 3.9, ort: { ...AUSSTIEG, x: FEUER.x + 10 }, klang: 'broeckeln' },
  { um: PLATZT, ort: { ...AUSSTIEG, y: 0.4 }, klang: 'holz_bricht', staerke: 0.6, beben: 0.4, staub: 0.25, teile: { zahl: 24, farben: ERDE, wucht: 1.2, gross: 0.8 } }, { um: 5.5, ort: AUSSTIEG, klang: 'entkommen' },
]);

// ---------------------------------------------------------------- Toilette: auf einem Stück Seife aus dem Rohr und den Rinnstein entlang

const AUS = { x: -7.2, z: 30.2 }, RINNE = STRASSE.z + STRASSE.halb - 0.8, SEIFENHOEHE = 0.33;
const SEIFE: { rohr: Wegpunkt[]; rinne: Wegpunkt[]; quer: Wegpunkt[] } = {
  // Aus dem Rohr heraus und platsch auf die Wiese. Weiter sieht man ihn hier nicht: Dahinter beginnt die Hecke.
  rohr: [[0, AUS.x, 0.42, 31.4], [0.45, AUS.x, 0.5, 30.2], [0.75, AUS.x, 0.08, 29.1], [1.2, AUS.x - 0.1, 0.05, 28]],
  rinne: [[0.9, -14.2, 0.05, RINNE], [2.6, -2.4, 0.05, RINNE], [4.6, 11.4, 0.05, RINNE]],
  // Schräg über die Straße, mit einem Satz über den Bordstein, und auf der Wiese stellt er sich quer.
  quer: [[3.9, 14.6, 0.05, -31.6], [4.7, 20.2, 0.05, -36.4], [5.4, 24, 0, -43.6], [6, 26.3, 0, -50.4], [6.55, 27.2, 0, -54.4], [6.95, 27.4, 0, -55.4]],
};
const seifenweg = (t: number): readonly Wegpunkt[] => (t < 1.15 ? SEIFE.rohr : t < 4.2 ? SEIFE.rinne : SEIFE.quer);
const seifeBei = (t: number): Teil & { gier: number } => {
  const weg = seifenweg(t), quer = t >= 4.2, p = amBoden(aufWeg(weg, t)), bremst = quer ? stufe(6.1, 6.6, t) : 0, ruhig = 1 - stufe(6.4, 6.9, t);
  return { ...p, y: p.y + (quer ? hopser(p.z) : 0) + (t < 1.15 ? 0 : Math.abs(Math.sin(t * 7)) * 0.05 * ruhig), gier: richtung(weg, t) + Math.sin(t * 4.3) * 0.14 * ruhig + 1.2 * bremst, neigt: (Math.sin(t * 6.1) * 0.05 - 0.05) * ruhig, rollt: Math.sin(t * 5.1) * 0.06 * ruhig };
};
/** Er steht quer darauf, die linke Schulter voran. */
const surfer = (t: number): NonNullable<Fluchtbild['figur']> => { const s = seifeBei(t); return { x: s.x, y: s.y + SEIFENHOEHE, z: s.z, gier: s.gier - R, haltung: t > 6.6 ? 'jubelt' : 'surft', tempo: 0 }; };
const SEIFENWAGEN: Wegpunkt[] = [[1.2, -21, 0, SPUR], [2.6, -9.6, 0, SPUR], [4.2, 1.6, 0, SPUR], [5, 7, 0, SPUR], [5.8, 9, 0, SPUR]];
const SCHAUM = ['#ffffff', '#fdfdf8', '#d3ecf3'] as const;
/** Der Schaum spritzt hinter ihm hoch: Vorn flögen ihm die Fetzen vors Gesicht. */
const schaeumt = (um: number, zahl: number, wucht: number): Fluchtmarke => ({ um, ort: { ...aufWeg(seifenweg(um), um - 0.22), y: 0.15 }, klang: 'bekleckst', staerke: 0.6, hoehe: 1.2, teile: { zahl, farben: SCHAUM, wucht, gross: 0.5 } });
/** Hinter ihm steigen Seifenblasen auf, eine nach der anderen, und platzen. */
function blasen(t: number, teile: Fluchtbild['teile']): void {
  const ab = t < 1.15 ? 0.5 : t < 4.2 ? 0.9 : 3.9, lebt = 1.5;
  for (let i = 0; i < MENGE.blase; i++) {
    const u = (((t + (i * lebt) / MENGE.blase) % lebt) + lebt) % lebt / lebt, um = t - u * lebt;
    if (um < ab || u > 0.95) continue;
    const da = aufWeg(seifenweg(t), um), w = i * 2.4;
    teile[`blase${i}`] = { x: da.x + Math.sin(w + u * 3) * (0.35 + 0.5 * u), y: da.y + 0.3 + 1.9 * u, z: da.z + Math.cos(w + u * 2) * (0.35 + 0.5 * u), gross: Math.min(1, u * 5) * (0.6 + 0.35 * (i % 3)) };
  }
}
const SEIFENFILM = film(7.4, [
  { steht: 0.7, stuetzen: [
    { t: 0, ort: [-3.3, 1.15, 29.6], ziel: (t) => stelle(surfer(t), 0.55), offen: 46 },
    { t: 1.14, ort: [-3.4, 1.2, 29.3], ziel: (t) => stelle(surfer(t), 0.5), offen: 44 },
  ] },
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
  // Erst schießt das Wasser aus dem Rohr, dann läuft es den Rinnstein entlang.
  if (t < 1.15) teile.schwall = { x: AUS.x, y: 0.02, z: AUS.z + 0.5, gier: Math.PI, lang: Math.max(0.05, Math.min(2.6, AUS.z + 0.6 - s.z)) };
  else if (t < 4.2) teile.schwall = { x: -26, y: -0.12, z: RINNE, gier: R, lang: s.x + 27.6 };
  blasen(t, teile);
  return { figur: surfer(t), wagen: aufWeg(SEIFENWAGEN, t), teile };
}, [
  { um: 0.08, ort: { ...AUS, y: 0.8 }, klang: 'rohr_platzt', hoehe: 1.1, beben: 0.35 }, { um: 0.12, ort: { ...AUS, y: 0.4 }, teile: { zahl: 18, farben: WASSER, wucht: 1, gross: 0.5 } }, { um: 0.45, ort: { ...AUS, y: 0.6 }, klang: 'rohr_rutscht', hoehe: 1.3 },
  schaeumt(0.75, 10, 0.5), schaeumt(1.7, 6, 0.4), schaeumt(2.5, 7, 0.4), { um: 2.9, ort: { x: -6, y: 1, z: SPUR }, klang: 'stein_schabt', hoehe: 1.6 }, schaeumt(3.4, 7, 0.4), { um: 5.05, ort: { x: 22, y: 0.4, z: BORDE[1]! }, klang: 'sprung' }, schaeumt(5.5, 18, 1), schaeumt(6.3, 26, 1.1), { um: 6.6, ort: seifeBei(6.6), klang: 'entkommen' },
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
  tor: [[-0.1, 65, 8.3, 51.2], [0.7, 74, 8.9, 50.8], [1.5, 83, 10.6, 49], [2.2, 90.4, 13, 45.4]],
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
  // Aus dem Loch heraus, auf einen zu und über den Zaun davon.
  { steht: 1.1, stuetzen: [
    { t: 0, ort: [79.4, 8.2, 45], ziel: (t) => stelle(fliegerBei(t), 0.6), offen: 26 },
    { t: 0.8, ort: [79.6, 8.3, 45], ziel: (t) => stelle(fliegerBei(t), 0.6), offen: 38 },
    { t: 1.3, ort: [79.9, 8.4, 45], ziel: (t) => stelle(fliegerBei(t), 0.6), offen: 48 },
    { t: 2.19, ort: [80.6, 8.7, 44.8], ziel: (t) => stelle(fliegerBei(t), 0.6), offen: 44 },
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
  { um: 0.1, ort: { x: 66, y: 8.4, z: 51.2 }, klang: 'versteck_papier', staerke: 1 }, { um: 0.9, ort: { x: 77, y: 9.4, z: 50.4 }, klang: 'weggeweht', staerke: 0.8, hoehe: 1.1 },
  { um: 2.85, ort: { ...LOOPING }, klang: 'weggeweht', staerke: 0.8 }, { um: 3.55, ort: { ...LOOPING, y: LOOPING.y + 6 }, klang: 'weggeweht', staerke: 0.6, hoehe: 1.3 },
  { um: 5.2, ort: NEST, klang: 'ente_quietscht', hoehe: 1.7, staerke: 0.5 }, { um: LANDUNG, ort: NEST, klang: 'versteck_laub', beben: 0.3, teile: { zahl: 18, farben: FLAUM, wucht: 0.6, gross: 0.32 } },
  { um: 6.3, ort: NEST, klang: 'ente_quietscht', hoehe: 1.85, staerke: 0.6 }, { um: 6.55, ort: NEST, klang: 'ente_quietscht', hoehe: 1.6, staerke: 0.6 }, { um: 6.85, ort: NEST, klang: 'entkommen' },
]);

// ---------------------------------------------------------------- Alle zusammen

/** Je Ausgang sein Film; der Schlüssel ist die Nummer des Durchgangs. */
export const FLUCHTEN: Readonly<Record<number, Flucht>> = {
  [nr('klappe')]: AUTOFILM, [nr('fenster')]: GANSFILM, [nr('luke')]: GULLYFILM, [nr('gitter')]: PUSTEFILM,
  [nr('mauerloch')]: MAUSFILM, [nr('oberlicht')]: LEINENFILM, [nr('abfluss')]: BOOTSFILM, [nr('grabung')]: GRABFILM,
  [nr('toilette')]: SEIFENFILM, [FLIEGERWEG.nr]: FLIEGERFILM,
};
/** Was zwischen den beiden Bildern geschah. Wer mitten hinein kommt oder lange weg war, holt nichts nach. */
export const fluchtmarken = (weg: number, vorher: number, jetzt: number, filme = FLUCHTEN): readonly Fluchtmarke[] => (jetzt <= vorher || jetzt - vorher > 0.5 ? [] : filme[weg]!.marken.filter((m) => m.um > vorher && m.um <= jetzt));

/** Danach sitzt man am Lagerfeuer auf der Lichtung im Westen; dort sind auch alle, die es vor einem geschafft haben. */
export function amLagerfeuer(id: MenschId): Punkt3 & { gier: number } {
  const w = 1.1 + id * 0.62, x = FEUER.x + Math.sin(w) * 3.2, z = FEUER.z + Math.cos(w) * 3.2;
  return { ...amBoden({ x, y: 0, z }), gier: (w + Math.PI) % RUND };
}
