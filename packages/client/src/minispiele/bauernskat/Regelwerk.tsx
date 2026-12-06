import { t } from '../../i18n';
import { tf } from '../../i18n/einsetzen';

/**
 * Das Regelwerk von Bauernskat für den Regelknopf am Tisch (Tom, 06.12.2026).
 * Es folgt dem Kopf von game-bauernskat/src/partie.ts; Rundenzahl und
 * Schneider/Schwarz kommen aus der Sicht, damit das Blatt den Tisch
 * beschreibt, an dem man sitzt.
 */
export function BauernskatRegelwerk({
  runden,
  schneiderSchwarz,
}: {
  runden: number;
  schneiderSchwarz: boolean;
}): React.JSX.Element {
  return (
    <>
      <h3>{t('bauernskat.regelwerk.basis')}</h3>
      <ul>
        <li>{t('bauernskat.regelwerk.b1')}</li>
        <li>{t('bauernskat.regelwerk.b2')}</li>
        <li>{t('bauernskat.regelwerk.b3')}</li>
        <li>{t('bauernskat.regelwerk.b4')}</li>
      </ul>
      <h3>{t('bauernskat.regelwerk.trumpf')}</h3>
      <ul>
        <li>{t('bauernskat.regelwerk.t1')}</li>
        <li>{t('bauernskat.regelwerk.t2')}</li>
      </ul>
      <h3>{t('bauernskat.regelwerk.wertung')}</h3>
      <ul>
        <li>{t('bauernskat.regelwerk.w1')}</li>
        <li>{t('bauernskat.regelwerk.w2')}</li>
        {schneiderSchwarz && <li>{t('bauernskat.regelwerk.w3')}</li>}
        <li>{tf('bauernskat.regelwerk.w4', { n: runden })}</li>
      </ul>
    </>
  );
}
