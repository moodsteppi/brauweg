/**
 * Das Wurmloch im Glaskasten des kleinen Planeten: ein Ausgang, der jede Runde geht. Man steht auf dem Tischrand, setzt den Sternring an die Scheibe (WERKZEUG_FUER) und stellt ihn nach den Sternen
 * (knack/marken.ts, das letzte Schloss). Dann dreht sich darin ein Strudel, man läuft hinein und ist frei: auf dem Planeten, den es nur in diesem Kasten gibt. Das Alien näht ihn mit dem Faden wieder zu
 * (spiele/waffen/faden.ts). Alles Übrige macht durchgang.ts wie an jedem Ausgang.
 *
 * Solange eine Inkursion läuft, steht die Zeit im Kasten falsch: Der Ring hält nicht, und offen ist er auch nicht zu durchqueren. Gefragt wird danach allein hier; alle anderen lesen `gesperrt`.
 */
import { STREICHE, WURMLOCH } from './arena.js';
import type { StreichStand, Welt } from './typen.js';

/** So heißt die Panne der Inkursion. Als Wort und nicht als Pannenart: Die Inkursion kommt aus einem eigenen Zweig, und ohne sie gibt es einfach keine. */
const INKURSION: string = 'planet';
/** Vom Hebel an, und bis das Alien die Zeit zurückgedreht hat. */
export const inkursionLaeuft = ({ pannen, streiche }: { pannen: readonly { spiel: string }[]; streiche: readonly Pick<StreichStand, 'nr' | 'stufe'>[] }): boolean =>
  pannen.some((p) => p.spiel === INKURSION) || streiche.some((s) => s.stufe !== 'vorbei' && STREICHE[s.nr]?.spiel === (INKURSION as unknown));
/** Schreibt `gesperrt` am Wurmloch. Was daran schon geschafft ist, bleibt. */
export function sperre(welt: Pick<Welt, 'durchgaenge' | 'pannen' | 'streiche'>): void {
  const s = welt.durchgaenge[WURMLOCH.nr]!;
  if (inkursionLaeuft(welt)) s.gesperrt = true; else delete s.gesperrt;
}
