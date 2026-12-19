/**
 * Die Regeln in sieben Sätzen — der Einstieg des Regelwerks (`Regelwerk.tsx`). Bis zum 19.12.2026 stand die Liste
 * in `Allein.tsx` unter einem Aufklappfeld; seit es das Regelwerk gibt, hat sie ihre eigene Datei, damit Allein
 * und Regelwerk sich nicht gegenseitig einbinden.
 */
import { Zeichen } from './Zeichen';
import { useRechner } from './rechner';
import stil from './brolegends.module.css';

export function Regeln(): React.JSX.Element {
  const rechner = useRechner();
  return (
    <ul className={stil.regeln}>
      <li>
        <span>
          <Zeichen name="pokal" farbe="#ffe27a" />
        </span>
        <span>Zuerst 7 Kills oder den gegnerischen Nexus zerstören.</span>
      </li>
      <li>
        <span>
          <Zeichen name="stick" farbe="#ffe27a" />
        </span>
        <span>
          {rechner
            ? 'Mit WASD laufen — oder mit Rechtsklick einen Ort anklicken, dann läuft dein Pinguin von selbst hin. Linksklick auf Vasallen oder Gegner visiert sie an: Er setzt nach und bleibt dran. WASD bricht beides ab.'
            : 'Links laufen. Bleibst du stehen, greift dein Pinguin von selbst an, was in Reichweite ist. Den roten Knopf halten: Er läuft dem nächsten Gegner nach und greift an.'}
        </span>
      </li>
      <li>
        <span>
          <Zeichen name="funken" farbe="#ffe27a" />
        </span>
        <span>{rechner ? 'Q, E, F und R machen eine Fähigkeit bereit, der Linksklick wirft sie dorthin, wo die Maus steht. Esc oder Rechtsklick bricht ab. B öffnet den Händler, 5 stellt einen Wachposten, 1 bis 4 lösen Meisterstücke aus. Tab gehalten zeigt die Übersicht mit beiden Seiten; ist eine Fähigkeit frei, wählst du sie dort mit 1, 2, 3, Shift mit Q, E, F oder R baut aus.' : 'Fähigkeit antippen, dann Gegner, Ort oder Richtung wählen — oder den Knopf ziehen und loslassen.'}</span>
      </li>
      <li>
        <span>
          <Zeichen name="sanduhr" farbe="#ffe27a" />
        </span>
        <span>Fähigkeiten brauchen einen Moment: Erst holt dein Pinguin aus und steht dabei, dann wirkt es. Am Boden siehst du vorher, wo es trifft — deine Ansagen in der Farbe der Fähigkeit, die der Gegner in Rot. Läufst du aus der Fläche, trifft es dich nicht; betäubst du den Werfer, bricht sein Wurf ab. Schilde und Sprünge wirken sofort.</span>
      </li>
      <li>
        <span>
          <Zeichen name="hoch" farbe="#ffe27a" />
        </span>
        <span>Vasallen und Monster geben Erfahrung und Münzen. Jede Stufe bringt einen Punkt; oben links ruft es, wenn einer frei ist. Für einen freien Platz gibt es drei Fähigkeiten aus verschiedenen Elementen zur Wahl — in der Übersicht, wann du willst. Gleiche Elemente verstärken sich — ab 2 ein Bonus, mit 3 und 4 die starken. Meisterstücke mit Element zählen wie eine Fähigkeit mit.</span>
      </li>
      <li>
        <span>
          <Zeichen name="muenze" farbe="#ffe27a" />
        </span>
        <span>Am eigenen Stützpunkt (goldene Linie) kaufst du beim Händler Grundteile und baust sie zu Meisterstücken zusammen — etwa den Riesenmorgenstern oder den Engel des Lebens. Oben siehst du immer, was der Gegner hat.</span>
      </li>
      <li>
        <span>
          <Zeichen name="drache" farbe="#ffe27a" />
        </span>
        <span>Yeti, Robbe und der Eisdrache im Dschungel machen dich stärker.</span>
      </li>
    </ul>
  );
}
