/**
 * Woher ein Klang kommt: links und rechts, vorn und hinten, oben und unten.
 *
 * Das Pult kennt nur links und rechts. In der Fangjagd greift die Hand aber von oben und oft von hinten,
 * deshalb hängt vor dem Pult je Klang ein kleiner Richtungsweg aus zwei Knoten:
 *
 * - Ein Panorama-Knoten mit Ohrmuschel (HRTF). Mit Kopfhörern hört man damit auch oben und hinten.
 * - Ein Filter für alle ohne Kopfhörer: Hinter einem fehlen die Höhen, über einem liegt ein heller Glanz bei
 *   7 kHz. An diesen Bändern ordnet das Ohr oben und hinten auch dann zu, wenn beide Ohren dasselbe hören.
 */
import { INNEN } from '@brauweg/schuhkarton-kern/jagd/arena';

/** Ort in Hausmetern (jagd/arena.ts im Kern): x nach rechts, y nach oben, z zum Alien hin. */
export interface Ort { x: number; y?: number; z?: number }
export interface Ohr {
  x: number;
  y: number;
  z: number;
  /** Blickrichtung der Kamera in der Ebene; die Länge ist gleichgültig. */
  blick: { x: number; z: number };
}
/** Aus Sicht des Ohrs, in Metern. */
export interface Lage { rechts: number; hoch: number; vorn: number; weit: number }

/** Mitte des Hauses, Blick vom Alien zur Rückwand: So steht die Welt auf dem Bildschirm, wenn niemand ein Ohr meldet. */
export const OHR_MITTE: Ohr = { x: (INNEN.x0 + INNEN.x1) / 2, y: 0, z: (INNEN.z0 + INNEN.z1) / 2, blick: { x: 0, z: -1 } };
/** Näher als das hat ein Klang keine Richtung: Die eigene Figur soll nicht um den Kopf springen. */
const OHNE_RICHTUNG = 0.6;
/** Ab hier ist es nicht mehr leiser. So lang ist das Haus. */
const FERNE = INNEN.x1 - INNEN.x0;
/** Was nur begrenzt weit reicht, ist bis hierher (m) voll da: So weit steht die Kamera von der eigenen Figur weg. */
const NAH = 6;

export function lageZu(ort: Ort, ohr: Ohr, hoeheOhneAngabe = 0): Lage {
  const dx = ort.x - ohr.x;
  const dz = (ort.z ?? ohr.z) - ohr.z;
  const hoch = ort.y === undefined ? hoeheOhneAngabe : ort.y - ohr.y;
  const n = Math.hypot(ohr.blick.x, ohr.blick.z);
  const bx = n > 0 ? ohr.blick.x / n : 0;
  const bz = n > 0 ? ohr.blick.z / n : -1;
  return { rechts: -bz * dx + bx * dz, hoch, vorn: bx * dx + bz * dz, weit: Math.hypot(dx, hoch, dz) };
}

export const hatRichtung = (l: Lage): boolean => Number.isFinite(l.weit) && l.weit >= OHNE_RICHTUNG;

/** 1 am Ohr, am anderen Ende des Hauses `1 - verlust`. */
export const naeheFaktor = (l: Lage, verlust: number): number => 1 - verlust * Math.min(1, l.weit / FERNE);

/** 1 in der Nähe, 0 ab der Reichweite eines Klangs. */
export const reichFaktor = (l: Lage, reicht: number): number => Math.min(1, Math.max(0, (reicht - l.weit) / (reicht - NAH)));

/** Die Ohrmuschel nimmt von vorn gut 3 dB weg (gemessen mit `messeRichtung`). Ohne Ausgleich stünde alles mit Ort zu weit hinten. */
export const AUSGLEICH_DB = 3.4;

export interface Filterwerte { art: 'highshelf' | 'peaking'; hz: number; db: number }

/** Der Filter für Lautsprecher: Es gewinnt, was stärker ausgeprägt ist. */
export function faerbung(l: Lage): Filterwerte {
  const hinten = Math.max(0, -l.vorn / l.weit);
  const oben = Math.max(0, l.hoch / l.weit);
  return hinten > oben ? { art: 'highshelf', hz: 3500, db: -9 * hinten } : { art: 'peaking', hz: 7000, db: 7 * oben };
}

export interface Richtungsweg {
  eingang: AudioNode;
  /** Der Klang ist jetzt woanders: für das eine, das so lange klingt, dass man sich dabei bewegt. */
  stelle(l: Lage): void;
  trenne(): void;
}

export function baueWeg(k: BaseAudioContext, l: Lage, ziel: AudioNode): Richtungsweg {
  const f = k.createBiquadFilter();
  f.Q.value = 0.9;
  const p = k.createPanner();
  p.panningModel = 'HRTF';
  // Die Entfernung rechnet `naeheFaktor`, der Knoten gibt nur die Richtung.
  p.rolloffFactor = 0;
  const stelle = (wo: Lage): void => {
    const w = faerbung(wo);
    f.type = w.art;
    f.frequency.value = w.hz;
    f.gain.value = w.db;
    setzeOrt(p, wo.rechts / wo.weit, wo.hoch / wo.weit, -wo.vorn / wo.weit);
  };
  stelle(l);
  f.connect(p);
  p.connect(ziel);
  return { eingang: f, stelle, trenne: () => { f.disconnect(); p.disconnect(); } };
}

function setzeOrt(p: PannerNode, x: number, y: number, z: number): void {
  // Ältere Safaris kennen die einzelnen Regler nicht.
  if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; } else p.setPosition(x, y, z);
}

/**
 * Chrome lädt die Ohrmuschel-Tabelle erst mit dem ersten HRTF-Knoten und bleibt bis dahin stumm. Ein Knoten
 * auf Vorrat sorgt dafür, dass nicht ausgerechnet der erste Griff lautlos kommt.
 */
export function ladeOhrmuschel(k: BaseAudioContext): void {
  k.createPanner().panningModel = 'HRTF';
}
