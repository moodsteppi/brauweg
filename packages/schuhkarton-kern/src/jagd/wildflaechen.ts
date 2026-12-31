/**
 * Woran man im Wildgarten stößt und worauf man steht: aus den Maßen in wildgarten.ts, eine Fläche je Teil. Die Hecke ringsum gehört nicht dazu, dort hört das Gelände auf
 * (aufsGelaende in grund.ts); was wächst und nur verbirgt, steht in gruen.ts.
 */
import type { Flaeche, Punkt } from './typen.js';
import { KLETTERN } from './werte.js';
import { BAUMLOCH, BAUMPILZE, BLUMENKASTEN, DAMM, EICHHORNAST, FLUSSSTAMM, FLUSSSTEINE, MAEHER, PILZMASS, RIESENBAUM, SPALIER, STEG, WILDSTREIFEN } from './wildgarten.js';

/** `boden`: das Gras. Der Rest heißt, wie er aussieht. */
export type WildteilArt = 'boden' | 'spalier' | 'blumenkasten' | 'baumwand' | 'lochsturz' | 'stamm' | 'pilz' | 'ast' | 'stein' | 'treibholz' | 'steg' | 'damm' | 'kurbel' | 'maeher';
export interface Wildteil extends Flaeche { art: WildteilArt }
const teil = (art: WildteilArt, f: Omit<Flaeche, 'id' | 'dicke'> & { dicke?: number }): Omit<Wildteil, 'id'> => ({ art, dicke: f.y, ...f });
const scheibe = (p: Punkt, b: number): { x: number; z: number; b: number; t: number; rund: true } => ({ x: p.x, z: p.z, b, t: b, rund: true });
/** Schräges gibt es als Fläche nicht: Eine Reihe Scheiben, dicht an dicht, tut es auch. */
const reihe = (a: Punkt, b: Punkt, abstand: number): Punkt[] => { const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / abstand); return Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / n, z: a.z + ((b.z - a.z) * i) / n })); };

/** Die Wand des hohlen Baums aus Pfosten, dicht an dicht wie am Raumschiff, mit einer Lücke fürs Loch. Darüber ist er massiv. */
const { x: BX, z: BZ, r, hohl, decke, hoch } = RIESENBAUM, WAND = r - hohl, RING = hohl + WAND / 2;
const pfosten = (w: number): Punkt => ({ x: BX + Math.cos(w) * RING, z: BZ + Math.sin(w) * RING });
/** So weit neben der Mitte des Lochs steht der erste, damit dazwischen genau seine Breite frei bleibt. */
const RAND = Math.asin((BAUMLOCH.b / 2 + WAND / 2) / RING);
const BOGEN = 2 * Math.PI - 2 * RAND, STUECKE = Math.ceil((BOGEN * RING) / 0.6), RINGSUM = Array.from({ length: STUECKE + 1 }, (_, i) => BAUMLOCH.w + RAND + (BOGEN * i) / STUECKE);

export const WILDBOEDEN: readonly Flaeche[] = WILDSTREIFEN.map((s, i) => ({ id: `wildboden-${i}`, ...s, y: 0, dicke: 0.1 }));
export const WILDTEILE: readonly Wildteil[] = [
  teil('spalier', { x: SPALIER.x, z: SPALIER.z + SPALIER.tief / 2, b: SPALIER.b, t: SPALIER.tief, y: SPALIER.oben, griffig: KLETTERN.spalier }),
  teil('blumenkasten', { x: BLUMENKASTEN.x, z: BLUMENKASTEN.z, b: BLUMENKASTEN.b, t: BLUMENKASTEN.t, y: BLUMENKASTEN.y, dicke: BLUMENKASTEN.h }),
  ...RINGSUM.map((w) => teil('baumwand', { ...scheibe(pfosten(w), WAND), y: decke + 0.2, spitz: true })),
  ...[-0.5, 0, 0.5].map((k) => teil('lochsturz', { ...scheibe(pfosten(BAUMLOCH.w + k * RAND), WAND), y: decke + 0.2, dicke: decke + 0.2 - BAUMLOCH.h, spitz: true })),
  teil('stamm', { ...scheibe(RIESENBAUM, 2 * r), y: hoch, dicke: hoch - decke, spitz: true }),
  ...BAUMPILZE.map((p) => teil('pilz', { ...scheibe(p, PILZMASS.b), y: p.y, dicke: PILZMASS.dick })),
  ...reihe(EICHHORNAST.von, EICHHORNAST.bis, 0.35).map((p) => teil('ast', { ...scheibe(p, EICHHORNAST.b), y: EICHHORNAST.von.y, dicke: 0.5 })),
  ...FLUSSSTEINE.map((p) => teil('stein', { ...scheibe(p, 1.3), y: 0.42 })),
  ...reihe(FLUSSSTAMM.a, FLUSSSTAMM.b, 0.35).map((p) => teil('treibholz', { ...scheibe(p, 2 * FLUSSSTAMM.r), y: FLUSSSTAMM.y })),
  teil('steg', { x: STEG.x, z: STEG.z, b: STEG.b, t: STEG.t, y: STEG.y }),
  // Der Rahmen steht auch offen noch im Weg: Hindurch kommt nur das Boot.
  teil('damm', { x: DAMM.x, z: DAMM.z, b: DAMM.b, t: 0.8, y: DAMM.h, spitz: true }),
  teil('kurbel', { ...scheibe(DAMM.kurbel, 0.5), y: 1.1, spitz: true }),
  teil('maeher', { x: MAEHER.x, z: MAEHER.z, b: MAEHER.b, t: MAEHER.t, y: MAEHER.h }),
].map((t, i) => ({ id: `wild-${i}`, ...t }));
