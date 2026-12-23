/**
 * Was fertige Bauwerke können.
 *
 * NOCH LEER (Aufgabe Bauwerke). Zwei Hälften, die zusammengehören:
 *
 * 1. beitragVon(): was ein Bauwerk der Arena an Flächen und Kletterstellen gibt. Eine reine Funktion, denn die Vorhersage
 *   im Gerät ruft sie mit der Sicht auf. Alles, woran man stößt, klettert, hochgeschleudert wird oder worunter man sicher
 *   ist, entsteht allein hier; Bewegung, Griff und Sicht fragen nur noch die Flächen.
 * - leiter, hakenseil: Kletterstelle mit x und z des Fußes, y0 = ort.y, y1 = ort.y + ort.hoehe, platz aus WIRKUNG.
 * - rampe: Fläche mit `schraege`; ort ist der Fuß unter der Kante oben, sie reicht rückwärts (grundriss() in arena.ts).
 * - sprungfeder: Fläche mit `feder` = WIRKUNG.sprungfeder.hoehe, solange zeit >= pauseBis, sonst ohne.
 * - pappdach: Fläche mit deckt: true. ballonkorb: Fläche auf ort.y + hub. blinklampe: höchstens etwas zum Anstoßen.
 * - `id` muss je Bauwerk eindeutig und in jedem Takt dieselbe sein, `bauwerk` ist seine Nummer. Maße: BAUMASS in arena.ts.
 *
 * 2. Der Regelteil: Korb heben (hub), Feder nach `bauwerkBenutzt` pausieren (pauseBis), Lampe auslösen
 *   (alien.geblendetBis). Läuft VOR der Bewegung, damit der Korb die Figuren im selben Takt mitnimmt. `bauwerkBenutzt` für
 *   die Feder meldet schon runde.ts.
 * Aktionen: keine. Schreibt: bauwerke (hub, pauseBis, entfernen), alien.geblendetBis. Meldet: bauwerkBenutzt (Korb,
 *   Lampe), geblendet.
 * Zahlen: WIRKUNG.
 */
import type { Aktion, BauwerkLage, Beitrag, Kontext, RegelteilFabrik, Teilsicht } from './typen.js';

const NICHTS: Beitrag = { flaechen: [], kletterstellen: [] };
/** Was dieses Bauwerk der Arena hinzufügt. `zeit` in Sekunden seit Rundenbeginn. */
export function beitragVon(_bauwerk: BauwerkLage, _zeit: number): Beitrag {
  return NICHTS;
}

export const bauwerke: RegelteilFabrik = () => {
  return {
    name: 'bauwerke',
    start(_k: Kontext): void {},
    schritt(_k: Kontext, _dt: number): void {},
    handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
