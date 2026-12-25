/**
 * Die Bewegung der Menschen: laufen, springen, fallen, Kanten greifen, klettern, mitfahren.
 *
 * menschSchritt() ist eine reine Funktion. Der Server rechnet damit jeden Takt, das Gerät sagt mit genau derselben die eigene
 * Figur voraus. Deshalb steht hier alles, was den Weg einer Figur bestimmt, und nichts davon in einem Regelteil.
 *
 * Körper: ein stehender Zylinder. Worauf er steht, entscheidet seine Mitte; woran er stößt, sein ganzer Umfang.
 * Dazu der Eingabepuffer, der aus unregelmäßig eintreffenden Nachrichten einen Schritt je Takt macht.
 */
import {
  FEST, INNEN, KLETTERSTELLEN, flaecheUnter, hoeheAuf, istFrei, kanteBei, klemme, kreisGegen, liegtUeber, richtungVon, stehtImWeg, unterkante, zugFlaechen,
} from './arena.js';
import { beitragVon } from './bauwerke.js';
import type { Eingabe, Flaeche, Kletterstelle, Lauffigur, MenschId, MenschZustand, Punkt, Punkt3, Umfeld, Umfeldlage } from './typen.js';
import { KANTE, KLETTERN, MENSCH } from './werte.js';

/** Was in einem Schritt geschah. runde.ts macht daraus Ereignisse, das Gerät Klang und Staub. */
export type Vorfall =
  | { art: 'sprung' }
  /** So tief ging es, gemessen von der Absprungfläche; negativ, wenn es hinaufging. */
  | { art: 'landung'; hoehe: number }
  | { art: 'benutzt'; bauwerk: number };
export interface Schritt { figur: Lauffigur; vorfaelle: Vorfall[] }

/** Diese Figuren führt ein Regelteil, die Bewegung fasst sie nicht an. */
const GEFUEHRT: ReadonlySet<MenschZustand> = new Set(['gehoben', 'zappelt', 'im_glas', 'jubelt']);
/** Diese Zustände bleiben, bis die Figur losläuft oder springt. */
const GEBUNDEN: ReadonlySet<MenschZustand> = new Set(['baut', 'befreit', 'steigt_aus']);
export const wirdGefuehrt = (f: { zustand: MenschZustand }): boolean => GEFUEHRT.has(f.zustand);

const EPS = 1e-6;
/** Weiter als das bewegt sich nichts am Stück, sonst springt eine schnelle Figur durch die Pappe. */
const STUECK = 0.1;
const sprungTempo = (hoehe: number): number => Math.sqrt(2 * MENSCH.schwerkraft * hoehe);
/** Zählt herunter; der Rest einer Rundung gilt als abgelaufen, sonst dauert alles einen Takt zu lang. */
const zaehle = (rest: number, dt: number): number => (rest - dt < EPS ? 0 : rest - dt);

// ---------------------------------------------------------------- Umfeld und Figur

/** Welt oder Sicht hinein, Umfeld heraus. `ohne`: die eigene Figur, sie nimmt sich an der Leiter nicht selbst den Platz. */
export function umfeldFuer(lage: Umfeldlage, ohne?: MenschId): Umfeld {
  const flaechen: Flaeche[] = zugFlaechen(lage.nachschub.zug);
  const kletterstellen: Kletterstelle[] = [];
  for (const b of lage.bauwerke) {
    const beitrag = beitragVon(b, lage.zeit);
    flaechen.push(...beitrag.flaechen);
    kletterstellen.push(...beitrag.kletterstellen);
  }
  const voll = [...KLETTERSTELLEN, ...kletterstellen]
    .filter((s) => lage.menschen.filter((f) => f.id !== ohne && f.klettertAn === s.id).length >= s.platz).map((s) => s.id);
  return { flaechen, kletterstellen, voll, schuettelt: lage.alien.schuettelt?.stufe === 'laeuft' };
}

export const neueLauffigur = (ort: Punkt3, winkel = 0): Lauffigur => ({
  x: ort.x, y: ort.y, z: ort.z, vx: 0, vz: 0, vy: 0, winkel, tempo: 0, amBoden: true, zustand: 'steht',
  klettertAn: null, kletterSinn: 1, kletterPause: 0, absprungY: ort.y, kanteBis: ort.y, hochzug: null,
  sprungWunsch: 0, nachsicht: 0, sprungUnten: false, benommen: 0, haende: null,
});

/** Nur die Felder der Bewegung, als Kopie. So geht die eigene Figur an das Gerät. */
export const lauffigurVon = (f: Lauffigur): Lauffigur => ({
  x: f.x, y: f.y, z: f.z, vx: f.vx, vz: f.vz, vy: f.vy, winkel: f.winkel, tempo: f.tempo, amBoden: f.amBoden, zustand: f.zustand,
  klettertAn: f.klettertAn, kletterSinn: f.kletterSinn, kletterPause: f.kletterPause, absprungY: f.absprungY, kanteBis: f.kanteBis,
  hochzug: f.hochzug && { ...f.hochzug, von: { ...f.hochzug.von }, nach: { ...f.hochzug.nach } },
  sprungWunsch: f.sprungWunsch, nachsicht: f.nachsicht, sprungUnten: f.sprungUnten, benommen: f.benommen, haende: f.haende,
});

/** Lässt eine Figur dort fallen, wo sie ist: vom Seil geschüttelt, aus der Hand entwischt. Ändert sie unmittelbar. */
export function fallenLassen(f: Lauffigur): void {
  f.klettertAn = null;
  f.hochzug = null;
  f.kletterPause = KLETTERN.pause;
  f.vx = f.vz = f.vy = 0;
  f.amBoden = false;
  f.nachsicht = 0;
  f.absprungY = f.y;
  f.kanteBis = f.y;
  f.zustand = 'faellt';
}

// ---------------------------------------------------------------- Ein Schritt

export function menschSchritt(alt: Lauffigur, eingabe: Eingabe, umfeld: Umfeld, dt: number): Schritt {
  const f = lauffigurVon(alt), vorfaelle: Vorfall[] = [];
  const gedrueckt = eingabe.springen && !f.sprungUnten;
  f.sprungUnten = eingabe.springen;
  if (wirdGefuehrt(f)) { f.tempo = 0; f.sprungWunsch = 0; return { figur: f, vorfaelle }; }
  if (gedrueckt) f.sprungWunsch = MENSCH.vorlauf;

  const wach = f.benommen <= 0;
  const lenkung = wach ? gelesen(eingabe) : { x: 0, z: 0 };
  if (f.hochzug) hochziehen(f, umfeld, dt);
  else if (f.klettertAn !== null) klettern(f, lenkung, umfeld, dt);
  else gehenUndFallen(f, lenkung, umfeld, dt, vorfaelle, wach);

  // Erst nach dem Prüfen herunterzählen, sonst wäre der Vorlauf um einen Takt kürzer als angegeben.
  f.sprungWunsch = zaehle(f.sprungWunsch, dt);
  f.kletterPause = zaehle(f.kletterPause, dt);
  if (!wach) f.benommen = zaehle(f.benommen, dt);
  f.zustand = zustandVon(f, lenkung);
  return { figur: f, vorfaelle };
}

/** Totzone und höchstens Länge 1: Schräg darf nicht schneller sein als geradeaus, langsamer schon. */
function gelesen(e: Punkt): Punkt {
  const l = Math.hypot(e.x, e.z);
  // + 0 macht aus -0 eine 0: Über die Leitung kommt -0 als 0 an, und die Vorhersage soll dasselbe rechnen.
  return l < MENSCH.eingabeTot ? { x: 0, z: 0 } : { x: e.x / Math.max(1, l) + 0, z: e.z / Math.max(1, l) + 0 };
}

function zustandVon(f: Lauffigur, lenkung: Punkt): MenschZustand {
  if (f.hochzug) return 'zieht_hoch';
  if (f.klettertAn !== null) return 'klettert';
  if (f.benommen > 0) return 'benommen';
  if (!f.amBoden) return f.vy > 0 ? 'springt' : 'faellt';
  if (GEBUNDEN.has(f.zustand) && lenkung.x === 0 && lenkung.z === 0) return f.zustand;
  return f.haende ? 'traegt' : f.tempo > 0.1 ? 'laeuft' : 'steht';
}

function hochziehen(f: Lauffigur, umfeld: Umfeld, dt: number): void {
  const h = f.hochzug!, ziel = FEST.find((k) => k.id === h.auf) ?? umfeld.flaechen.find((k) => k.id === h.auf);
  // Benommen (geklopft) oder die Kante ist weg (abgerissen, Wagen gehoben).
  if (!ziel || f.benommen > 0) { fallenLassen(f); return; }
  h.von.x += (ziel.vx ?? 0) * dt;
  h.von.z += (ziel.vz ?? 0) * dt;
  Object.assign(h.nach, mitgefahren(h.nach, ziel, dt));
  h.nach.y = hoeheAuf(ziel, h.nach.x, h.nach.z);
  h.rest = zaehle(h.rest, dt);
  // Erst hinauf, dann hinüber, sonst ginge die Figur durch die Kante.
  const weit = 1 - h.rest / h.dauer, hinauf = Math.min(1, weit / 0.7), hinueber = Math.max(0, (weit - 0.5) / 0.5);
  f.x = h.von.x + (h.nach.x - h.von.x) * hinueber;
  f.y = h.von.y + (h.nach.y - h.von.y) * hinauf;
  f.z = h.von.z + (h.nach.z - h.von.z) * hinueber;
  f.tempo = 0;
  if (h.rest > 0) return;
  f.x = h.nach.x; f.y = h.nach.y; f.z = h.nach.z;
  f.hochzug = null;
  aufBoden(f);
}

/** Steht wieder. Ab hier zählen Fall und Kante von dieser Höhe. */
function aufBoden(f: Lauffigur): void {
  f.amBoden = true;
  f.vy = 0;
  f.nachsicht = MENSCH.nachsicht;
  f.absprungY = f.y;
  f.kanteBis = f.y + (f.haende === 'ballon' ? KANTE.hoeheBallon : KANTE.hoehe);
}

function beginneHochzug(f: Lauffigur, nach: Punkt3, auf: string, dauer: number): void {
  f.klettertAn = null;
  f.amBoden = false;
  f.vx = f.vz = f.vy = 0;
  f.nachsicht = 0;
  f.hochzug = { von: { x: f.x, y: f.y, z: f.z }, nach: { ...nach }, rest: dauer, dauer, auf };
}

// ---------------------------------------------------------------- Klettern

const kletterTempo = (s: Kletterstelle, f: Lauffigur): number => (f.haende ? KLETTERN.tempoGross : KLETTERN.tempo)[s.art];

function klettern(f: Lauffigur, lenkung: Punkt, umfeld: Umfeld, dt: number): void {
  const s = [...KLETTERSTELLEN, ...umfeld.kletterstellen].find((k) => k.id === f.klettertAn);
  if (!s || f.benommen > 0 || umfeld.schuettelt || kletterTempo(s, f) === 0) { fallenLassen(f); f.tempo = 0; return; }
  const zu = richtungVon(s.viertel);
  f.winkel = Math.atan2(zu.x, zu.z);
  if (f.sprungWunsch > 0) {
    fallenLassen(f);
    f.sprungWunsch = 0;
    // + 0 gegen -0, siehe gelesen().
    f.vx = -zu.x * KLETTERN.abstoss + 0;
    f.vz = -zu.z * KLETTERN.abstoss + 0;
    f.tempo = 0;
    return;
  }
  // Erst vor die Sprossen, dann hinauf: Von hinten käme der Kopf sonst unter die Plattform.
  const quer = klemme((f.x - s.x) * zu.z - (f.z - s.z) * zu.x, -s.breite / 2, s.breite / 2);
  const vorX = s.x - zu.x * KLETTERN.abstand + zu.z * quer, vorZ = s.z - zu.z * KLETTERN.abstand - zu.x * quer;
  const dx = vorX - f.x, dz = vorZ - f.z, d = Math.hypot(dx, dz), weg = MENSCH.tempo * dt;
  if (d > weg) { f.x += (dx / d) * weg; f.z += (dz / d) * weg; f.tempo = MENSCH.tempo; return; }
  f.x = vorX; f.z = vorZ;

  const druck = (lenkung.x * zu.x + lenkung.z * zu.z) * f.kletterSinn;
  const sinn = druck > 0.3 ? 1 : druck < -0.3 ? -1 : 0, tempo = kletterTempo(s, f);
  const boden = flaecheUnter(f.x, f.z, f.y + MENSCH.stufe, umfeld.flaechen), bodenY = boden ? hoeheAuf(boden, f.x, f.z) : 0;
  f.y = Math.min(s.y1, f.y + sinn * tempo * dt);
  f.tempo = sinn === 0 ? 0 : tempo;
  if (sinn <= 0 && f.y <= bodenY + 0.05) {
    // Unten angekommen oder gar nicht erst losgeklettert: wieder ganz normal stehen.
    f.y = bodenY;
    f.klettertAn = null;
    f.kletterPause = KLETTERN.pause;
    f.tempo = 0;
    aufBoden(f);
    return;
  }
  if (sinn > 0 && f.y >= s.y1 - EPS) {
    const weit = KLETTERN.abstand + KLETTERN.dahinter, x = f.x + zu.x * weit, z = f.z + zu.z * weit;
    const oben = flaecheUnter(x, z, s.y1 + 0.05, umfeld.flaechen);
    if (oben && Math.abs(oben.y - s.y1) < 0.1 && istFrei(x, oben.y, z, umfeld.flaechen)) beginneHochzug(f, { x, y: oben.y, z }, oben.id, KLETTERN.aussteigen);
  }
}

/** Steht oder fällt die Figur so an einer Leiter, dass sie von selbst zugreift? */
function greifeSprossen(f: Lauffigur, lenkung: Punkt, umfeld: Umfeld): void {
  const l = Math.hypot(lenkung.x, lenkung.z);
  if (l === 0 || f.kletterPause > 0 || umfeld.schuettelt) return;
  for (const liste of [KLETTERSTELLEN, umfeld.kletterstellen]) for (const s of liste) {
    if (f.y < s.y0 - 0.1 || f.y > (f.amBoden ? s.y1 - 0.5 : s.y1 + 0.05)) continue;
    const zu = richtungVon(s.viertel), dx = f.x - s.x, dz = f.z - s.z;
    const tief = dx * zu.x + dz * zu.z, quer = dx * zu.z - dz * zu.x;
    if (Math.abs(tief) > KLETTERN.naehe || Math.abs(quer) > s.breite / 2 || umfeld.voll.includes(s.id) || kletterTempo(s, f) === 0) continue;
    const hin = (lenkung.x * zu.x + lenkung.z * zu.z) / l, untereHaelfte = f.y < (s.y0 + s.y1) / 2;
    let sinn: 1 | -1;
    if (hin > 0.5 && tief < EPS) sinn = 1;
    // Von hinten, unter der Plattform hervor: weiterlaufen heißt hinauf.
    else if (hin < -0.5 && untereHaelfte && tief > 0) sinn = -1;
    // Oben über die Kante gelaufen: weiterlaufen heißt hinunter.
    else if (hin < -0.5 && !untereHaelfte && !f.amBoden) sinn = 1;
    else continue;
    f.klettertAn = s.id;
    f.kletterSinn = sinn;
    f.amBoden = false;
    f.vx = f.vz = f.vy = 0;
    f.nachsicht = 0;
    return;
  }
}

// ---------------------------------------------------------------- Laufen, springen, fallen

/**
 * Hinter dem Glas bleiben nur 30 cm bis zur Wand. Wer dort hineinfällt, würde zwischen beiden hin- und hergeschoben und käme
 * nie frei; deshalb rutscht er an der Wand entlang bis neben das Glas.
 */
function anDerWandVorbei(p: Punkt, x: number, r: number, k: Flaeche): Punkt {
  const z = klemme(p.z, INNEN.z0 + r, INNEN.z1 - r);
  if (z === p.z) return p;
  const weit = k.b / 2 + r, seitlich = Math.sqrt(Math.max(0, weit * weit - (z - k.z) ** 2));
  return { x: k.x + (x < k.x ? -seitlich : seitlich), z };
}

/** Schiebt den Körper aus allem heraus, was seitlich im Weg steht. null = eingeklemmt. */
function freigeschoben(x: number, y: number, z: number, stufe: number, zusatz: readonly Flaeche[]): Punkt | null {
  const r = MENSCH.radius;
  for (let runde = 0; runde < 5; runde++) {
    let geschoben = false;
    x = klemme(x, INNEN.x0 + r, INNEN.x1 - r);
    z = klemme(z, INNEN.z0 + r, INNEN.z1 - r);
    for (const liste of [FEST, zusatz]) for (const k of liste) {
      if (!stehtImWeg(k, x, z, y, stufe)) continue;
      let p = kreisGegen(x, z, r, k);
      if (!p) continue;
      if (k.rund) p = anDerWandVorbei(p, x, r, k);
      geschoben ||= Math.hypot(p.x - x, p.z - z) > EPS;
      x = p.x; z = p.z;
    }
    if (!geschoben) return { x: klemme(x, INNEN.x0 + r, INNEN.x1 - r), z: klemme(z, INNEN.z0 + r, INNEN.z1 - r) };
  }
  return null;
}

/** Die nächste freie Stelle im Umkreis von einem Meter. */
function freiDaneben(f: Punkt3, zusatz: readonly Flaeche[]): Punkt | null {
  for (let weit = 0.1; weit < 1.05; weit += 0.1) for (let i = 0; i < 16; i++) {
    const x = f.x + Math.sin((i * Math.PI) / 8) * weit, z = f.z + Math.cos((i * Math.PI) / 8) * weit;
    if (istFrei(x, f.y, z, zusatz)) return { x, z };
  }
  return null;
}

/**
 * Wer vor dem fahrenden Zug steht, weicht zur näheren freien Seite aus, so schnell, wie der Zug fährt. Ohne das schöbe ihn die
 * Lok das halbe Gleis entlang vor sich her: Nach vorn ist der Weg hinaus immer der kürzeste.
 *
 * Und wer zwischen zwei Körpern klemmt, rutscht ins Freie: zwischen Zug und Stütze, oder in die Lücke zwischen zwei Wagen
 * gefallen. Dort schöbe ihn jeder zum anderen, und er käme nur noch springend heraus. true = er rutscht; so lange zählt sein
 * eigener Schritt nicht, sonst hielte er sich drückend darin fest.
 */
function weicheAus(f: Lauffigur, stufe: number, zusatz: readonly Flaeche[], dt: number): boolean {
  let beruehrt = false, tempo: number = MENSCH.tempo;
  for (const k of zusatz) {
    const vx = k.vx ?? 0, vz = k.vz ?? 0;
    if (!stehtImWeg(k, f.x, f.z, f.y, stufe) || !kreisGegen(f.x, f.z, MENSCH.radius, k)) continue;
    beruehrt = true;
    if (!vx && !vz) continue;
    tempo = Math.max(tempo, MENSCH.tempo + Math.hypot(vx, vz));
    // Die Körper liegen an den Achsen; in der Ecke zählt die Richtung, in die es überwiegend geht.
    const entlangX = Math.abs(vx) > Math.abs(vz), halb = (entlangX ? k.t : k.b) / 2, quer = entlangX ? f.z - k.z : f.x - k.x;
    const davor = entlangX ? (f.x - k.x) * vx : (f.z - k.z) * vz;
    if (Math.abs(quer) < halb && davor > 0) {
      const nah = quer < 0 ? -1 : 1, mitte = entlangX ? k.z : k.x;
      for (const seite of [nah, -nah]) {
        const ziel = mitte + seite * (halb + MENSCH.radius);
        if (!istFrei(entlangX ? f.x : ziel, f.y, entlangX ? ziel : f.z, zusatz)) continue;
        const hier = entlangX ? f.z : f.x, schritt = Math.hypot(vx, vz) * dt, neu = klemme(ziel, hier - schritt, hier + schritt);
        if (entlangX) f.z = neu; else f.x = neu;
        break;
      }
    }
  }
  const ziel = beruehrt && !freigeschoben(f.x, f.y, f.z, stufe, zusatz) ? freiDaneben(f, zusatz) : null;
  if (!ziel) return false;
  const dx = ziel.x - f.x, dz = ziel.z - f.z, anteil = Math.min(1, (tempo * dt) / Math.hypot(dx, dz));
  f.x += dx * anteil;
  f.z += dz * anteil;
  return true;
}

/** Die bewegte Fläche, auf der die Figur vor diesem Takt stand. */
function mitfahrt(f: Lauffigur, zusatz: readonly Flaeche[], dt: number): Flaeche | null {
  for (const k of zusatz) {
    if ((!k.vx && !k.vz) || Math.abs(k.y - f.y) > 0.02) continue;
    const vx = k.vx ?? 0, vz = k.vz ?? 0;
    if (Math.abs(f.x + vx * dt - k.x) <= k.b / 2 + EPS && Math.abs(f.z + vz * dt - k.z) <= k.t / 2 + EPS) return k;
  }
  return null;
}

/** Wo eine Stelle auf der Fläche nach diesem Takt liegt: mitgefahren und, wo es nötig ist, zur Mitte gerückt. */
function mitgefahren(p: Punkt, k: Flaeche, dt: number): Punkt {
  const weit = k.spielraum ?? Infinity;
  return { x: klemme(p.x + (k.vx ?? 0) * dt, k.x - weit, k.x + weit), z: klemme(p.z + (k.vz ?? 0) * dt, k.z - weit, k.z + weit) };
}

function gehenUndFallen(f: Lauffigur, lenkung: Punkt, umfeld: Umfeld, dt: number, vorfaelle: Vorfall[], wach: boolean): void {
  const zusatz = umfeld.flaechen, ballon = f.haende === 'ballon';
  const laufTempo = f.haende ? MENSCH.tempoGross : MENSCH.tempo;
  const eigen = { x: lenkung.x * laufTempo, z: lenkung.z * laufTempo };
  let vx: number, vz: number;
  if (f.amBoden) {
    const traeger = mitfahrt(f, zusatz, dt);
    if (traeger) {
      const { x, z } = mitgefahren(f, traeger, dt);
      Object.assign(f, freigeschoben(x, f.y, z, MENSCH.stufe, zusatz) ?? {});
    }
    // Der Schwung kommt nur vom Zug: Wer beim Einrücken abspringt, fliegt so weit wie sonst.
    f.vx = (traeger?.vx ?? 0) + eigen.x * (1 - MENSCH.luftSteuerung);
    f.vz = (traeger?.vz ?? 0) + eigen.z * (1 - MENSCH.luftSteuerung);
    // Mitgefahren ist sie schon, also in diesem Takt nur noch der eigene Weg, auch wenn sie gleich abspringt.
    vx = eigen.x; vz = eigen.z;
  } else {
    vx = f.vx + eigen.x * MENSCH.luftSteuerung;
    vz = f.vz + eigen.z * MENSCH.luftSteuerung;
  }
  if (lenkung.x || lenkung.z) f.winkel = Math.atan2(lenkung.x, lenkung.z);
  if (weicheAus(f, f.amBoden ? MENSCH.stufe : MENSCH.stufeLuft, zusatz, dt)) vx = vz = 0;
  const vonX = f.x, vonZ = f.z;

  const stand = f.amBoden;
  if (f.sprungWunsch > 0 && f.nachsicht > 0 && wach && !umfeld.schuettelt) {
    f.vy = sprungTempo(ballon ? MENSCH.sprungBallon : MENSCH.sprung);
    f.amBoden = false;
    f.sprungWunsch = 0;
    f.nachsicht = 0;
    vorfaelle.push({ art: 'sprung' });
  }

  const senkrecht = f.amBoden ? 0 : (Math.abs(f.vy) + MENSCH.schwerkraft * dt) * dt;
  const stuecke = Math.max(1, Math.ceil(Math.max(Math.hypot(vx, vz) * dt, senkrecht) / STUECK)), h = dt / stuecke;
  for (let i = 0; i < stuecke; i++) {
    const stufe = f.amBoden ? MENSCH.stufe : MENSCH.stufeLuft;
    // Drückt er in den Keil zwischen Zug und Stütze, geht der eigene Schritt nicht; der Zug schiebt ihn trotzdem beiseite.
    const p = freigeschoben(f.x + vx * h, f.y, f.z + vz * h, stufe, zusatz) ?? freigeschoben(f.x, f.y, f.z, stufe, zusatz);
    if (p) { f.x = p.x; f.z = p.z; }
    if (f.amBoden) bleibeAmBoden(f, zusatz, vorfaelle);
    else fallen(f, zusatz, h, ballon, vorfaelle);
  }
  f.tempo = Math.min(Math.hypot(f.x - vonX, f.z - vonZ) / dt, Math.hypot(vx, vz));
  if (!f.amBoden && !stand) f.nachsicht = zaehle(f.nachsicht, dt);

  if (!wach || f.benommen > 0) return;
  greifeSprossen(f, lenkung, umfeld);
  if (f.amBoden || f.klettertAn !== null) return;
  const l = Math.hypot(lenkung.x, lenkung.z);
  if (l === 0) return;
  const kante = kanteBei(f, { x: lenkung.x / l, z: lenkung.z / l }, f.y + MENSCH.stufeLuft, Math.min(f.kanteBis, f.y + KANTE.arme), zusatz);
  // Wer noch genug Schwung hat, springt einfach hinauf; das ist schneller als hochziehen.
  if (kante && !(f.vy > 0 && f.y + (f.vy * f.vy) / (2 * MENSCH.schwerkraft) >= kante.y)) beginneHochzug(f, kante.nach, kante.flaeche.id, KANTE.dauer);
}

function bleibeAmBoden(f: Lauffigur, zusatz: readonly Flaeche[], vorfaelle: Vorfall[]): void {
  const boden = flaecheUnter(f.x, f.z, f.y + MENSCH.stufe, zusatz), hoehe = boden ? hoeheAuf(boden, f.x, f.z) : -Infinity;
  // Kleine Absätze und Rampen geht man auch hinunter, ohne abzuheben.
  if (!boden || hoehe < f.y - MENSCH.stufe - EPS) { f.amBoden = false; f.vy = 0; return; }
  f.y = hoehe;
  if (boden.feder) schleudern(f, boden, vorfaelle);
  else aufBoden(f);
}

function fallen(f: Lauffigur, zusatz: readonly Flaeche[], h: number, ballon: boolean, vorfaelle: Vorfall[]): void {
  const von = f.y;
  let y = von + f.vy * h - (MENSCH.schwerkraft * h * h) / 2;
  f.vy -= MENSCH.schwerkraft * h;
  if (ballon && f.vy < -MENSCH.fallBallon) { f.vy = -MENSCH.fallBallon; y = Math.max(y, von - MENSCH.fallBallon * h); }
  if (y > von) {
    for (const liste of [FEST, zusatz]) for (const k of liste) {
      const decke = unterkante(k) - MENSCH.hoehe;
      if (decke >= von - EPS && decke < y && liegtUeber(k, f.x, f.z)) { y = Math.max(von, decke); f.vy = 0; }
    }
    f.y = y;
    return;
  }
  const boden = flaecheUnter(f.x, f.z, von + MENSCH.stufeLuft, zusatz), hoehe = boden ? hoeheAuf(boden, f.x, f.z) : 0;
  if (y > hoehe) { f.y = y; return; }
  f.y = hoehe;
  const tief = f.absprungY - hoehe;
  vorfaelle.push({ art: 'landung', hoehe: tief });
  if (boden?.feder) { schleudern(f, boden, vorfaelle); return; }
  if (tief > MENSCH.fallHart && !ballon) f.benommen = MENSCH.fallBenommen;
  aufBoden(f);
}

function schleudern(f: Lauffigur, feder: Flaeche, vorfaelle: Vorfall[]): void {
  aufBoden(f);
  f.amBoden = false;
  f.nachsicht = 0;
  f.vy = sprungTempo(feder.feder!);
  f.kanteBis = Math.max(f.kanteBis, f.y + feder.feder!);
  if (feder.bauwerk !== undefined) vorfaelle.push({ art: 'benutzt', bauwerk: feder.bauwerk });
}

// ---------------------------------------------------------------- Eingabepuffer

/**
 * Macht aus Nachrichten, die mal gebündelt und mal verspätet kommen, einen Schritt je Takt.
 *
 * Kommt nichts, läuft die Figur höchstens HOECHSTSCHULD Takte mit der letzten Richtung weiter und lässt danach ebenso viele
 * Nachzügler aus; so stimmt die Zahl der Schritte wieder mit der des Geräts überein. Wer schneller sendet als der Takt,
 * gewinnt nichts: Zu viel Aufgestautes wird verworfen. Ein Sprung in einer verworfenen Nachricht geht nicht verloren, er
 * wandert in die nächste; sonst drückte man manchmal vergeblich.
 */
export class Eingabepuffer {
  private static readonly HOECHSTSCHULD = 3;
  private static readonly HOECHSTSTAU = 6;
  private reihe: (Eingabe & { folge: number })[] = [];
  private letzte: Eingabe = { x: 0, z: 0, springen: false };
  private schuld = 0;
  private dauernd = true;
  private sprungOffen = false;
  /** Letzte verarbeitete Folgenummer, geht als Sicht.ich.ack zurück. */
  ack = 0;

  lege(eingabe: Eingabe, folge?: number): void {
    const e: Eingabe = { x: eingabe.x, z: eingabe.z, springen: eingabe.springen };
    if (folge === undefined) { this.dauernd = true; this.reihe = []; this.letzte = e; return; }
    this.dauernd = false;
    const juengste = this.reihe.at(-1)?.folge ?? this.ack;
    if (folge <= juengste) return;
    if (this.schuld > 0) {
      this.schuld--;
      this.ack = folge;
      if (e.springen && !this.letzte.springen) this.sprungOffen = true;
      this.letzte = e;
      return;
    }
    this.reihe.push({ ...e, folge });
    if (this.reihe.length <= Eingabepuffer.HOECHSTSTAU) return;
    if (this.reihe.shift()!.springen && !this.letzte.springen) this.sprungOffen = true;
  }

  naechste(): Eingabe {
    if (this.dauernd) return this.letzte;
    const n = this.reihe.shift();
    if (n) {
      this.ack = n.folge;
      this.letzte = { x: n.x, z: n.z, springen: n.springen || this.sprungOffen };
      this.sprungOffen = false;
      return this.letzte;
    }
    if ((this.letzte.x !== 0 || this.letzte.z !== 0) && this.schuld < Eingabepuffer.HOECHSTSCHULD) { this.schuld++; return this.letzte; }
    // Der Sprungknopf bleibt, wie er war: Losgelassen und wieder gedrückt wäre ein zweiter Sprung.
    return { x: 0, z: 0, springen: this.letzte.springen };
  }

  /**
   * Neue Leitung oder Wechsel zwischen Mensch und Bot: Das Gerät zählt wieder von vorn, eine alte Nummer würde sonst alle
   * seine Schritte als veraltet verwerfen.
   */
  leeren(): void {
    this.reihe = [];
    this.letzte = { x: 0, z: 0, springen: false };
    this.schuld = 0;
    this.ack = 0;
    this.dauernd = true;
    this.sprungOffen = false;
  }
}
