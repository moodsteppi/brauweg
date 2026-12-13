// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/kampf.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Kampf und Beute: Waffen, Inventar, Gegenstände in der Stadt, Treffer.
// Alles läuft auf dem Server (und offline im Client); der Client zeigt nur an.
import type { Grundrisse } from './kollision.js';
import type { Wegenetz } from './wegnetz.js';

export const ARTEN = [
  'faust', 'brecheisen', 'machete', 'pistole', 'schrot', 'gewehr',
  'muni_p', 'muni_s', 'muni_g', 'verband', 'medkit',
  'konserve', 'medizin', 'elektronik', 'schmuck', 'bargeld', 'marke', 'koffer', 'bretter',
  // 13.12. (Robin: Kisten statt loser Beute) – hinten angehängt, damit die Nummern der übrigen gleich bleiben
  'kiste', 'kiste_offen',
] as const;
export type Art = (typeof ARTEN)[number];
export type Typ = 'nah' | 'fern' | 'muni' | 'heil' | 'wert' | 'bau' | 'kiste';

export interface Waffe { schaden: number; weite: number; pause: number; streuung: number; magazin: number; muni?: Art; laerm: number; kugeln: number; nachladen: number; winkel?: number }
export interface DingInfo { name: string; typ: Typ; wert: number; waffe?: Waffe; stapel?: number }

export const DINGE: Record<Art, DingInfo> = {
  faust: { name: 'Fäuste', typ: 'nah', wert: 0, waffe: { schaden: 10, weite: 1.35, pause: 0.45, streuung: 0, magazin: 0, laerm: 4, kugeln: 1, nachladen: 0, winkel: 0.9 } },
  brecheisen: { name: 'Brecheisen', typ: 'nah', wert: 0, waffe: { schaden: 24, weite: 1.7, pause: 0.7, streuung: 0, magazin: 0, laerm: 6, kugeln: 1, nachladen: 0, winkel: 1.1 } },
  machete: { name: 'Machete', typ: 'nah', wert: 0, waffe: { schaden: 34, weite: 1.75, pause: 0.62, streuung: 0, magazin: 0, laerm: 5, kugeln: 1, nachladen: 0, winkel: 1.2 } },
  pistole: { name: 'Pistole', typ: 'fern', wert: 0, waffe: { schaden: 31, weite: 45, pause: 0.32, streuung: 0.05, magazin: 12, muni: 'muni_p', laerm: 75, kugeln: 1, nachladen: 1.5 } },
  schrot: { name: 'Schrotflinte', typ: 'fern', wert: 0, waffe: { schaden: 13, weite: 24, pause: 0.95, streuung: 0.16, magazin: 6, muni: 'muni_s', laerm: 110, kugeln: 8, nachladen: 2.6 } },
  gewehr: { name: 'Jagdgewehr', typ: 'fern', wert: 0, waffe: { schaden: 75, weite: 130, pause: 1.1, streuung: 0.012, magazin: 5, muni: 'muni_g', laerm: 160, kugeln: 1, nachladen: 2.3 } },
  muni_p: { name: 'Pistolenmunition', typ: 'muni', wert: 0, stapel: 12 },
  muni_s: { name: 'Schrotpatronen', typ: 'muni', wert: 0, stapel: 6 },
  muni_g: { name: 'Gewehrpatronen', typ: 'muni', wert: 0, stapel: 5 },
  verband: { name: 'Verband', typ: 'heil', wert: 0, stapel: 1 },
  medkit: { name: 'Erste-Hilfe-Kasten', typ: 'heil', wert: 0, stapel: 1 },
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
};
export const MAX_BRETTER = 6;
export const artNr = (a: Art) => ARTEN.indexOf(a);

export const RUCKSACK = 10;
export const MAX_HEIL = { verband: 5, medkit: 2 } as const;
const HEILEN = { verband: { dauer: 2.2, plus: 35 }, medkit: { dauer: 4, plus: 80 } };

export interface Inventar {
  nah: Art; fern: Art | null; hand: 0 | 1; magazin: number;
  muni: Record<'muni_p' | 'muni_s' | 'muni_g', number>;
  verband: number; medkit: number; bretter: number;
  /** Plätze im Rucksack (Unterschlupf kann ausbauen) */
  platz: number;
  rucksack: Art[];
  /** Erkennungsmarken: Namen der Erledigten */
  marken: string[];
  /** Restzeiten in Sekunden */
  pause: number; laden: number; heilen: number; heilArt: 'verband' | 'medkit' | null;
  version: number;
}

export function neuesInventar(): Inventar {
  return { nah: 'faust', fern: null, hand: 0, magazin: 0, muni: { muni_p: 0, muni_s: 0, muni_g: 0 }, verband: 1, medkit: 0, bretter: 0, platz: RUCKSACK, rucksack: [], marken: [], pause: 0, laden: 0, heilen: 0, heilArt: null, version: 1 };
}

/** Was der Besitzer von seinem Inventar sieht */
export interface InventarSicht { nah: Art; fern: Art | null; hand: number; magazin: number; reserve: number; verband: number; medkit: number; bretter: number; platz: number; rucksack: Art[]; wert: number; laden: number; heilen: number; heilArt?: 'verband' | 'medkit' | null; marken: number; lager?: Art[] }
export function sicht(i: Inventar): InventarSicht {
  const w = i.fern ? DINGE[i.fern].waffe! : null;
  return { nah: i.nah, fern: i.fern, hand: i.hand, magazin: i.magazin, reserve: w?.muni ? i.muni[w.muni as 'muni_p'] : 0, verband: i.verband, medkit: i.medkit, bretter: i.bretter, platz: i.platz,
    rucksack: [...i.rucksack], wert: rucksackWert(i), laden: Math.round(i.laden * 10) / 10, heilen: Math.round(i.heilen * 10) / 10, heilArt: i.heilArt, marken: i.marken.length };
}
export const rucksackWert = (i: Inventar) => i.rucksack.reduce((s, a) => s + DINGE[a].wert, 0);

export function aktiveWaffe(i: Inventar): Art { return i.hand === 1 && i.fern ? i.fern : i.nah; }

/** Gegenstand in der Welt */
export interface Ding { id: number; art: Art; n: number; x: number; y: number; z: number; /** Marke: wessen */ von?: string;
  /** nur beim Erzeugen: Kistenplatz (Häuser, 13.12.), w = Drehung; null = kein Platz für eine Kiste (bleibt lose) */ kisteBei?: { x: number; y: number; z: number; w: number; spind?: boolean } | null }
/** id, art-nr, anzahl, x, y, z */
export type DingZeile = [number, number, number, number, number, number];
export const dingZeile = (d: Ding): DingZeile => [d.id, artNr(d.art), d.n, Math.round(d.x * 100) / 100, Math.round(d.y * 100) / 100, Math.round(d.z * 100) / 100];

/** Aufheben: gibt zurück, was übrig bleibt (null = alles genommen) */
export function aufheben(i: Inventar, d: Ding): { rest: Ding | null; abgelegt: Ding[]; gesagt: string } {
  const info = DINGE[d.art];
  const abgelegt: Ding[] = [];
  const neben = (art: Art, n: number) => abgelegt.push({ id: 0, art, n, x: d.x + 0.4, y: d.y + 0.3, z: d.z });
  let rest: Ding | null = null;
  if (info.typ === 'nah') { if (i.nah !== 'faust') neben(i.nah, 1); i.nah = d.art; i.hand = 0; }
  else if (info.typ === 'fern') {
    if (i.fern) { neben(i.fern, 1); const m = DINGE[i.fern].waffe!.muni as 'muni_p'; if (i.magazin) neben(m, i.magazin); }
    i.fern = d.art; i.hand = 1; i.magazin = d.n > 1 ? Math.min(d.n, info.waffe!.magazin) : Math.ceil(info.waffe!.magazin / 2); i.laden = 0;
  } else if (info.typ === 'muni') i.muni[d.art as 'muni_p'] += d.n;
  else if (info.typ === 'heil') {
    const k = d.art as 'verband' | 'medkit';
    const platz = MAX_HEIL[k] - i[k];
    if (platz <= 0) return { rest: d, abgelegt, gesagt: `${info.name}: Tasche voll` };
    const nimm = Math.min(platz, d.n);
    i[k] += nimm;
    if (d.n > nimm) rest = { ...d, n: d.n - nimm };
  } else if (info.typ === 'bau') {
    const platz = MAX_BRETTER - i.bretter;
    if (platz <= 0) return { rest: d, abgelegt, gesagt: 'Bretter: Hände voll' };
    const nimm = Math.min(platz, d.n);
    i.bretter += nimm;
    if (d.n > nimm) rest = { ...d, n: d.n - nimm };
  } else {
    if (i.rucksack.length >= i.platz) return { rest: d, abgelegt, gesagt: 'Rucksack voll' };
    i.rucksack.push(d.art);
    if (d.art === 'marke' && d.von) i.marken.push(d.von);
  }
  i.version++;
  return { rest, abgelegt, gesagt: info.name };
}

/** Alles, was ein Erledigter fallen lässt (Waffen, Munition, Rucksack, Marke) */
export function fallenLassen(i: Inventar, x: number, y: number, z: number, name: string, zufall: () => number): Ding[] {
  const aus: Ding[] = [];
  const leg = (art: Art, n: number, von?: string) => {
    const w = zufall() * Math.PI * 2, r = 0.4 + zufall() * 1.1;
    aus.push({ id: 0, art, n, x: x + Math.sin(w) * r, y: y + Math.cos(w) * r, z, von });
  };
  if (i.nah !== 'faust') leg(i.nah, 1);
  if (i.fern) leg(i.fern, i.magazin + 1);
  for (const m of ['muni_p', 'muni_s', 'muni_g'] as const) if (i.muni[m]) leg(m, i.muni[m]);
  if (i.verband) leg('verband', i.verband);
  if (i.medkit) leg('medkit', i.medkit);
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
  'laden:bicycle': [['brecheisen', 1]], 'laden:craft': [['brecheisen', 1]], 'amenity:police': [['pistole', 2], ['schrot', 1], ['muni_p', 3], ['muni_s', 2]],
  'amenity:pub': [['bargeld', 1], ['schrot', 0.15]], 'amenity:bar': [['bargeld', 1]], 'amenity:nightclub': [['bargeld', 2]],
  'laden:hairdresser': [['bargeld', 0.6]], 'laden:clothes': [['bargeld', 0.5]], 'laden:optician': [['elektronik', 0.6]], 'laden:hearing_aids': [['elektronik', 1]],
};
const UEBERALL: Tabelle = [
  ['konserve', 20], ['verband', 8], ['bargeld', 10], ['brecheisen', 5], ['machete', 2], ['muni_p', 6], ['muni_s', 3], ['muni_g', 2],
  ['pistole', 1.6], ['schrot', 0.8], ['gewehr', 0.5], ['elektronik', 3], ['medkit', 0.8], ['bretter', 9],
];

function waehle(t: Tabelle, zufall: () => number): Art {
  const s = t.reduce((a, [, g]) => a + g, 0);
  let r = zufall() * s;
  for (const [a, g] of t) { r -= g; if (r <= 0) return a; }
  return t[0][0];
}
const anzahlFuer = (a: Art, zufall: () => number) => {
  const s = DINGE[a].stapel;
  return DINGE[a].typ === 'muni' ? Math.max(2, Math.round(s! * (0.6 + zufall() * 0.8))) : DINGE[a].typ === 'bau' ? 2 : 1;
};

export interface Ort { p: [number, number]; art: string; name?: string }

/** Beute in Häusern je Kategorie (KAT aus haeuser.ts) */
const NACH_KAT: Tabelle[] = [
  /* Wohnung */ [['bretter', 1.6], ['konserve', 4], ['verband', 2], ['bargeld', 2], ['elektronik', 1.2], ['schmuck', 0.5], ['brecheisen', 0.8], ['machete', 0.3], ['muni_p', 0.35], ['muni_s', 0.2], ['muni_g', 0.12], ['pistole', 0.045], ['schrot', 0.035], ['gewehr', 0.03], ['medkit', 0.2], ['medizin', 0.6]],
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
  /* Laden */ [['bargeld', 1], ['elektronik', 0.5], ['brecheisen', 0.4], ['konserve', 1]],
  /* Büro */ [['elektronik', 2], ['bargeld', 1], ['verband', 1]],
  /* Bäcker */ [['konserve', 3], ['bargeld', 1]],
];
// Ratskeller (14) nutzt weiter die Wohnungstabelle; Broweg-Zentrale (15): gut ausgestattet
NACH_KAT[16] = NACH_KAT[4]; // Wirtshaus wie Gastro
NACH_KAT[15] = [['elektronik', 3], ['bargeld', 1], ['verband', 1.5], ['medkit', 0.5], ['muni_p', 0.6], ['pistole', 0.15]];

/** Häuser für die Beuteverteilung (Ausschnitt aus Haeuser) */
export interface HausQuelle {
  anzahl: number; art: ArrayLike<number>; boden: ArrayLike<number>;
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
      aus.push({ id: id++, art, n: anzahlFuer(art, zufall), x: p.x, y: p.y, z: haeuser.boden[h] + p.z, kisteBei: kb });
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
export const kisteDrehung = (n: number) => ((n >> 3) & 15) * (Math.PI / 8);
/** Höhe des Kastens (ohne Deckel) – Inhalt liegt nach dem Öffnen darin */
export const kisteHoehe = (n: number) => (kisteSorte(n) === 3 ? 2.0 : kisteKlein(n) ? 0.3 : 0.52); // Spind: Inhalt ×0,45 = Mittelboden

/** Lose Beute zu Kisten bündeln: je Kiste 1–4 Dinge, die nah beieinander liegen (gleiches Stockwerk); der Impfstoff-Koffer bleibt
 *  sichtbar liegen. drinnen(d): Kiste klein (auf Möbeln). Gibt die Kisten (Ding mit art 'kiste') samt Inhalt zurück. */
export function inKisten(dinge: Ding[], zufall: () => number, drinnen: (d: Ding) => boolean): { lose: Ding[]; kisten: { kiste: Ding; inhalt: Ding[] }[] } {
  const lose: Ding[] = [], kisten: { kiste: Ding; inhalt: Ding[] }[] = [];
  const offen = new Set<Ding>();
  const raster = new Map<number, Ding[]>(); const key = (x: number, y: number) => (Math.floor(x / 4) + 4096) * 8192 + Math.floor(y / 4) + 4096;
  for (const d of dinge) {
    if (d.art === 'koffer' || d.kisteBei === null) { lose.push(d); continue; }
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
export interface Ziel { art: 'z' | 's' | 'a'; id: number; x: number; y: number; z: number; team?: number; r?: number; h?: number }

/** Erstes Ziel auf einem Strahl (2,5D: Zylinder mit Radius r, Höhe ~1,9) */
export function strahlTreffer(welt: Grundrisse, x: number, y: number, z: number, w: number, weite: number, ziele: Iterable<Ziel>, r = 0.42, team = -1): { ziel: Ziel | null; ende: number } {
  const dx = Math.sin(w), dy = Math.cos(w);
  const frei = welt.strahl(x, y, x + dx * weite, y + dy * weite, z + 1.3, team) * weite;
  let best: Ziel | null = null, bt = frei;
  for (const q of ziele) {
    const ox = q.x - x, oy = q.y - y;
    const t = ox * dx + oy * dy;
    if (t <= 0.2 || t >= bt) continue;
    const quer = Math.abs(ox * dy - oy * dx);
    if (quer > (q.r ?? r) || Math.abs(q.z - z) > 2.2) continue;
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

export function heilenStarten(i: Inventar, leben: number, wunsch?: 'verband' | 'medkit'): boolean {
  if (i.heilen > 0 || leben >= 100) return false;
  const art = wunsch ? (i[wunsch] > 0 ? wunsch : null) : leben < 45 && i.medkit > 0 ? 'medkit' : i.verband > 0 ? 'verband' : i.medkit > 0 ? 'medkit' : null;
  if (!art) return false;
  i.heilArt = art; i.heilen = HEILEN[art].dauer; i.laden = 0; i.version++;
  return true;
}
export function heilenFertig(i: Inventar): number {
  const art = i.heilArt!;
  i[art]--; i.heilArt = null; i.version++;
  return HEILEN[art].plus;
}
