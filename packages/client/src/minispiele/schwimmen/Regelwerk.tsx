import { t } from '../../i18n';
import type { SchwimmenRegeln } from './sicht';

/**
 * Das Regelwerk von Schwimmen für den Regelknopf am Tisch (Tom, 06.12.2026).
 * Der Ablauf folgt dem Kopf von game-schwimmen/src/partie.ts; die Hausregeln
 * (drei Asse, Geberwahl) kommen aus dem Regelsatz des Tisches.
 */
export function SchwimmenRegelwerk({ regeln }: { regeln: SchwimmenRegeln }): React.JSX.Element {
  return (
    <>
      <h3>{t('schwimmen.regel.ablauf')}</h3>
      <ul>
        <li>{t('schwimmen.regel.ablauf.1')}</li>
        <li>{t('schwimmen.regel.ablauf.2')}</li>
        <li>{t('schwimmen.regel.ablauf.3')}</li>
        {regeln.geberwahl && <li>{t('schwimmen.regel.geberwahl')}</li>}
      </ul>
      <h3>{t('schwimmen.regel.zaehlen')}</h3>
      <ul>
        <li>{t('schwimmen.regel.zaehlen.1')}</li>
        <li>{t('schwimmen.regel.zaehlen.2')}</li>
        <li>{t(`schwimmen.regel.asse.${regeln.asse}`)}</li>
        <li>{t('schwimmen.regel.zaehlen.3')}</li>
      </ul>
      <h3>{t('schwimmen.regel.leben')}</h3>
      <ul>
        <li>{t('schwimmen.regel.leben.1')}</li>
        <li>{t('schwimmen.regel.leben.2')}</li>
        <li>{t('schwimmen.regel.leben.3')}</li>
        <li>{t('schwimmen.regel.leben.4')}</li>
      </ul>
    </>
  );
}
