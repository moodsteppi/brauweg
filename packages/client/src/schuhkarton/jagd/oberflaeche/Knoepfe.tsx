/**
 * Was unter dem rechten Daumen liegt: ein großer Knopf, der sich nach der Lage richtet, und kleinere daneben. Beim Menschen Tun und
 * Springen, beim Alien Greifen oder Abstellen, daneben der Faustschlag, darüber das Horchen und klein die Übersicht. Laufen und die Hand führen brauchen keinen.
 * Dazu oben die Plaketten des Alien für alles, was gerade kaputt ist.
 */
import type { PointerEvent, ReactNode } from 'react';

import type { SpielArt } from '@brauweg/schuhkarton-kern/jagd/typen';

import { t } from '../../../i18n';
import { beimDruck } from '../../oberflaeche/druck';
import { Abstellbild, Faustbild, Handbild, Hausbild, Horchbild, Pannenbild, Springbild, TatBild } from './Bilder';
import type { AlienLage, MenschLage } from './lage';
import { pannenSatz, tatName } from './texte';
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
        <button key={tat.art} type="button" className="skj-gross skj-tun" data-tat={tat.art} data-tippen={istTippen(tat.art) || undefined} {...beimDruck(onTun)}>
          {tat.stand !== null && <Ring stand={tat.stand} />}
          <TatBild art={tat.art} /><b>{tatName(tat.art)}</b><kbd>E</kbd>
        </button>
      )}
      {/* In der Ecke, damit er stehen bleibt, wenn der große kommt und geht: Sonst träfe der Daumen den falschen. */}
      {frei && <Sprungknopf onSpringen={onSpringen} />}
    </div>
  );
}

/** Ein Knopf mit Pause. Er bleibt drückbar, auch wenn gerade nichts geht: Ein gesperrter ließe den Finger auf das Haus dahinter durch. */
function Pausenknopf({ art, taste, stand, aus, schuld, bild, onDruck }: {
  art: 'schlag' | 'horchen'; taste: string; stand: number | null; aus: boolean; /** Diese Panne ist schuld, dass gar nichts geht. */ schuld: SpielArt | null; bild: ReactNode; onDruck: () => void;
}): ReactNode {
  return (
    <button type="button" className={`skj-pause skj-${art}`} aria-disabled={aus || schuld !== null || stand !== null} {...beimDruck(onDruck)}>
      {stand !== null && !schuld && <Ring stand={stand} />}
      {bild}<b>{t(`schuhkarton.jagd.${art}`)}</b>{schuld && <i className="skj-schuld"><Pannenbild spiel={schuld} /></i>}<kbd>{taste}</kbd>
    </button>
  );
}

export function AlienKnoepfe({ alien: { uebersicht, voll, faust, faustlos, horchen, taub }, onGreifen, onSchlag, onHorchen, onUebersicht }: {
  alien: Pick<AlienLage, 'uebersicht' | 'voll' | 'faust' | 'faustlos' | 'horchen' | 'taub'>; onGreifen: () => void; onSchlag: () => void; onHorchen: () => void;
  /** Fehlt in der Übung: Dort ist ohnehin alles zu sehen. */
  onUebersicht?: () => void;
}): ReactNode {
  return (
    <div className="skj-knoepfe skj-hand">
      {onUebersicht && (
        <button type="button" className="skj-klein skj-uebersicht" aria-pressed={uebersicht} aria-label={t('schuhkarton.jagd.uebersicht')} {...beimDruck(onUebersicht)}>
          {uebersicht ? <Handbild /> : <Hausbild />}<kbd>1</kbd>
        </button>
      )}
      <Pausenknopf art="horchen" taste="Q" stand={horchen} aus={false} schuld={taub} bild={<Horchbild />} onDruck={onHorchen} />
      <Pausenknopf art="schlag" taste="␣" stand={faust} aus={voll} schuld={faustlos} bild={<Faustbild />} onDruck={onSchlag} />
      <button type="button" className="skj-gross skj-greifen" data-voll={voll || undefined} {...beimDruck(onGreifen)}>
        {voll ? <Abstellbild /> : <Handbild />}<b>{t(voll ? 'schuhkarton.jagd.abstellen' : 'schuhkarton.jagd.greifen')}</b><kbd>E</kbd>
      </button>
    </div>
  );
}

/** Was kaputt ist und was es kostet. Das Alien darf es liegen lassen, deshalb drängt hier nichts. */
export function Pannen({ pannen, onReparieren }: { pannen: readonly SpielArt[]; onReparieren: (spiel: SpielArt) => void }): ReactNode {
  if (pannen.length === 0) return null;
  return (
    <div className="skj-pannen">
      {pannen.map((spiel) => (
        <p key={spiel}><Pannenbild spiel={spiel} /><span>{pannenSatz(spiel)}</span><button type="button" aria-label={`${t('schuhkarton.jagd.reparieren')}: ${pannenSatz(spiel)}`} {...beimDruck(() => onReparieren(spiel))}>{t('schuhkarton.jagd.reparieren')}</button></p>
      ))}
    </div>
  );
}
