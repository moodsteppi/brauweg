import { useCallback, useEffect, useMemo, useState } from 'react';

import { ApiError, api, type Me } from '../api';
import { Cup } from '../screens/Cup';
import { CupPokaleHinweis } from './CupPokaleHinweis';
import type { CupStand } from './sicht';

import '../screens/hub-neu.css';
import './cup-dev.css';

/**
 * Dev-Bereich des Cups: `/dev/cup`, nur gegen staging (21.12.2026, Übersicht
 * und Countdown 22.12.2026).
 *
 * Oben die Steuerung in Karten, darunter der echte Cup-Bildschirm. Bewusst
 * NICHT mehr als klebende Leiste: Am Handy nahm sie die halbe Höhe ein und
 * lag über dem Cup, und der „+x Cup-Pokale"-Hinweis lag über ihr.
 *
 * Das Kennwort prüft der SERVER (`x-dev-passwort`, http/cup-routen.ts); hier
 * wird es nur gemerkt, damit man es je Sitzung einmal eingibt. Der gewählte
 * Tag ist zugleich der Probe-Tag des Kontos (cup-probe.ts): Wer hier den
 * 1.1. sieht, spielt in der App auch am 1.1.
 */

const SCHLUESSEL = 'brauweg.cupdev';

/** Der erste Cup-Tag (`CUP_START` in server/src/cup.ts). */
const ERSTER_TAG = '2027-01-01';

/** Vor dem Start, die sieben Cup-Tage, und ein Tag im Endstand. */
const TAGE: readonly { tag: string; text: string }[] = [
  { tag: '2026-12-31', text: 'Vorher' },
  ...Array.from({ length: 7 }, (_, i) => ({ tag: `2027-01-0${1 + i}`, text: `${1 + i}.1.` })),
  { tag: '2027-01-09', text: 'Endstand' },
];

type TaktStand = Awaited<ReturnType<typeof api.cupDevTaktStand>>;

function gemerkt(): string {
  try {
    return sessionStorage.getItem(SCHLUESSEL) ?? '';
  } catch {
    return '';
  }
}

const runden = (n: number): string => (n === 1 ? '1 Runde' : `${n} Runden`);

const datum = (tag: string): string => `${tag.slice(8, 10)}.${tag.slice(5, 7)}.`;

function mmss(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function CupDev(): React.JSX.Element {
  const [me, setMe] = useState<Me | null | 'fehlt'>(null);
  const [kennwort, setKennwort] = useState(gemerkt);
  const [eingabe, setEingabe] = useState('');
  const [offen, setOffen] = useState(false);
  const [falsch, setFalsch] = useState(false);
  const [torMeldung, setTorMeldung] = useState<string | null>(null);
  const [tag, setTag] = useState(ERSTER_TAG);
  const [stand, setStand] = useState<CupStand | null>(null);
  const [fassung, setFassung] = useState(0);
  const [probe, setProbe] = useState<string | null>(null);
  const [probeAn, setProbeAn] = useState(true);
  const [takt, setTakt] = useState<TaktStand | null>(null);
  /** Abstand Server- zu Geräteuhr, damit der Countdown nicht an einer falsch gehenden Handyuhr hängt. */
  const [versatz, setVersatz] = useState(0);
  const [jetzt, setJetzt] = useState(() => Date.now());
  const [fakeMeldung, setFakeMeldung] = useState<string | null>(null);
  const [rundeMeldung, setRundeMeldung] = useState<string | null>(null);
  const [spiel, setSpiel] = useState('doppelkopf');
  const [platz, setPlatz] = useState(1);
  const [gegner, setGegner] = useState<'bots' | 'menschen'>('menschen');

  useEffect(() => {
    void api
      .me()
      .then(setMe)
      .catch(() => setMe('fehlt'));
  }, []);

  const pruefen = useCallback(async (wort: string) => {
    try {
      await api.cupDev(wort, ERSTER_TAG);
      try {
        sessionStorage.setItem(SCHLUESSEL, wort);
      } catch {
        /* privat: dann eben jedes Mal */
      }
      setKennwort(wort);
      setOffen(true);
      setFalsch(false);
    } catch (e) {
      setFalsch(e instanceof ApiError ? e.code === 'devPasswort' : true);
      setTorMeldung(e instanceof ApiError && e.code !== 'devPasswort' ? `Server: ${e.code}` : null);
    }
  }, []);

  useEffect(() => {
    if (me && me !== 'fehlt' && kennwort && !offen) void pruefen(kennwort);
  }, [me, kennwort, offen, pruefen]);

  // Der gewählte Tag IST der Probe-Tag (Server: cup-probe.ts).
  useEffect(() => {
    if (!offen) return;
    void api
      .cupDevProbe(kennwort, probeAn ? tag : null)
      .then((r) => setProbe(r.tag))
      .catch(() => setProbe(null));
  }, [offen, kennwort, tag, probeAn]);

  const taktLaden = useCallback(async () => {
    try {
      const t = await api.cupDevTaktStand(kennwort);
      setVersatz(Date.parse(t.jetzt) - Date.now());
      setTakt(t);
    } catch {
      setTakt(null);
    }
  }, [kennwort]);

  // Takt alle 15 s nachfragen, die Uhr jede Sekunde weiterdrehen.
  useEffect(() => {
    if (!offen) return;
    void taktLaden();
    const frage = setInterval(() => void taktLaden(), 15_000);
    const uhr = setInterval(() => setJetzt(Date.now()), 1000);
    return () => {
      clearInterval(frage);
      clearInterval(uhr);
    };
  }, [offen, taktLaden]);

  // Ist der Countdown abgelaufen, kurz warten (der Takt bucht), dann Takt und
  // Rangliste neu holen — so sieht man die Fake-Aktivität in der Rangliste ankommen.
  const naechsterMs = takt?.naechster ? Date.parse(takt.naechster) : null;
  useEffect(() => {
    if (naechsterMs === null) return;
    const bis = naechsterMs - (Date.now() + versatz) + 4000;
    const wecker = setTimeout(
      () => {
        void taktLaden();
        setFassung((n) => n + 1);
      },
      Math.max(1000, bis),
    );
    return () => clearTimeout(wecker);
  }, [naechsterMs, versatz, taktLaden]);

  // `fassung` in den Abhängigkeiten: Eine neue Fassung lädt den Cup neu,
  // OHNE ihn neu aufzubauen (er behält Bild und Scrollstand, kein „Lädt …").
  const laden = useCallback(async () => {
    const neu = await api.cupDev(kennwort, tag);
    setStand(neu);
    return neu;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kennwort, tag, fassung]);

  const spieleDesTages = useMemo(() => {
    const plan = stand?.plan.find((p) => p.tag === tag)?.boosts.map((b) => b.spiel) ?? [];
    return [...new Set([...plan, 'doppelkopf', 'skat', 'wizard', 'filler', 'maumau', 'brochess', 'cambio'])];
  }, [stand, tag]);

  if (me === null) {
    return (
      <div className="spe cupdev">
        <p className="cupdev-mitte">Lädt …</p>
      </div>
    );
  }
  if (me === 'fehlt') {
    return (
      <div className="spe cupdev">
        <div className="cupdev-tor">
          <h1>Cup · Dev</h1>
          <p>Bitte zuerst auf dieser Seite anmelden, dann hierher zurück.</p>
          <a className="cupdev-knopf" href="/">
            Zur Anmeldung
          </a>
        </div>
      </div>
    );
  }

  if (!offen) {
    return (
      <div className="spe cupdev">
        <form
          className="cupdev-tor"
          onSubmit={(e) => {
            e.preventDefault();
            void pruefen(eingabe.trim());
          }}
        >
          <h1>Cup · Dev</h1>
          <p>Vorschau des BroweGGames-Cups. Nur auf staging.</p>
          <input
            id="cupdev-kennwort"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            placeholder="Kennwort"
            value={eingabe}
            onChange={(e) => setEingabe(e.target.value)}
            aria-invalid={falsch || undefined}
          />
          {falsch && <p className="cupdev-fehler">Falsches Kennwort.</p>}
          {torMeldung && <p className="cupdev-fehler">{torMeldung}</p>}
          <button type="submit" className="cupdev-knopf">
            Öffnen
          </button>
        </form>
      </div>
    );
  }

  const runde = async (): Promise<void> => {
    setRundeMeldung('Bucht …');
    try {
      const r = await api.cupDevRunde(kennwort, { spiel, platz, gegner, tag });
      setRundeMeldung(
        r.pokale > 0
          ? `Platz ${r.platz} von ${r.sitze} am ${datum(r.tag)} · Boost ×${r.boost} → +${r.pokale} Pokale`
          : 'Nichts gebucht: Nur vom 1. bis 7.1. gibt es Pokale.',
      );
      if (r.pokale > 0) {
        // Derselbe Weg wie nach einer echten Partie (useTable → CupPokaleHinweis).
        window.dispatchEvent(
          new CustomEvent('brauweg:cup-pokale', {
            detail: {
              v: 1,
              game: spiel,
              type: 'party',
              tableId: `dev-${Date.now()}`,
              standings: [],
              seats: [{ seat: 0, accountId: me.id, displayName: me.displayName, isBot: false, avatarUrl: null }],
              cupPokale: [{ seat: 0, pokale: r.pokale, boost: r.boost, plus: r.plus }],
            },
          }),
        );
      }
      setFassung((n) => n + 1);
    } catch (e) {
      setRundeMeldung(`Fehler: ${e instanceof ApiError ? e.code : 'unbekannt'}`);
    }
  };

  const fakeJetzt = async (): Promise<void> => {
    setFakeMeldung('Fake-Spieler spielen …');
    try {
      const r = await api.cupDevTakt(kennwort, tag);
      setFakeMeldung(
        !r.imCup
          ? 'Vor dem 1.1. und nach dem 7.1. spielen sie nicht — oben einen Cup-Tag wählen.'
          : r.gebucht > 0
            ? `${runden(r.gebucht)} am ${datum(r.tag)} gebucht.`
            : 'Schon auf Stand: Für diese Uhrzeit haben sie ihr Tagesziel erreicht.',
      );
      setFassung((n) => n + 1);
    } catch (e) {
      setFakeMeldung(`Fehler: ${e instanceof ApiError ? e.code : 'unbekannt'}`);
    }
  };

  const serverJetzt = jetzt + versatz;
  const rest = naechsterMs === null ? null : naechsterMs - serverJetzt;
  const anteil = takt && rest !== null ? Math.min(1, Math.max(0, 1 - rest / takt.taktMs)) : 0;
  const seitLetztem = takt?.letzter ? serverJetzt - Date.parse(takt.letzter) : null;

  return (
    <div className="spe cupdev">
      <header className="cupdev-kopf">
        <strong>Cup · Dev</strong>
        <a href="/">Zur App</a>
      </header>

      <section className={probe ? 'cupdev-karte is-gold' : 'cupdev-karte'} aria-label="Probe-Cup">
        <h2>Probe-Cup</h2>
        {probe ? (
          <p>
            <strong>An — für dich ist der {datum(probe)}</strong>
            <br />
            In der App zählt alles wie im echten Cup: Pokale am Partie-Ende, Fake-Spieler am Tisch, Rangliste.
          </p>
        ) : (
          <p>Aus — die App zeigt dir das echte Datum.</p>
        )}
        <div className="cupdev-zwei">
          <a className="cupdev-knopf" href="/">
            In der App spielen
          </a>
          {probe ? (
            <button type="button" className="cupdev-knopf is-leise" onClick={() => setProbeAn(false)}>
              Probe beenden
            </button>
          ) : (
            <button type="button" className="cupdev-knopf is-leise" onClick={() => setProbeAn(true)}>
              Probe starten
            </button>
          )}
        </div>
      </section>

      <section className="cupdev-karte" aria-label="Tag">
        <h2>Tag</h2>
        <div className="cupdev-tage" role="tablist" aria-label="Tag">
          {TAGE.map((t) => (
            <button
              key={t.tag}
              type="button"
              role="tab"
              aria-selected={t.tag === tag}
              className={t.tag === tag ? 'is-an' : undefined}
              onClick={() => setTag(t.tag)}
            >
              {t.text}
            </button>
          ))}
        </div>
      </section>

      <section className="cupdev-karte" aria-label="Fake-Spieler">
        <h2>Fake-Spieler</h2>
        {!takt ? (
          <p className="cupdev-leise">Lädt …</p>
        ) : !takt.an || rest === null ? (
          <p className="cupdev-leise">Automatik aus (Schalter CUP_HAUSSPIELER).</p>
        ) : (
          <>
            <div className="cupdev-uhr" role="timer" aria-live="off">
              <span>Nächste Aktivität in</span>
              <strong>{rest > 0 ? mmss(rest) : 'jetzt …'}</strong>
            </div>
            <div className="cupdev-balken" aria-hidden="true">
              <span style={{ width: `${Math.round(anteil * 100)}%` }} />
            </div>
            <p className="cupdev-leise">
              {seitLetztem !== null && `Zuletzt vor ${mmss(seitLetztem)}: `}
              {takt.letzteGebucht === null
                ? 'läuft …'
                : takt.letzteGebucht > 0
                  ? `${runden(takt.letzteGebucht)} gebucht`
                  : 'nichts gebucht (Tagesziel für diese Uhrzeit erreicht)'}
              {` · bucht automatisch auf den ${datum(takt.tag)}, alle ${Math.round(takt.taktMs / 60000)} Min.`}
            </p>
          </>
        )}
        <button type="button" className="cupdev-knopf is-leise" onClick={() => void fakeJetzt()}>
          Für den {datum(tag)} sofort spielen lassen
        </button>
        {fakeMeldung && (
          <p className="cupdev-meldung" role="status">
            {fakeMeldung}
          </p>
        )}
      </section>

      <details className="cupdev-karte cupdev-klapp">
        <summary>
          <h2>Testrunde buchen</h2>
          <span>ohne zu spielen</span>
        </summary>
        <div className="cupdev-felder">
          <label>
            Spiel
            <select value={spiel} onChange={(e) => setSpiel(e.target.value)}>
              {spieleDesTages.map((id) => (
                <option key={id} value={id}>
                  {id}
                </option>
              ))}
            </select>
          </label>
          <label>
            Platz
            <select value={platz} onChange={(e) => setPlatz(Number(e.target.value))}>
              {[1, 2, 3, 4].map((p) => (
                <option key={p} value={p}>
                  {p}.
                </option>
              ))}
            </select>
          </label>
          <label className="is-breit">
            Gegner
            <select value={gegner} onChange={(e) => setGegner(e.target.value as 'bots' | 'menschen')}>
              <option value="menschen">Fake-Spieler (zählen wie Menschen)</option>
              <option value="bots">Bots (halbe Pokale)</option>
            </select>
          </label>
        </div>
        <button type="button" className="cupdev-knopf" onClick={() => void runde()}>
          Testrunde am {datum(tag)} buchen
        </button>
        {rundeMeldung && (
          <p className="cupdev-meldung" role="status">
            {rundeMeldung}
          </p>
        )}
      </details>

      <div className="cupdev-trenner">
        <span>So sieht der Cup am {datum(tag)} aus</span>
      </div>
      <div className="cupdev-bild">
        <Cup
          key={tag}
          me={me}
          aktiv
          laden={laden}
          onPick={() => window.location.assign('/')}
          onSichern={() => window.location.assign('/')}
        />
      </div>
      <CupPokaleHinweis accountId={me.id} />
    </div>
  );
}
