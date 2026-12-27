/**
 * Die vier kurzen Spiele der Menschen. Der Server stellt die Aufgabe und entscheidet jeden Zug; hier steht nur, was richtig ist.
 * Nummern, Sperre, Fortschritt und Ereignisse führt knacken.ts für alle gleich. Zahlen: KNACK.
 *
 * Alle Funktionen rechnen nur mit dem, was hineinkommt: Das Gerät zeichnet Zeiger und Schraube mit denselben (zeigerOrt, drehung).
 */
import type { HebelAufgabe, Knackaufgabe, KnackArt, KnackZug, PfeilAufgabe, Richtung, SchlossAufgabe, SchraubenAufgabe } from './typen.js';
import { DT, KNACK } from './werte.js';

/** gut: ein Schritt geschafft · weiter: angenommen, noch nichts geschafft · falsch: Fehler, es scheppert · nichts: ohne Wirkung. */
export type Knackurteil = 'gut' | 'weiter' | 'falsch' | 'nichts';

export const RICHTUNGEN: readonly Richtung[] = ['hoch', 'runter', 'links', 'rechts'];
/** Ein Zeiger, der gerade aus dem Grünen läuft, zählt noch so lange. Der Server rundet das Drücken auf seinen Takt. */
const NACHSICHT = DT;

const zwischen = ({ von, bis }: { von: number; bis: number }, zufall: () => number): number => von + zufall() * (bis - von);

/** Wo der Zeiger zu dieser Zeit steht, 0 bis 1. */
export function zeigerOrt(a: SchlossAufgabe, zeit: number): number {
  const w = ((Math.max(0, zeit - a.seit) * a.tempo) % 2 + 2) % 2;
  return w <= 1 ? w : 2 - w;
}
/** Wie weit die Schraube zu dieser Zeit gedreht ist, 0 bis 1. */
export const drehung = (a: SchraubenAufgabe, zeit: number): number => (a.haeltSeit === null ? 0 : Math.max(0, zeit - a.haeltSeit) * a.tempo);

/** Das grüne Feld liegt jedes Mal woanders und nie so nah am alten, dass ein zweiter Tipper gleich noch einmal trifft. */
function feld(zufall: () => number, alt: number | null): { von: number; bis: number } {
  const { breite } = KNACK.schloss, weg = breite * 1.2;
  // Was links und rechts vom alten Feld samt Abstand übrig ist, am Stück ausgelost.
  const links = alt === null ? 1 - breite : Math.max(0, alt - weg), rechts = alt === null ? 0 : Math.max(0, 1 - breite - alt - weg);
  const w = zufall() * (links + rechts), von = w < links ? w : alt! + weg + w - links;
  return { von, bis: von + breite };
}
const schraube = (zufall: () => number): SchraubenAufgabe => {
  const von = zwischen(KNACK.schraube.gruen, zufall);
  return { art: 'schraube', von, bis: von + KNACK.schraube.breite, tempo: zwischen(KNACK.schraube.tempo, zufall), haeltSeit: null };
};
/** Nie dreimal dasselbe hintereinander: Das liest sich am Handy wie ein Bild, nicht wie eine Folge. */
function folge(zufall: () => number): Richtung[] {
  const aus: Richtung[] = [];
  // Aus dem Erlaubten ziehen, nicht so lange neu würfeln: Das Gerät rechnet Züge mit einem festen „Zufall“ voraus und hinge sonst ewig hier.
  while (aus.length < KNACK.pfeile.schritte) {
    const erlaubt = RICHTUNGEN.filter((r) => aus.at(-1) !== r || aus.at(-2) !== r);
    aus.push(erlaubt[Math.floor(zufall() * erlaubt.length)]!);
  }
  return aus;
}

export function neueKnackaufgabe(art: KnackArt, zufall: () => number, zeit: number): Knackaufgabe {
  switch (art) {
    case 'schloss': return { art, seit: zeit, tempo: zwischen(KNACK.schloss.tempo, zufall), ...feld(zufall, null) };
    case 'hebel': return { art, dran: null };
    case 'pfeile': return { art, folge: folge(zufall), stelle: 0 };
    case 'schraube': return schraube(zufall);
  }
}

function tippe(a: SchlossAufgabe, um: number, zufall: () => number): Knackurteil {
  const trifft = [um, um - NACHSICHT].some((t) => { const z = zeigerOrt(a, t); return z >= a.von && z <= a.bis; });
  if (!trifft) return 'falsch';
  Object.assign(a, feld(zufall, a.von));
  return 'gut';
}
function ziehe(a: HebelAufgabe, seite: 'links' | 'rechts'): Knackurteil {
  // Zweimal dieselbe Seite: Der Hebel rutscht ab.
  if (a.dran !== null && a.dran !== seite) { a.dran = null; return 'falsch'; }
  a.dran = seite === 'links' ? 'rechts' : 'links';
  return 'gut';
}
function druecke(a: PfeilAufgabe, richtung: Richtung, zufall: () => number): Knackurteil {
  if (a.folge[a.stelle] !== richtung) return 'falsch';
  if (++a.stelle >= a.folge.length) { a.folge = folge(zufall); a.stelle = 0; }
  return 'gut';
}
function drehe(a: SchraubenAufgabe, haelt: boolean, um: number, zufall: () => number): Knackurteil {
  if (haelt === (a.haeltSeit !== null)) return 'nichts';
  if (haelt) { a.haeltSeit = um; return 'weiter'; }
  const w = drehung(a, um);
  if (w + NACHSICHT * a.tempo < a.von || w - NACHSICHT * a.tempo > a.bis) { a.haeltSeit = null; return 'falsch'; }
  Object.assign(a, schraube(zufall));
  return 'gut';
}

/** Ein Zug für ein anderes Spiel ist ein Nachzügler und kein Fehler. `um` hat knacken.ts schon auf das Erlaubte begrenzt. */
export function knackZug(a: Knackaufgabe, zug: KnackZug, um: number, zufall: () => number): Knackurteil {
  if (a.art === 'schloss' && zug.spiel === 'schloss') return tippe(a, um, zufall);
  if (a.art === 'hebel' && zug.spiel === 'hebel') return ziehe(a, zug.seite);
  if (a.art === 'pfeile' && zug.spiel === 'pfeile') return druecke(a, zug.richtung, zufall);
  if (a.art === 'schraube' && zug.spiel === 'schraube') return drehe(a, zug.haelt, um, zufall);
  return 'nichts';
}

/** In jedem Takt: Wer die Schraube überdreht, hat sich vertan, auch wenn sein Loslassen nie ankommt. */
export function knackSchritt(a: Knackaufgabe, zeit: number, leitung: number): Knackurteil {
  if (a.art !== 'schraube' || drehung(a, zeit - leitung) < 1) return 'nichts';
  a.haeltSeit = null;
  return 'falsch';
}
