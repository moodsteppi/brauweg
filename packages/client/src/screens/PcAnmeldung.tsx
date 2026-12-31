import { useEffect, useRef, useState } from 'react';

import { ApiError, api, type Me } from '../api';
import { t } from '../i18n';
import { pcAnmeldungAufraeumen, type PcAnmeldungZiel, type PcSchema } from '../pc-anmeldung';

/**
 * `/pc-anmeldung` — Freigabe im Browser und Einlösen im PC-Client
 * (pc-anmeldung.ts, server/src/http/pc-anmeldung-routen.ts).
 *
 * Gestaltet wie die Mail-Links (KontoLink.tsx): dieselbe Marke, dieselben
 * Bausteine, nachgeladen statt im Sofort-Paket.
 */
export function PcAnmeldung({
  ziel,
  me,
  onFertig,
}: {
  ziel: PcAnmeldungZiel;
  /** Nur beim Freigeben gebraucht: als wer bestätigt wird. */
  me: Me | null;
  /** Zurück in die App; sie lädt `me` neu. */
  onFertig: () => void;
}): React.JSX.Element {
  return (
    <main className="auth kontolink">
      <h1 className="auth-marke">
        <img src="/hub/broweggames-vertikal-dunkel.webp" alt="BroweGGames" draggable={false} />
      </h1>
      {ziel.art === 'einloesen' ? (
        <Einloesen code={ziel.code} v={ziel.v} onFertig={onFertig} />
      ) : (
        <Freigeben c={ziel.c} schema={ziel.schema} name={me?.displayName ?? ''} onFertig={onFertig} />
      )}
    </main>
  );
}

/** Im PC-Client: Code und Geheimnis einlösen, dann ab in die App. */
function Einloesen({ code, v, onFertig }: { code: string; v: string; onFertig: () => void }): React.JSX.Element {
  const [fehler, setFehler] = useState(false);
  // StrictMode ruft Effekte doppelt; ein zweites Einlösen fände den Code
  // schon verbraucht und zeigte „abgelaufen“, obwohl alles geklappt hat.
  const einmal = useRef(false);
  useEffect(() => {
    if (einmal.current) return;
    einmal.current = true;
    pcAnmeldungAufraeumen();
    void api
      .pcEinloesen(code, v)
      .then(onFertig)
      .catch(() => setFehler(true));
  }, [code, v, onFertig]);

  if (!fehler) return <p className="muted">{t('pc-client.wirdAngemeldet')}</p>;
  return (
    <div className="panel">
      <p className="error">{t('pc-client.abgelaufen')}</p>
      <div className="row">
        <button className="primary" type="button" onClick={onFertig}>
          {t('pc-client.zurAnmeldung')}
        </button>
      </div>
    </div>
  );
}

/** Im Browser: bestätigen, dann den Rückweg-Link in den Client öffnen. */
function Freigeben({
  c,
  schema,
  name,
  onFertig,
}: {
  c: string;
  schema: PcSchema;
  name: string;
  onFertig: () => void;
}): React.JSX.Element {
  const [stand, setStand] = useState<'frage' | 'laeuft' | 'fertig'>('frage');
  const [rueckweg, setRueckweg] = useState('');
  const [fehler, setFehler] = useState<string | null>(null);

  const verbinden = (): void => {
    setStand('laeuft');
    setFehler(null);
    void api
      .pcFreigeben(c)
      .then(({ code }) => {
        const link = `${schema}://pc-anmeldung?code=${encodeURIComponent(code)}`;
        setRueckweg(link);
        setStand('fertig');
        window.location.href = link;
      })
      .catch((err: unknown) => {
        setStand('frage');
        setFehler(err instanceof ApiError ? t(err.messageKey) : t('kontolink.verbindungFehlgeschlagen'));
      });
  };

  const abbrechen = (): void => {
    pcAnmeldungAufraeumen();
    onFertig();
  };

  if (stand === 'fertig') {
    return (
      <div className="panel">
        <h2>{t('pc-client.fertigTitel')}</h2>
        <p className="muted">{t('pc-client.fertigText')}</p>
        <p>
          <a href={rueckweg}>{t('pc-client.nichtsPassiert')}</a>
        </p>
      </div>
    );
  }
  return (
    <div className="panel">
      <h2>{t('pc-client.freigabeTitel')}</h2>
      <p>
        {t('pc-client.freigabeText')} <strong>{name}</strong>
      </p>
      <p className="muted">{t('pc-client.freigabeWarnung')}</p>
      {fehler && <p className="error">{fehler}</p>}
      <div className="row">
        <button className="primary" type="button" disabled={stand === 'laeuft'} onClick={verbinden}>
          {t('pc-client.verbinden')}
        </button>
        <button type="button" onClick={abbrechen}>
          {t('pc-client.abbrechen')}
        </button>
      </div>
    </div>
  );
}
