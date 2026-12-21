// Inventar im Battle Royale: drei Waffenplätze (Nah- oder Fernwaffe, frei belegbar) und ein Rucksack für Munition und Heilung.
// Raid trennt fest in „Nahkampf“ und „Fernwaffe“ und sammelt Wertsachen; hier zählt nur, was im Kampf hilft (Tom 19.12.).
// Die Gegenstände selbst (Arten, Waffenwerte, Modelle im Client) bleiben die aus raid-kern — so zeichnet der Raid-Client sie unverändert.
import { DINGE, type Art, type Ding } from '@brauweg/raid-kern/kampf';
import { HEILEN, RUCKSACK_MAX, type RucksackArt } from './regeln.js';

export const WAFFENPLAETZE = 3;
type Muni = 'muni_p' | 'muni_s' | 'muni_g';

export interface BrInventar {
  /** je Platz eine Waffe oder null (dann kämpft man mit den Fäusten) */
  waffen: (Art | null)[];
  /** Patronen im Magazin je Platz */
  magazin: number[];
  /** gewählter Platz 0–2 */
  hand: number;
  muni: Record<Muni, number>;
  verband: number; medkit: number;
  /** Restzeiten in Sekunden */
  pause: number; laden: number; heilen: number; heilArt: 'verband' | 'medkit' | null;
  version: number;
}

export function neuesInventar(): BrInventar {
  return { waffen: [null, null, null], magazin: [0, 0, 0], hand: 0, muni: { muni_p: 0, muni_s: 0, muni_g: 0 }, verband: 0, medkit: 0, pause: 0, laden: 0, heilen: 0, heilArt: null, version: 1 };
}

export const aktiveWaffe = (i: BrInventar): Art => i.waffen[i.hand] ?? 'faust';
export const muniVon = (a: Art): Muni | null => (DINGE[a].waffe?.muni as Muni | undefined) ?? null;
export const istWaffe = (a: Art) => DINGE[a].typ === 'nah' || DINGE[a].typ === 'fern';

/**
 * Waffen liegen mit ihrem Magazin in `n`: 1 = frisch gefunden (volles Magazin), ab 2 = abgelegt mit n − 2 Patronen.
 * (Raid legt `magazin + 1` ab und füllt beim Aufheben halb – hier soll eine gefundene Waffe sofort schießen können.)
 */
export const waffeN = (magazin: number) => magazin + 2;
const magazinAus = (a: Art, n: number) => { const m = DINGE[a].waffe?.magazin ?? 0; return n <= 1 ? m : Math.min(m, n - 2); };

/** Was der Besitzer sieht */
export interface BrInventarSicht {
  waffen: (Art | null)[]; magazin: number[]; hand: number;
  muni: Record<Muni, number>; verband: number; medkit: number;
  /** Reserve für die Waffe in der Hand */
  reserve: number;
  laden: number; heilen: number; heilArt: 'verband' | 'medkit' | null;
}
export function sicht(i: BrInventar): BrInventarSicht {
  const m = muniVon(aktiveWaffe(i));
  return { waffen: [...i.waffen], magazin: [...i.magazin], hand: i.hand, muni: { ...i.muni }, verband: i.verband, medkit: i.medkit, reserve: m ? i.muni[m] : 0,
    laden: Math.round(i.laden * 10) / 10, heilen: Math.round(i.heilen * 10) / 10, heilArt: i.heilArt };
}

/**
 * Aufheben. Waffe: in den ersten freien Platz (und in die Hand, wenn man gerade nur Fäuste hat); sind alle drei voll, ersetzt sie die
 * Waffe in der Hand, die alte fällt mit ihrem Magazin daneben. Munition und Heilung: bis der Rucksack voll ist, der Rest bleibt liegen.
 */
export function aufheben(i: BrInventar, d: Ding): { rest: Ding | null; abgelegt: Ding[]; gesagt: string; ok: boolean } {
  const info = DINGE[d.art];
  const abgelegt: Ding[] = [];
  if (istWaffe(d.art)) {
    let platz = i.waffen.findIndex((w) => w === null);
    const vorher = i.waffen[i.hand];
    if (platz < 0) {
      platz = i.hand;
      abgelegt.push({ id: 0, art: vorher!, n: waffeN(i.magazin[platz]), x: d.x + 0.4, y: d.y + 0.3, z: d.z });
    }
    i.waffen[platz] = d.art; i.magazin[platz] = magazinAus(d.art, d.n);
    if (vorher === null || vorher === undefined || platz === i.hand) { i.hand = platz; i.laden = 0; }
    i.version++;
    return { rest: null, abgelegt, gesagt: info.name, ok: true };
  }
  if (d.art in RUCKSACK_MAX) {
    const k = d.art as RucksackArt;
    const hat = k === 'verband' || k === 'medkit' ? i[k] : i.muni[k];
    const frei = RUCKSACK_MAX[k] - hat;
    if (frei <= 0) return { rest: d, abgelegt, gesagt: `${info.name}: Rucksack voll`, ok: false };
    const nimm = Math.min(frei, d.n);
    if (k === 'verband' || k === 'medkit') i[k] += nimm; else i.muni[k] += nimm;
    i.version++;
    return { rest: d.n > nimm ? { ...d, n: d.n - nimm } : null, abgelegt, gesagt: info.name + (nimm > 1 ? ` +${nimm}` : ''), ok: true };
  }
  // Wertsachen und Bretter gibt es im Battle Royale nicht – liegen lassen
  return { rest: d, abgelegt, gesagt: info.name, ok: false };
}

/** Platz wählen (Taste 1–3); leerer Platz = Fäuste */
export function platzWaehlen(i: BrInventar, platz: number): boolean {
  if (platz < 0 || platz >= WAFFENPLAETZE || platz === i.hand) return false;
  i.hand = platz; i.laden = 0; i.pause = Math.max(i.pause, 0.3); i.version++;
  return true;
}

/** Q: zum nächsten belegten Platz */
export function naechsteWaffe(i: BrInventar): boolean {
  for (let k = 1; k <= WAFFENPLAETZE; k++) {
    const p = (i.hand + k) % WAFFENPLAETZE;
    if (i.waffen[p]) return platzWaehlen(i, p);
  }
  return false;
}

export function heilenStarten(i: BrInventar, leben: number, wunsch?: 'verband' | 'medkit'): boolean {
  if (i.heilen > 0 || leben >= 100) return false;
  const verbandHilft = leben < HEILEN.verband.bis && i.verband > 0;
  const art = wunsch ? (i[wunsch] > 0 && (wunsch === 'medkit' || verbandHilft) ? wunsch : null)
    : leben < 50 && i.medkit > 0 ? 'medkit' : verbandHilft ? 'verband' : i.medkit > 0 ? 'medkit' : null;
  if (!art) return false;
  i.heilArt = art; i.heilen = HEILEN[art].dauer; i.laden = 0; i.version++;
  return true;
}
/** fertig geheilt: neues Leben */
export function heilenFertig(i: BrInventar, leben: number): number {
  const art = i.heilArt!;
  i[art]--; i.heilArt = null; i.version++;
  return Math.max(leben, Math.min(HEILEN[art].bis, leben + HEILEN[art].plus));
}

/** Alles, was ein Ausgeschiedener fallen lässt */
export function fallenLassen(i: BrInventar, x: number, y: number, z: number, zufall: () => number): Ding[] {
  const aus: Ding[] = [];
  const leg = (art: Art, n: number) => {
    const w = zufall() * Math.PI * 2, r = 0.4 + zufall() * 1.1;
    aus.push({ id: 0, art, n, x: x + Math.sin(w) * r, y: y + Math.cos(w) * r, z });
  };
  i.waffen.forEach((w, k) => { if (w) leg(w, waffeN(i.magazin[k])); });
  for (const m of ['muni_p', 'muni_s', 'muni_g'] as const) if (i.muni[m]) leg(m, i.muni[m]);
  if (i.verband) leg('verband', i.verband);
  if (i.medkit) leg('medkit', i.medkit);
  return aus;
}
