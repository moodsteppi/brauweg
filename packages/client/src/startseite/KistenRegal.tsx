import { useEffect, useRef, useState } from 'react';

import { ApiError, api, type KistenFund, type KistenUebersicht, type RegalKiste } from '../api';
import { t } from '../i18n';
import { tf } from '../i18n/einsetzen';
import { mitEdelsteinen } from '../laufzeit';
import { KistenOeffnung } from '../kisten/KistenOeffnung';
import { kistenBild, kistenName, restText } from '../kisten/kisten';
import { HbBlatt } from '../screens/HbBlatt';
import { useZeitgeber } from '../zeitgeber';

/**
 * Meldet nach oben, ob eine Ebene offen ist — und beim Abbau, dass sie es nicht
 * mehr ist: Sonst bliebe die Frage „Zurück an den Tisch?“ für immer gesperrt.
 * `melde` muss stabil sein (ein `useState`-Setter).
 */
export function useMeldeEbene(offen: boolean, melde?: (offen: boolean) => void): void {
  useEffect(() => {
    if (!offen || !melde) return;
    melde(true);
    return () => melde(false);
  }, [offen, melde]);
}

/**
 * Das Kistenregal unter dem Pinguin (Kisten-Rework, Teil 3; Look von Robin
 * am 07.12.2026 abgenommen).
 *
 * Vier Plätze in einer Reihe auf dem in `buehne-regal.webp` gemalten Brett —
 * wo sie stehen, regelt kistenregal.css. Alles, was ein Platz zeigt, kommt aus
 * `GET /api/kisten`: Zustand, Restzeit und der Preis fürs Abkürzen. Ob eine
 * Kiste aufschließen darf, weil schon eine läuft, entscheidet der Server; der
 * Client zeigt seine Antwort, statt die Regel nachzubauen.
 *
 * Die Restzeit läuft hier nur sichtbar herunter (Restzeit beim Abruf minus
 * vergangene Zeit). Erreicht sie null, wird neu geladen — „fertig" sagt der
 * Server, nicht die Uhr des Geräts.
 */
export function KistenRegal({
  onGuthaben,
  gems,
  onEbene,
}: {
  onGuthaben: () => void;
  gems: number;
  /** Frage oder Öffnung liegt über der Startseite (siehe StartGruppe, `onEbene`). */
  onEbene?: (offen: boolean) => void;
}): React.JSX.Element {
  const [daten, setDaten] = useState<KistenUebersicht | null>(null);
  const [geladenAm, setGeladenAm] = useState(() => Date.now());
  const [jetzt, setJetzt] = useState(() => Date.now());
  const [frage, setFrage] = useState<RegalKiste | null>(null);
  const [fund, setFund] = useState<KistenFund | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  useMeldeEbene(frage !== null || fund !== null, onEbene);
  const steine = mitEdelsteinen();
  const { starte } = useZeitgeber();

  const laden = (): void => {
    void api
      .kisten()
      .then((d) => {
        setDaten(d);
        setGeladenAm(Date.now());
        setJetzt(Date.now());
      })
      .catch(() => undefined);
  };
  useEffect(laden, []);
  useEffect(() => {
    const takt = window.setInterval(() => setJetzt(Date.now()), 15_000);
    const sichtbar = (): void => {
      if (document.visibilityState === 'visible') laden();
    };
    // Nach einer Partie (ein Sieg legt eine Kiste ab) und beim Zurückkommen neu holen.
    window.addEventListener('brauweg:kisten', laden);
    document.addEventListener('visibilitychange', sichtbar);
    return () => {
      window.clearInterval(takt);
      window.removeEventListener('brauweg:kisten', laden);
      document.removeEventListener('visibilitychange', sichtbar);
    };
  }, []);

  const rest = (k: RegalKiste): number => Math.max(0, k.restMs - (jetzt - geladenAm));
  // Einmal je Ablauf neu laden, nicht bei jedem Takt danach.
  const abgelaufen = useRef<string | null>(null);
  useEffect(() => {
    const fertigJetzt = daten?.regal.find((k) => k?.zustand === 'schliesst' && rest(k) === 0);
    if (fertigJetzt && abgelaufen.current !== fertigJetzt.id) {
      abgelaufen.current = fertigJetzt.id;
      laden();
    }
  });

  const melde = (err: unknown): void => {
    setFehler(err instanceof ApiError ? t(err.messageKey) : t('kisten.fehler'));
    // Ein zweiter Fehler steht wieder die volle Zeit: `starte` löscht die Uhr des ersten.
    starte('meldung', 3500, () => setFehler(null));
  };

  const oeffnen = (anfrage: Promise<KistenFund>): void => {
    setLaeuft(true);
    void anfrage
      .then((f) => {
        setFund(f);
        setFrage(null);
        onGuthaben();
      })
      .catch(melde)
      .finally(() => setLaeuft(false));
  };

  const aufschliessen = (k: RegalKiste): void => {
    setLaeuft(true);
    void api
      .kisteAufschliessen(k.id)
      .then(({ regal }) => {
        setDaten((alt) => (alt ? { ...alt, regal } : alt));
        setGeladenAm(Date.now());
        setJetzt(Date.now());
        setFrage(null);
      })
      .catch(melde)
      .finally(() => setLaeuft(false));
  };

  // Fertig öffnet sofort; sonst erst die Frage — wie beim Kauf im Shop (Robin,
  // 07.12.2026): wartend „aufschließen oder gleich für Edelsteine", aufschließend
  // „später oder abkürzen".
  const tippen = (k: RegalKiste): void => {
    if (laeuft) return;
    setFehler(null);
    if (k.zustand === 'fertig') oeffnen(api.kisteOeffnen(k.id));
    else setFrage(k);
  };

  const plaetze: (RegalKiste | null)[] = daten?.regal ?? [null, null, null, null];

  return (
    <section className="kr" aria-label={t('kisten.regal.aria')}>
      <div className="kr-plaetze">
        {plaetze.map((k, i) => (
          <Platz key={k?.id ?? `leer-${i}`} kiste={k} rest={k ? rest(k) : 0} steine={steine} laeuft={laeuft} onTippen={tippen} />
        ))}
      </div>
      {fehler && !frage && (
        <p className="kr-meldung" role="alert">
          {fehler}
        </p>
      )}

      {frage?.zustand === 'wartet' && (
        <HbBlatt
          titel={tf('kisten.wahl.titel', { kiste: kistenName(frage.art) })}
          label={kistenName(frage.art)}
          onClose={() => setFrage(null)}
          klasse="is-klein"
        >
          <div className="hb-mitte kr-frage">
            <img className="kr-frage-bild" src={kistenBild(frage.art)} alt="" />
            <p className="hb-text">{t(steine ? 'kisten.wahl.text' : 'kisten.wahl.textOhneSteine')}</p>
          </div>
          <div className={steine ? 'hb-knopfreihe kr-wahl' : 'kr-wahl'}>
            <button
              type="button"
              className="hb-kn is-zweit is-haupt is-breit"
              disabled={laeuft}
              aria-label={tf('kisten.wahl.aufschliessenAria', { zeit: restText(frage.restMs) })}
              onClick={() => aufschliessen(frage)}
            >
              <b>{t('kisten.wahl.aufschliessen')}</b>
              <small className="kr-wahl-zeit">
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <circle cx="8" cy="8" r="6.5" />
                  <path d="M8 4.5V8l2.4 1.6" />
                </svg>
                {restText(frage.restMs)}
              </small>
            </button>
            {steine && (
              <button
                type="button"
                className="hb-kn is-gold is-haupt is-breit"
                data-pad-haupt
                disabled={laeuft || gems < frage.abkuerzenPreis}
                aria-label={tf('kisten.abkuerzen.aria', { n: frage.abkuerzenPreis })}
                onClick={() => oeffnen(api.kisteAbkuerzen(frage.id))}
              >
                <b>{t('kisten.wahl.sofort')}</b>
                <small className="kr-wahl-zeit">
                  <img src="/hub/symbol-edelstein.webp" alt="" />
                  {frage.abkuerzenPreis}
                </small>
              </button>
            )}
          </div>
          <p className="hb-klein hb-mitte-text">
            {steine && gems < frage.abkuerzenPreis ? t('kisten.abkuerzen.fehlt') : t('kisten.wahl.platz')}
          </p>
          {fehler && (
            <p className="hb-klein hb-mitte-text kr-frage-fehler" role="alert">
              {fehler}
            </p>
          )}
        </HbBlatt>
      )}

      {frage?.zustand === 'schliesst' && (
        <HbBlatt
          // „… sofort öffnen?“ verspräche ohne Edelsteine etwas, das es hier nicht gibt.
          titel={steine ? tf('kisten.abkuerzen.titel', { kiste: kistenName(frage.art) }) : kistenName(frage.art)}
          label={kistenName(frage.art)}
          onClose={() => setFrage(null)}
          klasse="is-klein"
        >
          <div className="hb-mitte kr-frage">
            <img className="kr-frage-bild" src={kistenBild(frage.art)} alt="" />
            <p className="hb-text">
              {steine
                ? tf('kisten.abkuerzen.text', { zeit: restText(rest(frage)), n: frage.abkuerzenPreis })
                : tf('kisten.abkuerzen.ohneSteine', { zeit: restText(rest(frage)) })}
            </p>
          </div>
          <div className="hb-knopfreihe">
            <button type="button" className="hb-kn is-zweit is-haupt" onClick={() => setFrage(null)}>
              {t('kisten.spaeter')}
            </button>
            {steine && (
              <button
                type="button"
                className="hb-kn is-gold is-haupt"
                disabled={laeuft || gems < frage.abkuerzenPreis}
                aria-label={tf('kisten.abkuerzen.aria', { n: frage.abkuerzenPreis })}
                onClick={() => oeffnen(api.kisteAbkuerzen(frage.id))}
              >
                <img className="hb-kn-bild" src="/hub/symbol-edelstein.webp" alt="" />
                {frage.abkuerzenPreis}
              </button>
            )}
          </div>
          {steine && gems < frage.abkuerzenPreis && <p className="hb-klein hb-mitte-text">{t('kisten.abkuerzen.fehlt')}</p>}
          {fehler && (
            <p className="hb-klein hb-mitte-text kr-frage-fehler" role="alert">
              {fehler}
            </p>
          )}
        </HbBlatt>
      )}

      {fund && (
        <KistenOeffnung
          fund={fund}
          sammlung={daten?.sammlung}
          onFertig={() => {
            setFund(null);
            laden();
          }}
        />
      )}
    </section>
  );
}

function Platz({
  kiste,
  rest,
  steine,
  laeuft,
  onTippen,
}: {
  kiste: RegalKiste | null;
  rest: number;
  /** Gibt es hier Edelsteine (`mitEdelsteinen`)? Sonst weder Preis noch „Abkürzen“ — der Server lehnt den Kauf aus der App ab. */
  steine: boolean;
  laeuft: boolean;
  onTippen: (k: RegalKiste) => void;
}): React.JSX.Element {
  if (!kiste) {
    return (
      <div className="kr-platz" data-zustand="leer" role="img" aria-label={t('kisten.regal.leerAria')}>
        <span className="kr-fach" aria-hidden="true">
          <img className="kr-leer" src="/kisten/kistenplatz-leer.webp" alt="" />
        </span>
        <span className="kr-schild" aria-hidden="true">
          <b>{t('kisten.regal.leer')}</b>
          <small>{t('kisten.regal.siegKiste')}</small>
        </span>
      </div>
    );
  }
  const name = kistenName(kiste.art);
  const stunden = Math.round(kiste.restMs / 3_600_000);
  const aria =
    kiste.zustand === 'fertig'
      ? tf('kisten.regal.fertigAria', { kiste: name })
      : kiste.zustand === 'schliesst'
        ? tf(steine ? 'kisten.regal.schliesstAria' : 'kisten.regal.schliesstAriaOhneSteine', { kiste: name, zeit: restText(rest) })
        : tf('kisten.regal.wartetAria', { kiste: name, n: stunden });
  return (
    <button
      type="button"
      className="kr-platz"
      data-zustand={kiste.zustand}
      data-art={kiste.art}
      disabled={laeuft}
      onClick={() => onTippen(kiste)}
      aria-label={aria}
    >
      <span className="kr-fach">
        {kiste.zustand === 'fertig' && <span className="kr-glanz" aria-hidden="true" />}
        <img className="kr-kiste" src={kistenBild(kiste.art)} alt="" />
        {kiste.zustand === 'schliesst' && <span className="kr-schloss" aria-hidden="true" />}
        {kiste.zustand === 'schliesst' && (
          <span className="kr-uhr" aria-hidden="true">
            <svg viewBox="0 0 16 16">
              <circle cx="8" cy="8" r="6.5" />
              <path d="M8 4.5V8l2.4 1.6" />
            </svg>
          </span>
        )}
      </span>
      <span className="kr-schild" aria-hidden="true">
        {kiste.zustand === 'wartet' && (
          <>
            <b>{t('kisten.regal.antippen')}</b>
            <small>{tf('kisten.regal.stunden', { n: stunden })}</small>
          </>
        )}
        {kiste.zustand === 'schliesst' && (
          <>
            <b>{restText(rest)}</b>
            {steine && (
              <small className="kr-preis">
                <img src="/hub/symbol-edelstein.webp" alt="" />
                {kiste.abkuerzenPreis}
              </small>
            )}
          </>
        )}
        {kiste.zustand === 'fertig' && <b>{t('kisten.regal.oeffnen')}</b>}
      </span>
    </button>
  );
}
