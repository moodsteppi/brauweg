// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/kampf.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Kampf und Beute: Waffen, Inventar, Gegenstände in der Stadt, Treffer.
// Alles läuft auf dem Server (und offline im Client); der Client zeigt nur an.
import type { Grundrisse } from './kollision.js';
import type { Wegenetz } from './wegnetz.js';
import { mitStufe, stufeWuerfeln, STUFEN } from './seltenheit.js';

export const ARTEN = [
  'faust', 'brecheisen', 'machete', 'pistole', 'schrot', 'gewehr',
  'muni_p', 'muni_s', 'muni_g', 'verband', 'medkit',
  'konserve', 'medizin', 'elektronik', 'schmuck', 'bargeld', 'marke', 'koffer', 'bretter',
  // 13.12. (Robin: Kisten statt loser Beute) – hinten angehängt, damit die Nummern der übrigen gleich bleiben
  'kiste', 'kiste_offen',
  // 19.12. (Robin: Battle Royale mit allen Waffen) – automatische Waffen, hinten angehängt
  'mp', 'sturm',
  'granate', 'revolver', 'molotow',
  // 20.12. (BR-Gefühl: Schild wie im Battle Royale) – hinten angehängt
  'weste',
  // 20.12. (BR: verschiedene Waffen, starke Zombies): Raketenwerfer + Raketen
  'werfer', 'muni_r',
] as const;
export type Art = (typeof ARTEN)[number];
export type Typ = 'nah' | 'fern' | 'muni' | 'heil' | 'wert' | 'bau' | 'kiste' | 'wurf' | 'schild';

export interface Waffe { schaden: number; weite: number; pause: number; streuung: number; magazin: number; muni?: Art; laerm: number; kugeln: number; nachladen: number; winkel?: number;
  /** Trommel: Stufe ändert das Magazin nicht (Revolver bleibt bei 6 Schuss) */
  festesMagazin?: boolean }
export interface DingInfo { name: string; typ: Typ; wert: number; waffe?: Waffe; stapel?: number }

// 23.12.: Werte nach Messung `waffenwerte.ts` (Zeit bis 100 Leben weg, Körper, gezielt): Revolver schlug mit 0,57 s bis 35 m alles, MP brauchte bei 20 m 2,1 s,
// Schrot bei 20 m 7,4 s. Jetzt hat jede Waffe ihren Bereich: Schrot bis 6 m, MP bis 15 m, Sturm 10–50 m, Revolver schwer und langsam, Jagdgewehr weit
export const DINGE: Record<Art, DingInfo> = {
  faust: { name: 'Fäuste', typ: 'nah', wert: 0, waffe: { schaden: 10, weite: 1.35, pause: 0.45, streuung: 0, magazin: 0, laerm: 4, kugeln: 1, nachladen: 0, winkel: 0.9 } },
  brecheisen: { name: 'Brecheisen', typ: 'nah', wert: 0, waffe: { schaden: 24, weite: 1.7, pause: 0.7, streuung: 0, magazin: 0, laerm: 6, kugeln: 1, nachladen: 0, winkel: 1.1 } },
  machete: { name: 'Machete', typ: 'nah', wert: 0, waffe: { schaden: 34, weite: 1.75, pause: 0.62, streuung: 0, magazin: 0, laerm: 5, kugeln: 1, nachladen: 0, winkel: 1.2 } },
  pistole: { name: 'Pistole', typ: 'fern', wert: 0, waffe: { schaden: 31, weite: 45, pause: 0.32, streuung: 0.042, magazin: 12, muni: 'muni_p', laerm: 75, kugeln: 1, nachladen: 1.5 } },
  schrot: { name: 'Schrotflinte', typ: 'fern', wert: 0, waffe: { schaden: 13, weite: 26, pause: 0.95, streuung: 0.135, magazin: 6, muni: 'muni_s', laerm: 110, kugeln: 8, nachladen: 2.6 } },
  gewehr: { name: 'Jagdgewehr', typ: 'fern', wert: 0, waffe: { schaden: 75, weite: 130, pause: 1.1, streuung: 0.012, magazin: 5, muni: 'muni_g', laerm: 160, kugeln: 1, nachladen: 2.3 } },
  // 19.12.: Dauerfeuer (Taste halten) – MP nah und schnell mit Pistolenmunition, Sturmgewehr mittlere Weite mit Gewehrmunition
  mp: { name: 'Maschinenpistole', typ: 'fern', wert: 0, waffe: { schaden: 15, weite: 38, pause: 0.095, streuung: 0.052, magazin: 30, muni: 'muni_p', laerm: 85, kugeln: 1, nachladen: 1.9 } },
  // 19.12.: Revolver – sechs Schuss, schwerer Treffer (Kopf 96 = Schlurfer, Läufer und Axtmann tot), langsam, laut
  revolver: { name: 'Revolver', typ: 'fern', wert: 0, waffe: { schaden: 48, weite: 55, pause: 0.45, streuung: 0.03, magazin: 6, muni: 'muni_p', laerm: 95, kugeln: 1, nachladen: 2.4, festesMagazin: true } },
  sturm: { name: 'Sturmgewehr', typ: 'fern', wert: 0, waffe: { schaden: 22, weite: 85, pause: 0.14, streuung: 0.032, magazin: 30, muni: 'muni_g', laerm: 120, kugeln: 1, nachladen: 2.3 } },
  muni_p: { name: 'Pistolenmunition', typ: 'muni', wert: 0, stapel: 12 },
  muni_s: { name: 'Schrotpatronen', typ: 'muni', wert: 0, stapel: 6 },
  muni_g: { name: 'Gewehrpatronen', typ: 'muni', wert: 0, stapel: 5 },
  verband: { name: 'Verband', typ: 'heil', wert: 0, stapel: 1 },
  medkit: { name: 'Erste-Hilfe-Kasten', typ: 'heil', wert: 0, stapel: 1 },
  granate: { name: 'Granate', typ: 'wurf', wert: 0, stapel: 3 },
  molotow: { name: 'Molotow', typ: 'wurf', wert: 0, stapel: 3 },
  konserve: { name: 'Konserven', typ: 'wert', wert: 40 },
  medizin: { name: 'Medikamente', typ: 'wert', wert: 120 },
  elektronik: { name: 'Elektronik', typ: 'wert', wert: 180 },
  schmuck: { name: 'Schmuck', typ: 'wert', wert: 300 },
  bargeld: { name: 'Bargeld', typ: 'wert', wert: 90 },
  marke: { name: 'Erkennungsmarke', typ: 'wert', wert: 250 },
  koffer: { name: 'Impfstoff-Koffer', typ: 'wert', wert: 1500 },
  bretter: { name: 'Bretter', typ: 'bau', wert: 0, stapel: 2 },
  kiste: { name: 'Kiste', typ: 'kiste', wert: 0 },
  kiste_offen: { name: 'Offene Kiste', typ: 'kiste', wert: 0 },
  weste: { name: 'Schutzweste', typ: 'schild', wert: 0 },
  // 20.12.: Raketenwerfer – kein Treffer per Strahl, sondern eine Rakete (raum.ts raketen), Schaden über die Explosion; Wert für Bots niedrig (schaden 0)
  werfer: { name: 'Raketenwerfer', typ: 'fern', wert: 0, waffe: { schaden: 0, weite: 160, pause: 1.0, streuung: 0.006, magazin: 1, muni: 'muni_r', laerm: 170, kugeln: 1, nachladen: 2.6 } },
  muni_r: { name: 'Raketen', typ: 'muni', wert: 0, stapel: 2 },
};
export const MAX_BRETTER = 16; // 21.12. (Robin: „Bretter gibt es zu wenig“): 6 reichten nicht einmal für Barrikade (4) + Werkbank (4)
export const artNr = (a: Art) => ARTEN.indexOf(a);

export const RUCKSACK = 10;
/** 22.12. (Robin: „am Slot- und Itemsystem von Fortnite orientieren“): neben dem Nahkampf fünf freie Plätze für Waffen, Heilung,
 *  Westen und Würfe, gleiche Sachen stapeln sich bis STAPEL_MAX. Munition, Bretter und Wertsachen brauchen keinen Platz. */
export const PLAETZE = 5;
export const STAPEL_MAX: Partial<Record<Art, number>> = { verband: 5, medkit: 3, weste: 3, granate: 3, molotow: 3 };
export interface Platz { art: Art; n: number; stufe: number; magazin: number }
/** 19.12.: grober Waffenwert für Bots (Schaden je Sekunde × Weite bis 60 m, Stufe eingerechnet) – nie schlechter tauschen */
export function waffenWert(art: Art, stufe = 0): number {
  const w = DINGE[art].waffe; if (!w) return 0;
  const m = mitStufe(w, stufe);
  return (m.schaden * m.kugeln / Math.max(0.08, m.pause)) * (DINGE[art].typ === 'fern' ? Math.min(60, m.weite) / 30 : 0.6);
}
/** Granate (19.12.): Umkreis in m; Zündung nach ZUENDUNG s */
export const GRANATE_R = 6, ZUENDUNG = 2;
/** 20.12.: Rakete – Fluggeschwindigkeit (m/s) und Explosionsradius */
export const RAKETE_V = 42, RAKETE_R = 5;
/** Molotow (19.12.): zerspringt beim ersten Aufprall, Brandfeld MOLOTOW_R m für BRAND_DAUER s */
export const MOLOTOW_R = 3.2, BRAND_DAUER = 5;
/** Wurfstart aus Lage, Blick w und Fadenkreuz-Steigung s (Höhe je Meter) – Server und Vorschau rechnen gleich */
export function wurfStart(x: number, y: number, z: number, w: number, s: number | undefined, vx: number, vy: number) {
  const st = s !== undefined && Number.isFinite(s) ? Math.max(-0.6, Math.min(1.2, s)) : 0.25;
  const v = 11, a = Math.atan(st), h = Math.cos(a) * v; // flach ≈ 11 m, Standard ≈ 15 m, steil ≈ 22 m
  return { x: x + Math.sin(w) * 0.4, y: y + Math.cos(w) * 0.4, z: z + 1.6, vx: Math.sin(w) * h + vx * 0.5, vy: Math.cos(w) * h + vy * 0.5, vz: Math.sin(a) * v + 2.5 };
}
/** ein Flugschritt (Schwerkraft, Boden-Abprall); wand(x0,y0,x1,y1,z) true = blockiert */
export function wurfSchritt(g: { x: number; y: number; z: number; vx: number; vy: number; vz: number }, d: number, boden: (x: number, y: number) => number, wand?: (x0: number, y0: number, x1: number, y1: number, z: number) => boolean) {
  const nx = g.x + g.vx * d, ny = g.y + g.vy * d;
  g.vz -= 9.81 * d;
  if (wand && wand(g.x, g.y, nx, ny, g.z)) { g.vx *= -0.35; g.vy *= -0.35; } else { g.x = nx; g.y = ny; }
  g.z += g.vz * d;
  const b = boden(g.x, g.y) + 0.08;
  if (g.z < b) { g.z = b; if (g.vz < 0) g.vz = -g.vz * 0.3; g.vx *= 0.55; g.vy *= 0.55; if (Math.abs(g.vz) < 0.6) g.vz = 0; return true; }
  return false;
}
/** 20.12.: Schild aus Schutzwesten – höchstens 100, eine Weste gibt 50 */
export const SCHILD_MAX = 100;
export const HEILEN = { verband: { dauer: 2.2, plus: 35 }, medkit: { dauer: 4, plus: 80 }, weste: { dauer: 2.5, plus: 50 } };
export type HeilArt = keyof typeof HEILEN;

export interface Inventar {
  nah: Art; nahStufe: number;
  /** freie Plätze (Länge PLAETZE); aktiv: 0 = Nahkampf in der Hand, sonst Platz 1–5 */
  plaetze: (Platz | null)[]; aktiv: number;
  muni: Record<'muni_p' | 'muni_s' | 'muni_g' | 'muni_r', number>;
  bretter: number;
  /** 20.12.: Schild aus Schutzwesten (0–SCHILD_MAX), fängt Treffer vor dem Leben ab */
  schild?: number;
  /** Plätze im Rucksack (Unterschlupf kann ausbauen) */
  platz: number;
  rucksack: Art[];
  /** Erkennungsmarken: Namen der Erledigten */
  marken: string[];
  /** Restzeiten in Sekunden */
  pause: number; laden: number; heilen: number; heilArt: HeilArt | null;
  version: number;
}

/** Schaden zuerst auf den Schild; gibt zurück, was aufs Leben geht */
export function schildAbfangen(i: Inventar, n: number): number {
  const s = i.schild ?? 0; if (s <= 0 || n <= 0) return n;
  const weg = Math.min(s, n); i.schild = s - weg; i.version++;
  return n - weg;
}

export function neuesInventar(): Inventar {
  return { nah: 'faust', nahStufe: 0, plaetze: [{ art: 'verband', n: 1, stufe: 0, magazin: 0 }, null, null, null, null], aktiv: 0, muni: { muni_p: 0, muni_s: 0, muni_g: 0, muni_r: 0 }, bretter: 0, platz: RUCKSACK, rucksack: [], marken: [], pause: 0, laden: 0, heilen: 0, heilArt: null, version: 0 };
}
const istFern = (p: Platz | null | undefined): p is Platz => !!p && DINGE[p.art].typ === 'fern';
export const inHand = (i: Pick<Inventar, 'plaetze' | 'aktiv'>): Platz | null => (i.aktiv ? i.plaetze[i.aktiv - 1] : null);
/** Fernwaffe in der Hand */
export const fernHand = (i: Pick<Inventar, 'plaetze' | 'aktiv'>): Platz | null => { const p = inHand(i); return istFern(p) ? p : null; };
export const artInHand = (i: Pick<Inventar, 'plaetze' | 'aktiv' | 'nah'>): Art => inHand(i)?.art ?? i.nah;
/** womit jemand gerade kämpft (Todesmeldung): Verband in der Hand zählt nicht */
export const kampfArt = (i: Pick<Inventar, 'plaetze' | 'aktiv' | 'nah'>): Art => fernHand(i)?.art ?? i.nah;
/** Stück einer Sorte über alle Plätze */
export const zahlVon = (i: Pick<Inventar, 'plaetze'>, art: Art) => i.plaetze.reduce((s, p) => s + (p?.art === art ? p.n : 0), 0);
export const vorrat = (i: Pick<Inventar, 'muni'>, art: Art) => i.muni[DINGE[art].waffe!.muni as 'muni_p'];
/** Fernwaffe, die nicht in der Hand ist (Rückenholster) */
export const rueckenWaffe = (i: Pick<Inventar, 'plaetze' | 'aktiv'>): Platz | null => i.plaetze.find((p, k): p is Platz => k !== i.aktiv - 1 && istFern(p)) ?? null;
/** beste Fernwaffe: erst die mit Munition, dann nach Wert; schuss = hat noch Munition */
export function besteFern(i: Pick<Inventar, 'plaetze' | 'muni'>): { nr: number; p: Platz; schuss: boolean } | null {
  let best: { nr: number; p: Platz; schuss: boolean; w: number } | null = null;
  i.plaetze.forEach((p, k) => {
    if (!istFern(p)) return;
    const schuss = p.magazin > 0 || vorrat(i, p.art) > 0, w = waffenWert(p.art, p.stufe) + (schuss ? 1e6 : 0);
    if (!best || w > best.w) best = { nr: k + 1, p, schuss, w };
  });
  return best;
}
/** Platz in die Hand nehmen (0 = Nahkampf); bricht Laden und Heilen ab. false = leer oder schon in der Hand */
export function waehlen(i: Inventar, nr: number): boolean {
  if (nr === i.aktiv || nr < 0 || nr > PLAETZE || (nr && !i.plaetze[nr - 1])) return false;
  i.aktiv = nr; i.laden = 0; i.heilen = 0; i.heilArt = null; i.pause = Math.max(i.pause, 0.3); i.version++;
  return true;
}
/** nächster belegter Platz in eine Richtung (Mausrad, Q) */
export function naechsterPlatz(i: Pick<Inventar, 'plaetze' | 'aktiv'>, richtung: number): number {
  for (let k = 1; k <= PLAETZE; k++) { const nr = (((i.aktiv + k * richtung) % (PLAETZE + 1)) + PLAETZE + 1) % (PLAETZE + 1); if (!nr || i.plaetze[nr - 1]) return nr; }
  return i.aktiv;
}
/** Hand auf einem leer gewordenen Platz → erste Fernwaffe, sonst Nahkampf */
function nachruecken(i: Inventar) {
  if (!i.aktiv || i.plaetze[i.aktiv - 1]) return;
  i.aktiv = i.plaetze.findIndex(istFern) + 1; i.laden = 0;
}
/** ein Stück verbrauchen, zuerst vom Platz in der Hand */
export function verbrauchen(i: Inventar, art: Art): boolean {
  const k = inHand(i)?.art === art ? i.aktiv - 1 : i.plaetze.findIndex((p) => p?.art === art), p = i.plaetze[k];
  if (!p) return false;
  if (--p.n <= 0) { i.plaetze[k] = null; nachruecken(i); }
  i.version++;
  return true;
}
/** zwei Plätze tauschen (Lagermenü); die Hand bleibt am Gegenstand. Gleiche Stapel werden zusammengelegt */
export function umsetzen(i: Inventar, a: number, b: number): boolean {
  if (![a, b].every((n) => Number.isInteger(n) && n >= 1 && n <= PLAETZE) || a === b || !i.plaetze[a - 1]) return false;
  const p = i.plaetze[a - 1]!, q = i.plaetze[b - 1], max = STAPEL_MAX[p.art];
  if (q && max && q.art === p.art && q.n < max) {
    const m = Math.min(max - q.n, p.n); q.n += m; p.n -= m;
    if (!p.n) { i.plaetze[a - 1] = null; if (i.aktiv === a) i.aktiv = b; }
  } else { i.plaetze[a - 1] = q; i.plaetze[b - 1] = p; i.aktiv = i.aktiv === a ? b : i.aktiv === b ? a : i.aktiv; }
  i.version++;
  return true;
}

/** Was der Besitzer von seinem Inventar sieht; fern/fernStufe/magazin/reserve = Fernwaffe in der Hand */
export interface InventarSicht {
  nah: Art; nahStufe: number; plaetze: (Platz | null)[]; aktiv: number; fern: Art | null; fernStufe: number; magazin: number; reserve: number;
  schild: number; bretter: number; platz: number; rucksack: Art[]; wert: number; laden: number; heilen: number; heilArt: HeilArt | null; marken: number;
  muni: Inventar['muni']; lager?: Art[]; /** 22.12.: Ausrüstung im Lager des Teams */ fach?: { art: Art; n: number; stufe: number; magazin: number }[];
}
export function sicht(i: Inventar): InventarSicht {
  const f = fernHand(i);
  return { nah: i.nah, nahStufe: i.nahStufe, plaetze: i.plaetze.map((p) => (p ? { ...p } : null)), aktiv: i.aktiv, fern: f?.art ?? null, fernStufe: f?.stufe ?? 0, magazin: f?.magazin ?? 0, reserve: f ? vorrat(i, f.art) : 0,
    schild: Math.ceil(i.schild ?? 0), bretter: i.bretter, platz: i.platz, rucksack: [...i.rucksack], wert: rucksackWert(i), laden: Math.round(i.laden * 10) / 10, heilen: Math.round(i.heilen * 10) / 10, heilArt: i.heilArt, marken: i.marken.length, muni: { ...i.muni } };
}
/** Neu gefundene Waffe: Stufe würfeln, falls noch keine (bonus: siehe stufeWuerfeln) */
export function stufeGeben(d: Ding, zufall: () => number, bonus = 0) { if (d.stufe === undefined && (DINGE[d.art].typ === 'nah' || DINGE[d.art].typ === 'fern') && d.art !== 'faust') d.stufe = stufeWuerfeln(zufall, bonus); }

export const rucksackWert = (i: Inventar) => i.rucksack.reduce((s, a) => s + DINGE[a].wert, 0);
/** Werte der Waffe in der Hand mit ihrer Seltenheit (Heilung, Wurf in der Hand: Fäuste) */
export function waffeInHand(i: Inventar): Waffe { const p = inHand(i), w = p && DINGE[p.art].waffe; return w ? mitStufe(w, p.stufe) : i.aktiv ? DINGE.faust.waffe! : mitStufe(DINGE[i.nah].waffe!, i.nahStufe); }

/** Gegenstand in der Welt */
export interface Ding { id: number; art: Art; n: number; x: number; y: number; z: number; /** Marke: wessen */ von?: string;
  /** Seltenheit (nur Waffen, 19.12.) */ stufe?: number;
  /** 21.12.: Schuss im Magazin einer abgelegten Waffe; fehlt = frisch gefunden (vorher gab jeder Tausch ein halbes Magazin gratis) */ mag?: number;
  /** vom Spieler abgelegt: der sammelt es nicht im Vorbeilaufen wieder ein, bis er einmal weg war (mit E schon) */ leger?: number;
  /** nur beim Erzeugen: Kistenplatz (Häuser, 13.12.), w = Drehung; null = kein Platz für eine Kiste (bleibt lose) */ kisteBei?: { x: number; y: number; z: number; w: number; spind?: boolean } | null }
/** id, art-nr, anzahl, x, y, z, stufe (19.12., fehlt bei alten Servern) */
export type DingZeile = [number, number, number, number, number, number, number];
export const dingZeile = (d: Ding): DingZeile => [d.id, artNr(d.art), d.n, Math.round(d.x * 100) / 100, Math.round(d.y * 100) / 100, Math.round(d.z * 100) / 100, d.stufe ?? 0];

/** passt noch etwas davon auf einen angefangenen Stapel? */
export const stapelFrei = (i: Pick<Inventar, 'plaetze'>, art: Art) => i.plaetze.some((p) => p?.art === art && p.n < (STAPEL_MAX[art] ?? 0));
/** Aufheben: gibt zurück, was übrig bleibt (null = alles genommen). tausch: sind alle Plätze voll, wird der Platz in der Hand getauscht (Taste E) */
export function aufheben(i: Inventar, d: Ding, tausch = false): { rest: Ding | null; abgelegt: Ding[]; gesagt: string } {
  const info = DINGE[d.art];
  const abgelegt: Ding[] = [];
  const neben = (art: Art, n: number, stufe?: number, mag?: number) => abgelegt.push({ id: 0, art, n, x: d.x + 0.4, y: d.y + 0.3, z: d.z, stufe, mag });
  let rest: Ding | null = null;
  if (info.typ === 'nah') { if (i.nah !== 'faust') neben(i.nah, 1, i.nahStufe); i.nah = d.art; i.nahStufe = d.stufe ?? 0; if (!fernHand(i)) waehlen(i, 0); }
  else if (info.typ === 'muni') i.muni[d.art as 'muni_p'] += d.n;
  else if (info.typ === 'fern' || STAPEL_MAX[d.art]) {
    const max = STAPEL_MAX[d.art] ?? 1; let n = info.typ === 'fern' ? 1 : d.n;
    const vorher = n;
    if (info.typ !== 'fern') for (const p of i.plaetze) if (p?.art === d.art && p.n < max) { const m = Math.min(max - p.n, n); p.n += m; n -= m; }
    const mag = info.waffe ? mitStufe(info.waffe, d.stufe ?? 0).magazin : 0;
    const hinein = (k: number) => {
      const m = Math.min(max, n); n -= m;
      i.plaetze[k] = { art: d.art, n: m, stufe: d.stufe ?? 0, magazin: !mag ? 0 : d.mag !== undefined ? Math.min(d.mag, mag) : d.n > 1 ? Math.min(d.n, mag) : Math.ceil(mag / 2) };
    };
    for (let k = 0; k < PLAETZE && n > 0; k++) if (!i.plaetze[k]) { hinein(k); if (info.typ === 'fern' && !fernHand(i)) waehlen(i, k + 1); }
    if (n > 0 && n === vorher) {
      const h = inHand(i);
      if (!tausch || !h || h.art === d.art && info.typ !== 'fern') return { rest: d, abgelegt, gesagt: `Alle Plätze voll – nimm in die Hand, was du gegen ${info.name} tauschen willst` };
      neben(h.art, h.n, h.stufe, DINGE[h.art].typ === 'fern' ? h.magazin : undefined);
      hinein(i.aktiv - 1); i.laden = 0; i.heilen = 0; i.heilArt = null;
    }
    if (n > 0) rest = { ...d, n };
  } else if (info.typ === 'bau') {
    const platz = MAX_BRETTER - i.bretter;
    if (platz <= 0) return { rest: d, abgelegt, gesagt: 'Bretter: Hände voll' };
    const nimm = Math.min(platz, d.n);
    i.bretter += nimm;
    if (d.n > nimm) rest = { ...d, n: d.n - nimm };
  } else {
    if (i.rucksack.length >= i.platz) return { rest: d, abgelegt, gesagt: 'Rucksack voll – leg erst etwas ab' };
    i.rucksack.push(d.art);
    if (d.art === 'marke' && d.von) i.marken.push(d.von);
  }
  i.version++;
  const st = info.typ === 'nah' || info.typ === 'fern' ? d.stufe ?? 0 : 0;
  return { rest, abgelegt, gesagt: (st > 0 ? STUFEN[st].name + ' ' : '') + info.name };
}

/** Bis zu n Stück einer Sorte ablegen (Munition, Bretter, Wertsachen, Stapel); platz = Platz 1–5, ohne Angabe der erste mit dieser Sorte.
 *  null = nichts davon da */
export function herausnehmen(i: Inventar, art: Art, n: number, platz?: number): Pick<Ding, 'art' | 'n' | 'von' | 'stufe' | 'mag'> | null {
  const typ = DINGE[art].typ, nimm = (hab: number) => Math.min(hab, n);
  let raus = 0, von: string | undefined;
  if (typ === 'nah') {
    if (art === 'faust' || i.nah !== art) return null;
    const stufe = i.nahStufe; i.nah = 'faust'; i.nahStufe = 0; i.version++;
    return { art, n: 1, stufe };
  }
  if (typ === 'fern' || STAPEL_MAX[art]) {
    const k = platz ? platz - 1 : i.plaetze.findIndex((p) => p?.art === art), p = i.plaetze[k];
    if (!p || p.art !== art) return null;
    raus = nimm(p.n); p.n -= raus;
    if (!p.n) i.plaetze[k] = null;
    if (i.heilArt === art && !zahlVon(i, art)) { i.heilen = 0; i.heilArt = null; }
    nachruecken(i); i.version++;
    return typ === 'fern' ? { art, n: 1, stufe: p.stufe, mag: p.magazin } : { art, n: raus };
  }
  if (typ === 'muni') { const m = art as 'muni_p'; raus = nimm(i.muni[m]); i.muni[m] -= raus; }
  else if (typ === 'bau') { raus = nimm(i.bretter); i.bretter -= raus; }
  else if (typ === 'wert') { const k = i.rucksack.lastIndexOf(art); if (k >= 0) { i.rucksack.splice(k, 1); raus = 1; if (art === 'marke') von = i.marken.pop(); } } // liegen einzeln in der Welt
  if (raus < 1) return null;
  i.version++;
  return { art, n: raus, von };
}

/** Alles, was ein Erledigter fallen lässt (Waffen, Munition, Rucksack, Marke) */
export function fallenLassen(i: Inventar, x: number, y: number, z: number, name: string, zufall: () => number): Ding[] {
  const aus: Ding[] = [];
  const leg = (art: Art, n: number, von?: string, stufe?: number, mag?: number) => {
    const w = zufall() * Math.PI * 2, r = 0.4 + zufall() * 1.1;
    aus.push({ id: 0, art, n, x: x + Math.sin(w) * r, y: y + Math.cos(w) * r, z, von, stufe, mag });
  };
  if (i.nah !== 'faust') leg(i.nah, 1, undefined, i.nahStufe);
  for (const p of i.plaetze) if (p) leg(p.art, p.n, undefined, p.stufe, istFern(p) ? p.magazin : undefined);
  for (const m of ['muni_p', 'muni_s', 'muni_g', 'muni_r'] as const) if (i.muni[m]) leg(m, i.muni[m]);
  if (i.bretter) leg('bretter', i.bretter);
  for (const a of i.rucksack) leg(a, 1);
  leg('marke', 1, name);
  return aus;
}

// ---------- Beute verteilen ----------

type Tabelle = [Art, number, number?][];
const NACH_ORT: Record<string, Tabelle> = {
  'amenity:doctors': [['verband', 0.9], ['medizin', 0.8], ['medkit', 0.12]],
  'amenity:dentist': [['medizin', 0.6], ['verband', 0.4]],
  'amenity:pharmacy': [['medizin', 4], ['medkit', 1], ['verband', 2]],
  'amenity:clinic': [['medkit', 3], ['medizin', 3]],
  'amenity:hospital': [['medkit', 3], ['medizin', 3]],
  'laden:supermarket': [['konserve', 5], ['verband', 1]],
  'laden:convenience': [['konserve', 3]], 'laden:kiosk': [['konserve', 2], ['bargeld', 1]], 'laden:deli': [['konserve', 3]],
  'laden:bakery': [['konserve', 1]], 'amenity:restaurant': [['konserve', 2], ['machete', 0.3]], 'amenity:fast_food': [['konserve', 2]],
  'laden:jewelry': [['schmuck', 4]], 'laden:mobile_phone': [['elektronik', 3]], 'laden:computer': [['elektronik', 4]], 'laden:photo': [['elektronik', 2]],
  'amenity:bank': [['bargeld', 4], ['pistole', 0.4]], 'amenity:atm': [['bargeld', 1]], 'amenity:post_office': [['bargeld', 1], ['elektronik', 1]],
  'laden:bicycle': [['brecheisen', 1]], 'laden:craft': [['brecheisen', 1]], 'amenity:police': [['pistole', 2], ['revolver', 0.6], ['schrot', 1], ['mp', 0.8], ['sturm', 0.5], ['granate', 0.7], ['muni_p', 3], ['muni_s', 2], ['muni_g', 1]],
  'amenity:pub': [['bargeld', 1], ['schrot', 0.15]], 'amenity:bar': [['bargeld', 1]], 'amenity:nightclub': [['bargeld', 2]],
  'laden:hairdresser': [['bargeld', 0.6]], 'laden:clothes': [['bargeld', 0.5]], 'laden:optician': [['elektronik', 0.6]], 'laden:hearing_aids': [['elektronik', 1]],
};
const UEBERALL: Tabelle = [
  ['konserve', 20], ['verband', 8], ['bargeld', 10], ['brecheisen', 5], ['machete', 2], ['muni_p', 6], ['muni_s', 3], ['muni_g', 2],
  ['pistole', 1.6], ['schrot', 0.8], ['gewehr', 0.5], ['mp', 0.5], ['sturm', 0.3], ['granate', 0.5], ['revolver', 0.4], ['molotow', 0.5], ['elektronik', 3], ['medkit', 0.8], ['bretter', 18],
];

function waehle(t: Tabelle, zufall: () => number): Art {
  const s = t.reduce((a, [, g]) => a + g, 0);
  let r = zufall() * s;
  for (const [a, g] of t) { r -= g; if (r <= 0) return a; }
  return t[0][0];
}
const anzahlFuer = (a: Art, zufall: () => number) => {
  const s = DINGE[a].stapel;
  return DINGE[a].typ === 'muni' ? Math.max(2, Math.round(s! * (0.6 + zufall() * 0.8))) : DINGE[a].typ === 'bau' ? (zufall() < 0.5 ? 4 : 3) : 1;
};

export interface Ort { p: [number, number]; art: string; name?: string }

/** Beute in Häusern je Kategorie (KAT aus haeuser.ts) */
const NACH_KAT: Tabelle[] = [
  /* Wohnung */ [['bretter', 3.2], ['konserve', 4], ['verband', 2], ['bargeld', 2], ['elektronik', 1.2], ['schmuck', 0.5], ['brecheisen', 0.8], ['machete', 0.3], ['muni_p', 0.35], ['muni_s', 0.2], ['muni_g', 0.12], ['pistole', 0.045], ['schrot', 0.035], ['gewehr', 0.03], ['medkit', 0.2], ['medizin', 0.6]],
  /* Supermarkt */ [['konserve', 10], ['verband', 1], ['bargeld', 0.8]],
  /* Apotheke */ [['medizin', 6], ['medkit', 1.5], ['verband', 4]],
  /* Arzt */ [['medizin', 3], ['verband', 3], ['medkit', 0.8]],
  /* Gastro */ [['konserve', 4], ['machete', 0.6], ['bargeld', 1]],
  /* Kneipe */ [['bargeld', 2], ['schrot', 0.25], ['konserve', 1], ['brecheisen', 0.3]],
  /* Kleidung */ [['bargeld', 1], ['schmuck', 0.3], ['verband', 0.4]],
  /* Elektronik */ [['elektronik', 6], ['bargeld', 1]],
  /* Juwelier */ [['schmuck', 6], ['bargeld', 1]],
  /* Bank */ [['bargeld', 6], ['pistole', 0.6], ['muni_p', 1]],
  /* Friseur */ [['bargeld', 1], ['medizin', 0.3]],
  /* Laden */ [['bretter', 1.2], ['bargeld', 1], ['elektronik', 0.5], ['brecheisen', 0.4], ['konserve', 1]],
  /* Büro */ [['bretter', 0.8], ['elektronik', 2], ['bargeld', 1], ['verband', 1]],
  /* Bäcker */ [['konserve', 3], ['bargeld', 1]],
];
// Ratskeller (14) nutzt weiter die Wohnungstabelle; Broweg-Zentrale (15): gut ausgestattet
NACH_KAT[16] = NACH_KAT[4]; // Wirtshaus wie Gastro
NACH_KAT[15] = [['elektronik', 3], ['bargeld', 1], ['verband', 1.5], ['medkit', 0.5], ['muni_p', 0.6], ['pistole', 0.15]];
// Öffentliche Gebäude (22.12.): Museum mit Schmuck und alten Klingen, Theater mit Bar, Schule/Bibliothek mit Verbandskästen und Brettern
NACH_KAT[17] = [['schmuck', 3], ['machete', 1], ['bargeld', 1], ['bretter', 0.6]];
NACH_KAT[18] = [['bargeld', 2], ['konserve', 1.5], ['schmuck', 0.6], ['bretter', 1.2], ['verband', 0.6]];
NACH_KAT[19] = [['bretter', 2], ['verband', 1.5], ['elektronik', 1], ['konserve', 0.8]];
NACH_KAT[20] = [['bretter', 2], ['elektronik', 1], ['bargeld', 0.6], ['verband', 0.6]];

/** Häuser für die Beuteverteilung (Ausschnitt aus Haeuser) */
export interface HausQuelle {
  anzahl: number; art: ArrayLike<number>; boden: ArrayLike<number>;
  sperrplatz(h: number, x: number, y: number): { x: number; y: number } | null;
  einrichtung(h: number): { plaetze: { x: number; y: number; z: number; kiste?: { x: number; y: number; z: number; w: number; spind?: boolean } }[] };
  tuerVon(h: number): { x: number; y: number; nx: number; ny: number };
  nahe(x: number, y: number, r: number): Iterable<number>;
  bei(x: number, y: number): number;
}

/** eigene Zufallsfolge je Haus (mulberry32): ändert sich ein Haus, würfeln die übrigen gleich weiter (11.12.: Zentrale am Brauweg
 *  verschob sonst die Beute der ganzen Stadt, am Markt +12 Draw Calls durch andere Beutesorten) */
function hausZufall(saat: number, h: number): () => number {
  let a = (saat ^ Math.imul(h + 1, 0x9e3779b1)) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function beuteInHaeusern(haeuser: HausQuelle, rundenZufall: () => number, startId: number): Ding[] {
  const aus: Ding[] = [];
  let id = startId;
  // aus der Rundenfolge nur ein Samen, damit auch die Straßenbeute danach unabhängig von der Häuserzahl bleibt
  const saat = Math.floor(rundenZufall() * 4294967296) >>> 0;
  for (let h = 0; h < haeuser.anzahl; h++) {
    const kat = haeuser.art[h];
    const plaetze = haeuser.einrichtung(h).plaetze;
    if (!plaetze.length) continue;
    const zufall = hausZufall(saat, h);
    const t = NACH_KAT[kat] ?? NACH_KAT[0];
    const basis = kat === 0 ? 0.6 + zufall() * 2.2 : 3 + zufall() * 4;
    const n = Math.min(plaetze.length, Math.round(basis * Math.min(1.7, 0.6 + plaetze.length / 50)));
    const frei = [...plaetze.keys()];
    for (let i = 0; i < n; i++) {
      const k = frei.splice(Math.floor(zufall() * frei.length), 1)[0];
      const p = plaetze[k], art = waehle(t, zufall);
      const kb = p.kiste ? { x: p.kiste.x, y: p.kiste.y, z: haeuser.boden[h] + p.kiste.z, w: p.kiste.w, spind: p.kiste.spind } : null;
      const q = art === 'bretter' ? haeuser.sperrplatz(h, p.x, p.y) : null; // im Wandregal ragten sie durch die Fassade (22.12.)
      aus.push({ id: id++, art, n: anzahlFuer(art, zufall), x: q?.x ?? p.x, y: q?.y ?? p.y, z: haeuser.boden[h] + (q ? 0 : p.z), kisteBei: kb });
    }
  }
  return aus;
}

export function beuteVerteilen(orte: Ort[], welt: Grundrisse, wege: Wegenetz, hoehe: (x: number, y: number) => number, zufall: () => number,
  gebiet: readonly [number, number, number, number], streu = 650): Ding[] {
  const aus: Ding[] = [];
  let id = 1;
  const [gx0, gy0, gx1, gy1] = gebiet;
  const ablegen = (art: Art, px: number, py: number) => {
    // vom nächsten Weg in Richtung Ort, aber vor der Wand stehen bleiben (Häuser sind noch zu)
    const k = wege.naechster(px, py);
    if (k < 0) return;
    // mit der Kollision vom Weg aus hinschieben: so landet nichts in einer Wand
    const pos = { x: wege.x[k], y: wege.y[k] };
    const zx = px + (zufall() - 0.5) * 0.6 - pos.x, zy = py + (zufall() - 0.5) * 0.6 - pos.y;
    const n = Math.max(1, Math.ceil(Math.hypot(zx, zy) / 0.4));
    for (let i = 0; i < n; i++) welt.schieben(pos, zx / n, zy / n, 0.45, hoehe(pos.x, pos.y));
    aus.push({ id: id++, art, n: anzahlFuer(art, zufall), x: pos.x, y: pos.y, z: hoehe(pos.x, pos.y) });
  };
  for (const o of orte) {
    const t = NACH_ORT[o.art];
    if (!t) continue;
    const [px, py] = o.p;
    if (px < gx0 || px > gx1 || py < gy0 || py > gy1) continue;
    for (const [art, menge] of t) {
      let n = Math.floor(menge) + (zufall() < menge % 1 ? 1 : 0);
      n = Math.round(n * (0.5 + zufall() * 0.7));
      for (let i = 0; i < n; i++) ablegen(art, px + (zufall() - 0.5) * 3, py + (zufall() - 0.5) * 3);
    }
  }
  for (let i = 0; i < streu; i++) {
    const k = Math.floor(zufall() * wege.anzahl);
    const x = wege.x[k], y = wege.y[k];
    if (x < gx0 || x > gx1 || y < gy0 || y > gy1 || !wege.nachbarn[k].length) continue;
    ablegen(waehle(UEBERALL, zufall), x + (zufall() - 0.5) * 8, y + (zufall() - 0.5) * 8);
  }
  return aus;
}

// ---------- Kisten ----------

/** Kisten-Merkmale stecken in Ding.n (so laufen Kisten ohne neues Protokoll als Dinge): Bit 0 klein (drinnen auf Möbeln),
 *  Bits 1–2 Sorte 0 Lattenkiste / 1 Munitionskiste (Waffe drin) / 2 beschlagene Truhe (Wertvolles drin) / 3 Spind (drinnen an der Wand,
 *  13.12.), Bits 3–6 Drehung in 22,5°-Schritten */
export const kisteKlein = (n: number) => (n & 1) === 1;
export const kisteSorte = (n: number) => (n >> 1) & 3;
/** 19.12. Nacht: Bit 8 – Versorgungsabwurf (Truhe vom Fallschirm, Rauchzeichen, auf der Karte) */
export const KISTE_ABWURF = 256;
export const kisteAbwurf = (n: number) => (n & KISTE_ABWURF) !== 0;
/** Fallzeit eines Abwurfs von der Ankündigung bis zur Landung (s) */
export const ABWURF_FALL = 16;
export const kisteDrehung = (n: number) => ((n >> 3) & 15) * (Math.PI / 8);
/** 21.12. (Robin: „Kisten viel zu klein“): Größe der Kiste gegenüber dem Grundmaß 0,95 × 0,6 × 0,52 m; der Spind bleibt mannshoch */
export const kisteMass = (n: number) => kisteSorte(n) === 3 ? 1 : kisteKlein(n) ? 0.85 : 1.45;
/** 21.12.: große Kisten im Freien sind fest (Grundrisse.kistenSchieben); Zimmerkisten und Spinde nicht – sie könnten enge Räume versperren */
export function kisteFestSetzen(welt: Grundrisse, id: number, n: number, x: number, y: number, z: number) {
  if (kisteKlein(n) || kisteSorte(n) === 3) return;
  const m = kisteMass(n); welt.kisteFest(id, x, y, z, kisteDrehung(n), 0.95 * m, 0.6 * m, kisteHoehe(n) * m);
}
/** Höhe des Kastens (ohne Deckel) im Grundmaß, mal kisteMass – Inhalt liegt nach dem Öffnen darin */
// 19.12. Abend: Munitionskiste (Sorte 1) flach wie echte Munitionskisten (eigenes Modell 1,0 × 0,5 × 0,28) – 0,28 statt 0,52
export const kisteHoehe = (n: number) => {
  const s = kisteSorte(n);
  if (s === 3) return 2.0; // Spind: Inhalt ×0,45 = Mittelboden
  return s === 1 ? 0.28 : 0.52;
};

/** Lose Beute zu Kisten bündeln: je Kiste 1–4 Dinge, die nah beieinander liegen (gleiches Stockwerk); der Impfstoff-Koffer bleibt
 *  sichtbar liegen. drinnen(d): Kiste klein (auf Möbeln). Gibt die Kisten (Ding mit art 'kiste') samt Inhalt zurück. */
export function inKisten(dinge: Ding[], zufall: () => number, drinnen: (d: Ding) => boolean): { lose: Ding[]; kisten: { kiste: Ding; inhalt: Ding[] }[] } {
  const lose: Ding[] = [], kisten: { kiste: Ding; inhalt: Ding[] }[] = [];
  const offen = new Set<Ding>();
  const raster = new Map<number, Ding[]>(); const key = (x: number, y: number) => (Math.floor(x / 4) + 4096) * 8192 + Math.floor(y / 4) + 4096;
  for (const d of dinge) {
    if (d.art === 'koffer' || d.art === 'bretter' || d.kisteBei === null) { lose.push(d); continue; }
    offen.add(d); const k = key(d.x, d.y); (raster.get(k) ?? (raster.set(k, []), raster.get(k)!)).push(d);
  }
  for (const d of dinge) {
    if (!offen.has(d)) continue;
    offen.delete(d);
    const inhalt = [d], ziel = 1 + Math.floor(zufall() * zufall() * 4); // meist 1–2, selten 4
    const nah: Ding[] = [];
    const cx = Math.floor(d.x / 4), cy = Math.floor(d.y / 4);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of raster.get((cx + i + 4096) * 8192 + cy + j + 4096) ?? [])
      if (offen.has(o) && Math.abs(o.z - d.z) < 0.8 && Math.hypot(o.x - d.x, o.y - d.y) < 3.5) nah.push(o);
    nah.sort((a, b) => Math.hypot(a.x - d.x, a.y - d.y) - Math.hypot(b.x - d.x, b.y - d.y));
    for (const o of nah) { if (inhalt.length >= ziel) break; inhalt.push(o); offen.delete(o); }
    const sorte = d.kisteBei?.spind ? 3 : inhalt.some((o) => DINGE[o.art].typ === 'fern' || DINGE[o.art].typ === 'nah') ? 1 : inhalt.some((o) => DINGE[o.art].wert >= 180) ? 2 : 0;
    // Lage: Kistenplatz des ersten Dings (Häuser: vor dem Möbel bzw. oben drauf, längs der Front), sonst wo es lag, zufällig gedreht
    const kb = d.kisteBei, dreh = Math.floor(zufall() * 16);
    const stufe = kb ? ((Math.round(kb.w / (Math.PI / 8)) % 16) + 16) % 16 : dreh;
    const n = (drinnen(d) && sorte !== 3 ? 1 : 0) | (sorte << 1) | (stufe << 3);
    kisten.push({ kiste: { id: 0, art: 'kiste', n, x: kb?.x ?? d.x, y: kb?.y ?? d.y, z: kb?.z ?? d.z }, inhalt });
  }
  return { lose, kisten };
}

// ---------- Treffer ----------

/** r: Trefferradius (Koloss breiter), h: Höhenfaktor (Kopfhöhe, Trefferhöhe) */
export interface Ziel { art: 'z' | 's' | 'a'; id: number; x: number; y: number; z: number; team?: number; r?: number; h?: number;
  /** 19.12. Abend: Rechteck statt Zylinder (Autos) – Fahrtrichtung, halbe Länge, halbe Breite */
  kurs?: number; lang?: number; breit?: number }

/** Eintritt eines Strahls (Start x,y, Richtung dx,dy, Länge 1 je Einheit) in das gedrehte Rechteck eines Ziels; Infinity = verfehlt */
export function rechteckEintritt(q: Ziel, x: number, y: number, dx: number, dy: number): number {
  const nx = Math.sin(q.kurs!), ny = Math.cos(q.kurs!); // Längsachse; Querachse (ny, −nx)
  const ox = x - q.x, oy = y - q.y;
  const pl = ox * nx + oy * ny, pq = ox * ny - oy * nx, dl = dx * nx + dy * ny, dq = dx * ny - dy * nx;
  let t0 = -Infinity, t1 = Infinity;
  for (const [p, d, h] of [[pl, dl, q.lang!], [pq, dq, q.breit!]] as const) {
    if (Math.abs(d) < 1e-9) { if (Math.abs(p) > h) return Infinity; continue; }
    let a = (-h - p) / d, b = (h - p) / d; if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) return Infinity;
  }
  return t1 < 0 ? Infinity : Math.max(0, t0);
}

/** Erstes Ziel auf einem Strahl (2,5D: Zylinder mit Radius r, Höhe ~1,9) */
/** 22.12. (Robin: „zeigt auch nicht richtig an, wohin du schießt … an Ecken und Gebäuden trifft er andere Sachen“): die Kugel startet an der
 *  Waffe – 0,5 m neben der Körpermitte auf der Seite der Kamera, soweit dort Platz ist – und fliegt schräg genau auf den Punkt unter
 *  dem Fadenkreuz. Vorher startete sie in der Körpermitte und flog immer waagerecht. Client und Server rechnen dasselbe. */
export const SCHUSS_H = 1.3;
export function schussUrsprung(welt: Grundrisse, x: number, y: number, z: number, blick: number, seite = 1, team = -1): [number, number] {
  const rx = Math.cos(blick) * seite, ry = -Math.sin(blick) * seite, s = Math.max(0, Math.min(0.5, welt.strahl(x, y, x + rx * 0.7, y + ry * 0.7, z + SCHUSS_H, team) * 0.7 - 0.2));
  return [x + rx * s, y + ry * s];
}
/** Strecke der Kugel bis zur ersten Wand oder in den Boden (steig = Höhe je Meter) */
export function kugelWeg(welt: Grundrisse, hoehe: (x: number, y: number) => number, x: number, y: number, z: number, w: number, weite: number, steig: number, team = -1): number {
  const dx = Math.sin(w), dy = Math.cos(w), h0 = z + SCHUSS_H, L = welt.strahl(x, y, x + dx * weite, y + dy * weite, h0, team, false, steig * weite) * weite;
  for (let t = 1, vor = SCHUSS_H; t < L; t++) { // Bodenhöhe meterweise, die Stelle dazwischen gerade gerechnet
    const u = h0 + steig * t - hoehe(x + dx * t, y + dy * t);
    if (u < 0) return Math.max(0.3, t - 1 + vor / (vor - u));
    vor = u;
  }
  return L;
}

export function strahlTreffer(welt: Grundrisse, x: number, y: number, z: number, w: number, weite: number, ziele: Iterable<Ziel>, r = 0.42, team = -1, steig?: number): { ziel: Ziel | null; ende: number } {
  const dx = Math.sin(w), dy = Math.cos(w);
  const frei = welt.strahl(x, y, x + dx * weite, y + dy * weite, z + SCHUSS_H, team, false, (steig ?? 0) * weite) * weite;
  let best: Ziel | null = null, bt = frei;
  for (const q of ziele) {
    if (q.lang !== undefined) {
      if (Math.abs(q.z - z) > 2.2) continue;
      const t = rechteckEintritt(q, x, y, dx, dy);
      if (t > 0.2 && t < bt + 0.05) { best = q; bt = Math.min(bt, t); } // etwas Spiel: die Autokollision endet genau hier
      continue;
    }
    const ox = q.x - x, oy = q.y - y;
    const t = ox * dx + oy * dy;
    if (t <= 0.2 || t >= bt) continue;
    const quer = Math.abs(ox * dy - oy * dx);
    if (quer > (q.r ?? r)) continue;
    // mit Steigung zählt die Höhe der Kugel am Ziel (großzügig: knapp drunter und drüber trifft noch), sonst nur grob gleiche Ebene
    if (steig === undefined) { if (Math.abs(q.z - z) > 2.2) continue; }
    else { const h = z + SCHUSS_H + steig * t - q.z; if (h < -1.2 || h > 1.8 * (q.h ?? 1) + 1.4) continue; }
    best = q; bt = t;
  }
  return { ziel: best, ende: bt };
}

/** Nahkampf: alle Ziele im Bogen vor dem Angreifer (höchstens zwei) */
export function nahTreffer(x: number, y: number, z: number, w: number, waffe: Waffe, ziele: Iterable<Ziel>): Ziel[] {
  const aus: { q: Ziel; d: number }[] = [];
  for (const q of ziele) {
    const d = Math.hypot(q.x - x, q.y - y);
    if (d > waffe.weite + 0.35 + Math.max(0, (q.r ?? 0.42) - 0.42) || Math.abs(q.z - z) > 1.6) continue;
    let dw = Math.atan2(q.x - x, q.y - y) - w; dw = Math.atan2(Math.sin(dw), Math.cos(dw));
    if (Math.abs(dw) > (waffe.winkel ?? 1) && d > 0.6) continue;
    aus.push({ q, d });
  }
  return aus.sort((a, b) => a.d - b.d).slice(0, 2).map((a) => a.q);
}

export function heilenStarten(i: Inventar, leben: number, wunsch?: HeilArt): boolean {
  if (i.heilen > 0) return false;
  const geht = (a: HeilArt) => zahlVon(i, a) > 0 && (a === 'weste' ? (i.schild ?? 0) < SCHILD_MAX : leben < 100);
  const reihe: HeilArt[] = wunsch ? [wunsch] : leben < 45 ? ['medkit', 'verband', 'weste'] : leben < 80 ? ['verband', 'medkit', 'weste'] : ['weste', 'verband', 'medkit'];
  const art = reihe.find(geht);
  if (!art) return false;
  i.heilArt = art; i.heilen = HEILEN[art].dauer; i.laden = 0; i.version++;
  return true;
}
/** Anwendung zu Ende: ein Stück weg, Weste auf den Schild; gibt zurück, was aufs Leben kommt – nichts, wenn kein Stück mehr da ist (25.12.) */
export function heilenFertig(i: Inventar): number {
  const art = i.heilArt!;
  const weg = verbrauchen(i, art); i.heilen = 0; i.heilArt = null; i.version++;
  if (!weg) return 0;
  if (art !== 'weste') return HEILEN[art].plus;
  i.schild = Math.min(SCHILD_MAX, (i.schild ?? 0) + HEILEN.weste.plus);
  return 0;
}
