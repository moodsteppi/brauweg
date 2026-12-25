import { useEffect, useRef, useState } from 'react';

import { ApiError, api } from '../api';
import { aktiveSprache, t } from '../i18n';
import { inApp, pcClient } from '../laufzeit';
import { ladeAnbieterConfig, ladeApple, ladeGoogle, type Anbieter, type AnbieterConfig } from './anbieter';
import { appleNativAnmelden, kannAppleNativ } from './apple-nativ';
import { googleNativAnmelden, kannGoogleNativ } from './google-nativ';
import { meldeSchritt } from '../statistik-ereignis';

/**
 * Die Knoepfe "Mit Apple anmelden" und "Mit Google anmelden".
 *
 * Einmal gebaut, zweimal benutzt: auf dem Auth-Bildschirm zum Anmelden, in den
 * Einstellungen zum Verknuepfen (fuer einen Gast zugleich das Sichern). Was
 * sich unterscheidet, ist nur, wohin das gepruefte Token geht.
 *
 * Ein Knopf erscheint nur, wenn der Server fuer seinen Anbieter eine Client-ID
 * nennt. Scheitert das Nachladen (kein Netz zum Anbieter, Werbeblocker), kommt
 * eine Fehlermeldung — die Passwort-Anmeldung daneben steht unveraendert.
 *
 * **Zwei-Klick (Entscheidung vom 27.10.2026):** Im Web geht vor dem Tippen
 * nichts an Google oder Apple, auch keine IP-Adresse. Erst der Tipp auf einen
 * Knopf laedt das Skript GENAU dieses Anbieters; die Datenschutzerklaerung
 * sagt das so zu. Wer hier wieder vorlaedt, macht sie falsch.
 *   - Apple: laden, dann sofort den Dialog oeffnen. Blockiert der Browser das
 *     Fenster, weil das Laden zu lange dauerte, bitten wir um einen zweiten Tipp.
 *   - Google: Der erste Tipp laedt und zeichnet Googles Knopf, der zweite
 *     oeffnet den Dialog. GIS kennt keinen Aufruf, der ohne seinen eigenen
 *     Knopf ein Popup mit ID-Token oeffnet: `oauth2.initCodeClient` liefert nur
 *     einen Code (braucht das Client-Secret, das wir bewusst nicht haben),
 *     `initTokenClient` nur ein Zugriffstoken ohne Nonce, und `id.prompt` ist
 *     One Tap, das der Browser stumm unterdruecken darf.
 *
 * **In der iOS-Huelle oeffnet die Huelle beide Dialoge selbst.** Google lehnt
 * eingebettete WebViews ab ("disallowed_useragent"), und Apples Web-Popup
 * kommt dort nicht zuverlaessig zum oeffnenden Fenster zurueck. Apple kommt
 * deshalb aus dem Systemdialog (apple-nativ.ts), Google seit dem 21.12.2026
 * aus einem Systemfenster (google-nativ.ts) — der Knopf und alles danach
 * (Geburtstag, Fehler) bleiben hier. Google gibt es in der App nur, wenn die
 * Huelle das Fenster meldet UND der Server eine iOS-Client-ID nennt; Apple
 * steht dann immer daneben — App-Store-Regel 4.8.
 *
 * **Markenrichtlinien:** Vor dem ersten Tipp steht unser eigener Google-Knopf
 * nach Googles Vorgaben (derselbe wie in der App), danach Googles eigener.
 * Apples Knopf ist nach
 * den Human Interface Guidelines gebaut: schwarz, weisses Apple-Logo links,
 * "Mit Apple anmelden", gleich hoch und gleich breit wie Googles Knopf, damit
 * keiner der beiden als Nebenweg aussieht.
 */

/** Eine frische Nonce alle zehn Minuten — der Server laesst sie fuenfzehn gelten. */
const NONCE_ERNEUERN_MS = 10 * 60_000;
/** Breite beider Knoepfe; Googles Bibliothek nimmt sie in Pixeln. */
const BREITE = 280;

export interface AnbieterErgebnis {
  anbieter: Anbieter;
  /** Nur beim Anmelden: ein neues Konto ist entstanden. */
  neu?: boolean;
  /** Nur beim Verknuepfen: aus dem Gast wurde ein richtiges Konto. */
  gesichert?: boolean;
}

type KnoepfeProps = Parameters<typeof AnbieterKnoepfeWeb>[0];

/**
 * Im PC-Client gibt es Google und Apple nur über den richtigen Browser:
 * Google lehnt eingebettete Fenster ab, und Electron ist eines
 * (server/src/http/pc-anmeldung-routen.ts). Verknüpfen in den Einstellungen
 * geht dort vorerst nicht — das macht man auf der Webseite.
 */
export function AnbieterKnoepfe(props: KnoepfeProps): React.JSX.Element | null {
  if (pcClient) return props.zweck === 'anmelden' ? <PcBrowserKnopf /> : null;
  return <AnbieterKnoepfeWeb {...props} />;
}

function PcBrowserKnopf(): React.JSX.Element | null {
  const [offen, setOffen] = useState(false);
  if (!pcClient?.imBrowserAnmelden) return null;
  const starten = (): void => {
    setOffen(true);
    void pcClient?.imBrowserAnmelden?.();
  };
  return (
    <div className="anbieter-pc">
      <button type="button" onClick={starten}>
        {t('pc-client.imBrowserAnmelden')}
      </button>
      <p className="muted">{offen ? t('pc-client.imBrowserOffen') : t('pc-client.imBrowserHinweis')}</p>
    </div>
  );
}

function AnbieterKnoepfeWeb({
  zweck,
  nur,
  form = 'breit',
  gesperrt = false,
  geburtstag,
  onErfolg,
  onFehler,
}: {
  zweck: 'anmelden' | 'verknuepfen';
  /**
   * `breit`: die beiden Knoepfe untereinander, mit Text (Einstellungen).
   * `kacheln`: zwei Kacheln nebeneinander, nur mit Zeichen — die Anmeldeseite
   * nach dem Entwurf „Nachtblau & Gold" (26.09.2026). Googles Knopf liegt dort
   * nach dem Laden unsichtbar ueber der Kachel mit dem G: Der Klick landet in Googles eigenem
   * Knopf und oeffnet Googles Dialog, nur das Aussehen kommt vom Entwurf.
   */
  form?: 'breit' | 'kacheln';
  /** Nur diese Anbieter zeigen — in den Einstellungen die noch nicht verknuepften. */
  nur?: readonly Anbieter[];
  gesperrt?: boolean;
  /**
   * Nur beim Verknuepfen durch einen Gast: Sein Konto wird dabei ein
   * richtiges, und dafuer gilt die Altersgrenze der Registrierung.
   */
  geburtstag?: string;
  onErfolg: (ergebnis: AnbieterErgebnis) => void;
  /** Ein Fehler des Servers oder der Verbindung. Abbrechen im Popup ist keiner. */
  onFehler: (fehler: unknown) => void;
}): React.JSX.Element | null {
  const [config, setConfig] = useState<AnbieterConfig | null>(null);
  /** Web: Der erste Tipp ist gefallen — ab jetzt darf Googles Skript geladen werden. */
  const [googleGewollt, setGoogleGewollt] = useState(false);
  /** Web: Googles eigener Knopf ist gezeichnet und nimmt den zweiten Tipp an. */
  const [googleBereit, setGoogleBereit] = useState(false);
  /** Fuer diesen Anbieter braucht es noch einen Tipp, bis der Dialog aufgeht. */
  const [nochmal, setNochmal] = useState<Anbieter | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const googleZiel = useRef<HTMLDivElement | null>(null);

  // Die Rueckrufe aendern sich mit jedem Rendern des Elternteils. Die
  // Anbieter-Bibliotheken halten aber die Funktion fest, die sie beim
  // Einrichten bekommen haben — also ueber einen Verweis immer die aktuelle.
  const rueckruf = useRef({ onErfolg, onFehler, geburtstag });
  rueckruf.current = { onErfolg, onFehler, geburtstag };
  /** Erstanmeldung: Der Server will erst das Geburtsdatum (auth/anbieter.ts, Regel 5). */
  const [nachfrage, setNachfrage] = useState<{
    anbieter: Anbieter;
    schein: string;
    namensvorschlag: string;
  } | null>(null);

  /** In der App: der Systemdialog statt des Web-SDK (nur Huellen, die ihn melden). */
  const appleNativ = inApp && kannAppleNativ();
  /** In der App: Google im Systemfenster der Huelle, mit der iOS-Client-ID des Servers. */
  const [googleIosId, setGoogleIosId] = useState<string | null>(null);
  const googleNativ = inApp && kannGoogleNativ() && googleIosId !== null;
  const zeigeGoogle = (inApp ? googleNativ : Boolean(config?.google)) && (!nur || nur.includes('google'));
  const zeigeApple = (appleNativ || Boolean(config?.apple)) && (!nur || nur.includes('apple'));

  useEffect(() => {
    if (inApp) return;
    let lebt = true;
    void ladeAnbieterConfig().then((c) => {
      if (lebt) setConfig(c);
    });
    return () => {
      lebt = false;
    };
  }, []);

  // App: nur die iOS-Client-ID fuer Google. Die Web-Konfiguration bleibt
  // ungefragt — GIS und Apples Web-SDK gehen im WKWebView ohnehin nicht.
  // Faellt die Frage aus, bleibt der Google-Knopf weg; Apple steht trotzdem.
  useEffect(() => {
    if (!inApp || !kannGoogleNativ()) return;
    let lebt = true;
    void api
      .googleConfig()
      .then((g) => {
        if (lebt) setGoogleIosId(g.iosClientId || null);
      })
      .catch(() => {});
    return () => {
      lebt = false;
    };
  }, []);

  // --- Google ---------------------------------------------------------------
  /**
   * Das gepruefte Token weiterreichen — im Web (GIS) wie in der App
   * (Systemfenster) derselbe Weg. Als Ref, weil der GIS-Rueckruf beim
   * Einrichten festgehalten wird und sonst einen alten Stand saehe.
   */
  const mitGoogleToken = useRef<(credential: string) => Promise<void>>(async () => {});
  mitGoogleToken.current = async (credential: string): Promise<void> => {
    if (zweck === 'anmelden') {
      const antwort = await api.googleLogin(credential);
      if ('schein' in antwort) {
        setNachfrage({ anbieter: 'google', schein: antwort.schein, namensvorschlag: antwort.namensvorschlag ?? '' });
        return;
      }
      rueckruf.current.onErfolg({ anbieter: 'google', neu: antwort.neu });
    } else {
      const antwort = await api.verknuepfeGoogle(credential, rueckruf.current.geburtstag);
      rueckruf.current.onErfolg({ anbieter: 'google', gesichert: antwort.gesichert });
    }
  };

  /** App: Nonce holen, Systemfenster, Token weiter — wie mitAppleNativ. */
  const mitGoogleNativ = (): void => {
    if (laeuft || !googleIosId) return;
    setLaeuft(true);
    void (async () => {
      try {
        const { nonce } = await api.anbieterNonce();
        const idToken = await googleNativAnmelden(googleIosId, nonce);
        if (!idToken) return;
        await mitGoogleToken.current(idToken);
      } catch (fehler) {
        rueckruf.current.onFehler(fehler);
      } finally {
        setLaeuft(false);
      }
    })();
  };

  useEffect(() => {
    const clientId = config?.google?.clientId;
    if (!clientId || !zeigeGoogle || !googleGewollt) return;
    let lebt = true;
    let gezeichnet = false;

    /**
     * Einrichten mit frischer Nonce und den Knopf neu zeichnen. GIS kennt nur
     * EINE Einrichtung je Seite — ein zweites `initialize` ersetzt die erste,
     * und der Knopf muss danach neu gezeichnet werden, sonst traegt er noch
     * die verbrauchte Nonce.
     */
    const einrichten = async (): Promise<void> => {
      try {
        const [gis, { nonce }] = await Promise.all([ladeGoogle(), api.anbieterNonce()]);
        if (!lebt || !googleZiel.current) return;
        gis.accounts.id.initialize({
          client_id: clientId,
          nonce,
          ux_mode: 'popup',
          auto_select: false,
          callback: ({ credential }) => {
            void (async () => {
              setLaeuft(true);
              try {
                await mitGoogleToken.current(credential);
              } catch (fehler) {
                rueckruf.current.onFehler(fehler);
              } finally {
                if (lebt) setLaeuft(false);
                // Die Nonce ist verbraucht, so oder so.
                if (lebt) void einrichten();
              }
            })();
          },
        });
        googleZiel.current.replaceChildren();
        gis.accounts.id.renderButton(googleZiel.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          shape: 'rectangular',
          logo_alignment: 'left',
          text: zweck === 'anmelden' ? 'signin_with' : 'continue_with',
          // Als Kachel spannt ihn das CSS ueber die ganze Flaeche; die
          // groesste Breite, die GIS zeichnet, laesst dafuer am wenigsten aus.
          width: form === 'kacheln' ? 400 : BREITE,
          // Googles Knopf schreibt seinen Text selbst — in der Sprache der Seite.
          locale: aktiveSprache(),
        });
        if (!gezeichnet) setNochmal('google');
        gezeichnet = true;
        setGoogleBereit(true);
      } catch (fehler) {
        if (!lebt) return;
        // Zurueck auf den eigenen Knopf: Der naechste Tipp versucht es neu.
        // Gemeldet wird nur, worauf jemand wartet — nicht die stille Erneuerung.
        setGoogleGewollt(false);
        setGoogleBereit(false);
        setNochmal((n) => (n === 'google' ? null : n));
        if (!gezeichnet) rueckruf.current.onFehler(fehler);
      }
    };

    void einrichten();
    const erneuern = window.setInterval(() => void einrichten(), NONCE_ERNEUERN_MS);
    return () => {
      lebt = false;
      window.clearInterval(erneuern);
    };
  }, [config?.google?.clientId, zeigeGoogle, googleGewollt, zweck, form]);

  const googleAnfordern = (): void => {
    setNochmal(null);
    setGoogleGewollt(true);
  };

  // --- Apple ----------------------------------------------------------------
  /** Wann Apples SDK zuletzt mit frischer Nonce eingerichtet wurde; null = gar nicht. */
  const appleSeit = useRef<number | null>(null);
  const eingehaengt = useRef(true);
  useEffect(() => {
    eingehaengt.current = true;
    return () => {
      eingehaengt.current = false;
    };
  }, []);

  /** Skript (nur beim ersten Mal) und Nonce holen. Nur nach einem Tipp aufrufen. */
  const appleEinrichten = async (): Promise<void> => {
    const apple = config?.apple;
    if (!apple) return;
    appleSeit.current = null;
    const [sdk, { nonce }] = await Promise.all([ladeApple(), api.anbieterNonce()]);
    sdk.auth.init({
      clientId: apple.clientId,
      scope: 'name email',
      redirectURI: apple.redirectUri,
      nonce,
      usePopup: true,
    });
    appleSeit.current = Date.now();
  };

  /** Das gepruefte Token weiterreichen — im Web wie in der App derselbe Weg. */
  const mitAppleToken = async (idToken: string, vorname: string | undefined): Promise<void> => {
    if (zweck === 'anmelden') {
      const ergebnis = await api.appleLogin(idToken, vorname);
      if ('schein' in ergebnis) {
        setNachfrage({ anbieter: 'apple', schein: ergebnis.schein, namensvorschlag: ergebnis.namensvorschlag ?? '' });
        return;
      }
      rueckruf.current.onErfolg({ anbieter: 'apple', neu: ergebnis.neu });
    } else {
      const ergebnis = await api.verknuepfeApple(idToken, rueckruf.current.geburtstag);
      rueckruf.current.onErfolg({ anbieter: 'apple', gesichert: ergebnis.gesichert });
    }
  };

  /** App: Nonce holen, Systemdialog, Token weiter. Kein Popup, also kein Zeitdruck im Klick. */
  const mitAppleNativ = (): void => {
    if (laeuft) return;
    setLaeuft(true);
    void (async () => {
      try {
        const { nonce } = await api.anbieterNonce();
        const antwort = await appleNativAnmelden(nonce);
        if (!antwort) return;
        await mitAppleToken(antwort.idToken, antwort.vorname ?? undefined);
      } catch (fehler) {
        rueckruf.current.onFehler(fehler);
      } finally {
        setLaeuft(false);
      }
    })();
  };

  const mitApple = (): void => {
    if (appleNativ) {
      mitAppleNativ();
      return;
    }
    if (laeuft) return;
    setLaeuft(true);
    setNochmal(null);
    // Schon eingerichtet (zweiter Tipp): `signIn()` SOFORT im Klick aufrufen,
    // vor jedem await — sonst blockiert der Browser das Popup (anbieter.ts).
    const frisch = appleSeit.current !== null && Date.now() - appleSeit.current < NONCE_ERNEUERN_MS;
    const sofort = frisch ? window.AppleID?.auth.signIn() : undefined;
    void (async () => {
      let geoeffnet = false;
      try {
        let dialog = sofort;
        if (!dialog) {
          await appleEinrichten();
          if (!eingehaengt.current) return;
          // Das Laden hat den Klick ueberdauert: Der Browser wuerde das Fenster
          // blockieren. Eingerichtet ist alles, der naechste Tipp oeffnet es.
          if (navigator.userActivation?.isActive === false) {
            setNochmal('apple');
            return;
          }
          dialog = window.AppleID!.auth.signIn();
        }
        geoeffnet = true;
        const antwort = await dialog.catch((fehler: { error?: string }) => {
          // Browser ohne `userActivation` merken es erst hier.
          if (fehler?.error === 'popup_blocked_by_browser') {
            geoeffnet = false;
            setNochmal('apple');
            return null;
          }
          // Fenster zugemacht oder abgebrochen: kein Fehler, nur kein Ergebnis.
          if (fehler?.error === 'popup_closed_by_user' || fehler?.error === 'user_cancelled_authorize') {
            return null;
          }
          throw fehler;
        });
        if (!antwort) return;
        await mitAppleToken(antwort.authorization.id_token, antwort.user?.name?.firstName);
      } catch (fehler) {
        rueckruf.current.onFehler(fehler);
      } finally {
        setLaeuft(false);
        // Auch ein abgebrochener Dialog kann die Nonce schon verbraucht haben.
        // Klappt das hier nicht, holt der naechste Tipp sie nach.
        if (geoeffnet && eingehaengt.current) void appleEinrichten().catch(() => {});
      }
    })();
  };

  if (!zeigeGoogle && !zeigeApple) return null;

  return (
    <>
      {nachfrage && (
        <GeburtstagNachfrage
          anbieter={nachfrage.anbieter}
          schein={nachfrage.schein}
          namensvorschlag={nachfrage.namensvorschlag}
          onErfolg={(ergebnis) => {
            setNachfrage(null);
            rueckruf.current.onErfolg(ergebnis);
          }}
          onVerworfen={() => setNachfrage(null)}
          onFehler={(fehler) => rueckruf.current.onFehler(fehler)}
        />
      )}
      {/* Waehrend der Nachfrage nur versteckt, nicht abgebaut: Googles Knopf
          ist in dieses div gezeichnet und kaeme sonst nicht wieder. */}
      {form === 'kacheln' ? (
        <div className="anbieter-kacheln" hidden={nachfrage !== null}>
          {zeigeGoogle && googleNativ && (
            <button
              type="button"
              className="anbieter-kachel anbieter-kachel-google"
              onClick={mitGoogleNativ}
              disabled={laeuft || gesperrt}
              data-anbieter="google"
              aria-label={t(zweck === 'anmelden' ? 'anmeldung.anbieter.google' : 'anmeldung.anbieter.googleWeiter')}
            >
              <svg className="anbieter-kachel-zeichen" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                {GOOGLE_G.map(([d, farbe]) => (
                  <path key={farbe} d={d} fill={farbe} />
                ))}
              </svg>
            </button>
          )}
          {zeigeGoogle && !googleNativ && (
            <div
              className="anbieter-kachel anbieter-kachel-google"
              aria-disabled={laeuft || gesperrt || (googleGewollt && !googleBereit)}
            >
              <svg className="anbieter-kachel-zeichen" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                {GOOGLE_G.map(([d, farbe]) => (
                  <path key={farbe} d={d} fill={farbe} />
                ))}
              </svg>
              <div
                className="anbieter-kachel-google-knopf"
                ref={googleZiel}
                data-anbieter="google"
                aria-label={t(zweck === 'anmelden' ? 'anmeldung.anbieter.google' : 'anmeldung.anbieter.googleWeiter')}
              />
              {!googleBereit && (
                <button
                  type="button"
                  className="anbieter-kachel-google-start"
                  onClick={googleAnfordern}
                  disabled={googleGewollt || laeuft || gesperrt}
                  aria-label={t(zweck === 'anmelden' ? 'anmeldung.anbieter.google' : 'anmeldung.anbieter.googleWeiter')}
                />
              )}
            </div>
          )}
          {zeigeApple && (
            <button
              type="button"
              className="anbieter-kachel anbieter-kachel-apple"
              onClick={mitApple}
              disabled={laeuft || gesperrt}
              aria-label={t(zweck === 'anmelden' ? 'anmeldung.anbieter.apple' : 'anmeldung.anbieter.appleWeiter')}
            >
              <svg className="anbieter-kachel-zeichen" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d={APPLE_LOGO} fill="currentColor" />
              </svg>
            </button>
          )}
        </div>
      ) : (
      <div className="anbieter-knoepfe" hidden={nachfrage !== null}>
      {zeigeApple && (
        <button
          type="button"
          className="anbieter-apple"
          style={{ width: BREITE }}
          onClick={mitApple}
          disabled={laeuft || gesperrt}
        >
          <svg className="anbieter-apple-logo" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d={APPLE_LOGO} fill="currentColor" />
          </svg>
          <span>{t(zweck === 'anmelden' ? 'anmeldung.anbieter.apple' : 'anmeldung.anbieter.appleWeiter')}</span>
        </button>
      )}
      {zeigeGoogle && (googleNativ || !googleBereit) && (
        <button
          type="button"
          className="anbieter-google-nativ"
          style={{ width: BREITE }}
          onClick={googleNativ ? mitGoogleNativ : googleAnfordern}
          disabled={(!googleNativ && googleGewollt) || laeuft || gesperrt}
          data-anbieter="google"
        >
          <svg className="anbieter-google-nativ-logo" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            {GOOGLE_G.map(([d, farbe]) => (
              <path key={farbe} d={d} fill={farbe} />
            ))}
          </svg>
          <span>{t(zweck === 'anmelden' ? 'anmeldung.anbieter.google' : 'anmeldung.anbieter.googleWeiter')}</span>
        </button>
      )}
      {zeigeGoogle && !googleNativ && (
        <div
          className="anbieter-google"
          ref={googleZiel}
          hidden={!googleBereit}
          aria-label={t(zweck === 'anmelden' ? 'anmeldung.anbieter.google' : 'anmeldung.anbieter.googleWeiter')}
          aria-disabled={laeuft || gesperrt}
        />
      )}
      </div>
      )}
      {nochmal && !nachfrage && (
        <p className="anbieter-nochmal" role="status">
          {t(nochmal === 'google' ? 'anmeldung.anbieter.googleNochmal' : 'anmeldung.anbieter.appleNochmal')}
        </p>
      )}
    </>
  );
}

/**
 * Erstanmeldung ueber einen Anbieter: Anzeigename und Geburtsdatum, bevor es
 * das Konto gibt.
 *
 * Der Name ist mit dem Vorschlag des Servers vorbelegt (Vorname bei Apple,
 * sonst Mailanfang) und frei aenderbar — wie bei der Registrierung. Vorher gab
 * es kein Feld, und ein Apple-Konto mit verborgener Mail hiess „Spieler".
 *
 * Dieselbe Frage und derselbe Hinweis wie im Registrierungsformular — die
 * Pruefung macht der Server mit derselben Funktion. Unter 16 verwirft er die
 * Anmeldung; dann geht es zurueck zu den Knoepfen, und die Absage steht, wo
 * jede andere Anmeldemeldung steht.
 *
 * Seit dem 15.12.2026 ein eigenes Blatt ueber allem statt eines Kastens an
 * der Stelle der Knoepfe: Am 14.12. hat sich jemand in der iOS-App mit Apple
 * angemeldet und ist genau hier verschwunden. Der Kasten stand ganz unten im
 * Startbildschirm, Geburtstag und „Konto anlegen“ lagen unter dem Rand (bei
 * 812 px Hoehe auf 918 und 1021 px) — fuer ihn sah es aus, als waere der
 * Apple-Knopf nur verschwunden. Der Trichter zaehlt den Schritt seitdem als
 * `anbieter_nachfrage`.
 *
 * Kein eigenes `<form>`: Die Knoepfe stehen auf dem Auth-Bildschirm INNERHALB
 * des Anmeldeformulars, ein Formular darin waere ungueltig. Deshalb faengt die
 * Eingabe ihr Enter selbst ab — sonst schickte es das Passwortformular
 * darunter ab.
 */
function GeburtstagNachfrage({
  anbieter,
  schein,
  namensvorschlag,
  onErfolg,
  onVerworfen,
  onFehler,
}: {
  anbieter: Anbieter;
  schein: string;
  namensvorschlag: string;
  onErfolg: (ergebnis: AnbieterErgebnis) => void;
  onVerworfen: () => void;
  onFehler: (fehler: unknown) => void;
}): React.JSX.Element {
  const [datum, setDatum] = useState('');
  // „Spieler" ist der Notbehelf des Servers, kein Vorschlag — dann leer lassen.
  const [name, setName] = useState(namensvorschlag === 'Spieler' ? '' : namensvorschlag);
  const [busy, setBusy] = useState(false);
  const nameOk = name.trim().length >= 2 && name.trim().length <= 30;
  const nameFeld = useRef<HTMLInputElement | null>(null);
  const datumFeld = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    meldeSchritt('anbieter_nachfrage');
    // Den Blick gleich aufs erste leere Feld — am Handy oeffnet das die Tastatur
    // bzw. das Datumsrad nicht von selbst, markiert aber, wo es weitergeht.
    (nameFeld.current?.value ? datumFeld.current : nameFeld.current)?.focus({ preventScroll: true });
  }, []);

  const absenden = async (): Promise<void> => {
    if (!datum || !nameOk || busy) return;
    setBusy(true);
    try {
      const antwort = await api.anbieterAbschliessen(schein, datum, name.trim());
      onErfolg({ anbieter, neu: antwort.neu });
    } catch (fehler) {
      // Zu jung oder abgelaufen: Der Server hat den Schein verworfen, hier
      // gibt es nichts mehr abzuschliessen. Ein Tippfehler dagegen bleibt stehen.
      if (fehler instanceof ApiError && VERWORFEN.has(fehler.code)) onVerworfen();
      onFehler(fehler);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="anbieter-nachfrage-schirm">
      <div className="anbieter-nachfrage" role="dialog" aria-modal="true" aria-label={t('anmeldung.nachfrage.titel')}>
        <h2 className="anbieter-nachfrage-titel">{t('anmeldung.nachfrage.ueberschrift')}</h2>
        <p>{t('anmeldung.nachfrage.text')}</p>
        <label>
          {t('anmeldung.nachfrage.spielername')}
          <input
            ref={nameFeld}
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void absenden();
              }
            }}
            minLength={2}
            maxLength={30}
            autoComplete="nickname"
            required
          />
          <span className="muted">{t('anmeldung.nachfrage.spielernameHinweis')}</span>
        </label>
        <label>
          {t('anmeldung.geburtstag')}
          <input
            ref={datumFeld}
            type="date"
            value={datum}
            data-leer={datum === '' ? t('anmeldung.nachfrage.datumLeer') : undefined}
            onChange={(e) => setDatum(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void absenden();
              }
            }}
            max={new Date().toISOString().slice(0, 10)}
            required
          />
          <span className="muted">{t('anmeldung.mindestalter')}</span>
        </label>
        <div className="row">
          <button type="button" className="primary" onClick={() => void absenden()} disabled={!datum || !nameOk || busy}>
            {t('anmeldung.kontoAnlegen')}
          </button>
          <button type="button" onClick={onVerworfen} disabled={busy}>
            {t('anmeldung.nachfrage.abbrechen')}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Fehler, nach denen der Server den Schein nicht mehr kennt. */
const VERWORFEN = new Set(['birthdayTooYoung', 'anmeldescheinUngueltig']);

/**
 * Die Apple-Glyphe als Pfad (dieselbe Form, die Simple Icons fuehrt, im
 * Rahmen 24 x 24). Inline statt als Datei: Ein Logo, das nachlaedt, fehlt beim
 * ersten Zeichnen, und ein Knopf ohne Logo verstoesst gegen die Richtlinien.
 * Die Farbe kommt aus `currentColor` — auf dem schwarzen Knopf bleibt es weiss,
 * ohne zweite Fassung. Wer die Vektordatei aus Apples Vorlagen
 * (developer.apple.com/design/resources, "Sign in with Apple") einsetzen will,
 * tauscht nur diese Zeichenkette und den viewBox-Rahmen oben.
 */
/**
 * Das vierfarbige G fuer die Google-Kachel — Googles Zeichen in seinen
 * Markenfarben, unveraendert (Branding-Richtlinien fuer „Sign in with Google").
 */
const GOOGLE_G: ReadonlyArray<readonly [string, string]> = [
  ['M21.6 12.23c0-.71-.06-1.39-.18-2.05H12v3.87h5.38a4.6 4.6 0 0 1-2 3.02v2.5h3.24c1.9-1.75 2.98-4.33 2.98-7.34z', '#4285F4'],
  ['M12 22c2.7 0 4.97-.9 6.62-2.43l-3.24-2.5c-.9.6-2.04.95-3.38.95-2.6 0-4.8-1.76-5.59-4.12H3.07v2.59A10 10 0 0 0 12 22z', '#34A853'],
  ['M6.41 13.9a6.01 6.01 0 0 1 0-3.8V7.51H3.07a10 10 0 0 0 0 8.98z', '#FBBC05'],
  ['M12 5.98c1.47 0 2.79.5 3.83 1.5l2.87-2.87A9.62 9.62 0 0 0 12 2 10 10 0 0 0 3.07 7.51l3.34 2.59C7.2 7.74 9.4 5.98 12 5.98z', '#EA4335'],
];

const APPLE_LOGO =
  'M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701';
