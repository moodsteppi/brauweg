// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/haeuser.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Begehbare Häuser: Erdgeschoss mit Tür, Art des Ladens (aus OSM), Möbel und Beuteplätze.
// Die Möbel entstehen fest aus dem Grundriss (gleicher Zufall auf Server und Client), damit Kollision,
// Beute und Bild überall gleich sind.
import type { Paket } from './kachelformat.js';

export const KAT = {
  WOHNUNG: 0, SUPERMARKT: 1, APOTHEKE: 2, ARZT: 3, GASTRO: 4, KNEIPE: 5, KLEIDUNG: 6, ELEKTRONIK: 7,
  JUWELIER: 8, BANK: 9, FRISEUR: 10, LADEN: 11, BUERO: 12, BAECKER: 13, RATSKELLER: 14, ZENTRALE: 15, WIRTSHAUS: 16,
  MUSEUM: 17, THEATER: 18, SCHULE: 19, BIBLIOTHEK: 20,
} as const;
export const KAT_NAME = ['Wohnung', 'Supermarkt', 'Apotheke', 'Arztpraxis', 'Restaurant', 'Kneipe', 'Modeladen', 'Elektronik', 'Juwelier', 'Bank', 'Friseur', 'Laden', 'Büro', 'Bäckerei', 'Ratskeller', 'Broweg-Zentrale', 'Wirtshaus', 'Museum', 'Theater', 'Schule', 'Bibliothek'];

const REGELN: [RegExp, number][] = [
  [/jewelry/, KAT.JUWELIER], [/pharmacy|chemist/, KAT.APOTHEKE], [/doctors|dentist|clinic|hospital/, KAT.ARZT],
  [/supermarket|convenience|kiosk|deli|beverages|wine|variety_store/, KAT.SUPERMARKT], [/bakery|pastry|confectionery/, KAT.BAECKER],
  [/bank|atm/, KAT.BANK], [/mobile_phone|computer|electronics|hifi|photo|hearing_aids|copyshop/, KAT.ELEKTRONIK],
  [/restaurant|fast_food|cafe|ice_cream/, KAT.GASTRO], [/pub|bar|nightclub|hookah/, KAT.KNEIPE],
  [/clothes|shoes|tailor|fashion|boutique/, KAT.KLEIDUNG], [/hairdresser|beauty|massage|tattoo|cosmetics/, KAT.FRISEUR],
  [/post_office|library|college|social_facility|community_centre|driving_school|travel_agency|studio|music_school|kindergarten/, KAT.BUERO],
  [/^laden:/, KAT.LADEN],
];
/** Kategorie aus den OSM-Einträgen im Grundriss („art|name“); 0 = Wohnung */
export function kategorieVon(laeden: string[]): number {
  for (const [re, k] of REGELN) if (laeden.some((l) => re.test(l.split('|')[0]))) return k;
  return KAT.WOHNUNG;
}

/** Sortiment der sonstigen Läden (KAT.LADEN) aus dem OSM-Ladentyp (13.12., vorher würfelte die Tapete Schuhe/Bücher/Deko):
 *  0 = unbekannt (würfelt weiter), 1 = Leder/Schuhe/Sport, 2 = Bücher/Papier/Musik, 3 = Deko/Geschenke/Brillen/Blumen,
 *  4 = Fahrradladen (Räder statt Wandregale, Regal bleibt als Kollisionskörper), 5 = Optiker, 6 = Blumenladen, 7 = Spielzeug */
export function ladenSorte(art: string): number {
  const a = art.split('|')[0];
  if (!a.startsWith('laden:')) return 0;
  if (/books|stationery|newsagent|art$|music|musical_instrument|charity|second_hand|bookmaker/.test(a)) return 2;
  if (/bicycle/.test(a) || /rental/.test(a) && /bike|rad|fahrrad/i.test(art)) return 4;
  if (/optician|hearing_aids/.test(a)) return 5;
  if (/florist|garden_centre/.test(a)) return 6;
  if (/toys|games|model|hobby/.test(a)) return 7;
  if (/shoe|bag|leather|sports|outdoor|fishing|hunting/.test(a)) return 1;
  if (/optician|perfumery|gift|interior_decoration|florist|craft|antiques|houseware|tea|coffee|toys|fabric|sewing|furniture|lighting|kitchen|tobacco|e-cigarette|frame|bed|jewelry|cosmetics|piercing/.test(a)) return 3;
  return 0;
}

export type MoebelArt = 'regal' | 'gondel' | 'kuehl' | 'theke' | 'kasse' | 'tisch' | 'stuhl' | 'sofa' | 'schrank' | 'bett' | 'kueche' | 'kommode'
  | 'liege' | 'schreibtisch' | 'vitrine' | 'stange' | 'tresor' | 'spiegel' | 'hocker' | 'pflanze' | 'fernseher' | 'friseurstuhl' | 'wand' | 'automat';

/** Möbelstück als Quader: Mitte (x,y), Richtung der Breite (ux,uy), Breite w, Tiefe t, Höhe h über dem Boden ab z0 */
/** blind (13.12.): Wandmöbel an einer Wand ohne Fenster (draußen steht ein Nachbarhaus) – nur dort hängt das Bild Fernseher auf;
 *  lager (13.12.): Wandregal im Lagerraum eines Ladens – das Bild füllt es mit Kartons statt Ladenware */
export interface Kasten { x: number; y: number; ux: number; uy: number; w: number; t: number; z0: number; h: number; art: MoebelArt; fest: boolean; v: number; blind?: boolean; lager?: boolean }
/** Beuteplatz: Höhe über dem Boden. kiste: wo eine Kiste mit dieser Beute steht (13.12.) – Fächer liegen in Schränken/Regalen,
 *  eine Kiste dort steckte im Möbel; dann steht sie auf dem Boden vor der Front (w = Drehung längs der Front), auf Tischen oben */
export interface Platz { x: number; y: number; z: number; kiste?: { x: number; y: number; z: number; w: number; spind?: boolean } }
export interface Einrichtung { kaesten: Kasten[]; plaetze: Platz[] }

interface Teil { art: MoebelArt; w: number; t: number; h: number; fest?: boolean; plaetze?: number[] }
// Ablagehöhen müssen zum Bild passen (moebelbild.ts): Vitrine = Auslageboden auf 55 % der Höhe (Glas eingeschlagen),
// Apothekenregal = Sichtwahl-Böden über dem Schubladenschrank (0,92 m); Anzahl der Plätze bleibt (Beutemenge und Zufallsfolge)
const T = (art: MoebelArt, w: number, t: number, h: number, plaetze: number[] = [], fest = true): Teil => ({ art, w, t, h, fest, plaetze });
/** Lagerregal (Gondel, beidseitig) im hinteren Raum großer sonstiger Läden (13.12.) */
const LAGER_GONDEL = T('gondel', 2.4, 0.8, 1.9, [0.6, 1.2]);
/** kurze Lagergondel für enge Lager, in die die lange nicht passt (13.12. 07:50) */
/** niedriges Lagerregal unter Fenstern (13.12. 07:55) */
const LAGER_NIEDRIG = T('regal', 2.0, 0.45, 0.9, [0.45, 0.85]);
const LAGER_GONDEL_KURZ = T('gondel', 1.2, 0.8, 1.9, [0.6, 1.2]);
/** Räume statt Hallen (22.12., Robin: „muss zusammenpassen und detailreicher sein“). Hinterer Raum: Läden und Kneipe = Lager,
 *  Lokale und Bäckerei = Küche; Büros bekommen Zimmer */
const MIT_LAGER = new Set<number>([KAT.LADEN, KAT.KLEIDUNG, KAT.ELEKTRONIK, KAT.SUPERMARKT, KAT.FRISEUR, KAT.KNEIPE]), MIT_KUECHE = new Set<number>([KAT.GASTRO, KAT.BAECKER]);
const KUECHE_WAND = [T('kueche', 2.4, 0.6, 0.9, [0.92]), T('kueche', 2.4, 0.6, 0.9, [0.92]), T('kuehl', 2.0, 0.8, 2.0, [1.0, 1.5]), T('regal', 1.4, 0.4, 1.8, [1.2])];
const KUECHE_TISCH = T('kueche', 1.8, 0.8, 0.9, [0.92]), LAGER_WAND = T('regal', 2.0, 0.45, 2.0, [1.0, 1.5]);
/** langer Tisch für sechs: jeder zweite Gastraum */
const LANGER_TISCH = T('tisch', 1.7, 0.8, 0.75, [0.76]);
function raumZahl(kat: number, lang: number, tief: number): number {
  switch (kat) {
    case KAT.WIRTSHAUS: return Math.max(1, Math.round(lang / 9));
    case KAT.ARZT: return tief >= 3.5 ? Math.max(1, Math.min(5, Math.round(lang / 5.5))) : 1;
    case KAT.BUERO: return tief >= 3.5 ? Math.max(1, Math.min(6, Math.round(lang / 6.5))) : 1;
    case KAT.GASTRO: case KAT.KNEIPE: case KAT.BAECKER: return lang >= 11 && tief >= 4 ? Math.min(5, 1 + Math.round(lang / 11)) : 1;
    case KAT.WOHNUNG: return lang >= 10.5 && tief >= 3.5 ? 3 : lang >= 7 && tief >= 3.5 ? 2 : 1;
    default: return MIT_LAGER.has(kat) && lang >= 14 && tief >= 5 ? 2 : 1;
  }
}
/** Zeitschriftentisch im Wartezimmer der Praxis (13.12.) */
const WARTE_TISCH = T('tisch', 0.9, 0.55, 0.45, [0.46]);

/** An der Wand (Länge entlang der Wand) und frei im Raum, je Kategorie */
const SAETZE: Record<number, { wand: Teil[]; mitte: Teil[]; gitter: number; theke?: Teil; dichte: number }> = {
  [KAT.WOHNUNG]: { wand: [T('schrank', 1.0, 0.6, 2.0, [1.2]), T('regal', 1.0, 0.35, 1.8, [0.9, 1.4]), T('sofa', 2.0, 0.9, 0.8), T('kommode', 1.2, 0.5, 0.9, [0.9]), T('kueche', 2.4, 0.6, 0.9, [0.92]), T('bett', 2.0, 1.4, 0.5, [0.5]), T('fernseher', 1.4, 0.45, 0.55, [0.55])], mitte: [T('tisch', 1.4, 0.9, 0.75, [0.76])], gitter: 3.6, dichte: 0.75 },
  [KAT.SUPERMARKT]: { wand: [T('kuehl', 2.0, 0.8, 2.0, [1.0, 1.5]), T('regal', 2.0, 0.5, 1.9, [0.6, 1.2])], mitte: [T('gondel', 2.6, 1.0, 1.6, [0.5, 1.1])], gitter: 2.5, theke: T('kasse', 1.8, 0.7, 0.95, [0.96]), dichte: 0.95 },
  [KAT.BAECKER]: { wand: [T('regal', 1.6, 0.5, 1.9, [1.2])], mitte: [T('tisch', 0.8, 0.8, 0.75, [0.76]), T('stuhl', 0.45, 0.45, 0.9, [], false)], gitter: 2.2, theke: T('theke', 3.0, 0.8, 1.05, [1.06]), dichte: 0.7 },
  [KAT.APOTHEKE]: { wand: [T('regal', 2.0, 0.4, 2.2, [1.03, 1.6, 1.03])], mitte: [T('vitrine', 1.2, 0.6, 1.0, [0.57])], gitter: 3.0, theke: T('theke', 2.6, 0.7, 1.0, [1.01]), dichte: 0.9 },
  [KAT.ARZT]: { wand: [T('schrank', 1.0, 0.5, 2.0, [1.0]), T('liege', 1.9, 0.7, 0.7, [0.7]), T('stuhl', 0.5, 0.5, 0.9, [], false), T('stuhl', 0.5, 0.5, 0.9, [], false)], mitte: [T('schreibtisch', 1.6, 0.8, 0.75, [0.76])], gitter: 3.4, theke: T('theke', 2.2, 0.7, 1.05, [1.06]), dichte: 0.8 },
  [KAT.GASTRO]: { wand: [T('regal', 1.4, 0.4, 1.8, [1.2])], mitte: [T('tisch', 0.8, 0.8, 0.75, [0.76])], gitter: 2.1, theke: T('theke', 3.0, 0.8, 1.1, [1.11]), dichte: 0.9 },
  // Ratskeller unter dem Gewölbe: Wandbänke, lange Wirtshaustische, Schanktheke
  [KAT.RATSKELLER]: { wand: [T('sofa', 1.8, 0.55, 0.8), T('sofa', 1.8, 0.55, 0.8), T('schrank', 1.2, 0.5, 1.9, [1.2])], mitte: [T('tisch', 1.6, 0.8, 0.75, [0.76])], gitter: 2.3, theke: T('theke', 2.4, 0.7, 1.1, [1.11]), dichte: 0.85 },
  // Wirtshaus (Junkernschänke, 11.12. abends): Gaststube wie der Ratskeller – Wandbänke, Schrank, lange Tische, Theke
  [KAT.WIRTSHAUS]: { wand: [T('sofa', 1.8, 0.55, 0.8), T('sofa', 1.8, 0.55, 0.8), T('schrank', 1.2, 0.5, 1.9, [1.2])], mitte: [T('tisch', 1.6, 0.8, 0.75, [0.76])], gitter: 2.3, theke: T('theke', 2.4, 0.7, 1.1, [1.11]), dichte: 0.85 },
  [KAT.KNEIPE]: { wand: [T('regal', 2.0, 0.4, 2.0, [1.2, 1.6]), T('sofa', 1.8, 0.7, 0.8)], mitte: [T('tisch', 0.8, 0.8, 0.75, [0.76]), T('hocker', 0.4, 0.4, 0.75, [], false)], gitter: 2.2, theke: T('theke', 3.6, 0.8, 1.1, [1.11]), dichte: 0.85 },
  [KAT.KLEIDUNG]: { wand: [T('regal', 2.0, 0.45, 2.0, [1.0, 1.6])], mitte: [T('stange', 1.4, 0.5, 1.5, [1.0]), T('tisch', 1.4, 0.8, 0.8, [0.81])], gitter: 2.6, theke: T('kasse', 1.6, 0.6, 1.0, [1.01]), dichte: 0.85 },
  [KAT.ELEKTRONIK]: { wand: [T('regal', 2.0, 0.45, 2.0, [1.0, 1.5])], mitte: [T('tisch', 1.6, 0.8, 0.9, [0.91])], gitter: 2.8, theke: T('kasse', 1.8, 0.6, 1.0, [1.01]), dichte: 0.9 },
  [KAT.JUWELIER]: { wand: [T('vitrine', 1.6, 0.5, 1.6, [0.9, 0.9])], mitte: [T('vitrine', 1.2, 0.6, 1.0, [0.57])], gitter: 2.4, theke: T('theke', 2.0, 0.7, 1.0, [1.01]), dichte: 0.9 },
  [KAT.BANK]: { wand: [T('tresor', 1.0, 0.8, 1.8, [1.0]), T('schrank', 1.2, 0.5, 2.0, [1.2]), T('regal', 1.6, 0.4, 2.0, [1.0, 1.6]), T('sofa', 1.8, 0.8, 0.8)], mitte: [T('schreibtisch', 1.6, 0.8, 0.75, [0.76])], gitter: 3.2, theke: T('theke', 3.2, 0.8, 1.15, [1.16]), dichte: 0.8 },
  [KAT.FRISEUR]: { wand: [T('spiegel', 0.9, 0.5, 1.0, [1.0]), T('regal', 1.2, 0.4, 1.8, [1.2])], mitte: [T('friseurstuhl', 0.7, 0.7, 1.05, [], false), T('sofa', 1.6, 0.7, 0.8)], gitter: 3.0, theke: T('kasse', 1.4, 0.6, 1.0, [1.01]), dichte: 0.8 },
  [KAT.LADEN]: { wand: [T('regal', 2.0, 0.45, 2.0, [1.0, 1.5])], mitte: [T('tisch', 1.4, 0.8, 0.85, [0.86])], gitter: 2.8, theke: T('kasse', 1.6, 0.6, 1.0, [1.01]), dichte: 0.85 },
  // Broweg-Zentrale (Brauweg 23): Arbeitsplätze mit Bildschirm, Aktenregale, Wandbildschirm (Sofas waren zu viele)
  [KAT.ZENTRALE]: { wand: [T('regal', 1.6, 0.4, 2.0, [1.0, 1.6]), T('fernseher', 1.4, 0.45, 0.55, [0.55]), T('schrank', 1.2, 0.5, 2.0, [1.2]), T('regal', 1.6, 0.4, 2.0, [1.0, 1.6])], mitte: [T('schreibtisch', 1.6, 0.8, 0.75, [0.76]), T('stuhl', 0.55, 0.55, 1.0, [], false)], gitter: 2.4, dichte: 0.9 },
  // Öffentliche Gebäude (22.12.), vorher alle als Büro eingerichtet
  [KAT.MUSEUM]: { wand: [T('vitrine', 1.6, 0.5, 1.6, [0.9, 0.9]), T('vitrine', 1.6, 0.5, 1.6, [0.9, 0.9]), T('sofa', 1.8, 0.55, 0.8)], mitte: [T('vitrine', 1.2, 0.6, 1.0, [0.57])], gitter: 3.4, theke: T('kasse', 1.8, 0.6, 1.0, [1.01]), dichte: 0.7 },
  [KAT.THEATER]: { wand: [T('sofa', 1.8, 0.7, 0.8), T('sofa', 1.8, 0.7, 0.8), T('regal', 2.0, 0.4, 2.0, [1.2, 1.6])], mitte: [T('tisch', 0.7, 0.7, 1.05, [1.06]), T('hocker', 0.4, 0.4, 0.75, [], false)], gitter: 3.4, theke: T('theke', 3.6, 0.8, 1.1, [1.11]), dichte: 0.6 },
  [KAT.SCHULE]: { wand: [T('schrank', 1.2, 0.5, 2.0, [1.2]), T('regal', 1.6, 0.4, 2.0, [1.0, 1.6]), T('kommode', 1.2, 0.5, 0.9, [0.9])], mitte: [T('tisch', 1.3, 0.55, 0.75, [0.76]), T('stuhl', 0.45, 0.45, 0.9, [], false)], gitter: 2.2, dichte: 0.85 },
  [KAT.BIBLIOTHEK]: { wand: [T('regal', 2.0, 0.4, 2.0, [1.0, 1.6])], mitte: [T('gondel', 2.4, 0.8, 1.9, [0.6, 1.2])], gitter: 3.2, theke: T('theke', 2.6, 0.7, 1.0, [1.01]), dichte: 0.85 },
  [KAT.BUERO]: { wand: [T('schrank', 1.2, 0.5, 2.0, [1.2]), T('regal', 1.6, 0.4, 2.0, [1.0, 1.6])], mitte: [T('schreibtisch', 1.6, 0.8, 0.75, [0.76]), T('stuhl', 0.55, 0.55, 1.0, [], false)], gitter: 2.6, dichte: 0.8 },
};

function zufallAus(saat: number) {
  let s = (saat * 2654435761) % 2147483647 || 1;
  // 23.12. (Ladezeit): s·16807 − ⌊s·16807 / M⌋·M statt % (fmod ist langsam). Exakt dasselbe: s·16807 < 2^46, der Rest ist nie 0
  // (M prim), also liegt der Quotient mindestens 1/M ≈ 4,7e-10 neben einer ganzen Zahl – weit mehr als der Rundungsfehler (< 2e-12)
  return () => { const q = s * 16807; s = q - Math.floor(q / 2147483647) * 2147483647; return s / 2147483647; };
}

function drinnen(px: number, py: number, r: Float32Array) {
  let drin = false;
  const n = r.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = r[i * 2], yi = r[i * 2 + 1], xj = r[j * 2], yj = r[j * 2 + 1];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) drin = !drin;
  }
  return drin;
}
function schneiden(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number) {
  const d = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
  if (Math.abs(d) < 1e-9) return false;
  const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / d, u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / d;
  return t > 0 && t < 1 && u > 0 && u < 1;
}
const ecken = (k: { x: number; y: number; ux: number; uy: number; w: number; t: number }, rand = 0) => {
  const px = -k.uy, py = k.ux, w = k.w / 2 + rand, t = k.t / 2 + rand;
  return [[k.x - k.ux * w - px * t, k.y - k.uy * w - py * t], [k.x + k.ux * w - px * t, k.y + k.uy * w - py * t],
    [k.x + k.ux * w + px * t, k.y + k.uy * w + py * t], [k.x - k.ux * w + px * t, k.y - k.uy * w + py * t]];
};
/** Zwei gedrehte Rechtecke überlappen (Trennachsen) */
function ueberlappt(a: number[][], b: number[][]) {
  for (const poly of [a, b]) for (let i = 0; i < 4; i++) {
    const p = poly[i], q = poly[(i + 1) % 4];
    const nx = q[1] - p[1], ny = p[0] - q[0];
    let amin = Infinity, amax = -Infinity, bmin = Infinity, bmax = -Infinity;
    for (const c of a) { const v = c[0] * nx + c[1] * ny; amin = Math.min(amin, v); amax = Math.max(amax, v); }
    for (const c of b) { const v = c[0] * nx + c[1] * ny; bmin = Math.min(bmin, v); bmax = Math.max(bmax, v); }
    if (amax <= bmin || bmax <= amin) return false;
  }
  return true;
}
/** 23.12. (Ladezeit): Ecken wie ecken() (gleiche Rechnung), flach als x0,y0,…,x3,y3, mit achsparalleler Hülle in [8..11] */
type Huelle = number[];
function huelle(k: { x: number; y: number; ux: number; uy: number; w: number; t: number }, rand = 0): Huelle {
  // (kleines Zahlenfeld statt Float64Array: das Anlegen typisierter Felder kostete hier mehr als alles andere)
  return huelleIn([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], k, rand);
}
/** wie huelle, schreibt in ein vorhandenes Feld (für Prüfkästen, die nicht aufgehoben werden – weniger Müll) */
function huelleIn(e: Huelle, k: { x: number; y: number; ux: number; uy: number; w: number; t: number }, rand: number): Huelle {
  const px = -k.uy, py = k.ux, w = k.w / 2 + rand, t = k.t / 2 + rand;
  const x0 = k.x - k.ux * w - px * t, y0 = k.y - k.uy * w - py * t, x1 = k.x + k.ux * w - px * t, y1 = k.y + k.uy * w - py * t;
  const x2 = k.x + k.ux * w + px * t, y2 = k.y + k.uy * w + py * t, x3 = k.x - k.ux * w + px * t, y3 = k.y - k.uy * w + py * t;
  e[0] = x0; e[1] = y0; e[2] = x1; e[3] = y1; e[4] = x2; e[5] = y2; e[6] = x3; e[7] = y3;
  e[8] = Math.min(x0, x1, x2, x3); e[9] = Math.max(x0, x1, x2, x3); e[10] = Math.min(y0, y1, y2, y3); e[11] = Math.max(y0, y1, y2, y3);
  return e;
}
/** Vortest: liegen die Hüllen mehr als 0,1 mm auseinander, sind die (konvexen) Rechtecke getrennt, und eine der Trennachsen
 *  findet das auch. Sonst dieselben Trennachsen wie ueberlappt – das Ergebnis ist dasselbe, nur ohne Hilfsfelder */
const HUELLE_LUFT = 1e-4;
/** Math.hypot(dx, dy) < r, ohne hypot, wo das Ergebnis klar ist (23.12., Ladezeit): dx² + dy² weicht relativ um höchstens
 *  wenige 1e-16 ab, erst in einem Saum von 1e-6 um r² rechnet hypot wie vorher */
function naeher(dx: number, dy: number, r: number) {
  const q = dx * dx + dy * dy, r2 = r * r;
  if (q > r2 * 1.000001) return false;
  if (q < r2 * 0.999999) return true;
  return Math.hypot(dx, dy) < r;
}
/** Raster für trifftKasten: Zellgröße in m und ab wie vielen Kästen es sich lohnt */
const RASTER = 4, RASTER_AB = 20;
function ueberlapptH(a: Huelle, b: Huelle) {
  if (a[9] < b[8] - HUELLE_LUFT || b[9] < a[8] - HUELLE_LUFT || a[11] < b[10] - HUELLE_LUFT || b[11] < a[10] - HUELLE_LUFT) return false;
  for (let s = 0; s < 2; s++) {
    const poly = s ? b : a;
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) & 3, nx = poly[j * 2 + 1] - poly[i * 2 + 1], ny = poly[i * 2] - poly[j * 2];
      let amin = Infinity, amax = -Infinity, bmin = Infinity, bmax = -Infinity;
      for (let e = 0; e < 8; e += 2) { const v = a[e] * nx + a[e + 1] * ny; if (v < amin) amin = v; if (v > amax) amax = v; }
      for (let e = 0; e < 8; e += 2) { const v = b[e] * nx + b[e + 1] * ny; if (v < bmin) bmin = v; if (v > bmax) bmax = v; }
      if (amax <= bmin || bmax <= amin) return false;
    }
  }
  return true;
}

export class Haeuser {
  readonly anzahl: number;
  readonly geb: Uint32Array; readonly ring: Uint32Array; readonly tuer: Float32Array; readonly boden: Float32Array;
  readonly hoehe: Float32Array; readonly art: Uint8Array; readonly tuerH: Float32Array;
  /** Stilwert der Innenwände je Haus (0–255, wie stil.w im Wand-Shader); fehlt in alten Daten */
  readonly stil: Uint8Array | undefined;
  /** Sortiment der sonstigen Läden (ladenSorte), fehlt in alten Daten */
  readonly sorte: Uint8Array | undefined;
  private ringe: Float32Array[] = [];
  private raster = new Map<number, number[]>();
  private cache = new Map<number, Einrichtung>();

  constructor(p: Paket) {
    const f = p.felder;
    this.geb = (f.hgeb as Uint32Array) ?? new Uint32Array();
    this.anzahl = this.geb.length;
    this.ring = f.hring as Uint32Array; this.tuer = f.htuer as Float32Array; this.boden = f.hboden as Float32Array;
    this.hoehe = f.hhoehe as Float32Array; this.art = f.hart as Uint8Array; this.tuerH = f.htuerh as Float32Array;
    this.stil = f.hstil as Uint8Array | undefined;
    this.sorte = f.hsorte as Uint8Array | undefined;
    const rpos = f.rpos as Float32Array, rstart = f.rstart as Uint32Array;
    for (let h = 0; h < this.anzahl; h++) {
      const r = this.ring[h], a = rstart[r], b = r + 1 < rstart.length ? rstart[r + 1] : rpos.length / 2;
      const ring = rpos.slice(a * 2, b * 2);
      this.ringe.push(ring);
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i < ring.length; i += 2) { x0 = Math.min(x0, ring[i]); x1 = Math.max(x1, ring[i]); y0 = Math.min(y0, ring[i + 1]); y1 = Math.max(y1, ring[i + 1]); }
      for (let cx = Math.floor(x0 / 16); cx <= Math.floor(x1 / 16); cx++) for (let cy = Math.floor(y0 / 16); cy <= Math.floor(y1 / 16); cy++) {
        const k = (cx + 4096) * 8192 + cy + 4096;
        (this.raster.get(k) ?? (this.raster.set(k, []), this.raster.get(k)!)).push(h);
      }
    }
  }

  ringVon(h: number) { return this.ringe[h]; }

  /** Haus, in dem der Punkt liegt, sonst -1 */
  bei(x: number, y: number): number {
    for (const h of this.raster.get((Math.floor(x / 16) + 4096) * 8192 + Math.floor(y / 16) + 4096) ?? []) if (drinnen(x, y, this.ringe[h])) return h;
    return -1;
  }
  /** Bodenhöhe im Haus, sonst NaN */
  bodenBei(x: number, y: number): number { const h = this.bei(x, y); return h < 0 ? NaN : this.boden[h]; }

  /** Häuser in der Nähe (für das Bild) */
  *nahe(x: number, y: number, r: number) {
    const gesehen = new Set<number>();
    for (let cx = Math.floor((x - r) / 16); cx <= Math.floor((x + r) / 16); cx++) for (let cy = Math.floor((y - r) / 16); cy <= Math.floor((y + r) / 16); cy++)
      for (const h of this.raster.get((cx + 4096) * 8192 + cy + 4096) ?? []) if (!gesehen.has(h)) { gesehen.add(h); yield h; }
  }

  /** Türmitte, nach innen zeigende Richtung, halbe Breite */
  tuerVon(h: number) {
    const t = this.tuer, x1 = t[h * 4], y1 = t[h * 4 + 1], x2 = t[h * 4 + 2], y2 = t[h * 4 + 3];
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, l = Math.hypot(x2 - x1, y2 - y1) || 1;
    let nx = -(y2 - y1) / l, ny = (x2 - x1) / l;
    if (!drinnen(mx + nx * 0.5, my + ny * 0.5, this.ringe[h])) { nx = -nx; ny = -ny; }
    return { x: mx, y: my, nx, ny, hb: l / 2, ux: (x2 - x1) / l, uy: (y2 - y1) / l };
  }

  /** nur für Proben: andere Zufallsreihe für alle Einrichtungen */
  salz = 0;
  /** Bodenplatz für sperrige Beute (Bretter, 1,8 m lang) nahe (x, y): 0,9 m Luft zur Außenwand, nicht in einem Möbel; null = bleibt, wo sie ist */
  sperrplatz(h: number, x: number, y: number): { x: number; y: number } | null {
    const r = this.ringe[h], n = r.length / 2;
    const luft = (px: number, py: number) => { for (let i = 0, j = n - 1; i < n; j = i++) { const ax = r[j * 2], ay = r[j * 2 + 1], ux = r[i * 2] - ax, uy = r[i * 2 + 1] - ay, t = Math.max(0, Math.min(1, ((px - ax) * ux + (py - ay) * uy) / (ux * ux + uy * uy || 1))); if (Math.hypot(px - ax - ux * t, py - ay - uy * t) < 0.9) return false; } return drinnen(px, py, r); };
    if (luft(x, y)) return null;
    for (const d of [0.7, 1.0, 1.3, 1.7, 2.2]) for (let a = 0; a < 12; a++) {
      const px = x + Math.cos(a * Math.PI / 6) * d, py = y + Math.sin(a * Math.PI / 6) * d;
      if (luft(px, py) && !this.einrichtung(h).kaesten.some((k) => ueberlappt(ecken({ x: px, y: py, ux: 1, uy: 0, w: 0.5, t: 0.5 }), ecken(k)))) return { x: px, y: py };
    }
    return null;
  }
  einrichtung(h: number): Einrichtung {
    let e = this.cache.get(h);
    if (!e) { e = this.einrichten(h); this.cache.set(h, e); }
    return e;
  }

  private einrichten(h: number): Einrichtung {
    const ring = this.ringe[h], n = ring.length / 2;
    const kat = this.art[h];
    const satz = SAETZE[kat] ?? SAETZE[KAT.WOHNUNG];
    // nach Standort statt Hausnummer (22.12.): ein neues Wahrzeichen verschiebt alle Nummern und würfelte sonst jede Wohnung um
    const zufall = zufallAus(((Math.round(ring[0] * 10) * 7919 + Math.round(ring[1] * 10) * 104729 + 17 + this.salz) >>> 0) % 1048573 + 1);
    const tuer = this.tuerVon(h);
    const kaesten: Kasten[] = [], plaetze: Platz[] = [];
    const platzMoebel = new Map<Platz, Kasten>();
    // 23.12. (Ladezeit): Ecken der schon gesetzten Kästen je Rand nur einmal rechnen – Kästen ändern Lage und Maße nicht mehr,
    // nachdem sie in kaesten stehen (nur v, lager, blind). g.l[i] gehört zu kaesten[i]. Bei vielen Kästen (große Häuser) zusätzlich
    // ein Raster (4 m) über die Hüllen: es liefert jeden Kasten, dessen Hülle den Vortest von ueberlapptH besteht – die Antwort
    // (trifft irgendeinen) bleibt dieselbe wie beim Durchlauf über alle
    // Raster über die Hülle des Grundrisses (Zellnummern auf den Rand geklemmt – Klemmen ist monoton, überlappende Bereiche
    // landen also weiter in gemeinsamen Zellen)
    let rx0 = Infinity, rx1 = -Infinity, ry0 = Infinity, ry1 = -Infinity;
    for (let i = 0; i < n; i++) { const x = ring[i * 2], y = ring[i * 2 + 1]; if (x < rx0) rx0 = x; if (x > rx1) rx1 = x; if (y < ry0) ry0 = y; if (y > ry1) ry1 = y; }
    const spalten = Math.floor((rx1 - rx0) / RASTER) + 1, zeilen = Math.floor((ry1 - ry0) / RASTER) + 1;
    const sp = (x: number) => { const c = Math.floor((x - rx0) / RASTER); return c < 0 ? 0 : c >= spalten ? spalten - 1 : c; };
    const ze = (y: number) => { const c = Math.floor((y - ry0) / RASTER); return c < 0 ? 0 : c >= zeilen ? zeilen - 1 : c; };
    const gitter = new Map<number, { l: Huelle[]; zellen: number[][]; fertig: number }>();
    const trifftKasten = (a: Huelle, rand: number) => {
      let g = gitter.get(rand);
      if (!g) gitter.set(rand, (g = { l: [], zellen: [], fertig: 0 }));
      const l = g.l;
      if (kaesten.length <= RASTER_AB) {
        for (let i = 0; i < kaesten.length; i++) if (ueberlapptH(a, l[i] ?? (l[i] = huelle(kaesten[i], rand)))) return true;
        return false;
      }
      const z = g.zellen;
      for (; g.fertig < kaesten.length; g.fertig++) {
        const i = g.fertig, b = l[i] ?? (l[i] = huelle(kaesten[i], rand));
        for (let cx = sp(b[8]), cx1 = sp(b[9]); cx <= cx1; cx++) for (let cy = ze(b[10]), cy1 = ze(b[11]); cy <= cy1; cy++) {
          const f = z[cx * zeilen + cy];
          if (f) f.push(i); else z[cx * zeilen + cy] = [i];
        }
      }
      for (let cx = sp(a[8] - HUELLE_LUFT), cx1 = sp(a[9] + HUELLE_LUFT); cx <= cx1; cx++)
        for (let cy = ze(a[10] - HUELLE_LUFT), cy1 = ze(a[11] + HUELLE_LUFT); cy <= cy1; cy++) {
          const f = z[cx * zeilen + cy];
          if (f) for (let q = 0; q < f.length; q++) if (ueberlapptH(a, l[f[q]])) return true;
        }
      return false;
    };
    // drinnen mit Vortest über die Hülle des Grundrisses: oberhalb/unterhalb kreuzt keine Kante (exakt derselbe Vergleich),
    // rechts davon (mit 0,1 mm Luft) liegt jeder Schnittpunkt links vom Punkt, links davon kreuzt jede Kante – gerade Zahl, also draußen
    // Kanten vorab: je Kante i (mit j = i − 1 wie in drinnen) xi, yi, yj, xj − xi, yj − yi – dieselben Zahlen, dieselbe Rechnung
    const kx = new Float64Array(n), ky = new Float64Array(n), kyj = new Float64Array(n), kdx = new Float64Array(n), kdy = new Float64Array(n);
    for (let i = 0, j = n - 1; i < n; j = i++) {
      kx[i] = ring[i * 2]; ky[i] = ring[i * 2 + 1]; kyj[i] = ring[j * 2 + 1]; kdx[i] = ring[j * 2] - ring[i * 2]; kdy[i] = ring[j * 2 + 1] - ring[i * 2 + 1];
    }
    // waagerechte Streifen: je Streifen die Kanten, deren y-Bereich ihn berührt. Eine Kante, die py überspannt, liegt im Streifen
    // von py (floor ist monoton) – die übrigen Kanten zählen in drinnen ohnehin nicht. Reihenfolge egal (nur gerade/ungerade)
    const streifen = n, sInv = streifen / (ry1 - ry0 || 1);
    const sv = (y: number) => { const c = Math.floor((y - ry0) * sInv); return c < 0 ? 0 : c >= streifen ? streifen - 1 : c; };
    const sAnf = new Int32Array(streifen + 1), sListe: number[] = [];
    {
      const je: number[][] = Array.from({ length: streifen }, () => []);
      for (let i = 0; i < n; i++) { const a = sv(Math.min(ky[i], kyj[i])), b = sv(Math.max(ky[i], kyj[i])); for (let c = a; c <= b; c++) je[c].push(i); }
      for (let c = 0; c < streifen; c++) { sAnf[c] = sListe.length; for (const i of je[c]) sListe.push(i); }
      sAnf[streifen] = sListe.length;
    }
    const drin = (px: number, py: number) => {
      if (py < ry0 || py >= ry1 || px < rx0 - HUELLE_LUFT || px > rx1 + HUELLE_LUFT) return false;
      let d = false;
      const c = sv(py);
      for (let q = sAnf[c], qe = sAnf[c + 1]; q < qe; q++) { const i = sListe[q]; if (ky[i] > py !== kyj[i] > py && px < (kdx[i] * (py - ky[i])) / kdy[i] + kx[i]) d = !d; }
      return d;
    };
    let flaeche = 0;
    for (let i = 0, j = n - 1; i < n; j = i++) flaeche += ring[j * 2] * ring[i * 2 + 1] - ring[i * 2] * ring[j * 2 + 1];
    const umlauf = flaeche > 0 ? 1 : -1;
    // 23.12. (Ladezeit): passt prüft nur Bedingungen ohne Nebenwirkung – die billigen zuerst (Tür, andere Kästen mit Hüllen-Vortest),
    // das Ergebnis ist dasselbe wie in der alten Reihenfolge (Grundriss, Ringkanten, Tür, andere Kästen)
    const gx = tuer.x + tuer.nx * 1.6, gy = tuer.y + tuer.ny * 1.6;
    const pc = huelle({ x: 0, y: 0, ux: 1, uy: 0, w: 0, t: 0 }), pa = huelle({ x: 0, y: 0, ux: 1, uy: 0, w: 0, t: 0 }), pr = huelle({ x: 0, y: 0, ux: 1, uy: 0, w: 0, t: 0 });
    const passt = (k: Kasten, abstandWand: number, abstandAndere: number) => {
      const c = huelleIn(pc, k, 0);
      // Tür freihalten: Kreis vor der Tür und Gang nach innen
      for (let e = 0; e < 10; e += 2) {
        const x = e < 8 ? c[e] : k.x, y = e < 8 ? c[e + 1] : k.y;
        if (naeher(x - tuer.x, y - tuer.y, 1.9) || naeher(x - gx, y - gy, 1.3)) return false;
      }
      if (trifftKasten(huelleIn(pa, k, abstandAndere / 2), abstandAndere / 2)) return false;
      for (let e = 0; e < 8; e += 2) if (!drin(c[e], c[e + 1])) return false;
      if (!drin(k.x, k.y)) return false;
      // keine Ringkante darf den Kasten (mit Rand) schneiden
      const cr = huelleIn(pr, k, abstandWand);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        for (let e = 0; e < 8; e += 2) { const f = (e + 2) & 7; if (schneiden(cr[e], cr[e + 1], cr[f], cr[f + 1], ring[i * 2], ring[i * 2 + 1], ring[j * 2], ring[j * 2 + 1])) return false; }
      }
      return true;
    };
    const hinzu = (teil: Teil, x: number, y: number, ux: number, uy: number) => {
      const k: Kasten = { x, y, ux, uy, w: teil.w, t: teil.t, z0: 0, h: teil.h, art: teil.art, fest: teil.fest !== false, v: Math.floor(zufall() * 8) };
      kaesten.push(k);
      for (const z of teil.plaetze ?? []) {
        // Platz vorn am Möbel, etwas zur Seite gestreut
        const s = (zufall() - 0.5) * teil.w * 0.6;
        plaetze.push({ x: x + ux * s + -uy * 0, y: y + uy * s, z });
        platzMoebel.set(plaetze[plaetze.length - 1], k);
      }
      return k;
    };

    // 1) Theke/Kasse nahe der Tür, quer im Raum
    if (satz.theke) {
      for (const seite of [1, -1, 0]) {
        const x = tuer.x + tuer.nx * 2.8 + tuer.ux * seite * (satz.theke.w / 2 + 1.2);
        const y = tuer.y + tuer.ny * 2.8 + tuer.uy * seite * (satz.theke.w / 2 + 1.2);
        const k: Kasten = { x, y, ux: tuer.ux, uy: tuer.uy, w: satz.theke.w, t: satz.theke.t, z0: 0, h: satz.theke.h, art: satz.theke.art, fest: true, v: 0 };
        if (passt(k, 0.5, 0.8)) { hinzu(satz.theke, x, y, tuer.ux, tuer.uy); break; }
      }
    }
    // 1b) Wohnungen: Trennwände mit Türlücke quer zur längsten Achse – Wohnen | Küche | Schlafen
    let raumVon: ((x: number, y: number) => number) | null = null;
    let lagerMitte: { x: number; y: number; ux: number; uy: number } | null = null; // Lager großer Läden (13.12.)
    // (seit 11.12. abends auch das Wirtshaus: die Junkernschänke war ein 30-m-Saal, echt mehrere Stuben – Wände alle ~9 m)
    // (13.12.: auch Arztpraxen – Empfang mit Theke, dahinter Behandlungsräume alle ~5,5 m statt eines großen Saals)
    // (13.12.: auch große sonstige Läden – hinten ein Lager mit Kartonregalen, damit der Verkaufsraum nicht ein endloser Saal ist)
    let raeumeDa = 1; // Zahl der Räume, die wirklich abgeteilt sind
    if (kat === KAT.WOHNUNG || kat === KAT.WIRTSHAUS || kat === KAT.ARZT || kat === KAT.BUERO || MIT_LAGER.has(kat) || MIT_KUECHE.has(kat)) {
      let bl0 = 0, ax0 = 1, ay0 = 0;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, ex = ring[j * 2] - ring[i * 2], ey = ring[j * 2 + 1] - ring[i * 2 + 1], l = Math.hypot(ex, ey);
        if (l > bl0) { bl0 = l; ax0 = ex / l; ay0 = ey / l; }
      }
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (let i = 0; i < n; i++) {
        const a = ring[i * 2] * ax0 + ring[i * 2 + 1] * ay0, b = -ring[i * 2] * ay0 + ring[i * 2 + 1] * ax0;
        a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b);
      }
      const lang = a1 - a0, tief = b1 - b0;
      const raeume = raumZahl(kat, lang, tief), eckLager = MIT_LAGER.has(kat) && kat !== KAT.KNEIPE;
      if (raeume > 1) {
        // Tür liegt in Raum 0 (Wohnen); Schnitte gleichmäßig, leicht verschoben
        const ta = tuer.x * ax0 + tuer.y * ay0, vonTuer = ta - a0 < (a1 - a0) / 2 ? 1 : -1;
        const schnitte: number[] = [];
        for (let r = 1; r < raeume; r++) {
          let c = a0 + (lang * r) / raeume + (zufall() - 0.5) * 0.8;
          if (eckLager) c = vonTuer > 0 ? a1 - lang * 0.3 : a0 + lang * 0.3; // Lager = hinteres Drittel, von der Tür aus gesehen
          // Haustür freihalten: Trennwand mindestens 2 m daneben, sonst wegschieben oder weglassen
          if (Math.abs(c - ta) < 2) c = ta + (c >= ta ? 2 : -2);
          // Theke (Wirtshaus) nicht zerschneiden: Wand hinter das Thekenende schieben
          for (const k of kaesten) if (k.art === 'theke' || k.art === 'kasse') { const ka = k.x * ax0 + k.y * ay0, hw = k.w / 2 + 0.6; if (Math.abs(c - ka) < hw) c = ka + (c >= ka ? hw : -hw); }
          if (c > a0 + 2.5 && c < a1 - 2.5) schnitte.push(c);
        }
        const P = (a: number, b: number): [number, number] => [a * ax0 - b * ay0, a * ay0 + b * ax0];
        if (eckLager && schnitte.length) { const c = schnitte[0], [mx, my] = P((c + (vonTuer > 0 ? a1 : a0)) / 2, (b0 + b1) / 2); lagerMitte = { x: mx, y: my, ux: -ay0, uy: ax0 }; }
        for (const a of schnitte) {
          // innere Stücke der Schnittlinie sammeln (0,2 m Raster), Türlücke 1,0 m herausnehmen
          const innen: number[] = [];
          for (let b = b0 + 0.1; b < b1; b += 0.2) if (drin(a * ax0 - b * ay0, a * ay0 + b * ax0)) innen.push(b); // = P(a, b)
          if (innen.length < 10) continue;
          const lo = innen[0], hi = innen[innen.length - 1];
          let tm = lo + 0.9 + zufall() * Math.max(0, hi - lo - 1.8);
          // einspringender Grundriss: die Schnittlinie verlässt das Haus und kommt wieder herein – je Stück eine Wand, die Lücke im längsten,
          // wenn sie sonst draußen läge
          const zuege: [number, number][] = [];
          for (const q of innen) { const z = zuege[zuege.length - 1]; if (z && q - z[1] < 0.25) z[1] = q; else zuege.push([q, q]); }
          if (!zuege.some(([p, q]) => tm - 0.55 >= p - 0.1 && tm + 0.55 <= q + 0.1)) { const z = zuege.reduce((p, q) => (q[1] - q[0] > p[1] - p[0] ? q : p)); tm = (z[0] + z[1]) / 2; }
          // Türlücke 1,1 m (Körper 0,76 m breit)
          // Enden bis auf 1 cm an die Außenwand, mit beiden Ecken im Grundriss (22.12.: ragten bis 10 cm durch die Fassade, Weender Straße 22)
          const frei = (q: number) => { const a1 = a - 0.06, a2 = a + 0.06; return drin(a1 * ax0 - q * ay0, a1 * ay0 + q * ax0) && drin(a2 * ax0 - q * ay0, a2 * ay0 + q * ax0); }; // = P(a ± 0,06, q)
          const ende = (b: number, r: number) => { let q = b; while (!frei(q) && Math.abs(q - b) < 4) q -= r * 0.02; while (frei(q + r * 0.02) && Math.abs(q - b) < 0.21) q += r * 0.01; return q; };
          for (const [s0, s1] of zuege.flatMap(([p, q]) => { const a0 = ende(p, -1), a1 = ende(q, 1); return tm > a0 && tm < a1 ? [[a0, tm - 0.55], [tm + 0.55, a1]] : [[a0, a1]]; })) {
            if (s1 - s0 < 0.3 || !frei(s0) || !frei(s1)) continue; // Schnitt läuft fast längs an der Fassade: Ende weiter zurück, notfalls keine Wand
            const [x, y] = P(a, (s0 + s1) / 2);
            kaesten.push({ x, y, ux: -ay0, uy: ax0, w: s1 - s0, t: 0.12, z0: 0, h: kat === KAT.WOHNUNG || kat === KAT.ARZT || kat === KAT.LADEN ? 2.6 : this.hoehe[h] - 0.01, art: 'wand', fest: true, v: 0 }); // hohe Räume: bis zur Decke
          }
        }
        // gleiche Tapete für alle Trennwände der Wohnung
        const tv = h % 6;
        for (const k of kaesten) if (k.art === 'wand') k.v = tv;
        schnitte.sort((p, q) => (p - q) * vonTuer);
        raeumeDa = schnitte.length + 1;
        if (kat !== KAT.WIRTSHAUS && schnitte.length) raumVon = (x: number, y: number) => {
          const a = x * ax0 + y * ay0;
          let r = 0;
          for (const c of schnitte) if ((a - c) * vonTuer > 0) r++;
          return r;
        };
      }
    }
    const RAUM_TEILE: MoebelArt[][] = [['sofa', 'sofa', 'regal', 'fernseher', 'kommode'], ['kueche', 'kueche', 'kueche', 'regal'], ['bett', 'bett', 'schrank', 'kommode']];
    // 2) An den Wänden entlang
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const ax = ring[i * 2], ay = ring[i * 2 + 1], bx = ring[j * 2], by = ring[j * 2 + 1];
      const l = Math.hypot(bx - ax, by - ay);
      if (l < 1.3) continue;
      const ux = (bx - ax) / l, uy = (by - ay) / l;
      // nach innen: links bei Gegen-Uhrzeigersinn
      const ix = -uy * umlauf, iy = ux * umlauf;
      // Wirtshaus (11.12. Nacht): hohe Möbel (Schrank, Kachelofen) nicht vor die Sprossenfenster stellen – gleiches Raster wie im
      // Wand-Shader (stadt.ts: abstand/zahl/off aus stil.w, u entlang der Fassadenrichtung, Fenster ab 1,32 m Brüstung)
      const sw = kat === KAT.WIRTSHAUS && this.stil ? this.stil[h] / 255 : -1;
      const fensterFrei = (s0: number, s1: number) => {
        if (sw < 0 || l <= 2.2) return true;
        const fhx = iy, fhy = -ix; // Fassadenrichtung wie beim Backen (aus der Außennormale)
        const ua = ax * fhx + ay * fhy, ub = bx * fhx + by * fhy, u0 = Math.min(ua, ub);
        const abstand = 2.5 + ((sw * 7.3) % 1) * 1.2, zahl = Math.max(1, Math.floor((l - 1.4) / abstand)), off = (l - zahl * abstand) * 0.5;
        const bw = Math.min(1.15, abstand * 0.6) / 2 + 0.12;
        const pa = ax + ux * s0, pb = ax + ux * s1, qa = ay + uy * s0, qb = ay + uy * s1;
        const m0 = Math.min(pa * fhx + qa * fhy, pb * fhx + qb * fhy) - u0, m1 = Math.max(pa * fhx + qa * fhy, pb * fhx + qb * fhy) - u0;
        for (let iu = 0; iu < zahl; iu++) { const c = off + (iu + 0.5) * abstand; if (m1 > c - bw && m0 < c + bw) return false; }
        return true;
      };
      let s = 0.15;
      while (s < l - 0.6) {
        let teil = satz.wand[Math.floor(zufall() * satz.wand.length)];
        let warte = false;
        if (raumVon && kat === KAT.ARZT) {
          // Praxis (13.12.): vorn (Raum mit Theke/Tür) Wartezimmer – Stuhlreihe an der Wand, hinten Behandlung ohne Stuhlreihen
          const r = raumVon(ax + ux * (s + 0.5), ay + uy * (s + 0.5));
          const art = r === 0 ? (zufall() < 0.85 ? 'stuhl' : 'schrank') : (['liege', 'schrank', 'liege', 'stuhl'] as const)[Math.floor(zufall() * 4)];
          teil = satz.wand.find((t2) => t2.art === art) ?? teil; warte = r === 0 && teil.art === 'stuhl';
        }
        if (raumVon && raeumeDa > 1 && raumVon(ax + ux * (s + 0.5), ay + uy * (s + 0.5)) === raeumeDa - 1) {
          if (MIT_KUECHE.has(kat)) teil = KUECHE_WAND[Math.floor(zufall() * KUECHE_WAND.length)];
          else if (MIT_LAGER.has(kat) && kat !== KAT.LADEN) teil = LAGER_WAND;
        }
        if (raumVon && kat === KAT.WOHNUNG) {
          // Wohnung mit Räumen: nur Möbel, die in diesen Raum gehören
          const r = Math.min(2, raumVon(ax + ux * (s + 0.5), ay + uy * (s + 0.5)));
          const art = RAUM_TEILE[r][Math.floor(zufall() * RAUM_TEILE[r].length)];
          teil = satz.wand.find((t) => t.art === art) ?? teil;
        }
        if (s + teil.w > l - 0.1) { s += 0.5; continue; }
        if (zufall() > satz.dichte) { s += teil.w * 0.6; continue; }
        // Lager (13.12. 07:30, Bild lager_eng_kartons: Kartonregale standen vor Fenstern): hohe Regale im Lagerraum nur an die
        // Brandwand zum Nachbarhaus (draußen an drei Punkten ein anderes Haus, wie beim Elektronik-Fernseher), sonst weiter
        // 07:58: auch im Verkaufsraum (Bild lager_niedrig.png: hohes Regal vor dem Fenster)
        if (kat === KAT.LADEN && teil.h > 1.2
          && ![0.1, 0.5, 0.9].every((f) => { const q = this.bei(ax + ux * (s + teil.w * f) - ix * 0.1, ay + uy * (s + teil.w * f) - iy * 0.1); return q >= 0 && q !== h; })) teil = LAGER_NIEDRIG; // 07:55: unter dem Fenster ein niedriges Kartonregal statt Lücke
        if (teil.h > 1.2 && !fensterFrei(s, s + teil.w)) { const bank = satz.wand.find((t2) => t2.h <= 1.2); if (bank && s + bank.w <= l - 0.1) teil = bank; else { s += 0.3; continue; } }
        const x = ax + ux * (s + teil.w / 2) + ix * (teil.t / 2 + 0.06), y = ay + uy * (s + teil.w / 2) + iy * (teil.t / 2 + 0.06);
        const k: Kasten = { x, y, ux, uy, w: teil.w, t: teil.t, z0: 0, h: teil.h, art: teil.art, fest: teil.fest !== false, v: 0 };
        if (passt(k, 0.02, 0.15)) {
          hinzu(teil, x, y, ux, uy);
          // Elektronik (13.12.): Wand ohne Fenster = draußen an drei Punkten ein anderes Haus (wie die Brandwand beim Backen)
          if (MIT_LAGER.has(kat) && raumVon && teil.art === 'regal' && raumVon(x, y) === raeumeDa - 1) kaesten[kaesten.length - 1].lager = true; // auch enge Lager ohne Gondel
          if (kat === KAT.ELEKTRONIK) kaesten[kaesten.length - 1].blind = [0.1, 0.5, 0.9].every((f) => { const q = this.bei(ax + ux * (s + teil.w * f) - ix * 0.1, ay + uy * (s + teil.w * f) - iy * 0.1); return q >= 0 && q !== h; });
          s += warte ? teil.w + 0.06 : teil.w + 0.1 + zufall() * 0.4; } else s += 0.4;
      }
    }
    // 3) Frei im Raum: Gitter entlang der längsten Wand
    let bl = 0, gux = 1, guy = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ex = ring[j * 2] - ring[i * 2], ey = ring[j * 2 + 1] - ring[i * 2 + 1], l = Math.hypot(ex, ey);
      if (l > bl) { bl = l; gux = ex / l; guy = ey / l; }
    }
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < n; i++) {
      const a = ring[i * 2] * gux + ring[i * 2 + 1] * guy, b = -ring[i * 2] * guy + ring[i * 2 + 1] * gux;
      x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b);
    }
    const g = satz.gitter;
    for (let a = x0 + g * 0.75; a < x1 - g * 0.5; a += g) for (let b = y0 + g * 0.75; b < y1 - g * 0.5; b += g) {
      if (zufall() > satz.dichte) continue;
      const raum = raumVon ? raumVon(a * gux - b * guy, a * guy + b * gux) : 0, hinten = raeumeDa > 1 && raum === raeumeDa - 1;
      const lager = MIT_LAGER.has(kat) && hinten, kueche = MIT_KUECHE.has(kat) && hinten;
      // Wartezimmer ohne Schreibtisch – dafür ein niedriger Zeitschriftentisch (der erste Gitterplatz, der passt)
      const warteTisch = kat === KAT.ARZT && raumVon !== null && raumVon(a * gux - b * guy, a * guy + b * gux) === 0;
      if (warteTisch && kaesten.some((k) => k.art === 'tisch')) continue;
      const teil = lager ? LAGER_GONDEL : kueche ? KUECHE_TISCH : warteTisch ? WARTE_TISCH : raum % 2 && (kat === KAT.GASTRO || kat === KAT.KNEIPE) ? LANGER_TISCH : satz.mitte[0];
      // Verkaufstische sonstiger Läden/Mode (13.12.): nicht im strengen Raster – bis ±0,35 m versetzt und bis ±10° verdreht (geplündert, verschoben)
      const schief = !lager && (kat === KAT.LADEN || kat === KAT.KLEIDUNG) && teil.art === 'tisch';
      const ja = schief ? (zufall() - 0.5) * 0.7 : 0, jb = schief ? (zufall() - 0.5) * 0.7 : 0, dw = schief ? (zufall() - 0.5) * 0.35 : 0;
      const x = (a + ja) * gux - (b + jb) * guy, y = (a + ja) * guy + (b + jb) * gux;
      // Lagerregale quer zur Längsachse: das Lager ist nur ~30 % der Länge tief, längs passte die 2,4-m-Gondel oft nicht hinein
      const kux = lager ? -guy : gux * Math.cos(dw) - guy * Math.sin(dw), kuy = lager ? gux : gux * Math.sin(dw) + guy * Math.cos(dw);
      const k: Kasten = { x, y, ux: kux, uy: kuy, w: teil.w, t: teil.t, z0: 0, h: teil.h, art: teil.art, fest: true, v: 0 };
      if (!passt(k, lager ? 0.7 : 0.85, 0.9)) continue;
      hinzu(teil, x, y, kux, kuy);
      // Stühle/Hocker um Tische
      const beiwerk = satz.mitte[1] ?? (teil.art === 'tisch' || teil.art === 'schreibtisch' ? T('stuhl', 0.45, 0.45, 0.9, [], false) : null);
      if (beiwerk && !warteTisch && (teil.art === 'tisch' || teil.art === 'schreibtisch')) {
        for (const [sa, sb] of teil === LANGER_TISCH ? [[-0.4, 1], [0.4, 1], [-0.4, -1], [0.4, -1], [1, 0], [-1, 0]] : [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
          if ((teil.art === 'schreibtisch' || kat === KAT.SCHULE) && sb !== 1) continue; // Schulbänke: alle schauen in eine Richtung
          const da = sb ? sa * teil.w * 0.6 : sa * (teil.w / 2 + 0.35), db = sb * (teil.t / 2 + 0.35);
          const sx = x + kux * da - kuy * db, sy = y + kuy * da + kux * db;
          if (!drin(sx, sy) || zufall() < 0.2) continue;
          kaesten.push({ x: sx, y: sy, ux: kux, uy: kuy, w: beiwerk.w, t: beiwerk.t, z0: 0, h: beiwerk.h, art: beiwerk.art, fest: false, v: Math.floor(zufall() * 8) });
        }
      }
    }
    // 3b) Lager ohne Regal (Gitter traf nichts): eine Gondel in die Lagermitte oder 1 m daneben, quer zur Längsachse
    if (lagerMitte && !kaesten.some((k) => k.art === 'gondel')) {
      const lm = lagerMitte;
      suche: for (const g of [LAGER_GONDEL, LAGER_GONDEL_KURZ]) for (const d of [0, 1, -1, 1.8, -1.8]) {
        const x = lm.x + lm.ux * d, y = lm.y + lm.uy * d;
        const k: Kasten = { x, y, ux: lm.ux, uy: lm.uy, w: g.w, t: g.t, z0: 0, h: g.h, art: 'gondel', fest: true, v: 0 };
        if (drin(x, y) && passt(k, 0.6, 0.7)) { hinzu(g, x, y, lm.ux, lm.uy); break suche; }
      }
    }
    // 4) Bodenplätze, falls wenig Möbel
    for (let i = 0; plaetze.length < 3 && i < 20; i++) {
      const a = x0 + (x1 - x0) * zufall(), b = y0 + (y1 - y0) * zufall();
      const x = a * gux - b * guy, y = a * guy + b * gux;
      if (drin(x, y) && Math.hypot(x - tuer.x, y - tuer.y) > 1.5) plaetze.push({ x, y, z: 0 });
    }
    // 5) Bank: Geldautomat (v 0) und Kontoauszugsdrucker (v 1) an der Türwand neben dem Eingang, als letzte Kästen,
    // ohne Beuteplätze und ohne Zufallszug (Beute und Zufallsfolge bleiben). ux so gewählt, dass +c (−uy, ux) in den Raum zeigt.
    if (kat === KAT.BANK) {
      let gesetzt = 0;
      for (const seite of h % 2 ? [1, -1] : [-1, 1]) for (let off = tuer.hb + 1.3; off < tuer.hb + 6 && gesetzt < 2; off += 0.3) {
        const br = gesetzt ? 0.55 : 0.75, m = off + br / 2;
        const k: Kasten = { x: tuer.x + tuer.ux * seite * m + tuer.nx * 0.26, y: tuer.y + tuer.uy * seite * m + tuer.ny * 0.26, ux: tuer.ny, uy: -tuer.nx, w: br, t: 0.4, z0: 0, h: 1.75, art: 'automat', fest: true, v: gesetzt };
        if (!passt(k, 0.02, 0.15)) continue;
        kaesten.push(k); gesetzt++; off += br + 0.3;
      }
      // Kein Platz an der Türwand (11.12.: Banken 898, 1266): an die nächstgelegenen anderen Wände, Front zur Raummitte –
      // aber nur, wo der Weg von der Tür zur Automatenfront frei ist (nicht hinter dem Schaltertisch)
      const verstellt = (k: Kasten) => {
        const fx = k.x - k.uy * 0.5, fy = k.y + k.ux * 0.5, sx = tuer.x + tuer.nx * 0.5, sy = tuer.y + tuer.ny * 0.5;
        return kaesten.some((o) => { if (o.art === 'automat') return false; const c = ecken(o); return [0, 1, 2, 3].some((e) => schneiden(sx, sy, fx, fy, c[e][0], c[e][1], c[(e + 1) % 4][0], c[(e + 1) % 4][1])); });
      };
      const kanten = Array.from({ length: n }, (_, i) => i).map((i) => {
        const j = (i + 1) % n, ax = ring[i * 2], ay = ring[i * 2 + 1], bx = ring[j * 2], by = ring[j * 2 + 1];
        return { ax, ay, bx, by, d: Math.hypot((ax + bx) / 2 - tuer.x, (ay + by) / 2 - tuer.y) };
      }).sort((p, q) => p.d - q.d);
      for (const e of kanten) {
        if (gesetzt >= 2) break;
        const l = Math.hypot(e.bx - e.ax, e.by - e.ay); if (l < 1.2) continue;
        const ex = (e.bx - e.ax) / l, ey = (e.by - e.ay) / l, nx = -ey * umlauf, ny = ex * umlauf;
        for (let s = 0.5; s < l - 0.5 && gesetzt < 2; s += 0.3) {
          const br = gesetzt ? 0.55 : 0.75;
          const k: Kasten = { x: e.ax + ex * s + nx * 0.26, y: e.ay + ey * s + ny * 0.26, ux: ex * umlauf, uy: ey * umlauf, w: br, t: 0.4, z0: 0, h: 1.75, art: 'automat', fest: true, v: gesetzt };
          if (!passt(k, 0.02, 0.15) || verstellt(k)) continue;
          kaesten.push(k); gesetzt++; s += br + 0.3;
        }
      }
    }
    // 6) Kistenplätze (ohne Zufallszug): oben auf Tischen/Theken, sonst auf dem Boden vor der Möbelfront, frei von anderen Möbeln
    const spinde: Huelle[] = [];
    for (const p of plaetze) {
      const k = platzMoebel.get(p);
      if (!k) { p.kiste = { x: p.x, y: p.y, z: p.z, w: 0 }; continue; }
      const w = Math.atan2(k.uy, k.ux);
      // 13.12.: an hohen Wandmöbeln (Schrank/Regal) jede zweite Beute im Spind daneben – Rücken an derselben Wand, Tür zum Raum
      if (k.h >= 1.5 && k.t >= 0.35 && (Math.abs(Math.sin(p.x * 12.9898 + p.y * 78.233) * 43758.5453) % 1) < 0.5) {
        const nx = -k.uy, ny = k.ux, a = k.t / 2 + 0.2;
        const vorn = drin(k.x + nx * a, k.y + ny * a) && !drin(k.x - nx * a, k.y - ny * a) ? 1
          : drin(k.x - nx * a, k.y - ny * a) && !drin(k.x + nx * a, k.y + ny * a) ? -1 : 0;
        if (vorn) {
          const fx = nx * vorn, fy = ny * vorn, tief = 0.25 - k.t / 2;
          for (const s of [1, -1]) {
            const x = k.x + k.ux * s * (k.w / 2 + 0.3) + fx * tief, y = k.y + k.uy * s * (k.w / 2 + 0.3) + fy * tief;
            const stand = ecken({ x, y, ux: k.ux, uy: k.uy, w: 0.5, t: 0.5 });
            if (!stand.every(([cx, cy]) => drin(cx, cy))) continue;
            if (Math.hypot(x - tuer.x, y - tuer.y) < 1.4) continue;
            const sh = huelleIn(pa, { x, y, ux: k.ux, uy: k.uy, w: 0.5, t: 0.5 }, 0);
            if (trifftKasten(sh, 0.03) || spinde.some((o) => ueberlapptH(sh, o))) continue;
            // Kiste lokal +z = Daten (sin w, −cos w) = Front (fx, fy)
            p.kiste = { x, y, z: 0, w: Math.atan2(fx, -fy), spind: true }; spinde.push(huelle({ x, y, ux: k.ux, uy: k.uy, w: 0.5, t: 0.5 }, 0.05)); break;
          }
          if (p.kiste) continue;
        }
      }
      if (p.z >= k.h - 0.03 && k.t >= 0.45) { p.kiste = { x: p.x, y: p.y, z: p.z, w }; continue; }
      // 21.12.: 0,50 m Abstand, damit der offene Deckel (lehnt 0,25 m nach hinten) nicht ins Regal ragt; ist es davor zu eng, dicht heran
      const px = -k.uy, py = k.ux;
      for (const [s, luft] of [[1, 0.5], [-1, 0.5], [1, 0.36], [-1, 0.36]] as const) {
        const ab = k.t / 2 + luft;
        const x = p.x + px * s * ab, y = p.y + py * s * ab;
        const stand = ecken({ x, y, ux: k.ux, uy: k.uy, w: 0.6, t: 0.4 });
        if (!stand.every(([cx, cy]) => drin(cx, cy))) continue;
        if (Math.hypot(x - tuer.x, y - tuer.y) < 1.1) continue;
        const sh = huelleIn(pa, { x, y, ux: k.ux, uy: k.uy, w: 0.6, t: 0.4 }, 0);
        if (trifftKasten(sh, 0.05) || spinde.some((o) => ueberlapptH(sh, o))) continue;
        // Vorderseite (Kiste lokal +z = Daten (sin w, −cos w)) zeigt vom Möbel weg in den Raum, Deckel-Scharnier zum Möbel
        p.kiste = { x, y, z: 0, w: s > 0 ? w + Math.PI : w }; break;
      }
      // kein Platz davor: niedrige Möbel tragen sie oben, sonst bleibt sie weg (Beute fällt auf den nächsten Platz)
      if (!p.kiste && k.h <= 1.2 && k.t >= 0.4) p.kiste = { x: p.x, y: p.y, z: k.h, w };
    }
    // 22.12.: Kisten sind seit dem 21.12. 0,81 × 0,51 m groß und nur in 22,5°-Schritten gedreht – auf schmalen Wandmöbeln stießen sie durch die Fassade
    for (const p of plaetze) {
      const q = p.kiste; if (!q || q.spind) continue;
      const w = Math.round(q.w / (Math.PI / 8)) * (Math.PI / 8), ux = Math.cos(w), uy = Math.sin(w);
      const geht = (x: number, y: number) => { const e = huelleIn(pc, { x, y, ux, uy, w: 0.83, t: 0.55 }, 0); return drin(e[0], e[1]) && drin(e[2], e[3]) && drin(e[4], e[5]) && drin(e[6], e[7]); };
      if (geht(q.x, q.y)) continue;
      such: for (const d of [0.05, 0.1, 0.15, 0.2, 0.3, 0.4]) for (let a = 0; a < 8; a++) {
        const x = q.x + Math.cos(w + a * Math.PI / 4) * d, y = q.y + Math.sin(w + a * Math.PI / 4) * d;
        if (geht(x, y)) { q.x = x; q.y = y; break such; }
      }
    }
    return { kaesten, plaetze };
  }

  /** Alle festen Möbel als Kollisions-Quader (absolute Höhen) */
  *festeKaesten(): Generator<Kasten & { boden: number }> {
    for (let h = 0; h < this.anzahl; h++) for (const k of this.einrichtung(h).kaesten) if (k.fest) yield { ...k, boden: this.boden[h] };
  }
}
