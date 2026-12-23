/** Die Knöpfe der Menschen: einer für alles, einer für Zeichen, und morgens die Wahl der Wünsche. */
import { useRef, type PointerEvent, type ReactNode } from 'react';

import type { WunschArt, Zeichen } from '@brauweg/schuhkarton-kern/typen';
import { WUNSCH } from '@brauweg/schuhkarton-kern/werte';

import { t } from '../../../i18n';
import { tf, tn } from '../../../i18n/einsetzen';
import { MENSCHFARBE } from '../../farben';
import { wunschName } from '../../text';
import type { Wahl } from './anzeigelage';
import { GESTEN, GestenBild, Haken, Sprechblase, TatBild, WunschBild, type Geste } from './Bilder';
import { beimDruck } from './druck';
import type { Knopfstand } from './knopf';
import { gestenName, tatName, wunschKurz } from './texte';

/** Wie weit der Knopf gerade ist: losgelassen, Finger drauf, oder schon ein Halten. */
export type Druckstand = 'los' | 'druck' | 'haelt';

export function Tatknopf({ knopf, druck, onRunter, onHoch }: { knopf: Knopfstand; druck: Druckstand; onRunter: () => void; onHoch: () => void }): ReactNode {
  const { tippen, halten, stand, nichts } = knopf;
  const tat = (druck === 'haelt' ? halten : null) ?? tippen ?? halten ?? 'benutzen';
  const zusatz = !halten ? null : tippen && druck !== 'haelt' ? tf('schuhkarton.spiel.halten', { tat: tatName(halten) }) : t('schuhkarton.spiel.gedrueckt');
  const runter = (e: PointerEvent<HTMLButtonElement>): void => {
    if (e.button > 0) return;
    e.preventDefault();
    // Rutscht der Daumen vom Knopf, soll das Ziehen nicht abreißen.
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* Der Finger ist schon wieder weg. */ }
    onRunter();
  };
  return (
    <button type="button" className="sks-tat" data-druck={druck} data-nichts={nichts || undefined}
      onPointerDown={runter} onPointerUp={onHoch} onPointerCancel={onHoch} onLostPointerCapture={onHoch}
      onClick={(e) => { if (e.detail === 0) { onRunter(); onHoch(); } }}>
      <svg className="sks-ring" viewBox="0 0 100 100" aria-hidden="true">
        {halten && <circle className="sks-ring-halten" cx="50" cy="50" r="46" pathLength="1" />}
        {stand !== null && <circle className="sks-ring-stand" cx="50" cy="50" r="46" pathLength="1" style={{ strokeDashoffset: 1 - stand }} />}
      </svg>
      <TatBild tat={tat} />
      <span className="sks-name">{tatName(tat)}</span>
      {zusatz && <small>{zusatz}</small>}
      <kbd>E</kbd>
    </button>
  );
}

export function Zeichenwahl({ offen, gezeigt, onUmschalten, onWahl }: { offen: boolean; gezeigt: Zeichen | null; onUmschalten: () => void; onWahl: (g: Geste) => void }): ReactNode {
  /** Aufsetzen öffnet, dann entweder antippen oder gleich hinüberziehen und loslassen. */
  const zieht = useRef(false);
  const eigenes = GESTEN.find((g) => g === gezeigt);
  return (
    <>
      {offen && (
        <div className="sks-gesten" role="group" aria-label={t('schuhkarton.spiel.zeichen')}>
          {GESTEN.map((g, i) => (
            <button key={g} type="button" data-geste={g} {...beimDruck(() => onWahl(g))}><GestenBild geste={g} /><span>{gestenName(g)}</span><kbd>{i + 1}</kbd></button>
          ))}
        </div>
      )}
      <button type="button" className="sks-klein" aria-expanded={offen}
        onPointerDown={(e) => {
          if (e.button > 0) return;
          e.preventDefault();
          zieht.current = !offen;
          onUmschalten();
        }}
        onPointerUp={(e) => {
          if (!zieht.current) return;
          zieht.current = false;
          const g = document.elementFromPoint?.(e.clientX, e.clientY)?.closest<HTMLElement>('[data-geste]')?.dataset.geste;
          const geste = GESTEN.find((x) => x === g);
          if (geste) onWahl(geste);
        }}
        onClick={(e) => { if (e.detail === 0) onUmschalten(); }}>
        {eigenes && !offen ? <GestenBild geste={eigenes} /> : <Sprechblase />}
        <span className="sks-name">{t('schuhkarton.spiel.zeichen')}</span>
        <kbd>Q</kbd>
      </button>
    </>
  );
}

export function Wunschwahl({ wahl, meine, onWahl }: { wahl: Wahl; meine: readonly WunschArt[]; onWahl: (w: WunschArt) => void }): ReactNode {
  return (
    <section className="sks-wahl" aria-label={t('schuhkarton.spiel.wahl')}>
      <h2>{t('schuhkarton.spiel.wahl')} <span aria-hidden="true">{meine.length}/{WUNSCH.waehlen}</span></h2>
      <div className="sks-karten">
        {wahl.angebot.map((w, i) => {
          const an = meine.includes(w), stimmen = wahl.andere[w] ?? [];
          return (
            <button key={w} type="button" className="sks-karte" aria-pressed={an}
              aria-label={stimmen.length > 0 ? `${wunschName(w)}, ${tn('schuhkarton.spiel.wahl.stimmen', stimmen.length)}` : wunschName(w)} {...beimDruck(() => onWahl(w))}>
              <WunschBild wunsch={w} />
              <span>{wunschKurz(w)}</span>
              {an && <Haken />}
              {stimmen.length > 0 && <span className="sks-stimmen" aria-hidden="true">{stimmen.map((id) => <i key={id} style={{ background: MENSCHFARBE[id] }} />)}</span>}
              <kbd>{i + 1}</kbd>
            </button>
          );
        })}
      </div>
      <div className="sks-frist" aria-hidden="true"><i style={{ transform: `scaleX(${wahl.rest})` }} /></div>
    </section>
  );
}
