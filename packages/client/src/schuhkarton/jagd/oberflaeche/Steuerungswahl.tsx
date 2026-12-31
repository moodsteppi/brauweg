/**
 * Der Schalter, womit man am Touchscreen steuert: klein, mit Bild, und darüber steht, worum es geht. Er steht im Menü für die eigene Rolle und in der
 * Anleitung für die, die man gerade liest. Mit Tastatur oder Controller gibt es nichts zu wählen; dann steht dort, welche Taste was tut.
 */
import type { KeyboardEvent, ReactNode } from 'react';

import type { Rolle } from '@brauweg/schuhkarton-kern/jagd/typen';

import { t } from '../../../i18n';
import { Symbol } from '../../oberflaeche/rahmen/Symbole';
import { useGeraet } from '../eingabe/geraet';
import { setzeSteuerung, STEUERUNGEN, useSteuerung } from '../eingabe/steuerung';
import { Belegung } from './Belegung';

/** Pfeiltasten gehören dem Regler oder Schalter, auf dem man steht, und schieben nicht auch noch die eigene Figur. */
export const nurHier = (e: KeyboardEvent): void => { if (/^(?:Arrow|Page|Home|End)/.test(e.key)) e.stopPropagation(); };

export function Steuerungswahl({ rolle }: { rolle: Rolle }): ReactNode {
  const art = useSteuerung(rolle), geraet = useGeraet();
  if (geraet !== 'finger') return <Belegung rolle={rolle} geraet={geraet} />;
  return (
    <div className="skj-steuer" onKeyDown={nurHier}>
      <b>{t('schuhkarton.jagd.steuerung')}</b>
      <div className="skj-wahl" role="radiogroup" aria-label={t('schuhkarton.jagd.steuerung')}>
        {STEUERUNGEN.map((s) => (
          <button key={s} type="button" role="radio" aria-checked={art === s} onClick={() => setzeSteuerung(rolle, s)} onPointerUp={(e) => e.currentTarget.blur()}>
            <Symbol art={s} />{t(`schuhkarton.jagd.steuerung.${s}`)}
          </button>
        ))}
      </div>
      <small role="status">{t(`schuhkarton.jagd.steuerung.${rolle}.${art}`)}</small>
    </div>
  );
}
