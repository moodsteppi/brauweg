/**
 * Weg 1: Turm aus drei Möbeln an einer Außenwand, dazu ein Seil.
 *
 * Aufgabe: Erkennen, was aufeinandersteht, das Seil anbringen, klettern lassen, bei Stößen einstürzen.
 *
 * Aktionen: { art: 'benutzen' } mit getragenem Möbel am Turm setzt eine Stufe (nur MOEBEL.stufe), mit
 *   'seil' im Material bringt es das Seil an; { art: 'halten', an: true } am fertigen Turm klettert.
 *   Wird vor moebel.ts gefragt und darf nur zugreifen, wenn die Figur wirklich am Turm steht.
 * Schreibt: welt.wege.turm, Moebel.auf und y, Mensch.zustand 'klettert', material (Seil verbraucht);
 *   oben angekommen aufDenTisch() aus welt.ts.
 * Meldet: turmStufe, turmFertig, turmFaellt, draussen ({ weg: 'turm' }). Geräusche: klettern, fallen.
 * Zahlen: TURM, MOEBEL. Einsturz: alien.kippt, oder ein Möbel des Turms wird gegriffen.
 */
import type { Aktion, Kontext, RegelteilFabrik, Teilsicht } from './typen.js';

export const turm: RegelteilFabrik = () => ({
  name: 'turm',
  start(_k: Kontext): void {},
  schritt(_k: Kontext, _dt: number): void {},
  handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
  sicht(_k: Kontext): Teilsicht | null { return null; },
});
