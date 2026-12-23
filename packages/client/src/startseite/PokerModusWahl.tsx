import { t } from '../i18n';
import { spielartName, spielartText } from '../spielarten/SpielartKarten';
import { spielartBild } from '../spielarten/bilder';
import { Abschnitt, Chipwahl, Kachelwahl } from './Einstellungsteile';
import { POKER_EINSAETZE, POKER_MODI_ANZEIGE, pokerArt, zerlegePokerArt } from './pokerModi';

/**
 * Modusauswahl fuer Poker im Einstellungsdialog der Lobby (Tom, 04.12.2026):
 * oben die Modi als Karten, darunter der Einsatz als Chips. Ersetzt fuer
 * Poker die allgemeine Spielart-Reihe — sechs Chips "Locker, Abend, Hoch,
 * 5 Karten · Locker …" waeren dieselbe Wahl, nur unlesbar. Seit dem
 * 06.12.2026 mit den Bausteinen aus Einstellungsteile.tsx wie jedes Spiel.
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
  // Dieselben Bausteine wie jedes andere Spiel im Regel-Blatt (Robin, 06.12.2026).
  return (
    <>
      <Abschnitt zeichen="🃏" titel={t('sg.modus')}>
        <Kachelwahl
          label={t('sg.poker.modus')}
          gewaehlt={modus}
          onWahl={(id) => {
            const m = POKER_MODI_ANZEIGE.find((x) => x.id === id);
            if (m?.vorsilbe !== undefined) onWahl(pokerArt(m.id, einsatz));
          }}
          kacheln={POKER_MODI_ANZEIGE.map((m) => {
            const ziel = m.vorsilbe === undefined ? null : pokerArt(m.id, einsatz);
            const frei = ziel !== null && verfuegbar.includes(ziel);
            return { id: m.id, name: m.name, zeichen: MODUS_ZEICHEN[m.id] ?? '🃏', gesperrt: !frei, unter: frei ? undefined : t('sg.bald') };
          })}
        />
      </Abschnitt>
      <Abschnitt zeichen="🪙" titel={t('sg.poker.einsatz')}>
        <Chipwahl
          label={t('sg.poker.einsatz')}
          wert={einsatz}
          werte={POKER_EINSAETZE.map((e) => ({ wert: e, name: spielartName('easypoker', e), gesperrt: !verfuegbar.includes(pokerArt(modus, e)) }))}
          onWahl={(e) => onWahl(pokerArt(modus, e))}
        />
      </Abschnitt>
      <div className="sg-artvorschau" aria-live="polite">
        {bild && <img src={bild} alt="" />}
        <div>
          <strong>{gewaehlt.name}</strong>
          <p>{gewaehlt.text}</p>
          <small>{spielartText('easypoker', einsatz)}</small>
        </div>
      </div>
    </>
  );
}

const MODUS_ZEICHEN: Readonly<Record<string, string>> = {
  holdem: '🤠',
  fuenf: '🖐️',
  ghost: '👻',
  blackjack: '🎰',
  shuffle: '🔀',
};
