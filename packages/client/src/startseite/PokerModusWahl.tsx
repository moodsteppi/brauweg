import { spielartName, spielartText } from '../spielarten/SpielartKarten';
import { spielartBild } from '../spielarten/bilder';
import { POKER_EINSAETZE, POKER_MODI_ANZEIGE, pokerArt, zerlegePokerArt } from './pokerModi';

/**
 * Modusauswahl fuer Poker im Einstellungsdialog der Lobby (Tom, 04.12.2026):
 * oben die Modi als Karten, darunter der Einsatz als Chips. Ersetzt fuer
 * Poker die allgemeine Spielart-Reihe — sechs Chips "Locker, Abend, Hoch,
 * 5 Karten · Locker …" waeren dieselbe Wahl, nur unlesbar.
 */
export function PokerModusWahl({
  art,
  verfuegbar,
  onWahl,
}: {
  art: string | undefined;
  /** Kennungen, die der Server anbietet. */
  verfuegbar: readonly string[];
  onWahl: (art: string) => void;
}): React.JSX.Element {
  const { modus, einsatz } = zerlegePokerArt(art);
  const gewaehlt = POKER_MODI_ANZEIGE.find((m) => m.id === modus)!;
  const bild = spielartBild('easypoker', einsatz);
  return (
    <div className="sg-poker">
      <h3>Modus</h3>
      <div className="sg-poker-modi" role="radiogroup" aria-label="Poker-Modus">
        {POKER_MODI_ANZEIGE.map((m) => {
          const ziel = m.vorsilbe === undefined ? null : pokerArt(m.id, einsatz);
          const frei = ziel !== null && verfuegbar.includes(ziel);
          return (
            <button
              key={m.id}
              type="button"
              role="radio"
              className="sg-poker-modus"
              aria-checked={m.id === modus}
              data-an={m.id === modus || undefined}
              data-bald={!frei || undefined}
              disabled={!frei}
              onClick={() => ziel && onWahl(ziel)}
            >
              <strong>{m.name}</strong>
              {!frei && <em>Bald</em>}
            </button>
          );
        })}
      </div>
      <h3>Einsatz</h3>
      <div className="sg-chips" role="radiogroup" aria-label="Einsatz">
        {POKER_EINSAETZE.map((e) => {
          const ziel = pokerArt(modus, e);
          return (
            <button
              key={e}
              type="button"
              role="radio"
              aria-checked={e === einsatz}
              data-an={e === einsatz || undefined}
              disabled={!verfuegbar.includes(ziel)}
              onClick={() => onWahl(ziel)}
            >
              {spielartName('easypoker', e)}
            </button>
          );
        })}
      </div>
      <div className="sg-artvorschau" aria-live="polite">
        {bild && <img src={bild} alt="" />}
        <div>
          <strong>{gewaehlt.name}</strong>
          <p>{gewaehlt.text}</p>
          <small>{spielartText('easypoker', einsatz)}</small>
        </div>
      </div>
    </div>
  );
}
