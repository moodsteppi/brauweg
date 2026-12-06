import { useEffect, useState } from 'react';

import { ApiError, api } from '../api';
import type { Deck } from '../decks';
import { t } from '../i18n';
import { spiele } from '../klang';
import { LektionSpieler } from './LektionSpieler';
import type { LernpfadAnsicht } from './sicht';
import { LERN_SPIELE, type LernSpiel } from './spiele';
import './lernen.css';

/**
 * Der Tutorial-Knopf im Modus-Blatt der Startseite (Robin, 06.12.2026: „wenn
 * man Tutorial anklickt, sollte man es einfach direkt spielen"). Keine
 * Lernpfad-Übersicht, keine Serie und keine Flamme: Es geht sofort mit der
 * ersten offenen Lektion des gewählten Spiels los, danach Lektion für Lektion
 * weiter. Sind alle schon erledigt, beginnt es wieder vorn — wer auf Tutorial
 * tippt, will üben, nicht eine leere Liste sehen.
 *
 * Der Fortschritt wird trotzdem gemeldet (`lektionFertig` im Spieler), damit
 * das nächste Tutorial dort weitermacht, wo man aufgehört hat.
 */
export function Tutorial({
  spiel,
  deck,
  bild,
  onClose,
  onUebung,
  onGeaendert,
}: {
  spiel: LernSpiel;
  deck: Deck;
  /** Bild des Spiels, weichgezeichnet als Hintergrund. */
  bild: string;
  onClose: () => void;
  /** Der Übungstisch steht — an den Tisch wechseln. */
  onUebung: (tableId: string) => void;
  /** Serie oder Kleiderschrank haben sich geändert: `me` neu laden. */
  onGeaendert: () => void;
}): React.JSX.Element {
  const [lektionen, setLektionen] = useState<LernpfadAnsicht['lektionen'] | null>(null);
  const [nr, setNr] = useState(0);
  const [fehler, setFehler] = useState<string | null>(null);

  useEffect(() => {
    let lebt = true;
    spiele('blatt-auf');
    api
      .lernpfad(spiel)
      .then((pfad) => {
        if (!lebt) return;
        const offen = pfad.lektionen.findIndex((l) => !l.erledigt);
        setNr(offen < 0 ? 0 : offen);
        setLektionen(pfad.lektionen);
      })
      .catch((err: unknown) => lebt && setFehler(err instanceof ApiError ? t(err.messageKey) : 'Das Tutorial lädt gerade nicht.'));
    return () => {
      lebt = false;
    };
  }, [spiel]);

  const schliessen = (): void => {
    spiele('blatt-zu');
    onClose();
  };

  const lektion = lektionen?.[nr];
  if (!lektionen || !lektion) {
    return (
      <div
        className="hb-voll ln-lektion ln-tut"
        role="dialog"
        aria-modal="true"
        aria-label={LERN_SPIELE[spiel].titel}
        style={{ '--ln-bild': `url('${bild}')` } as React.CSSProperties}
      >
        <header className="ln-lektion-kopf">
          <button type="button" className="hb-rund" onClick={schliessen} aria-label="Tutorial schließen">
            <svg viewBox="0 0 24 24" className="hb-ic" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </header>
        <div className="ln-lektion-rolle">
          {fehler ? (
            <p className="hb-fehler" role="alert">
              {fehler}
            </p>
          ) : lektionen ? (
            <p className="hb-laden">Für dieses Spiel gibt es noch keine Lektion.</p>
          ) : (
            <p className="hb-laden">Tutorial wird geladen…</p>
          )}
        </div>
      </div>
    );
  }

  const naechste = nr + 1 < lektionen.length ? nr + 1 : null;
  return (
    <LektionSpieler
      // Je Lektion ein frischer Spieler (siehe Lernpfad.tsx): sonst stünde die
      // nächste Lektion mit dem alten Schrittzähler sofort „am Ende".
      key={lektion.id}
      spiel={spiel}
      lektionId={lektion.id}
      deck={deck}
      onClose={schliessen}
      onGeschafft={(tag) => {
        setLektionen(tag.pfad.lektionen);
        onGeaendert();
      }}
      onUebung={async () => {
        const { tableId } = await api.lernUebung(spiel);
        onUebung(tableId);
      }}
      onAnziehen={onGeaendert}
      tutorial={{
        nr: nr + 1,
        von: lektionen.length,
        bild,
        onNaechste: naechste === null ? null : () => setNr(naechste),
      }}
    />
  );
}
