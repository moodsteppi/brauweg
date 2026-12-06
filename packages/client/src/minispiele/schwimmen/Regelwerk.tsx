import type { SchwimmenRegeln } from './sicht';

const ASSE: Record<SchwimmenRegeln['asse'], string> = {
  feuer: 'Drei Asse sind Feuer: Sie zählen wie 31, alle anderen verlieren ein Leben.',
  verlust: 'Drei Asse sind Pech: Wer sie beim Aufdecken hat, verliert ein Leben.',
  drilling: 'Drei Asse sind ein normaler Drilling und zählen 30½.',
};

/**
 * Das Regelwerk von Schwimmen für den Regelknopf am Tisch (Tom, 06.12.2026).
 * Der Ablauf folgt dem Kopf von game-schwimmen/src/partie.ts; die Hausregeln
 * (drei Asse, Geberwahl) kommen aus dem Regelsatz des Tisches.
 */
export function SchwimmenRegelwerk({ regeln }: { regeln: SchwimmenRegeln }): React.JSX.Element {
  return (
    <>
      <h3>So geht’s</h3>
      <ul>
        <li>Jeder bekommt drei Karten, drei liegen offen in der Mitte. Jeder hat drei Leben.</li>
        <li>Wenn du dran bist: eine Karte mit der Mitte tauschen, alle drei tauschen, schieben oder klopfen.</li>
        <li>Schieben alle hintereinander, kommen drei frische Karten in die Mitte.</li>
        {regeln.geberwahl && (
          <li>Geberwahl: Der Geber sieht seine erste Hand und behält sie oder nimmt blind die zweite; dann liegt die erste offen in der Mitte.</li>
        )}
      </ul>
      <h3>Zählen</h3>
      <ul>
        <li>Es zählt nur die beste Farbe: Ass 11, Bube, Dame und König 10, sonst der Zahlenwert.</li>
        <li>Drei gleiche Werte (Drilling) zählen 30½.</li>
        <li>{ASSE[regeln.asse]}</li>
        <li>Wer 31 hat, beendet die Runde sofort.</li>
      </ul>
      <h3>Klopfen und Leben</h3>
      <ul>
        <li>Nach dem Klopfen hat jeder andere noch einen Zug, dann wird aufgedeckt.</li>
        <li>Wer am wenigsten hat, verliert ein Leben. Verliert der Klopfer allein, sind es zwei.</li>
        <li>Mit null Leben schwimmst du noch eine Runde; verlierst du dann, bist du raus.</li>
        <li>Wer als Letzter im Boot ist, gewinnt.</li>
      </ul>
    </>
  );
}
