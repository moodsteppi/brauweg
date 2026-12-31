/**
 * Der Weg durch die Luft, Schritt für Schritt: mit der Hakenkanone zielen, am Seil hinauf, im Papierflugzeug hinaus.
 *
 * Reines Rechnen wie bewegung.ts, die es ruft: Server und Gerät tun damit in jedem Takt dasselbe. Darum steht hier nichts, was nur der Server weiß; ob das Loch in der
 * Wand schon da ist, trägt die Figur bei sich (Luftweg.loch, schreibt flieger.ts): Verstopft es das Alien, während sie schon fliegt, kommt sie noch hindurch. Was danach aus der Figur wird, sagt `Danach`, und bewegung.ts tut es.
 *
 * Fliegen: Es gleitet, sinkt also immer. Nase hoch kostet Tempo und bringt kurz Höhe, Nase runter kostet Höhe und bringt Tempo; geschenkt gibt es nichts (Energie), auch
 * nicht mit Auf und Ab. Wird es zu langsam, sackt ihm die Nase weg.
 */
import { flaecheUnter, klemme, kreisGegen, stehtImWeg } from './arena.js';
import { FLUGBRETT, LOCH, SEILENDE, imLoch, nebenDerGarage, ueberDerGrenze } from './fliegerplatz.js';
import { inGarage } from './grund.js';
import { startwertFuer, zufallAus } from '../zufall.js';
import { taktdruck, taktlaenge } from './takt.js';
import type { Flaeche, Lauffigur, Luftweg, Punkt, Punkt3 } from './typen.js';
import { FLUG, KANONE, SEIL } from './werte.js';

const EPS = 1e-6;
const rund = (v: number): number => Math.round(v * 1000) / 1000;
/** Am Stück bewegt es sich höchstens so weit (m), sonst flöge es durch eine Wand. */
const STUECK = 0.12;

/** Was in diesem Schritt geschah; runde.ts macht daraus Ereignisse. */
export type Luftvorfall =
  /** Die Kanone hat geschossen. `daneben`: so weit (m) rechts vom Ring und dahinter schlug der Haken ein. `gummi`: Gezielt war auf das verstopfte Loch. */
  | { art: 'schuss'; trifft: boolean; daneben: Punkt; gummi: boolean }
  /** Zum dritten Mal verfehlt: Es rutscht und quietscht durch das ganze Haus. */
  | { art: 'seilkrach' }
  | { art: 'absturz'; wucht: number; wand: Punkt }
  | { art: 'gelandet' }
  /** Eben durch das Loch nach draußen. */
  | { art: 'hindurch' }
  /** Über die Grenze. */
  | { art: 'frei' };
/** Hierhin kommen sie; bewegung.ts sammelt darin auch, was sonst in dem Schritt geschah. */
export interface Meldebuch { push(v: Luftvorfall): unknown }
/** Wie es mit der Figur weitergeht. `null`: Sie bleibt, wo sie ist, an der Kanone, am Seil, im Flugzeug. */
export type Danach = null | { art: 'steht' } | { art: 'faellt' } | { art: 'hinauf'; nach: Punkt3 } | { art: 'landet' } | { art: 'stuerzt'; wand: Punkt };

type Zielend = Extract<Luftweg, { art: 'zielt' }>;
type Hangelnd = Extract<Luftweg, { art: 'seil' }>;
type Fliegend = Extract<Luftweg, { art: 'flug' }>;

// ---------------------------------------------------------------- Die Hakenkanone

/** Wo das Fadenkreuz am Anfang steht, und wohin es von allein treibt: aus dem Keim, für Server und Gerät gleich. */
export function neuesZielen(keim: number, gummi = false): Zielend {
  const w = zufallAus(startwertFuer(keim, 'zielen'))() * 2 * Math.PI;
  return { art: 'zielt', keim, seit: 0, x: rund(Math.sin(w) * KANONE.beginn), z: rund(Math.cos(w) * KANONE.beginn), laedt: 0, ...(gummi && { gummi }) };
}
/** Es schwankt: Sie ist zu groß für einen allein. */
function schwankt(keim: number, seit: number): Punkt {
  const zufall = zufallAus(startwertFuer(keim, 'schwanken')), a = zufall() * 6, b = zufall() * 6;
  return { x: Math.cos(seit * 1.7 + a) * KANONE.schwankt, z: Math.sin(seit * 2.3 + b) * KANONE.schwankt };
}
/** Der Stick schiebt das Fadenkreuz, ein Druck auf den großen Knopf schießt. Trifft der Haken, ist die Kanone fertig. */
export function ziele(z: Zielend, stick: Punkt, zieht: boolean, laesstLos: boolean, dt: number, vorfaelle: Meldebuch): Danach {
  if (laesstLos) return { art: 'steht' };
  z.seit = rund(z.seit + dt);
  z.laedt = z.laedt - dt < EPS ? 0 : rund(z.laedt - dt);
  const s = schwankt(z.keim, z.seit), x = z.x + (stick.x * KANONE.tempo + s.x) * dt, zz = z.z + (stick.z * KANONE.tempo + s.z) * dt, l = Math.max(1, Math.hypot(x, zz) / KANONE.weit);
  z.x = x / l;
  z.z = zz / l;
  if (!zieht || z.laedt > 0) return null;
  const trifft = Math.hypot(z.x, z.z) <= KANONE.trifft;
  vorfaelle.push({ art: 'schuss', trifft, daneben: { x: rund(z.x), z: rund(z.z) }, gummi: z.gummi === true });
  if (trifft) return { art: 'steht' };
  z.laedt = KANONE.laedt;
  return null;
}

// ---------------------------------------------------------------- Das Seil

export const neuesSeil = (keim: number): Hangelnd => ({ art: 'seil', keim, nr: 0, im: 0, lang: taktlaenge(keim, 'seil', SEIL, 0), druck: null, patzer: 0, folge: 0, schwung: 0 });

/** Daneben oder ausgelassen. Beim dritten Mal rutscht sie ab, das Seil quietscht, und danach zählt es von vorn. */
function verfehlt(s: Hangelnd, vorfaelle: Meldebuch): void {
  s.folge = 0;
  s.patzer++;
  if (s.patzer < SEIL.patzer) return;
  s.patzer = 0;
  s.schwung = -SEIL.rutscht;
  vorfaelle.push({ art: 'seilkrach' });
}
/** Ein Takt am Seil: Es geht nur im Takt hinauf. Springen heißt loslassen. */
export function hangle(f: Lauffigur, s: Hangelnd, zieht: boolean, laesstLos: boolean, dt: number, vorfaelle: Meldebuch): Danach {
  if (laesstLos) return { art: 'faellt' };
  s.im = rund(s.im + dt);
  const druck = zieht && !s.druck ? taktdruck(s.im, s.lang, SEIL) : 'nichts';
  if (druck === 'sitzt') { s.druck = 'sitzt'; s.folge++; s.schwung = Math.max(0, s.schwung) + SEIL.zug; }
  if (druck === 'daneben') { s.druck = 'daneben'; verfehlt(s, vorfaelle); }
  if (s.im >= s.lang - EPS) {
    // Den allerersten darf man vorbeiziehen lassen: Da sieht man erst, worum es geht.
    if (!s.druck && s.nr > 0) verfehlt(s, vorfaelle);
    s.im = rund(s.im - s.lang);
    s.nr++;
    s.lang = taktlaenge(s.keim, 'seil', SEIL, s.nr);
    s.druck = null;
  }
  const weg = klemme(s.schwung, -SEIL.faellt * dt, SEIL.tempo * dt), von = f.y;
  s.schwung = Math.abs(s.schwung - weg) < EPS ? 0 : s.schwung - weg;
  f.y = Math.max(SEILENDE, f.y + weg);
  f.tempo = Math.abs(f.y - von) / dt;
  f.vy = 0;
  return f.y >= FLUGBRETT.y - SEIL.arme ? { art: 'hinauf', nach: { ...FLUGBRETT.steig } } : null;
}

// ---------------------------------------------------------------- Das Papierflugzeug

export const neuerFlug = (loch: boolean): Fliegend => ({ art: 'flug', seit: 0, tempo: FLUG.beginnt, nase: 0, rollt: 0, draussen: false, loch });

/** Woran es hier hängen bleibt: die Richtung davon weg, ein Schritt lang; null = frei. */
function stoesst(x: number, y: number, z: number, loch: boolean, fest: readonly Flaeche[]): Punkt | null {
  for (const k of fest) {
    if (!stehtImWeg(k, y, 0)) continue;
    const p = kreisGegen(x, z, FLUG.radius, k);
    if (!p || (loch && k.id === LOCH.wand && imLoch(y + FLUG.mitte, z, FLUG.eng))) continue;
    const l = Math.hypot(p.x - x, p.z - z) || 1;
    return { x: (p.x - x) / l, z: (p.z - z) / l };
  }
  return null;
}

/** `stick`, wie er auf dem Bildschirm steht: x nach rechts lenkt nach rechts, z nach oben (-1) hebt die Nase, nach unten (1) senkt sie. */
export function fliege(f: Lauffigur, g: Fliegend, stick: Punkt, dt: number, fest: readonly Flaeche[], vorfaelle: Meldebuch): Danach {
  const folge = (ist: number, soll: number): number => ist + klemme(soll - ist, -FLUG.traege * dt, FLUG.traege * dt);
  g.seit = rund(g.seit + dt);
  g.nase = folge(g.nase, -stick.z);
  g.rollt = folge(g.rollt, stick.x);
  // Nach rechts heißt von oben gesehen im Uhrzeigersinn, und der Winkel zählt andersherum.
  const w = f.winkel - g.rollt * FLUG.kurve * dt;
  f.winkel = Math.atan2(Math.sin(w), Math.cos(w));
  const neigt = g.nase * (g.nase > 0 ? FLUG.hoch : FLUG.runter) - FLUG.gleitet - Math.max(0, FLUG.traegt - g.tempo) * FLUG.sackt;
  g.tempo = klemme(g.tempo + (-Math.sin(neigt) * FLUG.schwerkraft - FLUG.bremst * g.tempo ** 2 * (1 + FLUG.kurveBremst * Math.abs(g.rollt)) - Math.max(0, FLUG.zaeh - g.tempo) * FLUG.schleppt) * dt, FLUG.langsam, FLUG.schnell);
  const vor = Math.cos(neigt) * g.tempo, vx = Math.sin(f.winkel) * vor, vz = Math.cos(f.winkel) * vor;
  f.vy = Math.sin(neigt) * g.tempo;
  f.tempo = vor;
  const stuecke = Math.max(1, Math.ceil((g.tempo * dt) / STUECK)), h = dt / stuecke;
  for (let i = 0; i < stuecke; i++) {
    const x = f.x + vx * h, z = f.z + vz * h, y = Math.min(FLUG.decke, f.y + f.vy * h), wand = stoesst(x, y, z, g.loch, fest);
    if (wand) {
      vorfaelle.push({ art: 'absturz', wucht: g.tempo, wand });
      if (nebenDerGarage(f)) vorfaelle.push({ art: 'frei' });
      return { art: 'stuerzt', wand };
    }
    f.x = x; f.y = y; f.z = z;
    if (!g.draussen && !inGarage(f)) { g.draussen = true; vorfaelle.push({ art: 'hindurch' }); }
    if (ueberDerGrenze(f)) { vorfaelle.push({ art: 'frei' }); return null; }
    const boden = flaecheUnter(x, z, y + 0.15, fest)?.y ?? 0;
    if (y > boden + 0.02) continue;
    f.y = boden;
    vorfaelle.push(nebenDerGarage(f) ? { art: 'frei' } : { art: 'gelandet' });
    return { art: 'landet' };
  }
  return null;
}
