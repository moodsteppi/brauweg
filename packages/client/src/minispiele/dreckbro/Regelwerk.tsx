import type { KartenArt } from './sicht';
import { KARTE } from './Brett';

/** Reihenfolge im Blatt: erst Dreck, dann Angriff, dann Schutz. */
const REIHE: readonly KartenArt[] = [
  'pfuetze',
  'schlammrutsche',
  'schneeball',
  'eisregen',
  'eisblitz',
  'tauwetter',
  'robbenklau',
  'iglu',
  'iglutuer',
  'ableiter',
];

/**
 * Das Regelwerk von DreckBro für den Regelknopf am Tisch (Tom, 06.12.2026).
 * Die Kartentexte sind dieselben wie auf den Karten (`KARTE` in Brett.tsx),
 * damit Blatt und Karte nie verschieden erklären. Der Ablauf folgt
 * game-dreckbro/src/partie.ts.
 */
export function DreckBroRegelwerk(): React.JSX.Element {
  return (
    <>
      <h3>So geht’s</h3>
      <ul>
        <li>Jeder hat drei Pinguine und drei Karten auf der Hand.</li>
        <li>Ein Pinguin ist blitzblank, fleckig oder DreckBro. Ziel: alle drei Pinguine auf DreckBro bringen.</li>
        <li>Reihum spielst du genau eine Karte aus oder wirfst eine ab, dann ziehst du wieder auf drei.</li>
        <li>Wer zuerst alle drei eingesaut hat, sichert sich Platz 1; die anderen spielen um die nächsten Plätze weiter.</li>
      </ul>
      <h3>Die Karten</h3>
      <ul>
        {REIHE.map((art) => (
          <li key={art}>
            <strong>{KARTE[art].name}:</strong> {KARTE[art].text}
          </li>
        ))}
      </ul>
    </>
  );
}
