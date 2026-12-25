import { t } from '../../i18n';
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
      <h3>{t('dreckbro.regel.titel')}</h3>
      <ul>
        <li>{t('dreckbro.regel.hand')}</li>
        <li>{t('dreckbro.regel.ziel')}</li>
        <li>{t('dreckbro.regel.zug')}</li>
        <li>{t('dreckbro.regel.ende')}</li>
      </ul>
      <h3>{t('dreckbro.regel.karten')}</h3>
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
