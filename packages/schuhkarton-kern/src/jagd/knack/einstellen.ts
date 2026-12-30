/**
 * Einstellen, bis es stimmt, und kurz dabei bleiben: So klicken Tresor, Trennen, Knoten und Welle auf. Wer nur im Vorbeifahren richtig liegt,
 * hat noch nichts gewonnen. Woran man dreht oder zieht und wann es stimmt, weiß jedes Spiel selbst.
 */
import type { Knackspiel, Knackurteil } from './index.js';

/** Gegen die Rundung aufgelaufener Zeiten. */
const EPS = 1e-6;

interface Ruhend { /** Seitdem stimmt es ohne Unterbrechung. */ drinSeit: number | null; offen: boolean }
/** `setze` schreibt den Zug in die Aufgabe und sagt, ob sich etwas geändert hat. */
export function einstellen<A extends Ruhend, Z>(halten: number, setze: (a: A, zug: Z) => boolean, stimmt: (a: A) => boolean): Required<Pick<Knackspiel<A, Z>, 'zug' | 'schritt' | 'anteil'>> {
  const schritt = (a: A, zeit: number): Knackurteil => {
    if (a.offen || a.drinSeit === null || zeit - a.drinSeit < halten - EPS) return 'nichts';
    a.offen = true;
    return 'gut';
  };
  return {
    zug(a, zug, um) {
      // Lange genug dort gewesen, bevor es jetzt weitergeht?
      if (schritt(a, um) === 'gut') return 'gut';
      const bewegt = setze(a, zug);
      a.drinSeit = stimmt(a) ? a.drinSeit ?? um : null;
      // Wer an der richtigen Stelle liegen bleibt, ist nicht zu hören.
      return bewegt ? 'weiter' : 'nichts';
    },
    schritt,
    anteil: (a) => (a.offen ? 1 : 0),
  };
}
