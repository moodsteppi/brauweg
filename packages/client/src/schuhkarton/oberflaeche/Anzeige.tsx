/**
 * Was während der Runde über dem Bild liegt: Uhr, Phase, Wünsche oder Herzen und höchstens zwei Knöpfe.
 * Mehr gehört nicht hierher; Regal, Zeichenwahl und Ergebnis füllen spätere Aufgaben.
 */
import { useState, type PointerEvent, type ReactNode } from 'react';

import type { Kopf, Lage } from '../netz';
import { phasenName, wort, wunschName } from '../text';

export interface Knoepfe {
  druecken(): void;
  loslassen(): void;
  zeichen(): void;
  geschenk(): void;
  pruefen(): void;
}

function Herz(): ReactNode {
  return <svg className="sk-herz" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21C5 15.5 2 12 2 8a5 5 0 0 1 10-1.6A5 5 0 0 1 22 8c0 4-3 7.5-10 13Z" /></svg>;
}

export function Anzeige({ kopf, lage, knoepfe, onVerlassen }: { kopf: Kopf; lage: Lage; knoepfe: Knoepfe; onVerlassen: () => void }): ReactNode {
  const [fragt, setFragt] = useState(false);
  const mensch = kopf.rolle === 'mensch';
  // preventDefault: Sonst nimmt der Knopf den Tastaturfokus, und die Leertaste löst ihn später aus.
  const druck = (f: () => void) => (e: PointerEvent<HTMLButtonElement>): void => {
    e.preventDefault();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* Der Finger ist schon wieder weg. */ }
    f();
  };
  const minuten = `${Math.floor(kopf.rest / 60)}:${String(kopf.rest % 60).padStart(2, '0')}`;
  return (
    <div className="sk-anzeige" data-phase={kopf.phase}>
      <button type="button" className="sk-weg" aria-label={wort('Runde verlassen', 'Leave the round')} onClick={() => setFragt(true)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
      <div className="sk-uhr" role="timer" aria-label={`${phasenName(kopf.phase, kopf.tag)}, ${minuten}`}>
        <span>{phasenName(kopf.phase, kopf.tag)}</span>
        <b>{minuten}</b>
      </div>
      <div className="sk-ziel">
        {mensch ? (
          <>
            <small>{wort('Wünsche', 'Wishes')}</small>
            {kopf.gewaehlt.length === 0
              ? <span className="sk-leer">{wort('noch offen', 'still open')}</span>
              : kopf.gewaehlt.map((w, i) => <span key={w} className={kopf.erfuellt[i] ? 'sk-erfuellt' : undefined}>{wunschName(w)}</span>)}
          </>
        ) : (
          <span className="sk-herzen" aria-label={wort(`${kopf.herzen} von ${kopf.brauchtHerzen} Herzen`, `${kopf.herzen} of ${kopf.brauchtHerzen} hearts`)}>
            <Herz />{kopf.herzen}<small>/ {kopf.brauchtHerzen}</small>
          </span>
        )}
      </div>
      {lage !== 'offen' && <p className="sk-meldung" role="status">{wort('Verbindung weg. Ich hole dich zurück …', 'Connection lost. Bringing you back …')}</p>}
      {lage === 'offen' && kopf.blind && <p className="sk-meldung" role="status">{kopf.phase === 'nacht' ? wort('Du schläfst.', 'You are asleep.') : wort('Du schaust gerade weg.', 'You are looking away.')}</p>}
      {kopf.phase !== 'ende' && (
        <div className="sk-knoepfe">
          {mensch ? (
            <>
              <button type="button" className="sk-klein" onPointerDown={druck(knoepfe.zeichen)}>{wort('Zeichen', 'Signal')}<kbd>Q</kbd></button>
              <button type="button" className="sk-gross" onPointerDown={druck(knoepfe.druecken)} onPointerUp={knoepfe.loslassen} onPointerCancel={knoepfe.loslassen}>
                {kopf.fest ? wort('Zappeln', 'Wriggle') : wort('Benutzen', 'Use')}<kbd>E</kbd>
              </button>
            </>
          ) : (
            <>
              <button type="button" className="sk-klein" aria-pressed={kopf.regalOffen} onPointerDown={druck(knoepfe.geschenk)}>{wort('Geschenk', 'Gift')}<kbd>1</kbd></button>
              <button type="button" className="sk-klein" onPointerDown={druck(knoepfe.pruefen)}>{wort('Prüfen', 'Check')}<kbd>2</kbd></button>
            </>
          )}
        </div>
      )}
      {fragt && (
        <div className="sk-frage" role="dialog" aria-label={wort('Runde verlassen?', 'Leave the round?')}>
          <p>{wort('Runde verlassen? Ein Bot spielt für dich weiter.', 'Leave the round? A bot will play on for you.')}</p>
          <button type="button" onClick={() => setFragt(false)}>{wort('Weiterspielen', 'Keep playing')}</button>
          <button type="button" className="sk-rot" onClick={onVerlassen}>{wort('Verlassen', 'Leave')}</button>
        </div>
      )}
    </div>
  );
}
