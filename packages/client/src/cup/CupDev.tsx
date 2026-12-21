import { useCallback, useEffect, useMemo, useState } from 'react';

import { ApiError, api, type Me } from '../api';
import { Cup } from '../screens/Cup';
import { CupPokaleHinweis } from './CupPokaleHinweis';
import type { CupStand } from './sicht';

import '../screens/hub-neu.css';
import './cup-dev.css';

/**
 * Dev-Bereich des Cups: `/dev/cup` (21.12.2026), nur gegen staging.
 *
 * Damit man das Turnier vor dem 24.12. durchspielen kann: den echten
 * Cup-Bildschirm an jedem Tag ansehen, sich Testrunden buchen (mit dem
 * „+x Cup-Pokale"-Hinweis) und die Hausspieler sofort spielen lassen.
 *
 * Das Kennwort prüft der SERVER (`x-dev-passwort`, http/cup-routen.ts); hier
 * wird es nur gemerkt, damit man es je Sitzung einmal eingibt. Auf der
 * Produktion gibt es die Routen nicht, die Seite zeigt dann den Fehler.
 * Angemeldet sein muss man auf derselben Seite — der Bereich nutzt das Konto.
 */

const SCHLUESSEL = 'brauweg.cupdev';

/** Vor dem Start, die acht Cup-Tage, und ein Tag im Endstand. */
const TAGE: readonly { tag: string; text: string }[] = [
  { tag: '2026-12-23', text: 'Vorher' },
  ...Array.from({ length: 8 }, (_, i) => ({ tag: `2026-12-${24 + i}`, text: `${24 + i}.12.` })),
  { tag: '2027-01-02', text: 'Endstand' },
];

function gemerkt(): string {
  try {
    return sessionStorage.getItem(SCHLUESSEL) ?? '';
  } catch {
    return '';
  }
}

export function CupDev(): React.JSX.Element {
  const [me, setMe] = useState<Me | null | 'fehlt'>(null);
  const [kennwort, setKennwort] = useState(gemerkt);
  const [eingabe, setEingabe] = useState('');
  const [offen, setOffen] = useState(false);
  const [falsch, setFalsch] = useState(false);
  const [tag, setTag] = useState('2026-12-24');
  const [stand, setStand] = useState<CupStand | null>(null);
  const [fassung, setFassung] = useState(0);
  const [meldung, setMeldung] = useState<string | null>(null);
  const [spiel, setSpiel] = useState('doppelkopf');
  const [platz, setPlatz] = useState(1);
  const [gegner, setGegner] = useState<'bots' | 'menschen'>('menschen');

  useEffect(() => {
    void api
      .me()
      .then(setMe)
      .catch(() => setMe('fehlt'));
  }, []);

  // Ein gemerktes Kennwort einmal gegen den Server prüfen.
  const pruefen = useCallback(async (wort: string) => {
    try {
      await api.cupDev(wort, '2026-12-24');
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
      setMeldung(e instanceof ApiError && e.code !== 'devPasswort' ? `Server: ${e.code}` : null);
    }
  }, []);

  useEffect(() => {
    if (me && me !== 'fehlt' && kennwort && !offen) void pruefen(kennwort);
  }, [me, kennwort, offen, pruefen]);

  const [probe, setProbe] = useState<string | null>(null);
  const [probeAn, setProbeAn] = useState(true);

  // Der gewählte Tag IST der Probe-Tag: Wer hier den 24.12. sieht, spielt in
  // der App auch am 24.12. (Server: cup-probe.ts). „Probe beenden" schaltet ab.
  useEffect(() => {
    if (!offen) return;
    void api
      .cupDevProbe(kennwort, probeAn ? tag : null)
      .then((r) => setProbe(r.tag))
      .catch(() => setProbe(null));
  }, [offen, kennwort, tag, probeAn]);

  const laden = useCallback(async () => {
    const neu = await api.cupDev(kennwort, tag);
    setStand(neu);
    return neu;
  }, [kennwort, tag]);

  const spieleDesTages = useMemo(() => {
    const plan = stand?.plan.find((p) => p.tag === tag)?.boosts.map((b) => b.spiel) ?? [];
    return [...new Set([...plan, 'doppelkopf', 'skat', 'wizard', 'filler', 'maumau', 'brochess', 'cambio'])];
  }, [stand, tag]);

  if (me === null) return <div className="spe cupdev"><p className="cupdev-mitte">Lädt …</p></div>;
  if (me === 'fehlt') {
    return (
      <div className="spe cupdev">
        <div className="cupdev-tor">
          <h1>Cup · Dev</h1>
          <p>Bitte zuerst auf dieser Seite anmelden, dann hierher zurück.</p>
          <a className="cupdev-knopf" href="/">Zur Anmeldung</a>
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
          {meldung && <p className="cupdev-fehler">{meldung}</p>}
          <button type="submit" className="cupdev-knopf">Öffnen</button>
        </form>
      </div>
    );
  }

  const runde = async (): Promise<void> => {
    setMeldung('Bucht …');
    try {
      const r = await api.cupDevRunde(kennwort, { spiel, platz, gegner, tag });
      setMeldung(
        r.pokale > 0
          ? `Gebucht am ${r.tag}: Platz ${r.platz} von ${r.sitze}, Boost ×${r.boost} → ${r.pokale} Pokale`
          : 'Nichts gebucht (außerhalb 24.–31.12. bucht der Cup nichts).',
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
              cupPokale: [{ seat: 0, pokale: r.pokale, boost: r.boost }],
            },
          }),
        );
      }
      setFassung((n) => n + 1);
    } catch (e) {
      setMeldung(`Fehler: ${e instanceof ApiError ? e.code : 'unbekannt'}`);
    }
  };

  const takt = async (): Promise<void> => {
    setMeldung('Hausspieler spielen …');
    try {
      const r = await api.cupDevTakt(kennwort, tag);
      setMeldung(
        !r.imCup
          ? 'Vor dem 24.12. und nach dem 31.12. spielen die Hausspieler nicht — einen Cup-Tag wählen.'
          : r.gebucht > 0
            ? `${r.gebucht} Runden der Hausspieler am ${r.tag} gebucht.`
            : `Die Hausspieler sind für jetzt durch (Tagesziel bis zu dieser Uhrzeit erreicht).`,
      );
      setFassung((n) => n + 1);
    } catch (e) {
      setMeldung(`Fehler: ${e instanceof ApiError ? e.code : 'unbekannt'}`);
    }
  };

  return (
    <div className="spe cupdev">
      <div className="cupdev-leiste">
        <div className="cupdev-zeile">
          <strong>Cup · Dev</strong>
          <a href="/">Zur App</a>
        </div>
        <div className={probe ? 'cupdev-probe is-an' : 'cupdev-probe'}>
          {probe ? (
            <>
              <p>
                <strong>Probe-Cup an: Für dich ist jetzt der {probe.slice(8, 10)}.{probe.slice(5, 7)}.</strong> In der App
                zählt alles wie im echten Cup — Online-Suche mit Hausspielern, Pokale am Partie-Ende, Rangliste.
              </p>
              <div className="cupdev-zwei">
                <a className="cupdev-knopf" href="/">In der App spielen</a>
                <button type="button" className="cupdev-knopf is-leise" onClick={() => setProbeAn(false)}>
                  Probe beenden
                </button>
              </div>
            </>
          ) : (
            <div className="cupdev-zwei">
              <p>Probe-Cup aus — die App zeigt das echte Datum.</p>
              <button type="button" className="cupdev-knopf" onClick={() => setProbeAn(true)}>
                Probe starten
              </button>
            </div>
          )}
        </div>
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
        <div className="cupdev-runde">
          <select id="cupdev-spiel" value={spiel} onChange={(e) => setSpiel(e.target.value)} aria-label="Spiel">
            {spieleDesTages.map((id) => (
              <option key={id} value={id}>{id}</option>
            ))}
          </select>
          <select id="cupdev-platz" value={platz} onChange={(e) => setPlatz(Number(e.target.value))} aria-label="Platz">
            {[1, 2, 3, 4].map((p) => (
              <option key={p} value={p}>Platz {p}</option>
            ))}
          </select>
          <select id="cupdev-gegner" value={gegner} onChange={(e) => setGegner(e.target.value as 'bots' | 'menschen')} aria-label="Gegner">
            <option value="menschen">gegen Hausspieler</option>
            <option value="bots">gegen Bots</option>
          </select>
          <button type="button" className="cupdev-knopf" onClick={() => void runde()}>Testrunde buchen</button>
          <button type="button" className="cupdev-knopf is-leise" onClick={() => void takt()}>Hausspieler spielen lassen</button>
        </div>
        {meldung && <p className="cupdev-meldung" role="status">{meldung}</p>}
      </div>
      <div className="cupdev-bild">
        <Cup key={`${tag}:${fassung}`} me={me} aktiv laden={laden} onPick={() => window.location.assign('/')} onSichern={() => window.location.assign('/')} />
      </div>
      <CupPokaleHinweis accountId={me.id} />
    </div>
  );
}
