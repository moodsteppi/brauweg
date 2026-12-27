/**
 * Eine neue Welt anlegen und die Handgriffe, die mehrere Regelteile brauchen. Was hier steht, soll kein Regelteil noch einmal
 * selbst schreiben.
 */
import { DINGE, DURCHGAENGE, GLAESER, HANDSTART, KAESTEN, STARTPLAETZE, istVerdeckt } from './arena.js';
import { fallenLassen, neueLauffigur } from './bewegung.js';
import type { Kontext, Mensch, Menschenzahl, MenschId, Punkt3, Sitz, Welt } from './typen.js';
import { MENSCH, RUNDE, SPUR, zahlenFuer } from './werte.js';

export function neueWelt(sitze: readonly Sitz[]): Welt {
  const { riegel, kastenRiegel, schluessel } = zahlenFuer(sitze.filter((s) => s.rolle === 'mensch').length as Menschenzahl);
  return {
    takt: 0,
    zeit: 0,
    uhr: { phase: 'spiel', rest: RUNDE.dauer, dauer: RUNDE.dauer, frisch: false },
    menschen: sitze.flatMap((s): Mensch[] => (s.mensch === null ? [] : [{
      ...neueLauffigur(STARTPLAETZE[s.mensch]!),
      id: s.mensch, sitz: s.nr, ort: 'haus', tutAn: null, knack: null, faenge: 0, imGlas: null, imGlasSeit: 0, zappeln: 0,
      unangreifbarBis: 0, deckungSeit: null, verdeckt: false, sohle: null,
    }])),
    alien: {
      sitz: sitze.find((s) => s.rolle === 'alien')!.nr,
      hand: { ...HANDSTART }, handZiel: { x: HANDSTART.x, z: HANDSTART.z }, greift: false, anlauf: null, traegt: null,
      haelt: null, griffPause: 0, fehlgriffBis: 0, wehtBis: 0, pflicht: null,
    },
    glaeser: GLAESER.map((g) => ({ nr: g.nr, x: g.x, z: g.z, insassen: [], befreier: [], fortschritt: 0 })),
    // Welcher Ausgang diese Runde vernagelt ist, würfelt durchgang.ts.
    durchgaenge: DURCHGAENGE.map((d) => ({ nr: d.nr, zustand: d.hinaus ? 'verriegelt' : 'offen', riegel: d.hinaus ? riegel : 0, auf: 0, fortschritt: 0, knackt: [] })),
    // In welchen einer ist, würfelt kasten.ts.
    kaesten: KAESTEN.map((x) => ({ nr: x.nr, zustand: 'zu', riegel: kastenRiegel, auf: 0, fortschritt: 0, knackt: [] })),
    schluessel: { da: 0, noetig: schluessel },
    dinge: DINGE.map((d) => ({ nr: d.nr, x: d.x, z: d.z, lage: 'steht', von: { x: d.x, z: d.z }, seit: 0 })),
    spuren: Array.from({ length: SPUR.plaetze }, () => null),
    ergebnis: null,
  };
}

export const menschVon = (welt: Welt, id: MenschId): Mensch | undefined => welt.menschen.find((f) => f.id === id);
export const menschAnSitz = (welt: Welt, sitz: number): Mensch | undefined => welt.menschen.find((f) => f.sitz === sitz);

/** Stellt fest, ob den Menschen gerade ein Ding oder der Boden verbirgt. Dann sieht ihn das Alien nicht und greift ihn nicht. */
export function deckungPruefen(welt: Welt, f: Mensch): void {
  if (!istVerdeckt(f.x, f.y, f.z, welt.dinge)) f.deckungSeit = null;
  else f.deckungSeit ??= welt.zeit;
  f.verdeckt = f.deckungSeit !== null && (f.y < -0.5 || welt.zeit - f.deckungSeit >= MENSCH.untertauchen - 1e-6);
}

// ---------------------------------------------------------------- Menschen

/** Bricht alles ab, woran die Figur gerade ist: Hochziehen, Durchgang, Befreien, Knacken. */
export function loesen(f: Mensch): void {
  f.tutAn = null;
  f.knack = null;
  if (f.hochzug || f.gang) fallenLassen(f);
  else if (f.zustand === 'befreit' || f.zustand === 'knackt') f.zustand = 'steht';
}

/** Setzt eine Figur stehend an einen Ort, zum Beispiel neben das offene Glas. Ob dort Platz ist, prüft der Aufrufer. */
export function versetze(f: Mensch, ort: Punkt3): void {
  loesen(f);
  const { sprungUnten } = f;
  Object.assign(f, neueLauffigur(ort, f.winkel), { sprungUnten });
}

/** Im Garten. Zählt ab jetzt für den Sieg; den Schluss daraus zieht wertung.ts. */
export function entkommen(k: Pick<Kontext, 'melde'>, f: Mensch): void {
  if (f.ort === 'frei') return;
  loesen(f);
  f.ort = 'frei';
  f.zustand = 'jubelt';
  k.melde({ art: 'entkommen', mensch: f.id });
}
