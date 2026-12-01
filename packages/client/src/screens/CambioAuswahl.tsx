import { useEffect, useRef } from 'react';
import { CardBack } from '../CardFace';
import type { Deck } from '../decks';
import { cardName, t } from '../i18n';
import { tf } from '../i18n/einsetzen';
import type { CambioRoundView, CambioTarget } from '../protocol';
import './cambio-auswahl.css';

/** Zeigt nur die Ziele und Kartenwerte, die dieser Sitz vom Tisch erhalten hat. */
export function CambioAuswahl({ round, deck, nameOf, erster, onClose, onTarget, onSkip, istZiel, titel }: {
  round: CambioRoundView;
  deck: Deck;
  nameOf: (seat: number) => string;
  erster: CambioTarget | null;
  onClose: () => void;
  onTarget: (target: CambioTarget) => void;
  onSkip: () => void;
  istZiel: (target: CambioTarget) => boolean;
  titel: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  const karte = round.phase === 'turn' ? round.topDiscard : round.drawn;
  const gesehen = round.lookedAt;
  const blick = gesehen && round.hands[gesehen.seat]?.find(s => s.index === gesehen.index)?.card;
  const blind = round.pendingAction === 'blindSwap';
  const platzVon = (ziel: CambioTarget) => tf('cambio.wahl.platzVon', { name: nameOf(ziel.seat), nr: ziel.index + 1 });
  return (
    <dialog ref={ref} className="cambio-auswahl" aria-labelledby="cambio-auswahl-titel"
      onCancel={e => { e.preventDefault(); onClose(); }}>
      <h2 id="cambio-auswahl-titel">{titel}</h2>
      {karte && <p>{tf('cambio.wahl.neu', { karte: cardName(karte) })}</p>}
      {gesehen && blick && <p>{platzVon(gesehen)} · <strong>{cardName(blick)}</strong></p>}
      {blind && <p role="status">{erster
        ? tf('cambio.wahl.zweite', { platz: platzVon(erster) })
        : t('cambio.wahl.erste')}</p>}
      <div className="cambio-zielgruppen">
        {round.seats.map(seat => {
          const hand = round.hands[seat] ?? [];
          if (!hand.some(slot => istZiel({ seat, index: slot.index }))) return null;
          return <fieldset key={seat}>
            <legend>{seat === round.seat ? t('cambio.wahl.eigene') : nameOf(seat)}</legend>
            <div className="cambio-zielkarten">{hand.map(({ index }) => {
              const ziel = { seat, index };
              const gewaehlt = erster?.seat === seat && erster.index === index;
              return <button key={index} disabled={!istZiel(ziel)} aria-label={platzVon(ziel)}
                aria-pressed={blind ? gewaehlt : undefined} onClick={() => onTarget(ziel)}>
                <CardBack deck={deck} /><span className="cambio-ziel-nr">{index + 1}</span>
              </button>;
            })}</div>
          </fieldset>;
        })}
      </div>
      <footer>
        <button onClick={onClose}>{t(round.phase === 'action' ? 'cambio.wahl.tisch' : 'cambio.zurueck')}</button>
        {round.legal.some(a => a.type === 'skipAction') && <button className="cambio-knopf" onClick={onSkip}>{t('cambio.knopf.nichtTauschen')}</button>}
      </footer>
    </dialog>
  );
}
