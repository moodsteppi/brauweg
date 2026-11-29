/**
 * Brosiedler-Oberfläche: die Aufgabe für den Einstieg (Logik in
 * `hinweise.ts`). Sie steht über der Bauleiste, wo der Blick ohnehin
 * hinwandert, wenn man überlegt, was man bauen soll.
 *
 * Seit dem 29.11.2026 eine kurze Aufgabe statt eines Textblocks: Titel als
 * Auftrag („Baue einen Marktplatz“), ein Satz dazu, und „Zeig mir“ öffnet
 * die passende Kategorie (die Bauleiste markiert Reiter, Karte und auf der
 * Karte den Bauplatz) oder springt in die Tafel, um die es geht. Der Prüfer
 * fand den großen Willkommensdialog erklärend, aber ohne Bauziel.
 */

import { t } from '../../../i18n';
import type { HinweisId } from './hinweise';
import { AktionSymbol } from './symbole';
import stil from './oberflaeche.module.css';

interface Props {
  id: HinweisId;
  /** Gibt es etwas zu zeigen (Kategorie, Tafel, Werkzeug)? Dann heißt der Hauptknopf „Zeig mir“. */
  onZeigen?: () => void;
  onGesehen: () => void;
  onAlleAus: () => void;
}

export function Hinweis({ id, onZeigen, onGesehen, onAlleAus }: Props): React.JSX.Element {
  return (
    <aside className={stil.hinweis} key={id} role="status">
      <div className={stil.hinweisKopf}>
        <AktionSymbol name="aufgabe" groesse={34} />
        <div className={stil.hinweisText}>
          <small>{t('brosiedler.hinweis.aufgabe')}</small>
          <h3>{t(`brosiedler.hinweis.${id}.titel`)}</h3>
        </div>
        <button type="button" className={stil.hinweisZu} onClick={onGesehen} aria-label={t('brosiedler.hinweis.ueberspringen')}>
          ✕
        </button>
      </div>
      <p>{t(`brosiedler.hinweis.${id}.text`)}</p>
      <div className={stil.knopfreihe}>
        <button type="button" className={stil.leiseKnopf} onClick={onAlleAus}>
          {t('brosiedler.hinweis.aus')}
        </button>
        <button type="button" className={stil.hauptknopf} onClick={onZeigen ?? onGesehen}>
          {onZeigen ? t('brosiedler.hinweis.zeigen') : t('brosiedler.hinweis.weiter')}
        </button>
      </div>
    </aside>
  );
}
