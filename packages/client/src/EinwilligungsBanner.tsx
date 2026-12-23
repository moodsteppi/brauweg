/**
 * Einwilligungsbanner fuer die Nutzungsanalyse (Tracking Stufe 2, 11.12.2026;
 * analyse.ts, docs/TRACKING.md).
 *
 * Unten, schmal und ohne Sperre: Die Seite bleibt bedienbar, solange niemand
 * antwortet — ein Vollbild-Hindernis vor dem ersten Spiel kostete genau die
 * Neuen, deren Weg wir verstehen wollen. Ohne Antwort laeuft nur Stufe 1
 * (anonyme Summen), wie bei „Ablehnen“.
 *
 * „Ablehnen“ und „Zulassen“ sind gleich gross und gleich leicht zu treffen:
 * Ein versteckter Ablehnen-Knopf macht die Einwilligung unwirksam (EDSA,
 * Leitlinien 03/2022 zu Dark Patterns).
 *
 * Haengt in main.tsx neben der App statt in App.tsx — App.tsx hat ein
 * Dutzend frueher Rueckgaben (Anmeldung, Einladung, Kontolink …), und das
 * Banner gehoert vor jede davon.
 */

import { useEffect, useState } from 'react';

import { analyseWaehlen, bannerOffen, beobachteWahl } from './analyse';
import { t } from './i18n';
import { inApp } from './laufzeit';
import './einwilligung.css';

export function EinwilligungsBanner(): React.JSX.Element | null {
  const [offen, setOffen] = useState(bannerOffen);

  useEffect(() => beobachteWahl(() => setOffen(bannerOffen())), []);

  if (!offen) return null;
  return (
    <section className="einwilligung" role="dialog" aria-label={t('analyse.banner.titel')} data-analyse-aus>
      <p className="einwilligung-text">
        <strong>{t('analyse.banner.titel')}</strong> {t('analyse.banner.text')}
      </p>
      {/* Eigene Zeile statt mitten im Satz: Dort war der Link nur 16 px hoch. */}
      <p className="einwilligung-mehr">
        <a href="/rechtliches/datenschutz.html#analyse" {...(inApp ? {} : { target: '_blank', rel: 'noreferrer' })}>
          {t('analyse.banner.mehr')}
        </a>
      </p>
      <div className="einwilligung-knoepfe">
        <button type="button" className="einwilligung-knopf" onClick={() => analyseWaehlen('nein')}>
          {t('analyse.banner.ablehnen')}
        </button>
        <button type="button" className="einwilligung-knopf" onClick={() => analyseWaehlen('ja')}>
          {t('analyse.banner.zulassen')}
        </button>
      </div>
    </section>
  );
}
