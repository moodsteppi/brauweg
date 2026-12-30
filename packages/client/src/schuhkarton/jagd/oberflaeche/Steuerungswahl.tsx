/** Der Schalter, womit man steuert: klein, mit Bild, und darüber steht, worum es geht. Er steht im Menü für die eigene Rolle und in der Anleitung für die, die man gerade liest. */
import { useState, type KeyboardEvent, type ReactNode } from 'react';

import type { Rolle } from '@brauweg/schuhkarton-kern/jagd/typen';

import { t } from '../../../i18n';
import { Symbol } from '../../oberflaeche/rahmen/Symbole';
import { mitMaus, setzeSteuerung, STEUERUNGEN, useSteuerung } from '../eingabe/steuerung';

/** Pfeiltasten gehören dem Regler oder Schalter, auf dem man steht, und schieben nicht auch noch die eigene Figur. */
export const nurHier = (e: KeyboardEvent): void => { if (/^(?:Arrow|Page|Home|End)/.test(e.key)) e.stopPropagation(); };

const BILD = { hand: { stick: 'stick', finger: 'finger' }, maus: { stick: 'tasten', finger: 'maus' } } as const;

export function Steuerungswahl({ rolle }: { rolle: Rolle }): ReactNode {
  const art = useSteuerung(rolle), [geraet] = useState((): keyof typeof BILD => (mitMaus() ? 'maus' : 'hand'));
  return (
    <div className="skj-steuer" onKeyDown={nurHier}>
      <b>{t('schuhkarton.jagd.steuerung')}</b>
      <div className="skj-wahl" role="radiogroup" aria-label={t('schuhkarton.jagd.steuerung')}>
        {STEUERUNGEN.map((s) => (
          <button key={s} type="button" role="radio" aria-checked={art === s} onClick={() => setzeSteuerung(rolle, s)} onPointerUp={(e) => e.currentTarget.blur()}>
            <Symbol art={BILD[geraet][s]} />{t(`schuhkarton.jagd.steuerung.${geraet}.${s}`)}
          </button>
        ))}
      </div>
      <small role="status">{t(`schuhkarton.jagd.steuerung.${rolle}.${geraet}.${art}`)}</small>
    </div>
  );
}
