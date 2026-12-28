/**
 * Eine neue Welt anlegen und die Handgriffe, die mehrere Regelteile brauchen. Was hier steht, soll kein Regelteil noch einmal
 * selbst schreiben.
 */
import { DINGE, DURCHGAENGE, GLAESER, KAESTEN, STARTPLAETZE, STATIONEN, WAENDE, drinnen, istVerdeckt, untenDrin } from './arena.js';
import { fallenLassen, neueLauffigur } from './bewegung.js';
import type { Kontext, Mensch, Menschenzahl, MenschId, Punkt, Punkt3, Sitz, Welt } from './typen.js';
import { ALIEN, MENSCH, RUNDE, SCHLAG, SPUR, zahlenFuer } from './werte.js';

export function neueWelt(sitze: readonly Sitz[]): Welt {
  const { riegel, kastenRiegel, schluessel } = zahlenFuer(sitze.filter((s) => s.rolle === 'mensch').length as Menschenzahl);
  return {
    takt: 0,
    zeit: 0,
    uhr: { phase: 'spiel', rest: RUNDE.dauer, dauer: RUNDE.dauer, frisch: false },
    menschen: sitze.flatMap((s): Mensch[] => (s.mensch === null ? [] : [{
      ...neueLauffigur(STARTPLAETZE[s.mensch]!),
      id: s.mensch, sitz: s.nr, ort: 'haus', tutAn: null, knack: null, faenge: 0, imGlas: null, imGlasSeit: 0, glasspiel: null, zappeln: 0,
      unangreifbarBis: 0, deckungSeit: null, verdeckt: false, sohle: 0, lautBis: 0,
    }])),
    alien: {
      sitz: sitze.find((s) => s.rolle === 'alien')!.nr,
      // Wo es wirklich beginnt, entscheidet pflicht.ts: Beim Anpfiff ist es am Reparieren.
      hand: { ...STATIONEN.fliege, y: ALIEN.schweben }, handZiel: { ...STATIONEN.fliege }, griff: null, ablage: null, anlauf: null, traegt: null,
      haelt: null, schlag: null, griffPause: 0, schlagPause: 0, horchPause: 0, horcht: null, fehlgriffBis: 0, wehtBis: 0, schlagBis: 0, pannen: [], pflicht: null,
    },
    glaeser: GLAESER.map((g) => ({ nr: g.nr, x: g.x, z: g.z, insassen: [], befreier: [], fortschritt: 0, risse: 0 })),
    // Welcher Ausgang diese Runde vernagelt ist, würfelt durchgang.ts.
    durchgaenge: DURCHGAENGE.map((d) => ({ nr: d.nr, zustand: d.hinaus ? 'verriegelt' : 'offen', riegel: d.hinaus ? riegel : 0, auf: 0, fortschritt: 0, knackt: [], entdeckt: !d.hinaus })),
    // In welchen einer ist, würfelt kasten.ts.
    kaesten: KAESTEN.map((x) => ({ nr: x.nr, zustand: 'zu', riegel: kastenRiegel, auf: 0, fortschritt: 0, knackt: [] })),
    schluessel: { da: 0, noetig: schluessel },
    // Welche es braucht und wo sie liegen, würfelt erkunden.ts.
    werkzeuge: [],
    dinge: DINGE.map((d) => ({ nr: d.nr, x: d.x, z: d.z, lage: 'steht', von: { x: d.x, z: d.z }, seit: 0 })),
    waende: WAENDE.map(() => 0),
    krater: [],
    spuren: Array.from({ length: SPUR.plaetze }, () => null),
    ergebnis: null,
  };
}

export const menschVon = (welt: Welt, id: MenschId): Mensch | undefined => welt.menschen.find((f) => f.id === id);
export const menschAnSitz = (welt: Welt, sitz: number): Mensch | undefined => welt.menschen.find((f) => f.sitz === sitz);

/** Stellt fest, ob den Menschen gerade ein Ding oder der Boden verbirgt. Dann sieht ihn das Alien nicht und greift ihn nicht. */
export function deckungPruefen(welt: Welt, f: Mensch): void {
  // Wer von der Schockwelle umgeworfen daliegt, den verbirgt nichts, auch wenn er unter einen Tisch rutscht. Und wer eben herausklettert, ist schon zu sehen.
  if (f.liegt > 0 || f.schlupf?.raus || !istVerdeckt(f.x, f.y, f.z, welt.dinge)) f.deckungSeit = null;
  else f.deckungSeit ??= welt.zeit;
  f.verdeckt = f.deckungSeit !== null && (untenDrin(f.y) || welt.zeit - f.deckungSeit >= MENSCH.untertauchen - 1e-6);
}

// ---------------------------------------------------------------- Menschen

/** Bricht alles ab, woran die Figur gerade ist: Hochziehen, Durchgang, Befreien, Knacken. */
export function loesen(f: Mensch): void {
  f.tutAn = null;
  f.knack = null;
  if (f.hochzug || f.klettert || f.gang) fallenLassen(f);
  else if (f.zustand === 'befreit' || f.zustand === 'knackt' || f.schlupf) f.zustand = 'steht';
  f.schlupf = null;
}

/** Setzt eine Figur stehend an einen Ort, zum Beispiel neben das offene Glas. Ob dort Platz ist, prüft der Aufrufer. */
export function versetze(f: Mensch, ort: Punkt3): void {
  loesen(f);
  const { sprungUnten } = f;
  Object.assign(f, neueLauffigur(ort, f.winkel), { sprungUnten });
}

/** Eine Schockwelle von `ort`: Sie fliegt davon weg und bleibt einen Augenblick liegen. `naehe`: 1 dicht daran, 0 am Rand. */
export function wirfUm(f: Mensch, ort: Punkt, naehe: number): void {
  loesen(f);
  const dx = f.x - ort.x, dz = f.z - ort.z, d = Math.hypot(dx, dz), { nah, fern, hoch } = SCHLAG.wurf, tempo = fern + (nah - fern) * naehe;
  // Genau darunter gibt es kein Weg-davon; dann nach vorn.
  Object.assign(f, {
    vx: d > 1e-3 ? (dx / d) * tempo : 0, vz: d > 1e-3 ? (dz / d) * tempo : tempo, vy: hoch, amBoden: false, nachsicht: 0, sprungWunsch: 0, absprungY: f.y, kanteBis: f.y,
    liegt: SCHLAG.liegen, zustand: 'geworfen',
  });
}

/** Aus dem Haus, aber noch nicht hinter dem Zaun: Hier hört das Alien jeden. */
export const imGarten = (f: Mensch): boolean => f.ort === 'haus' && !f.gang && !untenDrin(f.y) && !drinnen(f);

/** Durch ein Gartentor. Zählt ab jetzt für den Sieg; den Schluss daraus zieht wertung.ts. */
export function entkommen(k: Pick<Kontext, 'melde'>, f: Mensch, tor: number): void {
  if (f.ort !== 'haus') return;
  loesen(f);
  f.ort = 'frei';
  f.zustand = 'jubelt';
  k.melde({ art: 'entkommen', mensch: f.id, tor });
}
