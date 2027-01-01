/**
 * Das Mauerwerk der Garage: große, unregelmäßige Bruchsteine mit gebrochenen Kanten, dazwischen tiefe Fugen, hier und da ein lockerer Stein, eine Nische, eine Stelle aus Ziegeln
 * und lange Risse, die durch die Steine hindurch in die Wand gehen. Alles ist gebaut, nicht gemalt; nur Poren, Kratzer und Schraffur kommen aus dem Muster (stil-haus.ts).
 *
 * Kein Stein steht vor der Wandfläche des Kerns: Sie ist die vorderste Ebene, und das Mauerwerk liegt dahinter. So steckt keine Figur und keine Kamera darin, was an der Wand
 * hängt, sitzt auf den Steinen, und was die Wand wegblendet (jagd/freiblick.ts), nimmt sie im Ganzen mit.
 *
 * Erst der Plan (`steinplan`: Vielecke und Tiefen, ohne Bild), dann der Bau (`baueSteinwand`). Türen, Klappen und Tore sind Rechtecke in einer Liste, den `Aussparungen`: Wer
 * eines dazuschreibt, bekommt dort ein Loch mit glatten Steinen darum herum. In den Zimmern ist das die Liste OEFFNUNGEN (zimmer.ts).
 */
import type { Matrix4 } from 'three';

import { GARAGE_MASS as GARAGE } from '@brauweg/schuhkarton-kern/jagd/garagenplan';

import { lage, wuerfel, type Anstrich, type Bastler, type P2 } from '../../modelle/stil-haus';
import { SCHNITT, type Abteil } from './formen';

export type Himmel = 'nord' | 'sued' | 'west' | 'ost';
type P3 = readonly [number, number, number];
/** Ein Rechteck in der Wand, das frei bleibt: `a` bis `b` längs, von links gemessen, wenn man davorsteht. */
export interface Aussparung { a: number; b: number; unten: number; oben: number }

const G = GARAGE, R = Math.PI / 2;
/**
 * Tiefen hinter der Wandfläche. `vorn`: So nah kommt ihr ein Stein höchstens. `stein`: Weiter zurück liegt keiner. `fuge`: der Grund der Fugen. Er darf nicht tiefer liegen, sonst
 * gehörte die Mitte der Wand für den freien Blick schon zur Fassade (INNEN_AB in freiblick.ts). `nische`: wo ein Stein fehlt; dahinter kommt nach 0,6 m die Fassade.
 */
export const TIEFEN = { vorn: 0.004, stein: 0.16, fuge: 0.3, nische: 0.46 } as const;
/** Der Fuß, der auch für das Alien stehen bleibt: Dahinter steigt gleich die Böschung an (raender in garage.ts), also liegt der Grund der Fugen dort flacher. */
const FUSS = { ab: 0.47, unten: 0.11, oben: 0.28 } as const;
/** So weit laufen die Steine in den Ecken hinter die andere Wand: Dort stecken sie ineinander wie gemauert, und man sieht nirgends hindurch. */
const UEBER = 0.24;
/** In der Höhe zählt ein Abstand so viel mehr als längs: Davon liegen die Steine, statt wie Waben zu stehen. */
const LIEGEND = 1.75;

/** Vor eine Wand der Garage gestellt: x nach rechts, die Wand bei z = 0. Dieselben Maße nimmt `seite` in zimmer.ts. */
export const vorWand = (h: Himmel): Matrix4 => ({ nord: () => lage(G.x0, 0, G.z0), sued: () => lage(G.x1, 0, G.z1, Math.PI), west: () => lage(G.x0, 0, G.z1, R), ost: () => lage(G.x1, 0, G.z0, -R) })[h]();
/** Von der Koordinate der Welt (x an Nord und Süd, z an West und Ost) zur Länge an der Wand. */
export const laengs = (h: Himmel, w: number): number => (h === 'nord' ? w - G.x0 : h === 'sued' ? G.x1 - w : h === 'west' ? G.z1 - w : w - G.z0);

// ---------------------------------------------------------------- Was wo ist, in den Koordinaten der Welt

/** Hinter allem, was an der Wand hängt oder an sie stößt, liegen glatte Steine dicht an der Fläche: Mitte, Höhe, halbe Breite, halbe Höhe. */
const BEHANG: Readonly<Record<Himmel, readonly (readonly [w: number, y: number, hb: number, hh: number])[]>> = {
  nord: [[53.05, 1.7, 0.6, 0.7], [49.9, 6.1, 2.3, 1.75], [45.4, 8.4, 1.6, 0.9], [62.3, 6.4, 0.95, 1.1], [62.3, 9.6, 0.5, 2]],
  sued: [[55.6, 7.2, 2.6, 0.8], [45.4, 8.8, 2.5, 0.8], [44.9, 3.4, 0.7, 0.8], [47.6, 4.7, 0.4, 0.6], [41.4, 2.9, 1.5, 0.2], [44.9, 4.2, 1.5, 0.2], [48.6, 5.4, 1.7, 0.2], [62.85, 10.4, 1.1, 0.2], [50.15, 9.2, 2.15, 2.7]],
  west: [[59.4, 7.4, 2.4, 0.6], [60.4, 4.7, 0.95, 0.95], [55.6, 5.2, 1.1, 1.6], [61.2, 11.55, 0.9, 0.6], [52.6, 11.7, 4.4, 0.2], [60.1, 10.6, 2.6, 0.2]],
  ost: [[50.85, 0.45, 0.75, 0.5], [58.5, 7.2, 3.4, 1.6], [60.9, 3.9, 1, 1.4], [60.9, 11.55, 1.1, 0.6], [57, 3.95, 0.8, 0.8], [56.6, 4.7, 1.7, 0.2]],
};
/** Hier hat jemand das Loch mit Ziegeln geflickt: Mitte und halbe Maße. */
const ZIEGEL: Readonly<Record<Himmel, readonly (readonly [w: number, y: number, hb: number, hh: number])[]>> = {
  nord: [[41.6, 10.3, 1.6, 1.1]], sued: [[61, 9, 1.5, 1.2], [45.6, 6.6, 1.5, 0.9]], west: [[54.9, 9.5, 1.6, 1.1]], ost: [[57.4, 10.6, 1.4, 1.1]],
};
/** Hier fehlt ein Stein ganz. */
const NISCHEN: Readonly<Record<Himmel, readonly (readonly [w: number, y: number])[]>> = { nord: [[52.2, 9.7], [39.4, 8.2]], sued: [[58.9, 5.2], [42.3, 10.9], [51.2, 3.6]], west: [[52, 7.2], [57.6, 3]], ost: [[56.1, 2.6]] };
/** Und hier sitzt einer locker. */
const LOCKER: Readonly<Record<Himmel, readonly (readonly [w: number, y: number])[]>> = { nord: [[48, 10.6], [60.8, 9.2]], sued: [[57.2, 10.2], [47, 6.9], [60, 3.4]], west: [[50.2, 9.6], [53, 4]], ost: [[59.4, 10.3]] };
/** Ein Riss: sein Weg durch die Wand, wie weit er in der Mitte klafft, und ob er an den Enden ausläuft oder (`ab`) aus einem anderen kommt. */
interface Riss { weg: readonly P2[]; weit: number; ab?: true }
export const RISSE: Readonly<Record<Himmel, readonly Riss[]>> = {
  nord: [{ weg: [[53.5, 12.7], [52.8, 10.9], [53.3, 9.1], [52.5, 7.9]], weit: 0.3 }, { weg: [[52.9, 10.8], [51.2, 11.2], [50.2, 12.5]], weit: 0.13, ab: true }, { weg: [[43.4, 3.2], [42.6, 5.2], [43.1, 7], [41.9, 8.8]], weit: 0.26 }, { weg: [[42.9, 6.2], [41.3, 6.9], [40.6, 8.2]], weit: 0.11, ab: true }],
  sued: [{ weg: [[53.6, 1.4], [52.5, 3.4], [53.1, 5.4], [52.55, 7.2], [52.95, 9.1], [52.3, 10.9], [52.8, 12.6]], weit: 0.42 }, { weg: [[52.8, 8.6], [53.8, 9.4], [54.6, 11], [56, 11.9]], weit: 0.2, ab: true }, { weg: [[52.9, 5], [51.7, 5.8], [51.2, 7]], weit: 0.13, ab: true }, { weg: [[60.7, 7.6], [59.4, 6.3], [59.8, 4.7], [58.6, 3.2]], weit: 0.18 }],
  west: [{ weg: [[57.5, 12.6], [57, 10.6], [57.7, 8.8], [56.9, 7.4], [57.5, 5.4], [57.2, 3.8]], weit: 0.36 }, { weg: [[57.4, 9.4], [55.9, 8], [54.2, 7.6], [53.1, 6.2]], weit: 0.17, ab: true }],
  ost: [{ weg: [[55.2, 12.6], [55.8, 11], [55.3, 9.6], [55.7, 9]], weit: 0.17 }, { weg: [[62.6, 9.9], [62.2, 7.4], [62.8, 5.2], [62.1, 2.8]], weit: 0.3 }],
};
/** Mit Kreide auf die glatten Steine gemalt: was, wo und wie groß. */
type Bild = 'planet' | 'untertasse' | 'rechnung' | 'sterne' | 'pfeil' | 'striche';
export const KREIDE: Readonly<Record<Himmel, readonly (readonly [Bild, w: number, y: number, g: number])[]>> = {
  nord: [['untertasse', 48.9, 9.9, 1.2], ['sterne', 38.6, 11.2, 1], ['rechnung', 60.6, 11.2, 1]],
  sued: [['rechnung', 57.3, 4.6, 1.1], ['planet', 58.1, 10.8, 1.2], ['sterne', 54.9, 4.9, 0.9], ['striche', 40.2, 7.4, 1], ['pfeil', 45.9, 10.9, 1.1]],
  west: [['planet', 50.4, 7.4, 1.2], ['sterne', 48.6, 5, 0.9]],
  ost: [['sterne', 59.1, 9.8, 0.9]],
};
/**
 * Hinter den gesprühten Spinnen (steinspinne.ts) liegen wenige große, ebene Platten dicht an dicht: Mitte, halbe Breite und Höhe, und wie sehr eine ihre Nachbarn zurückdrängt.
 * An der Südwand sind es vier Reihen, und ihre Fugen laufen zwischen zwei Zeilen: unter dem Leib, unter den Ansätzen der Beine und darüber. `BILDER` ist der Platz für das ganze Bild.
 * Was darin liegt, hat überall dieselbe Tiefe, denn zwischen Stein und Farbe liegt noch ein Hauch dunkle Grundierung.
 */
const PLATTEN: Partial<Record<Himmel, readonly (readonly [w: number, y: number, hb: number, hh: number, g: number])[]>> = {
  nord: [[53.05, 1.66, 0.5, 0.6, 0.4]],
  sued: [
    [52.3, 12.1, 0.7, 0.4, 0.4], [50.3, 12.1, 0.7, 0.4, 0.4], [48.4, 12.1, 0.7, 0.4, 0.4], [52.54, 10.35, 0.5, 0.5, 0.4], [50.3, 10.35, 0.7, 0.5, 0.4], [46.92, 10.35, 1.2, 0.55, 0.4],
    [53.8, 9.04, 0.3, 0.4, 0.4], [50.3, 9.04, 0.75, 0.5, 0.4], [47.7, 9.04, 0.7, 0.5, 0.4], [52.2, 7.3, 0.6, 0.5, 3.4], [50.3, 7.3, 0.7, 0.5, 3.4], [48.68, 7.3, 0.6, 0.5, 3.4],
  ],
};
const BILDER: Partial<Record<Himmel, readonly [w: number, y: number, hb: number, hh: number]>> = { nord: [53.05, 1.66, 0.62, 0.76], sued: [50.15, 9.2, 2.4, 2.9] };
export const PLATTENTIEFE = 0.02;
/** So viel Platz braucht ein Bild auf glatten Steinen, halbe Breite und Höhe bei Größe 1. */
const BILDMASS: Readonly<Record<Bild, P2>> = { planet: [1.1, 0.8], untertasse: [1.1, 1], rechnung: [1.3, 0.7], sterne: [0.9, 0.7], pfeil: [1.1, 0.7], striche: [2.1, 1.1] };

/** Kühles Violettgrau, je Stein leicht verschieden: Figuren und Schilder sollen davor lesbar bleiben. */
const TOENE = ['#a59eb6', '#aea8bf', '#9c95ae', '#b6b0c6', '#9690aa', '#a8a4c0', '#aca2b4', '#9da0b8'] as const;
const FUGE = '#5a516e', LOCH = '#2b2539', TUSCHE = '#443b58';
const LEHM = ['#bd918e', '#c79f96', '#b08388', '#cba8a0'] as const;

// ---------------------------------------------------------------- Vielecke

/**
 * Eine Ecke und die Kante, die hier beginnt. `ab` und `bis`: So weit bleibt der Stein an ihrem Anfang und an ihrem Ende von ihr zurück. `fase`: wie breit sie gebrochen ist (0 bis 1).
 * `naht`: Dahinter geht derselbe Stein weiter. Gewölbt müssen alle Stücke sein, ein Riss mit einem Knick teilt seinen Stein deshalb auch quer, und diese Naht sieht man nicht.
 */
interface Ecke { x: number; y: number; ab: number; bis: number; fase: number; naht: boolean }
const mische = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Behält, wo a·x + b·y ≤ c gilt. Die neue Kante bleibt überall um `weg` zurück. */
function schneide(p: readonly Ecke[], a: number, b: number, c: number, weg: (x: number, y: number) => number, fase = 0.5, naht = false): Ecke[] {
  const aus: Ecke[] = [];
  let auf: Ecke | null = null, zu: P2 | null = null;
  for (let i = 0; i < p.length; i++) {
    const e = p[i]!, f = p[(i + 1) % p.length]!, de = c - a * e.x - b * e.y, df = c - a * f.x - b * f.y, t = de / (de - df);
    if (de >= 0 && df >= 0) aus.push({ ...e });
    else if (de >= 0) { const x = mische(e.x, f.x, t), y = mische(e.y, f.y, t); aus.push({ ...e, bis: mische(e.ab, e.bis, t) }); aus.push((auf = { x, y, ab: weg(x, y), bis: 0, fase, naht })); }
    else if (df >= 0) { const x = mische(e.x, f.x, t), y = mische(e.y, f.y, t); zu = [x, y]; aus.push({ ...e, x, y, ab: mische(e.ab, e.bis, t) }); }
  }
  if (auf && zu) auf.bis = weg(...zu);
  return aus.length > 2 ? aus : [];
}
export const inhalt = (p: readonly { x: number; y: number }[]): number => p.reduce((s, e, i) => { const f = p[(i + 1) % p.length]!; return s + (e.x * f.y - f.x * e.y) / 2; }, 0);
const mitte = (p: readonly { x: number; y: number }[]): { x: number; y: number } => ({ x: p.reduce((s, e) => s + e.x, 0) / p.length, y: p.reduce((s, e) => s + e.y, 0) / p.length });
/** Liegt der Punkt in dem gewölbten Vieleck? */
const drin = (p: readonly { x: number; y: number }[], x: number, y: number): boolean => p.every((e, i) => { const f = p[(i + 1) % p.length]!; return (f.x - e.x) * (y - e.y) - (f.y - e.y) * (x - e.x) >= 0; });
const kasten = (x0: number, y0: number, x1: number, y1: number, weg: readonly [unten: number, rechts: number, oben: number, links: number]): Ecke[] => ([[x0, y0, weg[0]], [x1, y0, weg[1]], [x1, y1, weg[2]], [x0, y1, weg[3]]] as const).map(([x, y, w]) => ({ x, y, ab: w, bis: w, fase: 0.5, naht: false }));

/** Der Umriss des Steins in seinem Feld: jede Kante um ihren Abstand hereingerückt, ohne Zacken und ohne Ecken, die man nicht sieht. An einer Naht bleibt jede Ecke, wo sie ist: Drüben sitzt dieselbe. */
function hereingerueckt(p: readonly Ecke[], kurz: number): Ecke[] {
  let q: Ecke[] = p.map((e) => ({ ...e }));
  for (let i = 0; i < p.length; i++) {
    const e = p[i]!, f = p[(i + 1) % p.length]!, l = Math.hypot(f.x - e.x, f.y - e.y);
    if (l < 1e-6 || e.naht) continue;
    const nx = -(f.y - e.y) / l, ny = (f.x - e.x) / l, ax = e.x + nx * e.ab, ay = e.y + ny * e.ab, bx = f.x + nx * e.bis, by = f.y + ny * e.bis, m = Math.hypot(bx - ax, by - ay) || 1, a = (by - ay) / m, b = -(bx - ax) / m;
    q = schneide(q, a, b, a * ax + b * ay, () => 0, e.fase);
    if (!q.length) return [];
  }
  // Ecken, die dicht beieinander sitzen, fallen zusammen; fast gerade verschwinden.
  for (let fertig = false; !fertig && q.length > 3; ) {
    fertig = true;
    for (let i = 0; i < q.length; i++) {
      const n = q.length, v = q[(i + n - 1) % n]!, e = q[i]!, f = q[(i + 1) % n]!, l = Math.hypot(f.x - e.x, f.y - e.y), m = Math.hypot(e.x - v.x, e.y - v.y), fest = v.naht || e.naht, drueben = f.naht;
      if (l < (fest || drueben ? 0.04 : kurz) && !e.naht) { const o = fest ? e : drueben ? f : { x: (e.x + f.x) / 2, y: (e.y + f.y) / 2 }; q = q.filter((c) => c !== e).map((c) => (c === f ? { ...f, x: o.x, y: o.y } : c)); fertig = false; break; }
      if (!fest && Math.abs((e.x - v.x) * (f.y - e.y) - (e.y - v.y) * (f.x - e.x)) < 0.05 * l * m) { q = q.filter((c) => c !== e); fertig = false; break; }
    }
  }
  return q;
}
/** Jede Kante um ihr Maß verschoben, positiv nach innen; `null`, wenn eine dabei umschlägt. Ecke bleibt Ecke, damit sich zwei Ringe verbinden lassen. */
function versetzt(p: readonly P2[], um: readonly number[]): P2[] | null {
  const n = p.length, g = p.map((e, i) => { const f = p[(i + 1) % n]!, l = Math.hypot(f[0] - e[0], f[1] - e[1]), a = (f[1] - e[1]) / l, b = -(f[0] - e[0]) / l; return { a, b, c: a * e[0] + b * e[1] - um[i]! }; });
  const aus = p.map((_, i): P2 => { const u = g[(i + n - 1) % n]!, v = g[i]!, d = u.a * v.b - v.a * u.b; return [(u.c * v.b - v.c * u.b) / d, (u.a * v.c - v.a * u.c) / d]; });
  return aus.every((e, i) => { const f = aus[(i + 1) % n]!, { a, b } = g[i]!; return (f[0] - e[0]) * -b + (f[1] - e[1]) * a > 0.03; }) ? aus : null;
}

// ---------------------------------------------------------------- Der Plan

type Art = 'stein' | 'nische' | 'ziegel';
interface Feld { ecken: Ecke[]; art: Art; glatt: boolean; ton: number; tief: number; kippt: P2; locker: boolean; /** Am Rand einer Aussparung. */ rand: boolean; muster: P2; gebrochen: boolean; /** Darauf ist gesprüht. */ bild: boolean; /** Mitte und Höhe des ganzen Steins: Bruchstücke desselben liegen in einer Ebene. */ um: { x: number; y: number }; hoehe: P2; /** Sein eigener Würfel: Kommt woanders eine Tür dazu, bleibt er, wie er ist. */ same: number }
/** Ein fertiger Stein: Fuß im Grund der Fuge, Kante, Vorderseite, und wie tief die an jeder Stelle liegt. */
export interface Stein { fuss: readonly P2[]; kante: readonly P2[]; vorn: readonly P2[]; /** Je Kante: Dahinter geht derselbe Stein weiter. */ naht: readonly boolean[]; hoehe: P2; tiefe: (x: number, y: number) => number; fase: number; ton: string; muster: P2; glatt: boolean; spitze: P3 | null }
export interface Steinplan {
  steine: Stein[]; ziegel: { ecken: readonly P2[]; tief: number; ton: string }[]; nischen: (readonly P2[])[]; spalten: { von: P2; bis: P2; weit: readonly [number, number] }[];
  /** Der Grund der Fugen in Rechtecken zwischen den Aussparungen. */ grund: readonly Aussparung[];
  /** Wie tief ein Stein hier liegt; `null` in Fugen und Löchern. */ tiefe: (x: number, y: number) => number | null;
}
/** Welcher Teil der Wand: der Fuß unter dem Schnitt, die hohe Wand darüber, oder was das Alien an der Nordwand noch sieht. */
export type Stock = 'fuss' | 'wand' | 'krone';

/** Der Weg eines Risses, mit Zacken dazwischen. */
export function rissweg(himmel: Himmel, nr: number): { punkte: P2[]; weit: (u: number) => number } {
  const { weg, weit, ab } = RISSE[himmel][nr]!, z = wuerfel(700 + nr * 13 + himmel.length * 101 + himmel.charCodeAt(0)), punkte: P2[] = [];
  for (let i = 0; i + 1 < weg.length; i++) {
    const p = weg[i]!, q = weg[i + 1]!, n = 3, l = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = -(q[1] - p[1]) / l, ny = (q[0] - p[0]) / l;
    for (let j = 0; j < n; j++) { const w = j ? (z() - 0.5) * 0.55 : 0; punkte.push([laengs(himmel, mische(p[0], q[0], j / n) + nx * w), mische(p[1], q[1], j / n) + ny * w]); }
  }
  const e = weg.at(-1)!; punkte.push([laengs(himmel, e[0]), e[1]]);
  // In der Mitte am weitesten; wo er aus einem anderen kommt, fängt er schon weit an.
  return { punkte, weit: (u) => weit * Math.max(0.12, ab ? 1 - u ** 1.4 : Math.sin(Math.PI * Math.min(1, Math.max(0, u))) ** 0.7) };
}
/** Die Stelle bei `u` (0 bis 1) auf einem Weg. */
export function aufWeg(p: readonly P2[], u: number): P2 {
  const l = p.slice(1).map((q, i) => Math.hypot(q[0] - p[i]![0], q[1] - p[i]![1])), ganz = l.reduce((a, b) => a + b, 0);
  let rest = Math.min(1, Math.max(0, u)) * ganz;
  for (let i = 0; i < l.length; i++) { if (rest <= l[i]! || i === l.length - 1) { const t = rest / l[i]!; return [mische(p[i]![0], p[i + 1]![0], t), mische(p[i]![1], p[i + 1]![1], t)]; } rest -= l[i]!; }
  return p[0]!;
}

/** Eine große Platte: Mitte, halbe Breite und Höhe. Mit einem eigenen Gewicht gehört sie zu denen, die dicht an dicht liegen. */
type Tafel = readonly [x: number, y: number, hb: number, hh: number, g?: number];
/** Die Felder der Steine: Jedes ist der Teil der Wand, der seinem Punkt am nächsten liegt. Die Punkte stehen in lockeren Reihen; manche fehlen, manche sitzen eng beieinander. */
function felder(z: () => number, l: number, y0: number, y1: number, hoch: number, gross: number, tafeln: readonly Tafel[]): Ecke[][] {
  const reihen = Math.max(1, Math.round((y1 - y0) / hoch)), h = (y1 - y0) / reihen, p: { x: number; y: number; g: number; eng?: boolean }[] = [];
  for (let j = 0; j < reihen; j++) for (let x = -UEBER - z() * 1.6; x < l + UEBER; ) {
    const b = (1.25 + z() ** 1.4 * 1.55) * gross, fehlt = z() < 0.07, schub = (z() - 0.5) * 0.36, g = (z() - 0.5) * 0.7;
    if (!fehlt) p.push({ x: x + b / 2, y: y0 + (j + 0.5) * h + (reihen > 1 ? schub * h : 0), g });
    // Ein kleiner Stein, der eine Lücke füllt.
    if (!fehlt && reihen > 1 && z() < 0.13) p.push({ x: x + b * (0.8 + z() * 0.3), y: y0 + (j + 0.5 + (z() < 0.5 ? -0.46 : 0.46)) * h, g: -0.55 });
    x += b;
  }
  // Wo gemalt ist, liegt eine große Platte: Die Punkte ringsum weichen ihr.
  const frei = p.filter((e) => !tafeln.some(([x, y, hb, hh]) => Math.abs(e.x - x) < Math.max(hb + 0.55, hb * 1.85) && Math.abs(e.y - y) < Math.max(hh + 0.45, hh * 1.7))).concat(tafeln.map(([x, y, , , g]) => ({ x, y, g: g ?? 0.4, eng: g !== undefined })));
  return frei.map((e) => {
    const fuge = (): (() => number) => { const w = 0.042 + z() * 0.034; return () => w; };
    let q = kasten(-UEBER, y0, l + UEBER, y1, [y0 > SCHNITT - 0.01 ? 0.045 : 0, 0, y0 < SCHNITT ? 0.045 : 0, 0]);
    for (const f of frei) {
      const dx = f.x - e.x, dy = (f.y - e.y) * LIEGEND;
      if (f === e || !q.length) continue;
      // Auch weit weg liegt manchmal ein Nachbar, wenn dazwischen einer fehlt. Meist schneidet er nichts ab, deshalb wird für ihn nicht gewürfelt.
      const nah = Math.abs(dx) <= 5 && Math.abs(dy) <= 5.5;
      q = schneide(q, dx, dy * LIEGEND, (f.x ** 2 - e.x ** 2 + (f.y * LIEGEND) ** 2 - (e.y * LIEGEND) ** 2 + e.g - f.g) / 2, e.eng && f.eng ? () => 0.02 : nah ? fuge() : () => 0.055, nah ? z() : 0.5);
    }
    // Hier und da ist eine Ecke abgeschlagen.
    if (q.length > 3 && !e.eng && z() < 0.6) {
      const i = Math.floor(z() * q.length), v = q[(i + q.length - 1) % q.length]!, o = q[i]!, n = q[(i + 1) % q.length]!, w = 0.16 + z() * 0.26, wv = 0.14 + z() * 0.24, lv = Math.hypot(v.x - o.x, v.y - o.y), ln = Math.hypot(n.x - o.x, n.y - o.y);
      if (lv > 0.7 && ln > 0.7 && o.y > y0 + 0.02 && o.y < y1 - 0.02) { const a: P2 = [o.x + ((v.x - o.x) * wv) / lv, o.y + ((v.y - o.y) * wv) / lv], b: P2 = [o.x + ((n.x - o.x) * w) / ln, o.y + ((n.y - o.y) * w) / ln], nx = b[1] - a[1], ny = a[0] - b[0]; q = schneide(q, nx, ny, nx * a[0] + ny * a[1], fuge(), z()); }
    }
    return q;
  }).filter((q) => q.length > 2);
}
/** Ein Feld ohne die Aussparung, in höchstens vier gewölbten Teilen. An ihrem Rand bleibt der Stein einen Fingerbreit zurück: Dort beginnt die Laibung. */
function ohne(p: Ecke[], o: Aussparung): Ecke[][] {
  const kern = [[1, 0, o.b], [-1, 0, -o.a], [0, 1, o.oben], [0, -1, -o.unten]].reduce((q, [a, b, c]) => (q.length ? schneide(q, a!, b!, c!, () => 0) : q), p);
  if (!kern.length || inhalt(kern) < 1e-4) return [p];
  const w = (): number => 0.02, streifen = schneide(schneide(p, 1, 0, o.b, w), -1, 0, -o.a, w);
  return [schneide(p, 1, 0, o.a, w), schneide(p, -1, 0, -o.b, w), ...(streifen.length ? [schneide(streifen, 0, 1, o.unten, w), schneide(streifen, 0, -1, -o.oben, w)] : [])].filter((q) => q.length > 2);
}
const beruehrt = (p: readonly Ecke[], [x, y, hb, hh]: readonly [number, number, number, number]): boolean => { let q = p as Ecke[]; for (const [a, b, c] of [[1, 0, x + hb], [-1, 0, hb - x], [0, 1, y + hh], [0, -1, hh - y]] as const) { q = schneide(q, a, b, c, () => 0); if (!q.length) return false; } return inhalt(q) > 0.01; };
const inEllipse = ({ x, y }: { x: number; y: number }, [mx, my, hb, hh]: readonly [number, number, number, number]): boolean => ((x - mx) / hb) ** 2 + ((y - my) / hh) ** 2 < 1;

/** Eine Nische ist so groß wie ein kleiner Stein. Was vom Feld darüber hinausgeht, bleibt als Stein daneben stehen. */
function verkleinert(p: Ecke[], [x, y]: readonly [number, number]): Ecke[][] {
  const aus: Ecke[][] = [], w = (): number => 0.055;
  let kern = p;
  for (const [a, b, c] of [[1, 0, x + 0.62], [-1, 0, 0.62 - x], [0, 1, y + 0.46], [0, -1, 0.46 - y]] as const) { const rest = schneide(kern, -a, -b, -c, w); if (rest.length && inhalt(rest) > 0.22) { aus.push(rest); kern = schneide(kern, a, b, c, w); } }
  return [kern, ...aus];
}

/** Die Rechtecke zwischen den Aussparungen. */
function zwischen(l: number, y0: number, y1: number, auf: readonly Aussparung[]): Aussparung[] {
  const aus: Aussparung[] = [], kanten = [-UEBER, l + UEBER, ...auf.flatMap((o) => [o.a, o.b])].sort((a, b) => a - b);
  for (let i = 0; i + 1 < kanten.length; i++) {
    const a = kanten[i]!, b = kanten[i + 1]!;
    if (b - a < 1e-6) continue;
    let y = y0;
    for (const o of [...auf.filter((e) => e.a < b - 1e-6 && e.b > a + 1e-6).sort((p, q) => p.unten - q.unten), { unten: y1, oben: y1 }]) { const u = Math.min(o.unten, y1); if (u - y > 1e-6) aus.push({ a, b, unten: y, oben: u }); y = Math.max(y, o.oben); }
  }
  return aus;
}

/** `fein`: Schwache Handys bekommen größere Steine, also weniger davon; Risse, Nischen und Bilder sind an denselben Stellen. */
export function steinplan(himmel: Himmel, stock: Stock, l: number, hoch: number, aussparungen: readonly Aussparung[], fein = true): Steinplan {
  const z = wuerfel({ nord: 311, sued: 421, west: 541, ost: 661 }[himmel] + { fuss: 0, wand: 7, krone: 23 }[stock]), fuss = stock === 'fuss';
  const y0 = fuss ? FUSS.ab : SCHNITT, y1 = fuss ? SCHNITT : hoch, auf = aussparungen.filter((o) => o.unten < y1 - 1e-6 && o.oben > y0 + 1e-6);
  const orts = <T extends readonly [number, number, ...number[]]>(e: T): T => [laengs(himmel, e[0]), ...e.slice(1)] as unknown as T, wand = stock === 'wand';
  const behang = [...BEHANG[himmel], ...KREIDE[himmel].map(([b, w, y, g]) => [w, y, BILDMASS[b][0] * g, BILDMASS[b][1] * g] as const)].map(orts), flicken = wand ? ZIEGEL[himmel].map(orts) : [], nischen = wand ? NISCHEN[himmel].map(orts) : [], lose = wand ? LOCKER[himmel].map(orts) : [];
  const grund = zwischen(l, y0, y1, auf), passt = (p: readonly Ecke[]): boolean => grund.some((g) => p.every((e) => e.x > g.a + 0.05 && e.x < g.b - 0.05 && e.y > g.unten + 0.05 && e.y < g.oben - 0.05));
  // Die Striche sind zu breit für eine Platte, sie bekommen zwei.
  const gesprueht = fuss ? [] : (PLATTEN[himmel] ?? []).map(([w, y, hb, hh, g]): Tafel => [laengs(himmel, w), y, hb, hh, g]), bild = fuss ? undefined : BILDER[himmel];
  const tafeln = wand ? gesprueht.concat(KREIDE[himmel].flatMap(([b, w, y, g]) => { const [hb, hh] = [BILDMASS[b][0] * g, BILDMASS[b][1] * g], x = laengs(himmel, w); return b === 'striche' ? [[x - hb / 2, y, hb / 2, hh] as const, [x + hb / 2, y, hb / 2, hh] as const] : [[x, y, hb, hh] as const]; })) : gesprueht;
  let liste: Feld[] = [];
  const alle = felder(z, l, y0, y1, fuss ? 1 : stock === 'krone' ? 0.8 : fein ? 1.3 : 1.65, fein ? 1.06 : 1.4, tafeln).flatMap((p) => { const n = nischen.find(([x, y]) => drin(p, x, y)); return n ? verkleinert(p, n) : [p]; });
  for (const roh of alle) {
    // Erst würfeln, dann aussparen: So bleibt jeder andere Stein, wie er ist, wenn eine Tür dazukommt.
    const ton = Math.floor(z() * TOENE.length), tief = z() ** 1.7, kippt: P2 = [(z() - 0.5) * 2, (z() - 0.5) * 2], muster: P2 = [z() * 3.2, z() * 3.2], same = Math.floor(z() * 1e9), m = mitte(roh);
    const nische = nischen.some(([x, y]) => drin(roh, x, y)) && passt(roh), ziegel = !nische && flicken.some((e) => inEllipse(m, e)) && passt(roh);
    const teile = auf.reduce((q, o) => q.flatMap((p) => ohne(p, o)), [roh]);
    for (const ecken of teile) {
      const rand = teile.length > 1 || ecken.length !== roh.length || auf.some((o) => beruehrt(ecken, [(o.a + o.b) / 2, (o.unten + o.oben) / 2, (o.b - o.a) / 2 + 0.3, (o.oben - o.unten) / 2 + 0.3]));
      liste.push({ ecken, art: nische ? 'nische' : ziegel ? 'ziegel' : 'stein', glatt: rand || behang.some((b) => beruehrt(ecken, b)), ton, tief, kippt, muster, rand, locker: lose.some(([x, y]) => drin(ecken, x, y)), gebrochen: false, bild: !!bild && beruehrt(ecken, [laengs(himmel, bild[0]), bild[1], bild[2], bild[3]]), um: mitte(ecken), hoehe: [Math.min(...ecken.map((e) => e.y)), Math.max(...ecken.map((e) => e.y))], same });
    }
  }
  // Risse: Wo einer durch ein Feld läuft, liegen danach die Bruchstücke des Steins darin, gegeneinander verrutscht. Im Stein knickt der Riss ein- oder zweimal.
  const spalten: Steinplan['spalten'] = [];
  if (wand) RISSE[himmel].forEach((_, nr) => {
    const { punkte, weit } = rissweg(himmel, nr), n = 400, spur = Array.from({ length: n + 1 }, (_, i) => aufWeg(punkte, i / n)), neu: Feld[] = [];
    for (const f of liste) {
      const innen = f.art === 'stein' ? spur.map(([x, y], i) => (drin(f.ecken, x, y) ? i : -1)).filter((i) => i >= 0) : [], i = innen[0], j = innen.at(-1);
      if (i === undefined || j === undefined) { neu.push(f); continue; }
      const e = spur[i]!, a = spur[j]!, lang = Math.hypot(a[0] - e[0], a[1] - e[1]);
      if (lang < 0.3) { neu.push(f); continue; }
      const [ux, uy] = [(a[0] - e[0]) / lang, (a[1] - e[1]) / lang], z = wuerfel(f.same + 77 + nr), stuecke = lang < 0.55 ? 1 : lang < 1.15 ? 2 : 3, seite = z() < 0.5 ? 1 : -1;
      // Knicke: abwechselnd zur einen und zur anderen Seite. Zwischen ihnen teilt eine Naht den Stein quer zum Riss.
      const knicke: P2[] = [e, ...Array.from({ length: stuecke - 1 }, (_, m): P2 => { const t = (m + 1 + (z() - 0.5) * 0.3) / stuecke, q = seite * (m % 2 ? -1 : 1) * lang * (0.1 + z() * 0.09); return [e[0] + ux * lang * t - uy * q, e[1] + uy * lang * t + ux * q]; }), a];
      for (let m = 0; m < stuecke; m++) {
        const p = knicke[m]!, q = knicke[m + 1]!, l = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = (q[1] - p[1]) / l, ny = -(q[0] - p[0]) / l, c = nx * p[0] + ny * p[1], [wp, wq] = [mische(i, j, m / stuecke), mische(i, j, (m + 1) / stuecke)].map((w) => weit(w / n) / 2 + 0.008) as [number, number];
        const halb = (x: number, y: number): number => mische(wp, wq, Math.min(1, Math.max(0, ((x - p[0]) * (q[0] - p[0]) + (y - p[1]) * (q[1] - p[1])) / l ** 2)));
        let teil = f.ecken;
        if (m > 0) teil = schneide(teil, -ux, -uy, -(ux * p[0] + uy * p[1]), () => 0, 0, true);
        if (m < stuecke - 1) teil = schneide(teil, ux, uy, ux * q[0] + uy * q[1], () => 0, 0, true);
        [schneide(teil, nx, ny, c, halb, z() * 0.6), schneide(teil, -nx, -ny, -c, halb, z() * 0.6)].forEach((ecken, s) => { if (ecken.length > 2) neu.push({ ...f, ecken, gebrochen: true, tief: f.glatt ? f.tief : Math.min(1, f.tief + (s ? 0.3 : 0)), kippt: [f.kippt[0] + (s ? 0.5 : -0.5) * -uy, f.kippt[1] + (s ? 0.5 : -0.5) * ux] }); });
        spalten.push({ von: p, bis: q, weit: [wp * 2, wq * 2] });
      }
    }
    liste = neu;
  });
  const steine: Stein[] = [], ziegel: Steinplan['ziegel'] = [], loecher: (readonly P2[])[] = [];
  for (const f of liste) if (f.art === 'nische') loecher.push(hereingerueckt(f.ecken, 0.1).map(({ x, y }): P2 => [x, y])); else if (f.art === 'stein') { const s = haue(f, fuss); if (s) steine.push(s); }
  // Ziegel in Reihen, so weit sie ganz in die Lücke passen; am Rand sind welche herausgebrochen.
  const geflickt = liste.filter((f) => f.art === 'ziegel').map((f) => f.ecken), ueberall = (x: number, y: number): boolean => geflickt.some((p) => drin(p, x, y)), nachbarn = geflickt.length ? steine.map((s) => s.kante.map(([x, y]) => ({ x, y }))) : [], [b, h, fuge] = [0.66, 0.3, 0.05];
  if (geflickt.length) for (const [mx, my, hb, hh] of flicken) for (let j = -9; j < 9; j++) for (let i = -8; i < 8; i++) {
    const x = mx + (i + (j & 1 ? 0.5 : 0)) * b, y = my + j * h, wurf = z(), tief = 0.05 + z() * 0.07, ton = LEHM[Math.floor(z() * LEHM.length)]!, w = (z() - 0.5) * 0.05;
    if (Math.abs(x - mx) > hb + 1.4 || Math.abs(y - my) > hh + 1 || wurf < 0.05) continue;
    const e = ([[0, 0], [1, 0], [1, 1], [0, 1]] as const).map(([u, v]): P2 => { const dx = (u - 0.5) * (b - fuge), dy = (v - 0.5) * (h - fuge); return [x + dx - dy * w, y + dy + dx * w]; });
    if (ueberall(x, y) && !nachbarn.some((s) => e.some(([u, v]) => drin(s, u, v)) || s.some((o) => drin(e.map(([u, v]) => ({ x: u, y: v })), o.x, o.y)))) ziegel.push({ ecken: e, tief, ton });
  }
  const flaeche = steine.map((s) => ({ s, p: s.vorn.map(([x, y]) => ({ x, y })), x0: Math.min(...s.vorn.map((e) => e[0])), x1: Math.max(...s.vorn.map((e) => e[0])), y0: Math.min(...s.vorn.map((e) => e[1])), y1: Math.max(...s.vorn.map((e) => e[1])) }));
  return { steine, ziegel, nischen: loecher, spalten, grund, tiefe: (x, y) => { const t = flaeche.find((e) => x >= e.x0 && x <= e.x1 && y >= e.y0 && y <= e.y1 && drin(e.p, x, y)); return t ? t.s.tiefe(x, y) : null; } };
}

/** Aus einem Feld wird ein Stein: Umriss, gebrochene Kante, eine Vorderseite, die meist ein wenig schief steht. */
function haue(f: Feld, fuss: boolean): Stein | null {
  const z = wuerfel(f.same), locker = f.locker && !f.glatt && !f.gebrochen, dreh = locker ? (z() < 0.5 ? -1 : 1) * (0.05 + z() * 0.05) : 0, fall = z(), spitz = z(), sx = z(), sy = z();
  const rand = hereingerueckt(locker ? f.ecken.map((e) => ({ ...e, ab: e.ab + 0.06, bis: e.bis + 0.06 })) : f.ecken, fuss ? 0.1 : 0.17);
  if (rand.length < 3) return null;
  const b = Math.max(...rand.map((e) => e.x)) - Math.min(...rand.map((e) => e.x)), h = Math.max(...rand.map((e) => e.y)) - Math.min(...rand.map((e) => e.y)), m = f.um, naht = rand.map((e) => e.naht);
  // Splitter fallen heraus; ein Bruchstück darf kleiner sein, es gehört zu seinem Stein.
  if (Math.min(b, h) < (f.gebrochen ? 0.05 : 0.14) || inhalt(rand) < (f.gebrochen ? 0.008 : 0.05)) return null;
  const kante = rand.map(({ x, y }): P2 => (dreh ? [m.x + (x - m.x) - (y - m.y) * dreh, m.y + (y - m.y) + (x - m.x) * dreh] : [x, y]));
  // Die Fase ist je Kante verschieden breit; wo der Stein dafür zu schmal ist, wird sie schmaler.
  let vorn: P2[] | null = null;
  for (let w = f.bild ? 0.042 : f.glatt ? 0.07 : 0.115; !vorn && w > 0.004; w *= 0.6) vorn = versetzt(kante, rand.map((e) => (e.naht ? 0 : w * (0.55 + e.fase * 1.1))));
  const sockel = versetzt(kante, naht.map((n) => (n ? 0 : -0.03)));
  if (!vorn || !sockel) return null;
  const weit = fuss ? 0.35 : 1, hang = f.glatt ? 0 : (locker ? 0.09 : 0.045) * weit, [gx, gy] = [f.kippt[0] * hang, f.kippt[1] * hang * 1.3];
  // Für alle Bruchstücke eines Steins dieselbe Ebene: Gerechnet wird mit dem Kasten um den ganzen.
  const schief = (x: number, y: number): number => gx * (x - m.x) + gy * (y - m.y), reicht = Math.abs(gx) * 1.3 + Math.abs(gy) * 0.75, ecken = vorn.map(([x, y]) => schief(x, y)), [min, max] = f.gebrochen ? [-reicht, reicht] : [Math.min(...ecken), Math.max(...ecken)];
  const grund = f.bild ? PLATTENTIEFE : f.glatt ? 0.006 + f.tief * 0.012 : 0.006 + f.tief * 0.1 * weit - min, zuTief = Math.max(0, grund + max - TIEFEN.stein), tiefe = (x: number, y: number): number => Math.min(TIEFEN.stein, Math.max(0.006, grund - zuTief + schief(x, y)));
  // Große Steine sind zur Mitte hin bauchig: mehrere Flächen statt einer.
  const px = m.x + (sx - 0.5) * b * 0.3, py = m.y + (sy - 0.5) * h * 0.3, t = tiefe(px, py), bauch = !f.glatt && !fuss && !f.gebrochen && b * h > 1.1 && spitz < 0.75 ? Math.min(t - TIEFEN.vorn, 0.02 + spitz * 0.05) : 0;
  return { fuss: sockel, kante, vorn, naht, hoehe: f.hoehe, tiefe, fase: (fuss ? 0.03 : f.glatt ? 0.045 : 0.05) + fall * (fuss ? 0.02 : 0.05), ton: TOENE[f.ton]!, muster: f.muster, glatt: f.glatt, spitze: bauch > 0.012 ? [px, py, t - bauch] : null };
}

// ---------------------------------------------------------------- Der Bau

const HAUT: Anstrich = { muster: 'garage' };
/** Wie hell eine Fase ist, je nachdem, wohin sie schaut: oben hell, unten im Schatten. Das Licht im Zimmer allein zeigte es an einer Wand im Dunkeln nicht. */
const schein = (p: P2, q: P2): number => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = (q[1] - p[1]) / l, ny = -(q[0] - p[0]) / l; return 0.84 + ny * 0.34 - nx * 0.07; };

function baueStein(k: Bastler, s: Stein, grund: (y: number) => number, fein: boolean): void {
  const n = s.kante.length, a: Anstrich = { ...HAUT, farbe: s.ton }, vorn = s.vorn.map(([x, y]): P3 => [x, y, -s.tiefe(x, y)]), [y0, y1] = s.hoehe;
  const hell = (y: number): number => 0.94 + (0.16 * (y - y0)) / (y1 - y0);
  const kante = s.kante.map(([x, y], i): P3 => [x, y, -Math.min(grund(y) - 0.02, s.tiefe(...s.vorn[i]!) + s.fase)]), fuss = s.fuss.map(([x, y]): P3 => [x, y, -grund(y)]);
  for (let i = 0; i < n; i++) {
    if (s.naht[i]) continue;
    const j = (i + 1) % n, l = schein(s.kante[i]!, s.kante[j]!);
    if (fein) { k.facette([kante[i]!, kante[j]!, vorn[j]!, vorn[i]!], a, [l * 0.86, l * 0.86, l, l], s.muster); k.facette([fuss[i]!, fuss[j]!, kante[j]!, kante[i]!], a, [0.2, 0.2, l * 0.55, l * 0.55], s.muster); }
    else k.facette([fuss[i]!, fuss[j]!, vorn[j]!, vorn[i]!], a, [0.24, 0.24, l, l], s.muster);
    // Tusche nur, wo der Stein Schatten wirft: unten und rechts.
    const dx = vorn[j]![0] - vorn[i]![0], dy = vorn[j]![1] - vorn[i]![1], lang = Math.hypot(dx, dy), unten = dx / lang * 0.8 + dy / lang * 0.6;
    if (unten > (fein ? 0.45 : 0.7) && lang > 0.3) k.linie(vorn[i]!, vorn[j]!, unten > 0.75 ? 1.5 : 1, TUSCHE);
  }
  if (s.spitze && fein) { const [x, y, t] = s.spitze; for (let i = 0; i < n; i++) { const j = (i + 1) % n, l = schein(s.vorn[i]!, s.vorn[j]!) * 0.35 + 0.65; k.facette([vorn[i]!, vorn[j]!, [x, y, -t]], a, [hell(vorn[i]![1]) * l, hell(vorn[j]![1]) * l, l], s.muster); } }
  else k.facette(vorn, a, vorn.map((e) => hell(e[1])), s.muster);
}

/** Von einem gewölbten Vieleck das Stück, das im anderen liegt. */
function beschnitten(p: readonly P2[], in_: readonly P2[]): P2[] {
  let q: P2[] = [...p];
  for (let i = 0; i < in_.length && q.length; i++) {
    const [ax, ay] = in_[i]!, [bx, by] = in_[(i + 1) % in_.length]!, wo = ([x, y]: P2): number => (bx - ax) * (y - ay) - (by - ay) * (x - ax), neu: P2[] = [];
    for (let j = 0; j < q.length; j++) { const e = q[j]!, f = q[(j + 1) % q.length]!, d = wo(e), g = wo(f); if (d >= 0) neu.push(e); if (d >= 0 !== g >= 0) neu.push([mische(e[0], f[0], d / (d - g)), mische(e[1], f[1], d / (d - g))]); }
    q = neu;
  }
  return q;
}
/** So weit vor den Steinen liegt gesprühte Farbe: Dahinter passt noch die Grundierung, die ein Hauch ist (`fleck`) und beim Zeichnen ein Stück auf die Kamera zu rückt. */
const FARBSCHICHT = 0.018;
/** Legt eine gewölbte Fläche Farbe auf die Steine: vorn deckt sie, auf den gebrochenen Kanten ist sie dunkler, in der Fuge ist keine. */
export function deckeSteine(k: Bastler, steine: readonly Stein[], form: readonly P2[], a: Anstrich, licht: number, fein: boolean): void {
  const x0 = Math.min(...form.map((e) => e[0])), x1 = Math.max(...form.map((e) => e[0])), y0 = Math.min(...form.map((e) => e[1])), y1 = Math.max(...form.map((e) => e[1]));
  const lege = (p: readonly P2[], tief: (x: number, y: number) => number, hell: number): void => { const q = beschnitten(form, p); if (q.length > 2 && inhalt(q.map(([x, y]) => ({ x, y }))) > 2e-6) k.facette(q.map(([x, y]): P3 => [x, y, FARBSCHICHT - tief(x, y)]), a, licht * hell); };
  for (const s of steine) {
    if (!(s.kante.some((e) => e[0] > x0) && s.kante.some((e) => e[0] < x1) && s.kante.some((e) => e[1] > y0) && s.kante.some((e) => e[1] < y1))) continue;
    lege(s.vorn, s.tiefe, 1);
    if (!fein) continue;
    for (let i = 0; i < s.kante.length; i++) {
      if (s.naht[i]) continue;
      const j = (i + 1) % s.kante.length, p = s.kante[i]!, q = s.kante[j]!, u = s.vorn[i]!, v = s.vorn[j]!, l = Math.hypot(q[0] - p[0], q[1] - p[1]), ab = (e: P2): number => ((q[0] - p[0]) * (e[1] - p[1]) - (q[1] - p[1]) * (e[0] - p[0])) / l, breit = Math.max(1e-4, (ab(u) + ab(v)) / 2);
      lege([p, q, v, u], (x, y) => s.tiefe(x, y) + s.fase * Math.min(1, Math.max(0, 1 - ab([x, y]) / breit)), schein(p, q) * 0.78);
    }
  }
}

/** Ein Stück Kreidestrich: Er liegt auf den Steinen, und in den Fugen ist nichts. */
function kreidestrich(k: Bastler, plan: Steinplan, p: readonly P2[], farbe: string, breite: number, zu = false): void {
  const zieh = (a: P2, b: P2, stufe: number): void => {
    const m: P2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [t, u, v] = [plan.tiefe(...a), plan.tiefe(...m), plan.tiefe(...b)];
    if (t !== null && u !== null && v !== null && Math.abs(t + v - 2 * u) < 0.003 && Math.abs(t - v) < 0.12 * Math.hypot(b[0] - a[0], b[1] - a[1])) k.linie([a[0], a[1], 0.006 - t], [b[0], b[1], 0.006 - v], breite, farbe);
    else if (stufe > 0) { zieh(a, m, stufe - 1); zieh(m, b, stufe - 1); }
  };
  for (let i = 0; i < p.length - (zu ? 0 : 1); i++) zieh(p[i]!, p[(i + 1) % p.length]!, 2);
}
const bogen = (n: number, rx: number, ry: number, dreh = 0, von = 0, bis = 2 * Math.PI): P2[] => Array.from({ length: n }, (_, i): P2 => { const w = von + ((bis - von) * i) / (von === 0 && bis > 6.28 ? n : n - 1), x = Math.cos(w) * rx, y = Math.sin(w) * ry; return [x * Math.cos(dreh) - y * Math.sin(dreh), x * Math.sin(dreh) + y * Math.cos(dreh)]; });
/** Was das Alien mit Kreide malt und rechnet: Züge, Farbe, Stärke und ob sie sich schließen. */
const WEISS = '#f1eef6', GOLD = '#f3d27a', MINT = '#a9e0c6';
const stern = (x: number, y: number, r: number, w: number): P2[] => Array.from({ length: 10 }, (_, i): P2 => { const a = w + (i / 10) * 2 * Math.PI, d = i % 2 ? r * 0.45 : r; return [x + Math.sin(a) * d, y + Math.cos(a) * d]; });
const kreuz = (x: number, y: number, r: number, w = 0): P2[][] => [0, R].map((v) => [[x - Math.cos(v + w) * r, y - Math.sin(v + w) * r], [x + Math.cos(v + w) * r, y + Math.sin(v + w) * r]]);
const ZEICHNUNG: Readonly<Record<Bild, readonly (readonly [zug: readonly P2[], farbe: string, breite: number, zu?: true])[]>> = {
  planet: [[bogen(18, 0.62, 0.62), WEISS, 4, true], [bogen(16, 1.15, 0.26, 0.35, 2.5, 6.95), GOLD, 4], [[[-0.3, 0.2], [-0.12, 0.28], [0.08, 0.24]], WEISS, 3], [[[-0.1, -0.34], [0.16, -0.38]], WEISS, 3]],
  untertasse: [[bogen(20, 1.1, 0.28, 0.06), WEISS, 4, true], [bogen(9, 0.5, 0.46, 0, 0.12, 3.02).map(([x, y]): P2 => [x, y + 0.22]), MINT, 4], [[[-0.45, -0.32], [-0.85, -1.05]], WEISS, 3], [[[0.42, -0.3], [0.7, -1.05]], WEISS, 3], [[[-0.02, -0.36], [-0.08, -0.95]], GOLD, 2.4]],
  rechnung: [...[...kreuz(-1.05, 0.25, 0.2), ...kreuz(-0.42, 0.24, 0.2)].map((p) => [p, WEISS, 4.4] as const), [[[0.05, 0.32], [0.42, 0.33]], WEISS, 4.4], [[[0.05, 0.14], [0.42, 0.15]], WEISS, 4.4], [bogen(11, 0.17, 0.25).map(([x, y]): P2 => [x + 0.86, y + 0.22]), WEISS, 4.4, true], ...kreuz(-0.72, -0.36, 0.2, 0.78).map((p) => [p, GOLD, 4] as const), [[[-1.2, -0.62], [1.1, -0.56]], WEISS, 3]],
  sterne: [[stern(-0.45, -0.18, 0.36, 0.2), WEISS, 3.4, true], [stern(0.42, 0.3, 0.27, 0.7), GOLD, 3.4, true], [stern(0.6, -0.42, 0.2, 0.1), WEISS, 3, true]],
  pfeil: [[[[-1.05, 0.5], [-0.5, 0.44], [0.05, 0.16], [0.5, -0.24], [0.86, -0.56]], WEISS, 4], [[[0.5, -0.56], [0.88, -0.58], [0.88, -0.2]], WEISS, 4]],
  // Wie viele es schon gefangen hat. Der letzte Strich ist noch ein Mensch.
  striche: [...([[-1.5, 0.55, 5], [0, 0.6, 5], [1.5, 0.52, 5], [-1.5, -0.62, 5], [0, -0.58, 3]] as const).flatMap(([x, y, n]) => [...Array.from({ length: Math.min(4, n) }, (_, i) => [[[x - 0.42 + i * 0.26, y - 0.4], [x - 0.38 + i * 0.26, y + 0.4]], WEISS, 5] as const), ...(n > 4 ? [[[[x - 0.6, y - 0.24], [x + 0.56, y + 0.22]], WEISS, 5] as const] : [])]),
    [bogen(10, 0.17, 0.17).map(([x, y]): P2 => [x + 1.5, y - 0.26]), WEISS, 4, true], [[[1.5, -0.44], [1.5, -0.76], [1.32, -1.06]], WEISS, 4], [[[1.5, -0.76], [1.68, -1.06]], WEISS, 4], [[[1.24, -0.48], [1.5, -0.56], [1.76, -0.48]], WEISS, 4]],
};

/** Baut die Steine eines Stockwerks vor eine Wand (x nach rechts, die Wand bei z = 0) und sagt, wie sie liegen. */
export function baueSteine({ k, fest, wand, krone }: Abteil, himmel: Himmel, stock: Stock, l: number, hoch: number, auf: readonly Aussparung[], fein: boolean, dazu?: (plan: Steinplan) => void): Steinplan {
  const plan = steinplan(himmel, stock, l, hoch, auf, fein), fuss = stock === 'fuss', quer = himmel === 'west' || himmel === 'ost' ? 0.025 : 0, grund = (y: number): number => (fuss ? mische(FUSS.unten, FUSS.oben, (y - FUSS.ab) / (SCHNITT - FUSS.ab)) : TIEFEN.fuge);
  k.an(fuss ? fest : stock === 'krone' ? krone : wand, () => k.zusammen(() => {
    for (const s of plan.steine) baueStein(k, s, grund, fein);
    for (const g of plan.grund) {
      const loecher = plan.nischen.filter((p) => p.every(([x, y]) => x > g.a && x < g.b && y > g.unten && y < g.oben)).map((p) => versetzt(p, p.map(() => -0.03)) ?? p);
      if (loecher.length) k.blatt([[g.a, g.unten], [g.b, g.unten], [g.b, g.oben], [g.a, g.oben]], { ...HAUT, farbe: FUGE }, loecher, -TIEFEN.fuge);
      else k.facette([[g.a, g.unten, -grund(g.unten)], [g.b, g.unten, -grund(g.unten)], [g.b, g.oben, -grund(g.oben)], [g.a, g.oben, -grund(g.oben)]], { ...HAUT, farbe: FUGE });
      // Oben am Himmel und unten an der Leiste schaut man von schräg über die Steine hinweg: Dort ist die Fuge zu. In den Ecken liegen zwei Wände übereinander, deshalb je Seite eine andere Höhe.
      if (g.oben > hoch - 0.01 && !fuss) k.facette([[g.a, hoch - 0.06 - quer, -TIEFEN.fuge], [g.b, hoch - 0.06 - quer, -TIEFEN.fuge], [g.b, hoch - 0.06 - quer, 0], [g.a, hoch - 0.06 - quer, 0]], { ...HAUT, farbe: FUGE });
      if (fuss) k.facette([[g.a, g.unten + 0.012 + quer, 0], [g.b, g.unten + 0.012 + quer, 0], [g.b, g.unten + 0.012 + quer, -FUSS.unten - 0.02], [g.a, g.unten + 0.012 + quer, -FUSS.unten - 0.02]], { ...HAUT, farbe: FUGE });
    }
    // In einem Riss geht es dunkel weiter.
    for (const { von: [x, y], bis: [u, v], weit } of plan.spalten) {
      const lang = Math.hypot(u - x, v - y), nx = -(v - y) / lang, ny = (u - x) / lang, [a, b] = weit.map((w) => w / 2 + 0.05) as [number, number], t = 0.012 - TIEFEN.fuge;
      k.facette([[x - nx * a, y - ny * a, t], [u - nx * b, v - ny * b, t], [u + nx * b, v + ny * b, t], [x + nx * a, y + ny * a, t]], { farbe: LOCH });
    }
    for (const p of plan.nischen) nische(k, p);
    for (const { ecken, tief, ton } of plan.ziegel) {
      const vorn = ecken.map(([x, y]): P3 => [x, y, -tief]), a: Anstrich = { ...HAUT, farbe: ton };
      k.facette(vorn, a, [0.9, 0.9, 1.04, 1.04], ecken[0]);
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, s = schein(ecken[i]!, ecken[j]!); k.facette([[...ecken[i]!, -TIEFEN.fuge + 0.004], [...ecken[j]!, -TIEFEN.fuge + 0.004], vorn[j]!, vorn[i]!], a, [0.25, 0.25, s * 0.8, s * 0.8]); }
      k.linie(vorn[0]!, vorn[1]!, 1, '#5a3f4c');
    }
    if (stock === 'wand') for (const [bild, w, y, g] of KREIDE[himmel]) for (const [zug, farbe, breite, zu] of ZEICHNUNG[bild]) kreidestrich(k, plan, zug.map(([u, v]): P2 => [laengs(himmel, w) + u * g, y + v * g]), farbe, breite, zu);
    dazu?.(plan);
  }));
  return plan;
}

/** Wo ein Stein fehlt: ein Loch im Grund der Fugen, dahinter ein dunkler Kasten. Unten liegt noch Schutt. */
function nische(k: Bastler, p: readonly P2[]): void {
  const n = p.length, weiter = versetzt(p, p.map(() => -0.03)) ?? p, eng = versetzt(p, p.map(() => 0.05)) ?? p, y0 = Math.min(...p.map((e) => e[1])), a: Anstrich = { ...HAUT, farbe: FUGE };
  k.facette(eng.map(([x, y]): P3 => [x, y, -TIEFEN.nische]), { ...HAUT, farbe: '#4a4160' }, eng.map(([, y]) => (y - y0 < 0.3 ? 1 : 0.55)));
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, s = schein(p[j]!, p[i]!); k.facette([[...weiter[i]!, -TIEFEN.fuge], [...weiter[j]!, -TIEFEN.fuge], [...eng[j]!, -TIEFEN.nische], [...eng[i]!, -TIEFEN.nische]], a, [s * 0.9, s * 0.9, 0.3, 0.3]); }
  const m = p.reduce((s, e) => s + e[0] / n, 0), schutt: Anstrich = { ...HAUT, farbe: TOENE[2] };
  for (const [dx, r, w] of [[-0.3, 0.13, 0.05], [0.02, 0.19, -0.04], [0.36, 0.11, 0.03]] as const) {
    const x = m + dx, u = y0 + 0.01, o = u + r * 1.05, v = -0.2 - Math.abs(dx) * 0.2;
    k.facette([[x - r, u, v], [x + r, u, v - 0.02], [x + r * 0.75, o - w, v - 0.05], [x - r * 0.7, o + w, v - 0.05]], schutt, [0.55, 0.55, 0.85, 0.85]);
    k.facette([[x - r * 0.7, o + w, v - 0.05], [x + r * 0.75, o - w, v - 0.05], [x + r * 0.5, o, v - 0.2], [x - r * 0.4, o + 0.03, v - 0.2]], schutt, 1.05);
  }
}
