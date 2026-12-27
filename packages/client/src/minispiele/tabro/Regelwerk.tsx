import { t } from '../../i18n';

/** Das Regelwerk am Tisch. Die Zahlen stehen in `packages/game-tabro/src/regeln.ts`. */
export function TabroRegelwerk(): React.JSX.Element {
  return (
    <>
      <h3>{t('tabro.regel.ablauf')}</h3>
      <ul>
        <li>{t('tabro.regel.ablauf.1')}</li>
        <li>{t('tabro.regel.ablauf.2')}</li>
        <li>{t('tabro.regel.ablauf.3')}</li>
      </ul>
      <h3>{t('tabro.regel.wege')}</h3>
      <ul>
        <li>{t('tabro.regel.wege.1')}</li>
        <li>{t('tabro.regel.wege.2')}</li>
      </ul>
      <h3>{t('tabro.regel.punkte')}</h3>
      <ul>
        <li>{t('tabro.regel.punkte.1')}</li>
        <li>{t('tabro.regel.punkte.2')}</li>
        <li>{t('tabro.regel.punkte.3')}</li>
      </ul>
      <h3>{t('tabro.regel.fair')}</h3>
      <ul>
        <li>{t('tabro.regel.fair.1')}</li>
        <li>{t('tabro.regel.fair.2')}</li>
      </ul>
    </>
  );
}
