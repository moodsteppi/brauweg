/**
 * DIE EINE STELLE, an der die Oberfläche von „Golf neu" die Fähigkeiten des
 * Spielkerns anfasst.
 *
 * Knopf, Kopfband und Partie lesen NICHT selbst am Ball, sondern nur die
 * Funktionen dieser Datei. Ändert sich im Kern ein Feldname oder ein Zug,
 * ändert sich genau hier etwas — und nirgends sonst.
 *
 * **Zwei Welten, eine Antwort.** Die Schnittstelle des Kerns steht in
 * docs/GOLF-NEU-UMSETZUNG.md, Abschnitt 6:
 *
 *  - **Bahn mit Kisten im Fun-Modus** (`mitFaehigkeiten`, faehigkeit.ts): Der
 *    Ball hält höchstens eine Fähigkeit in der HAND (`inDerHand`). Turbo,
 *    Magnet und Geist schaltet ein Zug scharf (Hand → `scharf`), sie wirken
 *    dann mit dem nächsten Schlag; der Schild wartet; die Bombe wird gezielt,
 *    der Eisblock sofort eingesetzt. Ob eingesetzt werden darf, sagt
 *    `einsatzsperre`.
 *  - **Alte Bahn im Fun-Modus** (gewürfelte Power-up-Felder, 23.09.2026):
 *    `ball.halt` nennt, was der Ball hält. Turbo, Magnet und Geist wirken von
 *    selbst mit dem nächsten Schlag, Bombe und Klebefeld werden gezielt
 *    ausgelöst, der Tausch sofort; die Sperre sagt `sperrgrund`
 *    (stoerschlag.ts). Wer mit dem Schalter an einen alten Tisch
 *    zurückkehrt, findet so denselben Knopf vor.
 *
 * In beiden Welten ist das Einsetzen derselbe Zug: `ausloesen` über
 * `Golfnetz.loeseAus` — gerundet, mit Vorlauf und Laufnummer wie ein Schlag.
 *
 * **Keine Regel wird hier nachgebildet.** Ob der Knopf an ist, entscheidet
 * der Kern; diese Datei übersetzt nur seine Antwort in das, was der Knopf
 * zeigt.
 */

import { EINSATZWEISE, einsatzsperre, inDerHand, istEingefroren, mitFaehigkeiten, scharf } from '../faehigkeit';
import type { Golfnetz } from '../netz';
import type { Partiezustand } from '../physik';
import { EINSATZ, type Powerupart } from '../powerup';
import { istStoerart, sperrgrund } from '../stoerschlag';

/**
 * Wie eine gehaltene Fähigkeit eingesetzt wird:
 *  - `schlag`: wirkt mit dem nächsten eigenen Schlag (Turbo, Magnet, Geist) —
 *    an Bahnen mit Kisten erst, nachdem ein Tipp sie scharf geschaltet hat;
 *  - `haelt`: wartet, bis sie etwas abwehrt (Schild) — nichts zu drücken;
 *  - `zielen`: Tippen schaltet aufs Zielen, Loslassen setzt ein (Bombe);
 *  - `sofort`: Tippen setzt ein, ohne Ziel (Eisblock, Tausch).
 */
export type Einsatzweise = 'schlag' | 'haelt' | 'zielen' | 'sofort';

export interface Faehigkeitsstand {
  /** Kennung der Fähigkeit (`turbo`, `bombe`, …) — Schlüssel für Zeichen und Text. */
  art: string;
  einsatz: Einsatzweise;
  /** Tippen bewirkt JETZT etwas (einsetzen, scharf schalten oder aufs Zielen stellen). */
  frei: boolean;
  /** Warum nicht — Kennung für den Text (`golf.neu.faehigkeit.sperre.<grund>`), sonst `null`. */
  grund: string | null;
  /** Wirkt schon ohne Zutun mit dem nächsten Schlag (nur alte Bahnen); der Knopf leuchtet dann. */
  scharf: boolean;
}

const WEISE_NEU: Readonly<Record<string, Einsatzweise>> = {
  scharf: 'schlag',
  passiv: 'haelt',
  zielen: 'zielen',
  sofort: 'sofort',
};

/** Alte Störschläge, die gezielt werden. Der Tausch geht sofort. */
const ALT_GEZIELT: readonly string[] = ['bombe', 'klebefeld'];

function standAlt(z: Partiezustand, sitz: number): Faehigkeitsstand | null {
  const art: Powerupart | null = z.baelle[sitz]?.halt ?? null;
  if (art === null) return null;
  const einsatz = EINSATZ[art];
  // Ohne Zutun scharf: Der nächste Schlag nimmt sie mit.
  if (einsatz === 'schlag') return { art, einsatz: 'schlag', frei: false, grund: null, scharf: true };
  if (einsatz === 'passiv') return { art, einsatz: 'haelt', frei: false, grund: null, scharf: false };
  const weise: Einsatzweise = ALT_GEZIELT.includes(art) ? 'zielen' : 'sofort';
  if (!istStoerart(art)) return { art, einsatz: weise, frei: true, grund: null, scharf: false };
  const grund = sperrgrund(z, sitz);
  return { art, einsatz: weise, frei: grund === null, grund: grund === 'keiner' ? null : grund, scharf: false };
}

function standNeu(z: Partiezustand, sitz: number): Faehigkeitsstand | null {
  const b = z.baelle[sitz];
  const art = b === undefined ? null : inDerHand(b);
  if (art === null) return null;
  const einsatz = WEISE_NEU[EINSATZWEISE[art]] ?? 'sofort';
  const sperre = einsatzsperre(z, sitz);
  // `keine` (nichts in der Hand) kommt hier nicht vor; `passiv` ist keine Sperre, sondern die Einsatzweise.
  const grund = sperre === null || sperre === 'keine' || sperre === 'passiv' ? null : sperre;
  return { art, einsatz, frei: sperre === null, grund, scharf: false };
}

/**
 * Was der eigene Ball hält und was sich damit gerade tun lässt — `null`,
 * wenn er nichts hält (immer im klassischen Modus).
 */
export function faehigkeitsstand(z: Partiezustand, sitz: number): Faehigkeitsstand | null {
  if (sitz < 0 || sitz >= z.baelle.length) return null;
  return mitFaehigkeiten(z) ? standNeu(z, sitz) : standAlt(z, sitz);
}

/**
 * Was für den nächsten Schlag scharf geschaltet ist, NEBEN dem, was der Ball
 * in der Hand hält — nur an Bahnen mit Kisten: Dort kann ein Turbo scharf
 * sein, während schon die nächste Fähigkeit in der Hand liegt. An alten
 * Bahnen ist das Gehaltene selbst scharf (`Faehigkeitsstand.scharf`).
 */
export function scharfeFaehigkeit(z: Partiezustand, sitz: number): string | null {
  const b = sitz >= 0 ? z.baelle[sitz] : undefined;
  if (b === undefined || !mitFaehigkeiten(z)) return null;
  return scharf(b);
}

/** Was im laufenden Schlag des eigenen Balls wirkt (Turbo-Schweif, Geist …), sonst `null`. */
export function wirkendeFaehigkeit(z: Partiezustand, sitz: number): string | null {
  const b = sitz >= 0 ? z.baelle[sitz] : undefined;
  return b?.wirkung ?? null;
}

/** Steckt der eigene Ball im Eisblock? Dann zählt der nächste Schlag, bewegt ihn aber nicht. */
export function eingefroren(z: Partiezustand, sitz: number): boolean {
  const b = sitz >= 0 ? z.baelle[sitz] : undefined;
  return b !== undefined && istEingefroren(b);
}

/**
 * Der Stand als eine Zeichenkette — für den Vergleichsschlüssel der Anzeige
 * (React soll nur zeichnen, wenn sich am Knopf etwas ändert).
 */
export function standSchluessel(stand: Faehigkeitsstand | null): string {
  if (stand === null) return '';
  return `${stand.art}:${stand.einsatz}:${stand.frei ? 1 : 0}:${stand.grund ?? ''}:${stand.scharf ? 1 : 0}`;
}

/**
 * Setzt die gehaltene Fähigkeit ein — ein Zug über die Leitung, erst in den
 * eigenen Kern, dann zum Server (`Golfnetz.loeseAus`).
 *
 * `richtung` braucht nur eine gezielte Fähigkeit: Einheitsvektor und Kraft
 * wie bei einem Schlag. Ohne Ziel gehen Richtung und Kraft trotzdem mit —
 * der Zug verlangt sie, ihre Werte sind dann ohne Bedeutung.
 *
 * `false` heißt: nichts abgesetzt (nichts zu tun, oder das Netz hat den Zug
 * nicht angenommen). Ob er WIRKT, entscheidet der Kern zum Takt des Zugs.
 */
export function setzeFaehigkeitEin(
  netz: Golfnetz,
  stand: Faehigkeitsstand | null,
  sitz: number,
  richtung?: { rx: number; ry: number; kraft: number },
): boolean {
  if (stand === null || !stand.frei || sitz < 0) return false;
  if (stand.einsatz === 'haelt') return false;
  if (stand.einsatz === 'zielen') {
    if (richtung === undefined) return false;
    return netz.loeseAus(sitz, richtung.rx, richtung.ry, richtung.kraft);
  }
  // `sofort` und das Scharfschalten (`schlag`): ein Zug ohne Ziel.
  return netz.loeseAus(sitz, 0, -1, 1);
}
