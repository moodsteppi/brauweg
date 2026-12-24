/**
 * Was beide Bots brauchen: Wege über Ebenen, Möbel, Leitern und Bauwerke, Deckung, Bauplätze, Zufall in Spannen.
 *
 * Rechnet nur mit der Sicht und den Karten aus arena.ts. Netz und Bauplätze hängen allein an diesen Karten und werden darum
 *   einmal je Programm gerechnet, beim ersten Gebrauch: eine Tafel, kein Zustand einer Runde. Was gebaut ist, kommt je Suche
 *   aus der Sicht dazu (bauKanten).
 */
import { BAUMASS, EBENE, FEST, INNEN, KLETTERSTELLEN, PLATTFORMEN, RAND, SIMS, flaecheUnter, grundriss, hoeheAuf, istFrei, istVerdeckt, liegtUeber, passt, richtungVon } from '../arena.js';
import { menschSchritt, neueLauffigur } from '../bewegung.js';
import type { BauOrt, BauwerkArt, BauwerkSicht, GrossTeil, KletterArt, Punkt, Punkt3, Umfeld, Viertel } from '../typen.js';
import { DT, KLETTERN, MENSCH, WIRKUNG } from '../werte.js';
import { WEGE, type Spanne } from './werte.js';

export const inSpanne = ([von, bis]: Spanne, zufall: number): number => von + (bis - von) * zufall;
/** Rechnet beim ersten Mal und merkt sich das Ergebnis. Nur für das, was allein aus der festen Arena folgt, nie für eine Runde. */
function einmal<T>(rechne: () => T): () => T {
  let wert: T | null = null;
  return () => (wert ??= rechne());
}
export const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);
const VIERTEL: readonly Viertel[] = [0, 1, 2, 3];

// ---------------------------------------------------------------- Das feste Netz

export type KantenArt = 'gehen' | 'springen' | 'fallen' | 'klettern' | 'rampe' | 'feder' | 'korb';
export interface NetzKante {
  nach: number;
  art: KantenArt;
  /** Sekunden mit freien Händen. */
  kosten: number;
  /** Klettern: woran, und so hoch. */
  stelle?: string;
  kletterArt?: KletterArt;
  hoch?: number;
  /** Mit Brett oder Ballon geht es nicht. */
  nurFrei?: boolean;
  /** In diese Richtung drückt er am Übergang; ohne Angabe zum Ziel hin. */
  richtung?: Punkt;
  bauwerk?: number;
}
export interface Knoten extends Punkt3 { nr: number; verdeckt: boolean; kanten: NetzKante[] }
export interface Netz { knoten: Knoten[]; zellen: number[][] }

const R = WEGE.raster, BREIT = Math.round((INNEN.x1 - INNEN.x0) / R), TIEF = Math.round((INNEN.z1 - INNEN.z0) / R);
const mitte = (i: number): number => (i + 0.5) * R;
const zelle = (v: number, n: number): number => Math.max(0, Math.min(n - 1, Math.floor(v / R)));
const OHNE: Umfeld = { flaechen: [], kletterstellen: [], voll: [], schuettelt: false };

/** Der Knoten, auf dem jemand hier steht, oder der nächste daneben auf derselben Höhe; -1, wenn keiner in der Nähe ist. */
export function knotenBei({ knoten, zellen }: Netz, p: Punkt3, umkreis = 3): number {
  const cx = zelle(p.x, BREIT), cz = zelle(p.z, TIEF);
  let beste = -1, wert = Infinity;
  for (let r = 0; r <= umkreis && (beste < 0 || r < 2); r++) {
    for (let i = cx - r; i <= cx + r; i++) for (let j = cz - r; j <= cz + r; j++) {
      if (Math.max(Math.abs(i - cx), Math.abs(j - cz)) !== r || i < 0 || j < 0 || i >= BREIT || j >= TIEF) continue;
      for (const nr of zellen[i * TIEF + j]!) {
        const k = knoten[nr]!, hoch = Math.abs(k.y - p.y);
        if (hoch > 0.6) continue;
        const w = weit(k, p) + hoch * 2;
        if (w < wert) { wert = w; beste = nr; }
      }
    }
  }
  return beste;
}

/** Springt von hier geradeaus und meldet, wo er oben ankommt. Mit denselben Regeln wie die echte Figur, darum stimmt es. */
function springeProbe(netz: Netz, von: Knoten, richtung: Punkt, haende: GrossTeil | null): { nach: number; dauer: number } | null {
  let f = { ...neueLauffigur(von), haende };
  for (let i = 1; i <= 28; i++) {
    f = menschSchritt(f, { ...richtung, springen: i < 4 }, OHNE, DT).figur;
    if (!f.amBoden || i < 3) continue;
    if (f.y < von.y - MENSCH.stufe) return null;
    const nach = knotenBei(netz, f, 1);
    return nach < 0 || nach === von.nr ? null : { nach, dauer: i * DT };
  }
  return null;
}

/** Auf dem Weg von a nach b griffe man von selbst in die Sprossen (bewegung.ts): Wer nur vorbeiwill, läuft außen herum. */
function geraetAnSprossen(a: Punkt3, b: Punkt3): boolean {
  const l = weit(a, b), n = Math.ceil(l / 0.12);
  return KLETTERSTELLEN.some((s) => {
    const zu = richtungVon(s.viertel), hin = ((b.x - a.x) * zu.x + (b.z - a.z) * zu.z) / l;
    if (Math.abs(a.y - s.y0) > 0.4 || Math.abs(hin) < 0.45) return false;
    for (let i = 0; i <= n; i++) {
      const dx = a.x + ((b.x - a.x) * i) / n - s.x, dz = a.z + ((b.z - a.z) * i) / n - s.z, tief = dx * zu.x + dz * zu.z;
      if (Math.abs(tief) <= KLETTERN.naehe && Math.abs(dx * zu.z - dz * zu.x) <= s.breite / 2 + 0.1 && tief * hin < 0) return true;
    }
    return false;
  });
}

function baueNetz(): Netz {
  const knoten: Knoten[] = [], zellen: number[][] = [], netz = { knoten, zellen };
  const flaechen = FEST.filter((f) => !f.id.startsWith('glas-') && f.id !== 'automat');
  for (let i = 0; i < BREIT; i++) for (let j = 0; j < TIEF; j++) {
    const x = mitte(i), z = mitte(j), hier: number[] = [];
    const hoehen = new Set(flaechen.filter((f) => liegtUeber(f, x, z)).map((f) => hoeheAuf(f, x, z)));
    for (const y of [...hoehen].sort((a, b) => a - b)) {
      if (!istFrei(x, y, z)) continue;
      hier.push(knoten.length);
      knoten.push({ nr: knoten.length, x, y, z, verdeckt: istVerdeckt(x, y, z), kanten: [] });
    }
    zellen.push(hier);
  }
  const an = (i: number, j: number, y: number): Knoten | undefined =>
    (i < 0 || j < 0 || i >= BREIT || j >= TIEF ? undefined : zellen[i * TIEF + j]!.map((n) => knoten[n]!).find((k) => Math.abs(k.y - y) <= MENSCH.stufe));
  for (const k of knoten) {
    const i = zelle(k.x, BREIT), j = zelle(k.z, TIEF);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      const n = an(i + dx, j + dz, k.y);
      // Schräg nur, wenn beide Seiten frei sind, sonst bliebe er an der Ecke hängen.
      if (n && (!dx || !dz || (an(i + dx, j, k.y) && an(i, j + dz, k.y))) && !geraetAnSprossen(k, n)) k.kanten.push({ nach: n.nr, art: 'gehen', kosten: (Math.hypot(dx, dz) * R) / MENSCH.tempo });
    }
    for (const v of VIERTEL) {
      const r = richtungVon(v);
      if (an(i + r.x, j + r.z, k.y)) continue;
      const springe = Array.from({ length: WEGE.sprungweite }, (_, n) => n + 1).some((n) => {
        const a = i + r.x * n, b = j + r.z * n;
        return a >= 0 && b >= 0 && a < BREIT && b < TIEF && zellen[a * TIEF + b]!.some((m) => knoten[m]!.y > k.y - MENSCH.stufe && knoten[m]!.y <= k.y + 1.6);
      });
      const frei = springe && springeProbe(netz, k, r, null);
      if (frei) k.kanten.push({ nach: frei.nach, art: 'springen', kosten: frei.dauer + WEGE.springen, richtung: r, nurFrei: springeProbe(netz, k, r, 'brett')?.nach !== frei.nach });
      for (const n of [1, 2]) {
        const x = k.x + r.x * n * R, z = k.z + r.z * n * R;
        if (!istFrei(x, k.y, z)) break;
        const boden = flaecheUnter(x, z, k.y)!, tief = k.y - boden.y, unten = tief > MENSCH.stufe ? an(i + r.x * n, j + r.z * n, boden.y) : undefined;
        if (!unten || !istFrei(x, k.y - 0.3, z)) continue;
        k.kanten.push({ nach: unten.nr, art: 'fallen', kosten: (n * R) / MENSCH.tempo + Math.sqrt((2 * tief) / MENSCH.schwerkraft) + WEGE.fallen + (tief > MENSCH.fallHart ? WEGE.hart : 0), richtung: r });
        break;
      }
    }
  }
  for (const s of KLETTERSTELLEN) {
    const kante = kletterKante(netz, s, s.art, s.id, s.y1 - s.y0);
    if (kante) knoten[kante.von]!.kanten.push(kante.kante);
  }
  return netz;
}
export const netz = einmal(baueNetz);

/** Vom Fuß einer Leiter, eines Netzes oder Seils hinauf auf die Fläche dahinter. */
function kletterKante(n: Netz, ort: Punkt & { viertel: Viertel; y0: number; y1: number }, art: KletterArt, stelle: string, hoch: number): { von: number; kante: NetzKante } | null {
  const zu = richtungVon(ort.viertel);
  const von = knotenBei(n, { x: ort.x - zu.x * 0.4, y: ort.y0, z: ort.z - zu.z * 0.4 }, 2), nach = knotenBei(n, { x: ort.x + zu.x * KLETTERN.dahinter, y: ort.y1, z: ort.z + zu.z * KLETTERN.dahinter }, 2);
  if (von < 0 || nach < 0) return null;
  // Unter der Plattform steht man hinter den Sprossen und läuft andersherum auf sie zu; oben steigt man trotzdem richtig aus.
  const k = n.knoten[von]!, dahinter = (k.x - ort.x) * zu.x + (k.z - ort.z) * zu.z > 0;
  return { von, kante: { nach, art: 'klettern', kosten: WEGE.klettern + hoch / KLETTERN.tempo[art], stelle, kletterArt: art, hoch, nurFrei: KLETTERN.tempoGross[art] === 0, richtung: dahinter ? { x: -zu.x, z: -zu.z } : zu } };
}

// ---------------------------------------------------------------- Was gebaut ist

/** Fuß und Ziel jedes Bauwerks, das hinaufführt, dazu die Knoten, die eine Rampe verstellt. */
export function bauKanten(n: Netz, bauwerke: readonly BauwerkSicht[], zeit: number): { kanten: Map<number, NetzKante[]>; verstellt: ReadonlySet<number> } {
  const kanten = new Map<number, NetzKante[]>(), verstellt = new Set<number>();
  const dazu = (von: number, kante: NetzKante): void => { if (von >= 0 && kante.nach >= 0) kanten.set(von, [...(kanten.get(von) ?? []), kante]); };
  for (const b of bauwerke) {
    const { ort } = b, vor = richtungVon(ort.viertel), oben = ort.y + ort.hoehe;
    const an = (weite: number, y: number, r = vor): number => knotenBei(n, { x: ort.x + r.x * weite, y, z: ort.z + r.z * weite }, 2);
    if (b.art === 'leiter' || b.art === 'hakenseil') {
      const k = kletterKante(n, { x: ort.x, z: ort.z, viertel: ort.viertel, y0: ort.y, y1: oben }, b.art === 'leiter' ? 'leiter' : 'seil', `bauwerk-${b.id}`, ort.hoehe);
      if (k) dazu(k.von, { ...k.kante, bauwerk: b.id });
    } else if (b.art === 'rampe') {
      const l = BAUMASS.rampe.laengs;
      dazu(an(-l - 0.35, ort.y), { nach: an(0.5, oben), art: 'rampe', kosten: (l + 0.8) / MENSCH.tempo, richtung: vor, bauwerk: b.id });
      const r = grundriss('rampe', ort);
      for (const k of n.knoten) {
        if (k.y > ort.y - 0.1 && k.y < oben - 0.1 && Math.abs(k.x - r.x) < r.b / 2 + MENSCH.radius && Math.abs(k.z - r.z) < r.t / 2 + MENSCH.radius) verstellt.add(k.nr);
      }
    } else if (b.art === 'sprungfeder') {
      // Die Feder wirft senkrecht; wohin, bestimmt der Lauf. Lohnend ist nur eine Fläche, die sonst zu hoch wäre.
      for (const v of VIERTEL) {
        const r = richtungVon(v);
        for (const weite of [0.75, 1.1]) {
          const x = ort.x + r.x * weite, z = ort.z + r.z * weite, f = flaecheUnter(x, z, ort.y + WIRKUNG.sprungfeder.hoehe), hoch = (f?.y ?? 0) - ort.y;
          if (!f || hoch < 1.7 || !istFrei(x, f.y, z)) continue;
          dazu(an(-0.95, ort.y, r), { nach: knotenBei(n, { x, y: f.y, z }, 1), art: 'feder', kosten: 1.6 + Math.max(0, b.pauseBis - zeit), richtung: r, bauwerk: b.id });
          break;
        }
      }
    } else if (b.art === 'ballonkorb' && b.hub < 0.3) {
      dazu(an(0, ort.y), { nach: an(BAUMASS.ballonkorb.laengs / 2 + 0.3, RAND.y), art: 'korb', kosten: 0.8 + ort.hoehe / WIRKUNG.ballonkorb.tempo, richtung: vor, bauwerk: b.id });
    }
  }
  return { kanten, verstellt };
}

// ---------------------------------------------------------------- Suchen

export interface Suche {
  start: number;
  traegt: boolean;
  bau: ReturnType<typeof bauKanten>;
  /** Kletterstellen, an denen kein Platz mehr ist. */
  voll: readonly string[];
  /** Übergänge, die eben nicht klappten, als `von>nach`. */
  gesperrt: ReadonlySet<string>;
  /** Hier hängt die Hand: offenes Gelände darunter wird teuer. */
  hand: Punkt | null;
}
export interface Karte { dauer: Float64Array; ueber: (NetzKante | null)[]; von: Int32Array }
export const kennung = (von: number, nach: number): string => `${von}>${nach}`;

/** Wie lange es von hier zu jedem Knoten dauert (Dijkstra). Eine Suche beantwortet damit alle Fragen einer Entscheidung. */
export function sucheWege(n: Netz, s: Suche): Karte {
  const { knoten } = n, dauer = new Float64Array(knoten.length).fill(Infinity), von = new Int32Array(knoten.length).fill(-1);
  const ueber: (NetzKante | null)[] = new Array<NetzKante | null>(knoten.length).fill(null), fertig = new Uint8Array(knoten.length);
  const haufen: number[] = [], werte: number[] = [];
  const rein = (nr: number, w: number): void => {
    let i = haufen.length;
    while (i > 0) { const e = (i - 1) >> 1; if (werte[e]! <= w) break; haufen[i] = haufen[e]!; werte[i] = werte[e]!; i = e; }
    haufen[i] = nr; werte[i] = w;
  };
  const raus = (): number => {
    const oben = haufen[0]!, nr = haufen.pop()!, w = werte.pop()!, l = haufen.length;
    if (l > 0) {
      let i = 0;
      for (;;) { let k = 2 * i + 1; if (k >= l) break; if (k + 1 < l && werte[k + 1]! < werte[k]!) k++; if (werte[k]! >= w) break; haufen[i] = haufen[k]!; werte[i] = werte[k]!; i = k; }
      haufen[i] = nr; werte[i] = w;
    }
    return oben;
  };
  if (s.start < 0) return { dauer, ueber, von };
  dauer[s.start] = 0;
  rein(s.start, 0);
  const bremse = s.traegt ? MENSCH.tempo / MENSCH.tempoGross : 1;
  while (haufen.length) {
    const nr = raus();
    if (fertig[nr]) continue;
    fertig[nr] = 1;
    const hier = dauer[nr]!, gebaut = s.bau.kanten.get(nr);
    for (const liste of gebaut ? [knoten[nr]!.kanten, gebaut] : [knoten[nr]!.kanten]) for (const k of liste) {
      if (fertig[k.nach] || s.bau.verstellt.has(k.nach)) continue;
      let w = k.kosten;
      if (k.art !== 'gehen') {
        if ((s.traegt && k.nurFrei) || (k.stelle && s.voll.includes(k.stelle)) || (s.gesperrt.size > 0 && s.gesperrt.has(kennung(nr, k.nach)))) continue;
        if (s.traegt && k.kletterArt) w = WEGE.klettern + k.hoch! / KLETTERN.tempoGross[k.kletterArt];
      } else {
        w *= bremse;
        const z = knoten[k.nach]!;
        if (!z.verdeckt) { w *= WEGE.offen; if (s.hand && Math.abs(z.x - s.hand.x) < 2.5 && Math.abs(z.z - s.hand.z) < 2.5) w *= 3; }
      }
      if (hier + w >= dauer[k.nach]!) continue;
      dauer[k.nach] = hier + w; von[k.nach] = nr; ueber[k.nach] = k;
      rein(k.nach, hier + w);
    }
  }
  return { dauer, ueber, von };
}

export interface Wegstueck { von: number; kante: NetzKante }
/** Der Weg dorthin, Stück für Stück; leer, wenn es keinen gibt oder er schon da ist. */
export function wegNach({ ueber, von }: Karte, ziel: number): Wegstueck[] {
  const weg: Wegstueck[] = [];
  for (let n = ziel; n >= 0 && ueber[n]; n = von[n]!) weg.push({ von: von[n]!, kante: ueber[n]! });
  return weg.reverse();
}

/** Kommt man von hier geradeaus dorthin, ohne von der Fläche zu treten oder anzustoßen? */
export function geradeFrei({ knoten, zellen }: Netz, a: Punkt3, b: Punkt3, verstellt: ReadonlySet<number>): boolean {
  if (geraetAnSprossen(a, b)) return false;
  const n = Math.ceil(weit(a, b) / (R / 2));
  for (let i = 1; i < n; i++) {
    const x = a.x + ((b.x - a.x) * i) / n, z = a.z + ((b.z - a.z) * i) / n;
    if (!zellen[zelle(x, BREIT) * TIEF + zelle(z, TIEF)]!.some((m) => Math.abs(knoten[m]!.y - b.y) < 0.1 && !verstellt.has(m)) || !istFrei(x, b.y, z)) return false;
  }
  return true;
}

// ---------------------------------------------------------------- Bauplätze zum Rand

/** Damit baut man sich hinaus. Lampe und Dach helfen dabei nur. */
export const HINAUS = ['leiter', 'hakenseil', 'sprungfeder', 'rampe', 'ballonkorb'] as const satisfies readonly BauwerkArt[];
export type HinausArt = (typeof HINAUS)[number];
export interface Bauplatz { art: HinausArt; ort: BauOrt; /** Hier steht, wer daran arbeitet. */ knoten: number }

const mm = (v: number): number => Math.round(v * 1000) / 1000;
function baueBauplaetze(n: Netz): Bauplatz[] {
  const plaetze: Bauplatz[] = [];
  // Wer sonst eine Leiter hinauf- oder herunterkommt, braucht dort Platz; bauen.ts lehnt solche Stellen ab.
  const amAufstieg = (art: BauwerkArt, ort: BauOrt): boolean => KLETTERSTELLEN.some((s) => {
    const zu = richtungVon(s.viertel), g = grundriss(art, ort), nah = (y: number, w: number): boolean =>
      Math.abs(ort.y - y) < 0.5 && Math.abs(s.x + zu.x * w - g.x) < g.b / 2 + 0.5 && Math.abs(s.z + zu.z * w - g.z) < g.t / 2 + 0.5;
    return nah(s.y0, -0.25) || nah(s.y1, KLETTERN.dahinter);
  });
  for (const s of SIMS) for (const v of VIERTEL) {
    const vor = richtungVon(v), tiefe = vor.x ? s.b : s.t, breite = vor.x ? s.t : s.b;
    // Nur vom Inneren her auf den Sims zu.
    if (tiefe > 1 || (vor.x || vor.z) > 0 !== (vor.x ? s.x > 12 : s.z > 6)) continue;
    for (const art of HINAUS) {
      const davor = art === 'ballonkorb' ? BAUMASS.ballonkorb.laengs / 2 : art === 'sprungfeder' ? BAUMASS.sprungfeder.laengs / 2 + 0.1 : KLETTERN.dahinter + MENSCH.radius - tiefe;
      for (let q = -breite / 2 + 0.75; q <= breite / 2 - 0.75; q += 0.5) {
        const x = mm(s.x - vor.x * (tiefe / 2 + davor) + (vor.x ? 0 : q)), z = mm(s.z - vor.z * (tiefe / 2 + davor) + (vor.x ? q : 0));
        for (let y = 7.4, f = flaecheUnter(x, z, y); f; y = f.y - 0.1, f = flaecheUnter(x, z, y)) {
          const hoehe = mm(RAND.y - f.y), ort: BauOrt = { x, y: f.y, z, viertel: v, hoehe: art === 'sprungfeder' ? 0 : hoehe };
          if (art === 'sprungfeder' ? hoehe > 2.6 : hoehe > BAUMASS[art].hoch) break;
          const knoten = knotenBei(n, { x: x - vor.x * 0.8, y: f.y, z: z - vor.z * 0.8 }, 2);
          if (knoten >= 0 && passt(art, ort) && !amAufstieg(art, ort)) plaetze.push({ art, ort, knoten });
        }
      }
    }
  }
  // Rampen zwischen den Ebenen: Sie nehmen auf, was sich in den Taschen staut, und sind danach ein Weg mehr nach oben.
  for (const e of PLATTFORMEN) for (const v of VIERTEL) {
    const vor = richtungVon(v), [tiefe, breite] = vor.x ? [e.b, e.t] : [e.t, e.b];
    for (let q = -breite / 2 + 0.75; q <= breite / 2 - 0.75; q += 0.5) {
      const ort: BauOrt = { x: mm(e.x - (vor.x * tiefe) / 2 + (vor.x ? 0 : q)), y: e.y - EBENE.e1, z: mm(e.z - (vor.z * tiefe) / 2 + (vor.x ? q : 0)), viertel: v, hoehe: EBENE.e1 };
      // Nicht am unteren Ende: Bis zur Kante wären es dort fast vier Meter, und bauen.ts lehnt alles ab dreieinhalb als zu weit ab.
      const knoten = knotenBei(n, { x: ort.x - vor.x * 2.6, y: ort.y, z: ort.z - vor.z * 2.6 }, 2);
      if (knoten >= 0 && passt('rampe', ort) && !amAufstieg('rampe', ort)) plaetze.push({ art: 'rampe', ort, knoten });
    }
  }
  return plaetze;
}
export const bauplaetze = einmal((): readonly Bauplatz[] => baueBauplaetze(netz()));

// ---------------------------------------------------------------- Das Alien muss weg

/** Was die Bots von Abschnitt 8a lesen: die Stufe, und nur beim Alien selbst das Minispiel. */
export interface Pflichtblick {
  stufe: 'ruf' | 'geht' | 'weg' | 'kommt';
  eigen?: { seit: number; nr: number; sperre: number; fertig: boolean; aufgabe: Spielblick | null };
}
export type Spielblick =
  | { art: 'kessel'; becher: { von: number; bis: number; tempo: number } | null; voll: number; anzahl: number; haeltSeit: number | null }
  | { art: 'fliege'; x: number; y: number; runde: number; anzahl: number; umkreis: number }
  | { art: 'suppe'; runden: number; anzahl: number; hast: number }
  | { art: 'kabel'; kabel: { farbe: string; form: string }[]; stecker: { farbe: string; form: string }[]; verbunden: (number | null)[] }
  | { art: 'socken'; socken: { farbe: string; muster: string; weg: boolean }[] };
/**
 * Bewusst mit eigenem, engem Typ: Der Bot hängt nur an den Feldern, die er liest. Steht das Feld (noch) nicht in der Sicht,
 * ist das Alien eben immer da.
 */
export const pflichtVon = (alien: object): Pflichtblick | null => (alien as { pflicht?: Pflichtblick | null }).pflicht ?? null;
