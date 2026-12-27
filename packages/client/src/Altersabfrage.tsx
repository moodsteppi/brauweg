/**
 * Vollbild-Frage „Bist du 18 oder älter?“ vor der Webseite (Grund und
 * Speicherung: alter.ts).
 *
 * Umschliesst die App, statt daneben zu haengen wie das Einwilligungsbanner:
 * Solange die Antwort fehlt, wird die App gar nicht gebaut. Eine Schicht
 * darueber liesse sich mit der Tabulatortaste umgehen, und dahinter liefen
 * schon Ton und Anmeldung.
 *
 * Impressum und Datenschutz bleiben erreichbar — die muessen ohne Huerde
 * offen stehen.
 */

import { useState } from 'react';

import { alterBestaetigen, alterOffen } from './alter';
import { t } from './i18n';
import './altersabfrage.css';

export function Altersabfrage({ children }: { children: React.ReactNode }): React.JSX.Element {
  const [offen, setOffen] = useState(alterOffen);
  const [zuJung, setZuJung] = useState(false);

  if (!offen) return <>{children}</>;
  return (
    <main className="alter" data-altersabfrage="">
      <section className="alter-karte" aria-labelledby="alter-titel">
        <span className="alter-marke" aria-hidden="true">18+</span>
        <h1 id="alter-titel">{zuJung ? t('alter.zuJung.titel') : t('alter.titel')}</h1>
        <p role={zuJung ? 'status' : undefined}>{zuJung ? t('alter.zuJung.text') : t('alter.text')}</p>
        {zuJung ? (
          <button type="button" className="alter-knopf" onClick={() => setZuJung(false)}>
            {t('alter.zurueck')}
          </button>
        ) : (
          <div className="alter-knoepfe">
            <button
              type="button"
              className="alter-knopf is-ja"
              onClick={() => {
                alterBestaetigen();
                setOffen(false);
              }}
            >
              {t('alter.ja')}
            </button>
            <button type="button" className="alter-knopf" onClick={() => setZuJung(true)}>
              {t('alter.nein')}
            </button>
          </div>
        )}
        <p className="alter-recht">
          <a href="/rechtliches/impressum.html">{t('alter.impressum')}</a>
          <a href="/rechtliches/datenschutz.html">{t('alter.datenschutz')}</a>
        </p>
      </section>
    </main>
  );
}
