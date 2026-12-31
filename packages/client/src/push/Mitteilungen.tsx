import { useEffect, useState } from 'react';

import { pushApi, type PushAnlass, type PushEinstellungen } from '../api';
import { t } from '../i18n';
import { inApp } from '../laufzeit';
import './mitteilungen.css';
import { beiPushToken, kannPush } from './bruecke';
import { erlauben } from './dienst';

/** Die Anlaesse in der Reihenfolge der Einstellungen; Name und Hinweis stehen als `push.anlass.<anlass>` im Woerterbuch. */
const ANLAESSE: readonly PushAnlass[] = [
  'dran', 'start', 'einladung', 'tischeinladung', 'anfrage', 'serie', 'browort', 'clanwort', 'kalender',
];

/**
 * Einstellungen, Abschnitt "Mitteilungen" — nur in der App.
 *
 * Je Anlass ein Schalter. Die Schalter gelten fuer das KONTO (am Server), die
 * Erlaubnis fuer das GERAET (im System): Deshalb steht darunter, ob dieses
 * Telefon ueberhaupt etwas bekommt, und wenn nicht, ein Knopf, der die
 * Systemabfrage nachholt.
 *
 * Nachgeladen (Einstellungen.tsx), und auf der Webseite erscheint gar
 * nichts: Dort gibt es keine Mitteilungen, also auch keine Einstellung dafuer.
 */
export function Mitteilungen({
  neu = false,
}: {
  /** Neues Hub: Zeilen und Schalter in Nachtblau & Gold. */
  neu?: boolean;
} = {}): React.JSX.Element | null {
  const [stand, setStand] = useState<PushEinstellungen | null>(null);
  const [gefragt, setGefragt] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  // Im eigenen Blatt „Benachrichtigungen" wäre ein stilles Nichts ein leeres
  // Blatt — dort steht deshalb, dass das Laden nicht ging.
  const [ladeFehler, setLadeFehler] = useState(false);
  const [versuch, setVersuch] = useState(0);

  useEffect(() => {
    if (!inApp) return;
    let lebt = true;
    const laden = (): void => {
      pushApi
        .einstellungen()
        .then((ergebnis) => {
          if (!lebt) return;
          setStand(ergebnis);
          setLadeFehler(false);
        })
        .catch(() => {
          if (!lebt) return;
          setStand(null);
          setLadeFehler(true);
        });
    };
    laden();
    // Kommt nach dem Erlauben ein Token, zaehlt das Geraet mit: kurz danach
    // neu laden, damit der Hinweis "bekommt nichts" verschwindet.
    let uhr: number | undefined;
    const ab = beiPushToken(() => {
      window.clearTimeout(uhr);
      uhr = window.setTimeout(laden, 800);
    });
    return () => {
      lebt = false;
      window.clearTimeout(uhr);
      ab();
    };
  }, [versuch]);

  if (!inApp) return null;
  if (!stand) {
    if (!neu) return null;
    return ladeFehler ? (
      <div className="hb-fehler">
        {t('push.ladefehler')}{' '}
        <button type="button" className="hb-link" onClick={() => setVersuch((v) => v + 1)}>
          {t('push.nochmal')}
        </button>
      </div>
    ) : (
      <p className="hb-klein">{t('push.einenMoment')}</p>
    );
  }

  /*
    Nur die Anlässe, die der Server kennt. Ein älterer Server (die App kam am
    22.10.2026 vor dem Server-Release in TestFlight) liefert `serie` nicht:
    Der Schalter stand dann ohne Wert da, und jeder Tipp darauf scheiterte mit
    „Das hat nicht geklappt", weil der Server den Anlass ablehnt.
  */
  const zeilen = ANLAESSE.filter((anlass) => typeof stand.anlaesse[anlass] === 'boolean').map((anlass) => ({
    anlass,
    name: t(`push.anlass.${anlass}`),
    hinweis: t(`push.anlass.${anlass}.hinweis`),
  }));

  const schalte = async (anlass: PushAnlass, an: boolean): Promise<void> => {
    setFehler(null);
    setStand({ ...stand, anlaesse: { ...stand.anlaesse, [anlass]: an } });
    try {
      setStand(await pushApi.setzeEinstellungen({ [anlass]: an }));
    } catch {
      setFehler(t('push.fehler'));
      setStand(stand);
    }
  };

  const hinweisGeraet =
    stand.geraete === 0
      ? kannPush()
        ? gefragt
          ? t('push.geraet.aus')
          : t('push.geraet.keine')
        : t('push.geraet.alteApp')
      : null;

  if (neu) {
    return (
      <section className="hb-blk" aria-labelledby="push-mitteilungen-titel">
        <h2 className="hb-ab" id="push-mitteilungen-titel">
          {t('push.titel')}
        </h2>
        <div className="hb-karte hb-einst-karte">
          {zeilen.map(({ anlass, name, hinweis }) => (
            <label key={anlass} className="hb-schalter" htmlFor={`push-${anlass}`}>
              <span className="hb-schalter-text">
                <strong>{name}</strong>
                <small>{hinweis}</small>
              </span>
              <input
                id={`push-${anlass}`}
                type="checkbox"
                role="switch"
                checked={stand.anlaesse[anlass]}
                onChange={(ereignis) => void schalte(anlass, ereignis.target.checked)}
              />
              <i aria-hidden="true" />
            </label>
          ))}
        </div>
        {hinweisGeraet && <p className="hb-klein hb-ohne-rand">{hinweisGeraet}</p>}
        {stand.geraete === 0 && kannPush() && !gefragt && (
          <button
            type="button"
            className="hb-kn is-gold is-breit"
            onClick={() => {
              erlauben();
              setGefragt(true);
            }}
          >
            {t('push.erlauben')}
          </button>
        )}
        {fehler && (
          <span className="hb-fehler" role="alert">
            {fehler}
          </span>
        )}
      </section>
    );
  }

  return (
    <section className="push-mitteilungen" aria-labelledby="push-mitteilungen-titel">
      <h3 id="push-mitteilungen-titel">{t('push.titel')}</h3>
      {zeilen.map(({ anlass, name, hinweis }) => (
        <div key={anlass} className="einstellungen-zeile">
          <label className="einstellungen-text" htmlFor={`push-${anlass}`}>
            <strong>{name}</strong>
            <span className="muted">{hinweis}</span>
          </label>
          <input
            id={`push-${anlass}`}
            type="checkbox"
            role="switch"
            className="mm-schalter push-schalter"
            checked={stand.anlaesse[anlass]}
            onChange={(ereignis) => void schalte(anlass, ereignis.target.checked)}
          />
        </div>
      ))}
      {hinweisGeraet && <p className="einstellungen-fussnote muted">{hinweisGeraet}</p>}
      {stand.geraete === 0 && kannPush() && !gefragt && (
        <button
          type="button"
          className="hub-knopf hub-knopf--a push-erlauben"
          onClick={() => {
            erlauben();
            setGefragt(true);
          }}
        >
          {t('push.erlauben')}
        </button>
      )}
      {fehler && (
        <p className="einstellungen-fussnote" role="alert">
          {fehler}
        </p>
      )}
    </section>
  );
}
