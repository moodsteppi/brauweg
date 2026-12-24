/** Was nur Menschen sehen: Tasche und Hände in der Mitte, die Knöpfe unter dem rechten Daumen, die Zeichen. */
import { useRef, type ReactNode } from 'react';

import type { GrossTeil, TeilArt, Zeichen } from '@brauweg/schuhkarton-kern/jagd/typen';
import { TEIL } from '@brauweg/schuhkarton-kern/jagd/werte';

import { t } from '../../../i18n';
import { tf, tn } from '../../../i18n/einsetzen';
import { beimDruck } from '../../oberflaeche/spiel/druck';
import { BauwerkBild, Hammerbild, Handbild, Kreuzbild, Springbild, Sprechblase, TatBild, TeilBild, ZeichenBild } from './Bilder';
import { Halteknopf } from './Halteknopf';
import type { MenschLage } from './lage';
import { tatName, teilName, zeichenName } from './texte';
import type { Geist } from './tun';

export function Taschenreihe({ tasche, plaetze = TEIL.taschenplaetze }: { tasche: readonly TeilArt[]; plaetze?: number }): ReactNode {
  return (
    <ul className="skj-tasche" aria-label={t('schuhkarton.jagd.tasche')}>
      {Array.from({ length: Math.max(plaetze, tasche.length) }, (_, i) => {
        const teil = tasche[i];
        return <li key={i} data-leer={!teil || undefined} aria-label={teil ? teilName(teil) : t('schuhkarton.jagd.tasche.leer')}>{teil && <TeilBild art={teil} />}</li>;
      })}
    </ul>
  );
}

export function Habe({ tasche, haende, knoepfe }: { tasche: readonly TeilArt[]; haende: GrossTeil | null; knoepfe: number }): ReactNode {
  return (
    <div className="skj-habe">
      <p className="skj-haende" data-leer={!haende || undefined} role="img" aria-label={haende ? tf('schuhkarton.jagd.haende', { teil: teilName(haende) }) : t('schuhkarton.jagd.haende.leer')}>
        {haende ? <TeilBild art={haende} /> : <Handbild />}
      </p>
      <Taschenreihe tasche={tasche} />
      <p className="skj-muenzen" role="img" aria-label={tn('schuhkarton.jagd.knoepfe', knoepfe)}><TeilBild art="knopf" /><b>{knoepfe}</b></p>
    </div>
  );
}

/** Acht Zeichen, blind zu treffen in zwei Reihen zu vier. Die Ziffern am PC folgen derselben Reihenfolge. */
export const ZEICHEN = ['hierher', 'achtung', 'hilfe', 'bauen', 'teil', 'ja', 'nein', 'danke'] as const satisfies readonly Zeichen[];

export function Zeichenfeld({ onWahl }: { onWahl: (z: Zeichen) => void }): ReactNode {
  return (
    <div className="skj-zeichenfeld" role="group" aria-label={t('schuhkarton.spiel.zeichen')}>
      {ZEICHEN.map((z, i) => <button key={z} type="button" data-zeichen={z} {...beimDruck(() => onWahl(z))}><ZeichenBild zeichen={z} /><span>{zeichenName(z)}</span><kbd>{i + 1}</kbd></button>)}
    </div>
  );
}

function Zeichenknopf({ offen, gezeigt, onUm, onWahl }: { offen: boolean; gezeigt: Zeichen | null; onUm: () => void; onWahl: (z: Zeichen) => void }): ReactNode {
  /** Aufsetzen öffnet; dann antippen oder gleich hinüberziehen und loslassen. */
  const zieht = useRef(false);
  return (
    <button type="button" className="skj-klein skj-zeichen" aria-expanded={offen}
      onPointerDown={(e) => { if (e.button > 0) return; e.preventDefault(); zieht.current = !offen; onUm(); }}
      onPointerUp={(e) => {
        if (!zieht.current) return;
        zieht.current = false;
        const name = document.elementFromPoint?.(e.clientX, e.clientY)?.closest<HTMLElement>('[data-zeichen]')?.dataset.zeichen;
        const wahl = ZEICHEN.find((z) => z === name);
        if (wahl) onWahl(wahl);
      }}
      onClick={(e) => { if (e.detail === 0) onUm(); }}>
      {gezeigt && !offen ? <ZeichenBild zeichen={gezeigt} /> : <Sprechblase />}
      <span>{t('schuhkarton.spiel.zeichen')}</span><kbd>Q</kbd>
    </button>
  );
}

export function Knoepfe({ mensch, geist, zeichenOffen, onTun, onSpringen, onBauen, onZeichenUm, onZeichen }: {
  mensch: MenschLage; geist: Geist | null; zeichenOffen: boolean;
  onTun: (an: boolean) => void; onSpringen: (an: boolean) => void; onBauen: () => void; /** null: ohne Zeichen, wie in der Übung. */ onZeichenUm: (() => void) | null; onZeichen: (z: Zeichen) => void;
}): ReactNode {
  const { tat, frei } = mensch;
  // In der Hand und beim Mithelfen zählt nur schnelles Tippen: ein einziger, großer Knopf statt vier.
  const tippen = tat.art === 'zappeln' || tat.art === 'helfen';
  return (
    <div className="skj-knoepfe" data-tippen={tippen || undefined}>
      {tat.art !== 'zappeln' && onZeichenUm && <Zeichenknopf offen={zeichenOffen} gezeigt={mensch.zeichen} onUm={onZeichenUm} onWahl={onZeichen} />}
      {frei && (
        <button type="button" className="skj-klein skj-bauen" aria-label={geist ? t('schuhkarton.zurueck') : undefined} {...beimDruck(onBauen)}>
          {geist ? <><BauwerkBild art={geist.bauwerk} /><i><Kreuzbild /></i></> : <Hammerbild />}
          <span>{geist ? t('schuhkarton.zurueck') : t('schuhkarton.jagd.bauen')}</span><kbd>B</kbd>
        </button>
      )}
      {tat.art !== 'warten' && (
        <Halteknopf klasse="skj-tun" data-tat={tat.art} stand={tat.halten || tat.art === 'helfen' ? tat.stand : null} gesperrt={tat.art === 'nichts' || tat.art === 'benommen' || tat.art === 'passtNicht'} onDruck={onTun}>
          <TatBild art={tat.art} teil={tat.teil} />
          <b>{tatName(tat)}</b>
          {(tat.halten || tippen) && <small>{tippen ? t('schuhkarton.jagd.tippen') : t('schuhkarton.jagd.halten')}</small>}
          <kbd>E</kbd>
        </Halteknopf>
      )}
      {frei && <Halteknopf klasse="skj-springen" stand={null} onDruck={onSpringen}><Springbild /><b>{t('schuhkarton.jagd.springen')}</b><kbd className="skj-leertaste">␣</kbd></Halteknopf>}
    </div>
  );
}
