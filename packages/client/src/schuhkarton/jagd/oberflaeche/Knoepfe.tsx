/**
 * Unter dem rechten Daumen liegen höchstens zwei Knöpfe: ein großer, der sich nach der Lage richtet, und ein kleiner daneben.
 * Beim Menschen Tun und Springen, beim Alien Klopfen und die Übersicht. Laufen und Greifen brauchen keinen.
 */
import type { PointerEvent, ReactNode } from 'react';

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import { beimDruck } from '../../oberflaeche/druck';
import { Hausbild, Klopfbild, Nahbild, Springbild, TatBild } from './Bilder';
import type { AlienLage, MenschLage } from './lage';
import { tatName } from './texte';
import { hatKnopf, istTippen } from './tun';

const Ring = ({ stand }: { stand: number }): ReactNode => (
  <svg className="skj-ring" viewBox="0 0 100 100" aria-hidden="true">
    <circle className="skj-ring-bahn" cx="50" cy="50" r="46" />
    <circle className="skj-ring-stand" cx="50" cy="50" r="46" pathLength="1" style={{ strokeDashoffset: 1 - stand }} />
  </svg>
);

/** Wie lange der Sprungknopf unten ist, zählt; der Finger bleibt deshalb gefangen, auch wenn der Daumen rutscht. */
function Sprungknopf({ onSpringen }: { onSpringen: (an: boolean) => void }): ReactNode {
  const hoch = (): void => onSpringen(false);
  return (
    <button type="button" className="skj-klein skj-springen" aria-label={t('schuhkarton.jagd.springen')}
      onPointerDown={(e: PointerEvent<HTMLButtonElement>) => {
        if (e.button > 0) return;
        e.preventDefault();
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* Der Finger ist schon wieder weg. */ }
        onSpringen(true);
      }}
      onPointerUp={hoch} onPointerCancel={hoch} onLostPointerCapture={hoch}
      onClick={(e) => { if (e.detail === 0) { onSpringen(true); hoch(); } }}>
      <Springbild /><kbd>␣</kbd>
    </button>
  );
}

export function MenschKnoepfe({ mensch: { tat, frei }, onTun, onSpringen }: { mensch: Pick<MenschLage, 'tat' | 'frei'>; onTun: () => void; onSpringen: (an: boolean) => void }): ReactNode {
  return (
    <div className="skj-knoepfe">
      {hatKnopf(tat.art) && (
        <button key={tat.art} type="button" className="skj-gross skj-tun" data-tat={tat.art} data-tippen={istTippen(tat.art) || undefined} data-laeuft={tat.laeuft || undefined} {...beimDruck(onTun)}>
          {tat.stand !== null && <Ring stand={tat.stand} />}
          <TatBild art={tat.art} /><b>{tatName(tat.art)}</b><kbd>E</kbd>
        </button>
      )}
      {/* In der Ecke, damit er stehen bleibt, wenn der große kommt und geht: Sonst träfe der Daumen den falschen. */}
      {frei && <Sprungknopf onSpringen={onSpringen} />}
    </div>
  );
}

export function AlienKnoepfe({ alien: { klopfen, uebersicht }, onKlopfen, onUebersicht }: { alien: AlienLage; onKlopfen: () => void; onUebersicht: () => void }): ReactNode {
  const bereit = klopfen.rest === 0, name = t('schuhkarton.jagd.klopfen');
  return (
    <div className="skj-knoepfe">
      <button type="button" className="skj-klein skj-uebersicht" aria-pressed={uebersicht} aria-label={t('schuhkarton.jagd.uebersicht')} {...beimDruck(onUebersicht)}>
        {uebersicht ? <Nahbild /> : <Hausbild />}<kbd>2</kbd>
      </button>
      <button type="button" className="skj-gross skj-schlag" data-bereit={bereit || undefined} aria-disabled={!bereit || undefined}
        aria-label={`${name}, ${bereit ? t('schuhkarton.jagd.bereit') : tf('schuhkarton.jagd.pause', { n: klopfen.rest })}`} {...beimDruck(onKlopfen)}>
        {!bereit && <Ring stand={klopfen.stand} />}
        <Klopfbild /><b>{name}</b><kbd>1</kbd>
      </button>
    </div>
  );
}
