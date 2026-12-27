/**
 * Das Haus: alle Maße und die reine Geometrie darüber. Server, Vorhersage, Szene und Bots lesen dieselben Listen, damit
 * niemand gegen etwas läuft, das er nicht sieht.
 *
 *   x 0                    20 Klappe           44 Luke   48
 * z 0  +----------------------^---------------------v----+
 *      |  Spielecke        Eingang          Küche        |
 * z 7  < Gitter                             (Schnee)     |
 *      |  (Schnee)                                       |
 *      |                  Werkstatt                      |
 *      |                  (Farbe)          Wohnecke      > z 19 Fenster (über die Kommode)
 * z 22 +--Loch---+                                       |
 *      | Schuh-   Tür                                    |
 *      | karton  |                                       |
 * z 30 +---Brett ~~~> (Kriechgang) ----------------------+
 *
 * Ein zweiter Kriechgang führt von der Werkstatt (16, 21) in die Küche (29, 8).
 *
 * Ein einziger Raum. Nur der Schuhkarton in der Ecke hat eigene Wände, und dort beginnt man bloß. Alles liegt auf einem Boden der
 * Höhe 0. Seine Wände und die massiven Möbel sind Körper, die Außenwände sind der Rand von INNEN. Was das Alien hochheben oder
 * wegwehen kann, sind DINGE: Sie stehen am Anfang dort, wo die Liste sagt, und danach, wo das Alien sie hingestellt hat.
 */
import type { DingArt, DingStand, Durchgang, DurchgangArt, Flaeche, Gang, GlasNr, Punkt, Punkt3, Raum, Rechteck } from './typen.js';
import { DURCHGANG, KANTE, MENSCH } from './werte.js';

export const INNEN = { x0: 0, x1: 48, z0: 0, z1: 30 } as const;
/** Der Schuhkarton: von hier brechen alle auf. */
export const KARTON = { x1: 9, z0: 22 } as const;
/** Schreibtischfläche rundum; bis hierher reicht die Hand. */
export const TISCH = { x0: -12, x1: 60, z0: -9, z1: 42 } as const;
/** Höher, als sich jemand vom höchsten Möbel aus hinaufziehen kann. */
export const WAND = { dicke: 0.4, hoehe: 3.2 } as const;
/** So tief unter dem Boden liegen Kriechgang und Kellerluke; der Kopf bleibt darunter. */
export const TIEFE = 1.3;

/** So viel Spiel hat jeder Höhenvergleich, sonst entscheidet die Rundung. */
const EPS = 1e-6;

export const klemme = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const von = (x0: number, x1: number, z0: number, z1: number): Rechteck => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, b: x1 - x0, t: z1 - z0 });

/** Im Schuhkarton oder im Haus; null außerhalb. Der Karton ist oben offen: Das Licht des Alien und seine Hand kommen überall hinein. */
export function raumBei(x: number, z: number): Raum | null {
  if (x < INNEN.x0 || x > INNEN.x1 || z < INNEN.z0 || z > INNEN.z1) return null;
  return x < KARTON.x1 && z > KARTON.z0 ? 'start' : 'haus';
}

// ---------------------------------------------------------------- Was fest steht

export const unterkante = (f: Flaeche): number => f.y - f.dicke;

export const BODEN: Flaeche = { id: 'boden', y: 0, dicke: 0.1, ...von(INNEN.x0, INNEN.x1, INNEN.z0, INNEN.z1) };

/** Ausgeschnitten in der Pappe, man läuft einfach hindurch: die Tür nach rechts und das Mauseloch nach hinten. */
export const OEFFNUNG = { tuer: { von: 25.0, bis: 26.7 }, loch: { von: 2.3, bis: 3.7 } } as const;
const wand = (id: string, r: Rechteck): Flaeche => ({ id, y: WAND.hoehe, dicke: WAND.hoehe, ...r });
const W = WAND.dicke / 2;
/** Die zwei Wände des Schuhkartons, die ins Haus zeigen, je mit ihrer Öffnung. */
export const WAENDE: readonly Flaeche[] = [
  wand('karton-rechts-a', von(KARTON.x1 - W, KARTON.x1 + W, KARTON.z0 - W, OEFFNUNG.tuer.von)),
  wand('karton-rechts-b', von(KARTON.x1 - W, KARTON.x1 + W, OEFFNUNG.tuer.bis, INNEN.z1)),
  wand('karton-hinten-a', von(INNEN.x0, OEFFNUNG.loch.von, KARTON.z0 - W, KARTON.z0 + W)),
  wand('karton-hinten-b', von(OEFFNUNG.loch.bis, KARTON.x1 - W, KARTON.z0 - W, KARTON.z0 + W)),
];

/** Massiv und schwer: Darauf klettert man, darunter kommt niemand, und das Alien lässt es stehen. */
export type MoebelArt = 'zeile' | 'truhe' | 'sofa' | 'lehne' | 'kommode' | 'buecher' | 'streichholz' | 'garnrolle' | 'radiergummi' | 'wuerfel' | 'schneekugel' | 'eimer';
export interface Moebel extends Flaeche { art: MoebelArt }
/**
 * Zwei Regeln für jedes neue Möbel: höchstens WAND.hoehe - KANTE.hoehe hoch, sonst zieht sich jemand auf eine Wand; und entweder dicht
 * an der Wand oder so weit davon weg, dass eine Figur dazwischenpasst, sonst fällt jemand in den Spalt.
 */
const moebel = (art: MoebelArt, x: number, z: number, b: number, t: number, h: number, rund = false): Moebel =>
  ({ id: '', art, x, z, b, t, y: h, dicke: h, ...(rund ? { rund } : {}) });
export const MOEBEL: readonly Moebel[] = [
  // Schuhkarton
  moebel('streichholz', 2.2, 29.55, 1.6, 0.9, 0.8),
  moebel('buecher', 0.9, 24.4, 1.8, 1.3, 1.0),
  // Spielecke
  moebel('schneekugel', 6.4, 11.6, 1.7, 1.7, 1.2, true),
  moebel('wuerfel', 11.6, 8.9, 1, 1, 1.4),
  moebel('garnrolle', 0.45, 0.45, 0.9, 0.9, 1.2, true),
  moebel('buecher', 0.9, 18.4, 1.8, 1.3, 1.0),
  // Eingang
  moebel('radiergummi', 24.2, 0.35, 1.5, 0.7, 0.6),
  moebel('garnrolle', 15.9, 0.45, 0.9, 0.9, 1.2, true),
  // Küche. Die Truhe steht offen, davor liegt der Schnee.
  moebel('zeile', 32.0, 0.7, 9.0, 1.4, 1.4),
  moebel('truhe', 39.6, 0.8, 3.0, 1.6, 1.4),
  // Werkstatt
  moebel('eimer', 19.6, 14.1, 1.3, 1.0, 0.8),
  moebel('eimer', 28.7, 21.3, 1.3, 1.0, 0.8),
  moebel('streichholz', 22.6, 23.0, 1.6, 0.9, 0.8),
  // Wohnecke
  moebel('sofa', 39.0, 28.8, 4.2, 1.2, 0.8),
  moebel('lehne', 39.0, 29.7, 4.2, 0.6, 1.4),
  moebel('kommode', 47.2, 19.0, 1.6, 2.8, 1.2),
  moebel('wuerfel', 34.2, 23.4, 1, 1, 1.4),
  moebel('buecher', 47.1, 29.35, 1.8, 1.3, 1.0),
].map((m, i) => ({ ...m, id: `moebel-${i}` }));

export const GLASMASS = { radius: 0.9, hoehe: 1.8 } as const;
/** Mitten im Haus: Von überall ist eines nah, und wer befreien will, muss ins Offene. */
export const GLAESER: readonly (Punkt & { nr: GlasNr })[] = [{ nr: 0, x: 16.2, z: 12.4 }, { nr: 1, x: 34.6, z: 16.4 }];

export const STARTPLAETZE: readonly Punkt3[] = [{ x: 4.4, y: 0, z: 26.2 }, { x: 3.2, y: 0, z: 26.8 }, { x: 5.6, y: 0, z: 26.8 }];
/** Mitten über dem Haus: Hier hängt die Hand nach jeder Aufgabe. */
export const HANDSTART: Punkt3 = { x: 24, y: 1.6, z: 15.5 };

export const KASTENMASS = { b: 0.9, t: 0.7, h: 0.5 } as const;
/** Kästchen mit Schloss, übers ganze Haus verteilt. Welche diese Runde einen Schlüssel haben, würfelt kasten.ts; die anderen stehen offen da. */
export const KAESTEN: readonly (Punkt & { nr: number })[] = [
  [5.8, 7.4], [10.6, 19.8], [20.2, 11.0], [36.4, 8.4], [46.6, 10.0], [28.4, 13.4], [41.4, 17.8], [20.8, 28.6], [31.6, 21.4],
].map(([x, z], nr) => ({ nr, x: x!, z: z! }));

/** Alles, was die ganze Runde bleibt, wo es ist. Was beweglich ist, legt festMit() dazu. */
export const FEST: readonly Flaeche[] = [
  BODEN, ...WAENDE, ...MOEBEL,
  ...KAESTEN.map((k): Flaeche => ({ id: `kasten-${k.nr}`, x: k.x, z: k.z, b: KASTENMASS.b, t: KASTENMASS.t, y: KASTENMASS.h, dicke: KASTENMASS.h })),
  ...GLAESER.map((g): Flaeche => ({ id: `glas-${g.nr}`, x: g.x, z: g.z, b: 2 * GLASMASS.radius, t: 2 * GLASMASS.radius, y: GLASMASS.hoehe, dicke: GLASMASS.hoehe, rund: true })),
];

// ---------------------------------------------------------------- Dinge: verstecken, heben, wegwehen

/** `heben`: Die Hand nimmt es und muss es wieder abstellen. `wehen`: Es fliegt weg, danach hat sie kurz Pause. */
export interface Dingmass { weise: 'heben' | 'wehen'; b: number; t: number; h: number; rund: boolean; /** Steht auf Beinen: Man läuft darunter und kann darauf klettern. Alles andere schluckt einen einfach. */ beine: boolean }
export const DINGMASS: Record<DingArt, Dingmass> = {
  tisch: { weise: 'heben', b: 3.4, t: 2.2, h: 1.5, rund: false, beine: true },
  bett: { weise: 'heben', b: 4.2, t: 2.4, h: 1.5, rund: false, beine: true },
  bank: { weise: 'heben', b: 3.0, t: 1.4, h: 1.4, rund: false, beine: true },
  hocker: { weise: 'heben', b: 1.7, t: 1.7, h: 1.4, rund: false, beine: true },
  karton: { weise: 'heben', b: 1.8, t: 1.8, h: 1.5, rund: false, beine: false },
  busch: { weise: 'wehen', b: 2.1, t: 2.1, h: 1.6, rund: true, beine: false },
  papier: { weise: 'wehen', b: 2.0, t: 2.0, h: 1.4, rund: true, beine: false },
  zeitung: { weise: 'wehen', b: 2.3, t: 1.7, h: 1.4, rund: false, beine: false },
};
/** So dick ist eine Platte auf Beinen. Darunter bleibt Platz für eine stehende Figur. */
export const PLATTE = 0.2;
export const BEIN = { radius: 0.12, einzug: 0.26 } as const;

export interface Ding extends Punkt { nr: number; art: DingArt }
const ding = (art: DingArt, x: number, z: number): Omit<Ding, 'nr'> => ({ art, x, z });
/** Wo die Dinge am Anfang stehen. Von jeder freien Stelle aus ist eines höchstens VERSTECKWEITE entfernt; das prüft jagd-arena.test.ts. */
export const DINGE: readonly Ding[] = [
  // Schuhkarton
  ding('karton', 6.9, 24.0), ding('zeitung', 5.2, 28.7),
  // Spielecke
  ding('bett', 3.6, 3.2), ding('busch', 9.0, 2.2), ding('hocker', 13.0, 4.6), ding('papier', 2.6, 9.6), ding('tisch', 9.6, 6.6),
  ding('busch', 2.4, 14.8), ding('tisch', 8.2, 16.6), ding('karton', 12.6, 13.4), ding('zeitung', 5.6, 20.2),
  // Eingang
  ding('busch', 17.6, 3.6), ding('karton', 23.0, 3.4), ding('bank', 18.6, 8.2),
  // Küche
  ding('papier', 27.4, 3.4), ding('tisch', 33.2, 5.6), ding('hocker', 38.4, 5.2), ding('busch', 44.6, 6.4), ding('busch', 26.0, 9.4),
  ding('karton', 41.2, 10.0), ding('zeitung', 32.4, 10.8),
  // Werkstatt
  ding('tisch', 23.6, 13.2), ding('busch', 14.2, 18.2), ding('papier', 19.4, 19.2), ding('tisch', 25.2, 18.4), ding('karton', 11.6, 22.4),
  ding('zeitung', 13.8, 26.6), ding('bank', 18.4, 24.6), ding('busch', 23.4, 27.4),
  // Wohnecke
  ding('tisch', 30.0, 26.0), ding('busch', 30.6, 16.6), ding('tisch', 38.8, 14.8), ding('papier', 44.8, 14.0), ding('hocker', 38.6, 20.0),
  ding('karton', 43.4, 20.6), ding('bett', 38.8, 24.6), ding('busch', 34.4, 28.0), ding('zeitung', 44.2, 25.6),
].map((d, nr) => ({ ...d, nr }));
export const VERSTECKWEITE = 6.5;

/** Grundriss und Höhe eines Dings, das an dieser Stelle steht. */
export function dingFlaeche(nr: number, ort: Punkt): Flaeche {
  const m = DINGMASS[DINGE[nr]!.art];
  return { id: `ding-${nr}`, x: ort.x, z: ort.z, b: m.b, t: m.t, y: m.h, dicke: m.beine ? PLATTE : m.h, ...(m.rund ? { rund: true } : {}) };
}
/** Die Beine. Das Modell im Client zeichnet sie nach denselben Zahlen: Woran man sichtbar stößt, daran stößt man auch. */
export function dingBeine(nr: number, ort: Punkt): Flaeche[] {
  const m = DINGMASS[DINGE[nr]!.art];
  if (!m.beine) return [];
  return [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j], ecke): Flaeche => ({
    id: `bein-${nr}-${ecke}`, x: ort.x + i! * (m.b / 2 - BEIN.einzug), z: ort.z + j! * (m.t / 2 - BEIN.einzug), b: 2 * BEIN.radius, t: 2 * BEIN.radius,
    y: m.h - PLATTE, dicke: m.h - PLATTE, rund: true,
  }));
}

/**
 * Woran man gerade stößt: das Feste und dazu die Dinge auf Beinen, die stehen. Was in der Hand hängt oder fliegt, stößt niemanden, und in
 * Büsche und Kartons schlüpft man hinein.
 *
 * Liefert dieselbe Liste, solange sich nichts bewegt hat: Sie wird in jedem Takt und vom Gerät je Bild gebraucht. Jede Runde und jedes
 * Gerät macht sich seinen eigenen Rechner, sonst rührten zwei Runden in derselben Liste.
 */
export function festmacher(): (dinge: readonly DingStand[]) => readonly Flaeche[] {
  let da: string | null = null, liste: readonly Flaeche[] = FEST;
  return (dinge) => {
    const stehend = dinge.filter((d) => d.lage === 'steht' && DINGMASS[DINGE[d.nr]!.art].beine);
    const jetzt = stehend.map((d) => `${d.nr}:${d.x}:${d.z}`).join(' ');
    if (jetzt === da) return liste;
    da = jetzt;
    return liste = [...FEST, ...stehend.flatMap((d) => [dingFlaeche(d.nr, d), ...dingBeine(d.nr, d)])];
  };
}

/** Das Ding, das jemanden verbirgt, der hier mit den Füßen auf y steht; null = ungeschützt. */
export const versteckBei = (x: number, y: number, z: number, dinge: readonly DingStand[]): DingStand | null =>
  (y > 0.5 ? null : dinge.find((d) => d.lage === 'steht' && liegtUeber(dingFlaeche(d.nr, d), x, z)) ?? null);
/** Unter einem Ding oder unter dem Boden: Die Hand greift dort nicht, und das Alien sieht ihn nicht. */
export const istVerdeckt = (x: number, y: number, z: number, dinge: readonly DingStand[]): boolean => y < -0.5 || versteckBei(x, y, z, dinge) !== null;

/** Das Ding unter dem Finger. Etwas daneben zählt auch, am Handy ist ein Hocker klein. */
export function dingUnter(x: number, z: number, dinge: readonly DingStand[], daneben = 0): DingStand | null {
  let bestes: DingStand | null = null, wert = Infinity;
  for (const d of dinge) {
    if (d.lage !== 'steht') continue;
    const f = dingFlaeche(d.nr, d);
    if (!liegtUeber({ ...f, b: f.b + 2 * daneben, t: f.t + 2 * daneben }, x, z)) continue;
    const w = Math.hypot(x - d.x, z - d.z);
    if (w < wert) { wert = w; bestes = d; }
  }
  return bestes;
}

/** Berühren sich zwei Grundrisse, wenn dazwischen `luft` frei bleiben soll? Rundes zählt hier als sein Viereck, das ist nie zu knapp. */
const zuNah = (a: Rechteck, b: Rechteck, luft: number): boolean => Math.abs(a.x - b.x) < (a.b + b.b) / 2 + luft && Math.abs(a.z - b.z) < (a.t + b.t) / 2 + luft;
/** Eine Figur passt gerade noch vorbei. */
const GASSE = 2 * MENSCH.radius + 0.1;
/** So weit bleibt jedes Ende eines Durchgangs frei. */
const VORPLATZ = 0.9;

/**
 * Passt dieses Ding hierher? Nicht auf Festes, nicht auf ein anderes Ding, nicht vor einen Durchgang, und nicht so dicht an eine Wand, dass
 * jemand in den Spalt fällt. Neben Büschen und Kartons braucht es keinen: An ihnen stößt niemand, und sonst landete ein Tisch viele Meter
 * von der Hand entfernt. `luftig`: Hier hängt gerade jemand in Höhe der Platte, er steckte sonst darin.
 */
export function dingPasst(nr: number, ort: Punkt, dinge: readonly DingStand[], luftig: readonly Punkt[] = []): boolean {
  const m = DINGMASS[DINGE[nr]!.art], f = dingFlaeche(nr, ort), luft = m.beine ? GASSE : 0.05;
  if (f.x - f.b / 2 < INNEN.x0 + luft || f.x + f.b / 2 > INNEN.x1 - luft || f.z - f.t / 2 < INNEN.z0 + luft || f.z + f.t / 2 > INNEN.z1 - luft) return false;
  if (FEST.some((k) => k !== BODEN && zuNah(f, k, luft))) return false;
  if (dinge.some((d) => d.nr !== nr && d.lage !== 'gehoben' && zuNah(f, dingFlaeche(d.nr, d), m.beine && DINGMASS[DINGE[d.nr]!.art].beine ? GASSE : 0.1))) return false;
  if (FREIHALTEN.some((e) => zuNah(f, { x: e.x, z: e.z, b: 0, t: 0 }, VORPLATZ))) return false;
  return !m.beine || !luftig.some((p) => zuNah(f, { x: p.x, z: p.z, b: 2 * MENSCH.radius, t: 2 * MENSCH.radius }, 0));
}
/** Die nächste Stelle um `ort`, an der es stehen kann; null, wenn im Umkreis von 12 m keine ist. */
export function platzFuerDing(nr: number, ort: Punkt, dinge: readonly DingStand[], luftig: readonly Punkt[] = []): Punkt | null {
  for (let weit = 0; weit <= 12; weit += 0.5) {
    const teile = Math.max(1, Math.round(weit * 8));
    for (let i = 0; i < teile; i++) {
      const w = (i / teile) * 2 * Math.PI, p = { x: ort.x + Math.sin(w) * weit, z: ort.z + Math.cos(w) * weit };
      if (dingPasst(nr, p, dinge, luftig)) return p;
    }
  }
  return null;
}

// ---------------------------------------------------------------- Was Spuren macht

/** Ein Fleck am Boden, eine Ellipse. */
export interface Fleck extends Punkt { rx: number; rz: number }
export const aufFleck = (f: Fleck, x: number, z: number): boolean => ((x - f.x) / f.rx) ** 2 + ((z - f.z) / f.rz) ** 2 <= 1;
/** Aus der offenen Truhe in der Küche und aus der zerbrochenen Schneekugel. Der Weg zur Luke und zum Gitter führt hindurch oder dicht vorbei. */
export const SCHNEE: readonly Fleck[] = [{ x: 41.6, z: 4.6, rx: 5.2, rz: 3.4 }, { x: 5.4, z: 10.6, rx: 4.9, rz: 4.4 }];
/** Umgekippt: Wer hineintritt, hat danach bunte Schuhe. `farbe` ab 1, 0 heißt sauber. */
export interface Lache extends Fleck { farbe: number }
export const LACHEN: readonly Lache[] = [
  { x: 21.2, z: 15.9, rx: 1.9, rz: 1.4, farbe: 1 },
  { x: 27.0, z: 21.9, rx: 1.8, rz: 1.3, farbe: 2 },
  // Mehl aus einer umgekippten Tüte.
  { x: 30.2, z: 2.9, rx: 1.7, rz: 1.1, farbe: 3 },
];

// ---------------------------------------------------------------- Durchgänge

const durchgang = (art: DurchgangArt, a: Punkt3, b: Punkt3): Omit<Durchgang, 'nr'> => ({ art, a, b, hinaus: art !== 'brett', unten: art === 'brett' || art === 'luke' });
export const DURCHGAENGE: readonly Durchgang[] = [
  durchgang('brett', { x: 7.9, y: 0, z: 28.9 }, { x: 11.4, y: 0, z: 28.9 }),
  // Der Geheimgang quer durchs Haus: Wer in der Werkstatt gejagt wird, taucht in der Küche wieder auf.
  durchgang('brett', { x: 16.0, y: 0, z: 21.2 }, { x: 29.4, y: 0, z: 8.0 }),
  // Aus dem Haus: an jeder Seite höchstens einer, damit das Alien nie zwei zugleich im Licht hat. In der Haustür ist eine Katzenklappe.
  durchgang('klappe', { x: 20.4, y: 0, z: INNEN.z0 + 0.4 }, { x: 20.4, y: 0, z: INNEN.z0 - 2 }),
  // Von der Kommode aus: Dafür ist der Sprung da.
  durchgang('fenster', { x: INNEN.x1 - 0.5, y: 1.2, z: 19 }, { x: INNEN.x1 + 2.2, y: 0, z: 19 }),
  durchgang('luke', { x: 45.4, y: 0, z: 2.4 }, { x: INNEN.x1 + 2.6, y: 0, z: 2.4 }),
  durchgang('gitter', { x: INNEN.x0 + 0.4, y: 0, z: 7 }, { x: INNEN.x0 - 2, y: 0, z: 7 }),
].map((d, nr) => ({ ...d, nr }));
/** Hier stellt das Alien nichts hin: vor jedem Durchgang und in den Öffnungen des Kartons. */
const FREIHALTEN: readonly Punkt[] = [
  ...DURCHGAENGE.flatMap((d) => [d.a, d.b]),
  { x: KARTON.x1, z: (OEFFNUNG.tuer.von + OEFFNUNG.tuer.bis) / 2 }, { x: (OEFFNUNG.loch.von + OEFFNUNG.loch.bis) / 2, z: KARTON.z0 },
];
/** Unter dem Boden dauert ein langer Weg länger, ist aber schneller als außen herum. */
export const gangDauer = (d: Durchgang): number =>
  DURCHGANG.dauer[d.art] + (d.art === 'brett' ? Math.hypot(d.b.x - d.a.x, d.b.z - d.a.z) * DURCHGANG.jeMeter : 0);

/**
 * Wo jemand ist, der sich seit `gang.dauer - gang.rest` Sekunden durch diesen Durchgang bewegt. Zuerst an das Ende heran, an dem
 * er losging, dann hindurch: unter dem Boden oder, am Fenster, über das Fensterbrett.
 */
export function gangOrt(gang: Gang): Punkt3 & { winkel: number } {
  const d = DURCHGAENGE[gang.nr]!, [ein, aus] = gang.rueck ? [d.b, d.a] : [d.a, d.b], anteil = 1 - gang.rest / gang.dauer;
  const sims = d.art === 'fenster' ? 1.45 : null;
  const wege: (Punkt3 & { bei: number })[] = [
    { ...gang.von, bei: 0 }, { ...ein, bei: 0.12 },
    ...(d.unten ? [{ ...ein, y: -TIEFE, bei: 0.24 }, { ...aus, y: -TIEFE, bei: 0.86 }] : []),
    ...(sims !== null ? [{ x: INNEN.x1 - 0.1, y: sims, z: ein.z, bei: 0.4 }, { x: INNEN.x1 + 0.6, y: sims, z: ein.z, bei: 0.62 }] : []),
    { ...aus, bei: 1 },
  ];
  const i = Math.max(1, wege.findIndex((w) => w.bei >= anteil)), a = wege[i - 1]!, b = wege[i]!, t = klemme((anteil - a.bei) / (b.bei - a.bei), 0, 1);
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, winkel: Math.atan2(aus.x - ein.x, aus.z - ein.z) };
}

// ---------------------------------------------------------------- Höhen

/** Liegt die Stelle im Grundriss? */
export const liegtUeber = (f: Flaeche, x: number, z: number): boolean => (f.rund
  ? Math.hypot(x - f.x, z - f.z) <= f.b / 2 + EPS
  : Math.abs(x - f.x) <= f.b / 2 + EPS && Math.abs(z - f.z) <= f.t / 2 + EPS);

/** Die höchste Fläche an dieser Stelle, die nicht über y liegt. null nur außerhalb des Hauses oder unter dem Boden. */
export function flaecheUnter(x: number, z: number, y: number, fest: readonly Flaeche[]): Flaeche | null {
  let beste: Flaeche | null = null;
  for (const f of fest) if (f.y <= y + EPS && (!beste || f.y > beste.y) && liegtUeber(f, x, z)) beste = f;
  return beste;
}
/** Worüber die Hand schwebt. null über dem Schreibtisch, dort gilt Höhe 0. */
export const obersteFlaeche = (x: number, z: number, fest: readonly Flaeche[]): Flaeche | null => flaecheUnter(x, z, Infinity, fest);

// ---------------------------------------------------------------- Kreis gegen Körper

/** Schiebt einen Kreis seitlich aus einem Körper heraus; null = berührt ihn nicht. */
export function kreisGegen(x: number, z: number, r: number, f: Flaeche): Punkt | null {
  // Fast alles ist weit weg, und gefragt wird nach jedem Bein jedes Tischs.
  if (Math.abs(x - f.x) >= f.b / 2 + r || Math.abs(z - f.z) >= f.t / 2 + r) return null;
  if (f.rund) {
    const dx = x - f.x, dz = z - f.z, d = Math.hypot(dx, dz), weit = f.b / 2 + r;
    if (d >= weit) return null;
    return d < EPS ? { x: f.x, z: f.z + weit } : { x: f.x + (dx / d) * weit, z: f.z + (dz / d) * weit };
  }
  const x0 = f.x - f.b / 2, x1 = f.x + f.b / 2, z0 = f.z - f.t / 2, z1 = f.z + f.t / 2;
  if (x >= x0 && x <= x1 && z >= z0 && z <= z1) {
    // Die Kante gehört zum Innen: Von dort hat der Weg hinaus keine Länge, und durch null geteilt käme NaN heraus.
    const wege = [x - x0, x1 - x, z - z0, z1 - z], i = wege.indexOf(Math.min(...wege));
    return i === 0 ? { x: x0 - r, z } : i === 1 ? { x: x1 + r, z } : i === 2 ? { x, z: z0 - r } : { x, z: z1 + r };
  }
  const nx = klemme(x, x0, x1), nz = klemme(z, z0, z1), dx = x - nx, dz = z - nz, d = Math.hypot(dx, dz);
  return d >= r ? null : { x: nx + (dx / d) * r, z: nz + (dz / d) * r };
}

/** Steht dieser Körper einer Figur mit den Füßen auf y im Weg? Was höchstens `stufe` höher ist, tritt sie hinauf. */
export const stehtImWeg = (f: Flaeche, y: number, stufe: number): boolean => f.y > y + stufe + EPS && unterkante(f) < y + MENSCH.hoehe - EPS;

const imHaus = (x: number, z: number, r: number): boolean => x >= INNEN.x0 + r - EPS && x <= INNEN.x1 - r + EPS && z >= INNEN.z0 + r - EPS && z <= INNEN.z1 - r + EPS;

/** Passt eine Figur mit den Füßen auf y hierher, ohne in etwas zu stecken? */
export const istFrei = (x: number, y: number, z: number, fest: readonly Flaeche[]): boolean =>
  imHaus(x, z, MENSCH.radius)
  // Ein Tausendstel kleiner, sonst gilt eine gerade herausgeschobene Figur durch Rundung weiter als drin.
  && !fest.some((f) => stehtImWeg(f, y, 0) && kreisGegen(x, z, MENSCH.radius - 1e-3, f) !== null);

// ---------------------------------------------------------------- Kanten

export interface Kante { y: number; /** Hier steht, wer sich hochgezogen hat. */ nach: Punkt3 }

/**
 * Die höchste Kante in Reichweite, die zwischen den Höhen `ab` (ausschließlich) und `bis` liegt und in Richtung `richtung`
 * (Länge 1) vor der Figur, und auf der auch Platz für sie ist.
 */
export function kanteBei(ort: Punkt, richtung: Punkt, ab: number, bis: number, fest: readonly Flaeche[]): Kante | null {
  let beste: Kante | null = null;
  const r = MENSCH.radius + KANTE.naehe;
  for (const f of fest) {
    if (f.y <= ab + EPS || f.y > bis + EPS || (beste && f.y <= beste.y)) continue;
    // Nächster Punkt am Grundriss und die Richtung dorthin.
    let nx: number, nz: number;
    if (f.rund) {
      const d = Math.hypot(ort.x - f.x, ort.z - f.z) || 1;
      nx = f.x + ((ort.x - f.x) / d) * (f.b / 2);
      nz = f.z + ((ort.z - f.z) / d) * (f.b / 2);
    } else {
      nx = klemme(ort.x, f.x - f.b / 2, f.x + f.b / 2);
      nz = klemme(ort.z, f.z - f.t / 2, f.z + f.t / 2);
    }
    const dx = nx - ort.x, dz = nz - ort.z, d = Math.hypot(dx, dz);
    if (d > r || d < EPS || liegtUeber(f, ort.x, ort.z)) continue;
    if ((dx * richtung.x + dz * richtung.z) / d < 0.3) continue;
    const nach = { x: nx + (dx / d) * KANTE.dahinter, y: f.y, z: nz + (dz / d) * KANTE.dahinter };
    if (flaecheUnter(nach.x, nach.z, f.y, fest)?.y !== f.y || !istFrei(nach.x, nach.y, nach.z, fest)) continue;
    beste = { y: f.y, nach };
  }
  return beste;
}
