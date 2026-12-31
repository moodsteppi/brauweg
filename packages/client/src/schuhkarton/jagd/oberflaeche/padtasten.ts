/**
 * Die Knöpfe des Controllers in der laufenden Runde. Sie rufen dieselben Griffe wie Finger und Tastatur; hier steht nur, welcher welchen.
 * Sticks und Trigger zum Schleichen gehören der Eingabe (eingabe/zusatz.ts), Schlösser und Minispiele hören selbst zu.
 */
import type { Rolle } from '@brauweg/schuhkarton-kern/jagd/typen';

import { empfangePad, RANG } from '../eingabe/padquelle';
import type { Tasten } from './tasten';

export function verbindePadtasten(rolle: () => Rolle | null, jetzt: () => Tasten): () => void {
  let springt = false;
  const lass = (): void => { if (springt) { springt = false; jetzt().springen(false); } };
  return empfangePad({
    rang: RANG.spiel, stickSofort: true, lass,
    bild({ neu, unten }) {
      const t = jetzt(), gross = neu.has('ja') || neu.has('rt');
      if (neu.has('start')) { t.zurueck(); return; }
      if (neu.has('wahl')) t.ueberspringen?.();
      if (t.schautZu) {
        if (neu.has('oben')) t.tun();
        if (neu.has('nein')) t.karte();
        return;
      }
      if (rolle() === 'alien') {
        if (gross) t.tun();
        // Schlagen, oder werfen, wen sie hält: Das entscheidet der Griff selbst.
        if (neu.has('links')) { t.springen(true); t.springen(false); }
        if (neu.has('oben')) t.horchen();
        if (neu.has('nein')) t.karte();
        return;
      }
      if (gross && !springt) { springt = true; t.springen(true); }
      if (!unten.has('ja') && !unten.has('rt')) lass();
      if (neu.has('oben')) t.karte();
      if (neu.has('links')) t.horchen();
    },
  });
}
