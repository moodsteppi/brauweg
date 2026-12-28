import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { PasswortFeld } from '../PasswortFeld';

import { AnbieterKnoepfe } from '../anmeldung/AnbieterKnoepfe';
import { analyseEinstellbar, analyseNeuFragen, analyseNotiere, beobachteWahl } from '../analyse';
import { meldeSchritt } from '../statistik-ereignis';
import { ApiError, api } from '../api';
import { t } from '../i18n';
import { inApp } from '../laufzeit';
import '@fontsource-variable/nunito';
import './anmeldung.css';
import { imUmfang } from '../umfang';
import { geraetFrei } from '../minispiele/tabro/geraet-freigabe';
import { tf } from '../i18n/einsetzen';

/**
 * `wahl` ist die Eingangsseite (Entwurf „Nachtblau & Gold", 26.09.2026):
 * erst entscheiden, wie, dann das Formular dazu. Die uebrigen sind die
 * Formulare dahinter.
 */
type Mode = 'wahl' | 'login' | 'register' | 'verify' | 'reset' | 'gast';

/**
 * Holt das Token aus dem, was jemand einfuegt.
 *
 * Die meisten kopieren den ganzen Link aus der Mail, nicht die Zeichenkette
 * dahinter. Beides muss gehen, sonst scheitert die Bestaetigung an etwas,
 * das wie ein Bedienfehler aussieht, aber keiner ist.
 */
function extractToken(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/[?&]token=([^&\s]+)/);
  return match ? decodeURIComponent(match[1]!) : trimmed;
}

export function Auth({ onSignedIn }: { onSignedIn: () => void }): React.JSX.Element {
  const [mode, setMode] = useState<Mode>('wahl');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [birthday, setBirthday] = useState('');
  const [token, setToken] = useState(
    () => new URLSearchParams(location.search).get('token') ?? '',
  );
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Fehlerschluessel des Servers, um gezielt einen Ausweg anzubieten. */
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Tabro mit einem Handy geht ohne Konto und ohne Netz — angeboten, sobald der Server das Spiel freigibt. */
  const [tabroFrei, setTabroFrei] = useState(false);
  useEffect(() => { void geraetFrei().then((frei) => setTabroFrei(frei === 'ja')); }, []);
  // Trichter (11.12.2026, docs/TRACKING.md): jeder Wechsel der Ansicht ist
  // ein Schritt auf dem Weg — oder die Stelle, an der jemand aufhoert.
  useEffect(() => {
    analyseNotiere('ansicht', `anmeldung:${mode}`);
    if (mode === 'wahl') meldeSchritt('anmeldung_gezeigt');
    else if (mode === 'gast') meldeSchritt('gast_gewaehlt');
    else if (mode === 'register') meldeSchritt('registrieren_gewaehlt');
  }, [mode]);

  const run = async (action: () => Promise<void>): Promise<void> => {
    setBusy(true);
    setError(null);
    setErrorCode(null);
    try {
      await action();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(t(err.messageKey));
        setErrorCode(err.code);
      } else {
        setError(t('anmeldung.verbindungFehlgeschlagen'));
      }
    } finally {
      setBusy(false);
    }
  };

  const resend = (): void =>
    void run(async () => {
      const antwort = await api.resendVerification(email);
      setNote(
        antwort.mailVersand === 'log'
          ? t('anmeldung.mailversandAus')
          : t('anmeldung.bestaetigungUnterwegs'),
      );
    });

  /**
   * Wer den Link aus der Mail oeffnet, hat seine Absicht damit schon erklaert.
   * Also wird sofort bestaetigt, statt ein Formular zu zeigen, in das er das
   * Token noch einmal von Hand eintragen soll.
   */
  const autoRan = useRef(false);
  useEffect(() => {
    const fromUrl = new URLSearchParams(location.search).get('token');
    if (!fromUrl || autoRan.current) return;
    autoRan.current = true;

    void run(async () => {
      try {
        await api.verify(fromUrl);
        setNote(t('anmeldung.adresseBestaetigt'));
        setMode('login');
      } catch (err) {
        // Abgelaufen oder schon benutzt: Formular zeigen, damit ein neuer
        // Link angefordert werden kann.
        setMode('verify');
        throw err;
      } finally {
        // Das Token gehoert nicht in den Verlauf und nicht in ein Lesezeichen.
        history.replaceState(null, '', location.pathname);
      }
    });
    // Genau einmal beim Laden.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = (event: React.FormEvent): void => {
    event.preventDefault();
    void run(async () => {
      if (mode === 'gast') {
        // Kein Passwort, keine Bestaetigung noetig - der Name allein reicht,
        // um sofort am Tisch zu sitzen.
        await api.gastLogin(displayName);
        onSignedIn();
        return;
      }
      if (mode === 'login') {
        await api.login(email, password);
        onSignedIn();
        return;
      }
      if (mode === 'register') {
        const antwort = await api.register({ email, password, displayName, birthday });
        meldeSchritt('registriert');
        // Kein Versanddienst: Der Server verlangt dann keine Bestaetigung und
        // meldet gleich an. Auf eine Mail zu warten, die nie kommt, waere die
        // Sackgasse, in der Robin am 23.09.2026 stand.
        if (antwort.angemeldet) {
          onSignedIn();
          return;
        }
        // "Ist unterwegs" nur, wenn der Versanddienst die Mail angenommen hat.
        setNote(
          antwort.mailVersandt
            ? t('anmeldung.mailGeschickt')
            : t('anmeldung.mailNichtVersandt'),
        );
        setMode('verify');
        return;
      }
      if (mode === 'reset') {
        const antwort = await api.passwortVergessen(email);
        // Dieselbe Antwort fuer jede Adresse — sonst waere das Formular ein
        // Verzeichnis registrierter Konten.
        setNote(
          antwort.mailVersand === 'log'
            ? t('anmeldung.mailversandAus')
            : t('anmeldung.resetUnterwegs'),
        );
        return;
      }
      if (mode === 'verify') {
        await api.verify(extractToken(token));
        setNote(t('anmeldung.adresseBestaetigt'));
        setMode('login');
        return;
      }
      await api.login(email, password);
      onSignedIn();
    });
  };

  const wechsle = (ziel: Mode): void => {
    setError(null);
    setNote(null);
    setMode(ziel);
  };

  if (mode === 'wahl') {
    return (
      <main className="anmeldung anmeldung-wahl">
        {/* Der Schriftzug ist gemalt; die Ueberschrift bleibt als Text fuer
            Vorlesegeraete. */}
        <h1 className="anm-marke">
          <img src="/hub/broweggames-vertikal-dunkel.webp" alt="BroweGGames" draggable={false} />
        </h1>
        <img className="anm-held" src="/hub/pinguin.png" alt="" draggable={false} />
        <p className="anm-spruch">
          {t('anmeldung.spruch.zeile1')}
          <br />
          {t('anmeldung.spruch.zeile2')}
        </p>
        <div className="anm-knoepfe">
          {note && <p className="anm-hinweis">{note}</p>}
          {error && <p className="anm-fehler">{error}</p>}
          <button type="button" className="anm-haupt" onClick={() => wechsle('login')} disabled={busy}>
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <rect x="3" y="5" width="18" height="14" rx="3" />
              <path d="M4 7l8 6 8-6" />
            </svg>
            {t('anmeldung.mitEmail')}
          </button>
          {/* Im Web nur, wenn der Server Client-IDs nennt; in der App nur
              Apple ueber den Systemdialog (siehe AnbieterKnoepfe). Fehlen
              beide, faellt die Reihe weg. */}
          <AnbieterKnoepfe
            zweck="anmelden"
            form="kacheln"
            gesperrt={busy}
            onErfolg={() => {
              meldeSchritt('anbieter_gewaehlt');
              onSignedIn();
            }}
            onFehler={(fehler) => void run(() => Promise.reject(fehler))}
          />
          <button type="button" className="anm-gast" onClick={() => wechsle('gast')}>
            {t('anmeldung.ohneKonto')}
          </button>
          {/* In der App ohne Verlaufseintrag: Sonst lädt die Zurück-Taste (Android) diesen Schirm neu, statt die App wegzulegen. */}
          {tabroFrei && (
            <a
              className="anm-gast anm-tabro"
              href="/tabro"
              onClick={(ereignis) => {
                if (!inApp) return;
                ereignis.preventDefault();
                location.replace('/tabro');
              }}
            >
              {tf('tabro.weg.anmeldung', { spiel: t('game.tabro') })}
            </a>
          )}
          <Rechtliches />
        </div>
      </main>
    );
  }

  const titel =
    mode === 'register'
      ? t('anmeldung.kontoAnlegen')
      : mode === 'verify'
        ? t('anmeldung.adresseBestaetigen')
        : mode === 'gast'
          ? t('anmeldung.ohneKonto')
          : mode === 'reset'
            ? t('anmeldung.passwortVergessen')
            : t('anmeldung.anmelden');

  return (
    <main className="anmeldung anmeldung-formular">
      <header className="anm-kopf">
        <button type="button" className="anm-zurueck" onClick={() => wechsle('wahl')} aria-label={t('anmeldung.zurueck')}>
          ‹
        </button>
        <img className="anm-marke-klein" src="/hub/broweggames-horizontal-dunkel.webp" alt="BroweGGames" draggable={false} />
      </header>
      <h2 className="anm-titel">{titel}</h2>

      <form className="anm-formular" onSubmit={submit}>
        {mode === 'register' && (
          <>
            <label>
              {t('anmeldung.anzeigename')}
              <input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                minLength={2}
                required
              />
            </label>
            <label>
              {t('anmeldung.geburtstag')}
              <input
                type="date"
                value={birthday}
                onChange={(e) => setBirthday(e.target.value)}
                required
                max={new Date().toISOString().slice(0, 10)}
              />
              <span className="muted">{t('anmeldung.mindestalter')}</span>
            </label>
          </>
        )}

        {mode === 'verify' ? (
          <>
            <label>
              {t('anmeldung.tokenFeld')}
              <input value={token} onChange={(e) => setToken(e.target.value)} required />
              <span className="muted">{t('anmeldung.tokenHinweis')}</span>
            </label>
            {/* Mails landen im Spam, werden geloescht, und der Link laeuft nach
                48 Stunden ab. Ohne diesen Knopf braeuchte es dafuer den
                Betreiber. */}
            <button type="button" onClick={resend} disabled={busy || !email}>
              {t('anmeldung.neuerLink')}
            </button>
          </>
        ) : mode === 'gast' ? (
          <label>
            {t('anmeldung.anzeigename')}
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              minLength={2}
              maxLength={30}
              required
            />
            {/* Ein Satz, keine Warnliste: Wer ohne Konto spielt, hat es eilig,
                nicht Lust auf einen Absatz Kleingedrucktes. */}
            <span className="muted">{t(imUmfang('kisten') ? 'anmeldung.gastHinweisKisten' : 'anmeldung.gastHinweis')}</span>
          </label>
        ) : (
          <>
            <label>
              {t('anmeldung.email')}
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>
            {mode !== 'reset' && (
              <label>
                {t('anmeldung.passwort')}
                <PasswortFeld
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={mode === 'register' ? 12 : 1}
                  required
                />
                {mode === 'register' && (
                  <span className="muted">{t('anmeldung.passwortMindestlaenge')}</span>
                )}
              </label>
            )}
            {mode === 'reset' && (
              <span className="muted">{t('anmeldung.resetHinweis')}</span>
            )}
          </>
        )}

        {note && <p className="muted">{note}</p>}
        {error && <p className="error">{error}</p>}

        {/*
          Der Ausweg gehoert genau dorthin, wo man haengenbleibt.
          "Adresse schon vergeben" trifft, wer sich erneut registriert, weil er
          seinen Link verloren hat. "Bestaetige zuerst deine Adresse" trifft
          denselben Fall beim Anmelden. In beiden Faellen ist ein neuer Link
          die Antwort - ihn hinter der Registrierung zu verstecken, hiesse den
          Betreiber zu brauchen.
        */}
        {(errorCode === 'emailTaken' || errorCode === 'emailNotVerified') && (
          <div style={{ marginBottom: '0.75rem' }}>
            <button type="button" onClick={resend} disabled={busy || !email}>
              {t('anmeldung.neuerBestaetigungslink')}
            </button>
          </div>
        )}

        <div className="row">
          <button className="primary" type="submit" disabled={busy}>
            {mode === 'register'
              ? t('anmeldung.kontoAnlegen')
              : mode === 'verify'
                ? t('anmeldung.bestaetigen')
                : mode === 'gast'
                  ? t('anmeldung.spielen')
                  : mode === 'reset'
                    ? t('anmeldung.linkSchicken')
                    : t('anmeldung.anmelden')}
          </button>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setNote(null);
              // Vom Gast aus fuehrt der Rueckweg zur Anmeldung, nicht zur
              // Registrierung - wer schon ein Konto hat, will es benutzen,
              // nicht ein zweites anlegen.
              setMode(
                mode === 'register' || mode === 'gast' || mode === 'reset' ? 'login' : 'register',
              );
            }}
          >
            {mode === 'register'
              ? t('anmeldung.schonKonto')
              : mode === 'gast'
                ? t('anmeldung.dochAnmelden')
                : mode === 'reset'
                  ? t('anmeldung.zurAnmeldung')
                  : t('anmeldung.kontoAnlegen')}
          </button>
        </div>
        {/* Direkt unter dem Anmelden-Knopf: Dort merkt man, dass das Passwort
            nicht mehr stimmt. */}
        {mode === 'login' && (
          <button
            type="button"
            className="auth-vergessen"
            onClick={() => {
              setError(null);
              setNote(null);
              setMode('reset');
            }}
          >
            {t('anmeldung.passwortVergessenFrage')}
          </button>
        )}
      </form>

      {/* Impressum und Datenschutz muessen erreichbar sein, ohne dass man ein
          Konto hat. */}
      <Rechtliches />
    </main>
  );
}

/**
 * Rechtliche Adressen.
 *
 * Bewusst echte Dateien statt eines Blattes in der App: App Store Connect
 * verlangt eine aufrufbare Datenschutz-Adresse, und ein Impressum, das man
 * nur im angemeldeten Zustand findet, erfuellt die Pflicht nicht.
 */
export function Rechtliches(): React.JSX.Element {
  /*
   * In der App im selben Fenster: Ein WebView oeffnet `target="_blank"` nur,
   * wenn die Huelle dafuer ein neues Fenster anlegt — sonst tut der Tipp gar
   * nichts, und genau diese Links sieht der Pruefer bei Apple als Erstes. Die
   * Seiten liegen im App-Paket und fuehren mit „Zurück zu Brauweg" zurueck.
   */
  const neuesFenster = inApp ? {} : { target: '_blank', rel: 'noreferrer' };
  const einstellbar = useSyncExternalStore(beobachteWahl, analyseEinstellbar);
  return (
    <p className="rechtliches">
      <a href="/rechtliches/impressum.html" {...neuesFenster}>
        {t('anmeldung.impressum')}
      </a>
      <span aria-hidden="true"> · </span>
      <a href="/rechtliches/datenschutz.html" {...neuesFenster}>
        {t('anmeldung.datenschutz')}
      </a>
      {/* Die Wahl der Nutzungsanalyse jederzeit aendern: holt das Banner
          zurueck, und „Ablehnen“ loescht dann auch beim Server (analyse.ts). */}
      {einstellbar ? (
        <>
          <span aria-hidden="true"> · </span>
          <button type="button" className="rechtliches-knopf" onClick={analyseNeuFragen}>
            {t('analyse.einstellungen')}
          </button>
        </>
      ) : null}
    </p>
  );
}
