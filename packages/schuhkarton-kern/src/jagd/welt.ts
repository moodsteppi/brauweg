/**
 * Eine neue Welt anlegen und die Handgriffe, die mehrere Regelteile brauchen. Was hier steht, soll kein Regelteil noch einmal
 * selbst schreiben.
 */
import { DURCHGAENGE, GLAESER, HANDSTART, STARTPLAETZE, istVerdeckt } from './arena.js';
import { fallenLassen, neueLauffigur } from './bewegung.js';
import type { Kontext, Mensch, MenschId, Punkt3, Sitz, Welt } from './typen.js';
import { KLOPFEN, RUNDE } from './werte.js';

export function neueWelt(sitze: readonly Sitz[]): Welt {
  return {
    takt: 0,
    zeit: 0,
    uhr: { phase: 'spiel', rest: RUNDE.dauer, dauer: RUNDE.dauer, frisch: false },
    menschen: sitze.flatMap((s): Mensch[] => (s.mensch === null ? [] : [{
      ...neueLauffigur(STARTPLAETZE[s.mensch]!),
      id: s.mensch, sitz: s.nr, ort: 'haus', tutAn: null, faenge: 0, imGlas: null, imGlasSeit: 0, zappeln: 0,
      unangreifbarBis: 0, aufgescheuchtBis: 0, verdeckt: true,
    }])),
    alien: {
      sitz: sitze.find((s) => s.rolle === 'alien')!.nr,
      hand: { ...HANDSTART }, handZiel: { x: HANDSTART.x, z: HANDSTART.z }, greift: false, anlauf: null, traegt: null,
      klopft: null, griffPause: 0, klopfPause: KLOPFEN.anfangs, fehlgriffBis: 0, pflicht: null,
    },
    glaeser: GLAESER.map((g) => ({ nr: g.nr, x: g.x, z: g.z, insassen: [], befreier: [], fortschritt: 0 })),
    // Was diese Runde offen ist, würfelt durchgang.ts.
    durchgaenge: DURCHGAENGE.map((d) => ({ nr: d.nr, zustand: d.hinaus ? 'klemmt' : 'offen', fortschritt: 0, drueckt: [] })),
    ergebnis: null,
  };
}

export const menschVon = (welt: Welt, id: MenschId): Mensch | undefined => welt.menschen.find((f) => f.id === id);
export const menschAnSitz = (welt: Welt, sitz: number): Mensch | undefined => welt.menschen.find((f) => f.sitz === sitz);

/** Schützt den Menschen gerade etwas, das über ihm ist? Aufgescheucht hilft kein Tisch, der Boden immer. */
export const istGeschuetzt = (welt: Welt, f: Mensch): boolean => istVerdeckt(f.x, f.y, f.z) && (f.y < -0.5 || welt.zeit >= f.aufgescheuchtBis);

// ---------------------------------------------------------------- Menschen

/** Bricht alles ab, woran die Figur gerade ist: Hochziehen, Durchgang, Befreien, Aufdrücken. */
export function loesen(f: Mensch): void {
  f.tutAn = null;
  if (f.hochzug || f.gang) fallenLassen(f);
  else if (f.zustand === 'befreit' || f.zustand === 'drueckt') f.zustand = 'steht';
}

/** So lange steht die Figur nur da (Klopfen). */
export function betaeuben(f: Mensch, dauer: number): void {
  loesen(f);
  f.benommen = Math.max(f.benommen, dauer);
  f.zustand = 'benommen';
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
