/**
 * Brosiedler-Oberfläche: die Karte mit dem Einstiegshinweis (Logik in
 * `hinweise.ts`). Sie steht über der Bauleiste, wo der Blick ohnehin
 * hinwandert, wenn man überlegt, was man bauen soll.
 */

import { t } from '../../../i18n';
import type { HinweisId } from './hinweise';
import stil from './oberflaeche.module.css';

export function Hinweis({ id, onGesehen, onAlleAus }: { id: HinweisId; onGesehen: () => void; onAlleAus: () => void }): React.JSX.Element {
  return (
    <aside className={stil.hinweis} key={id} role="status">
      <h3>{t(`brosiedler.hinweis.${id}.titel`)}</h3>
      <p>{t(`brosiedler.hinweis.${id}.text`)}</p>
      <div className={stil.knopfreihe}>
        <button type="button" className={stil.leiseKnopf} onClick={onAlleAus}>
          {t('brosiedler.hinweis.aus')}
        </button>
        <button type="button" className={stil.hauptknopf} onClick={onGesehen}>
          {t('brosiedler.hinweis.weiter')}
        </button>
      </div>
    </aside>
  );
}
