/** Welche Taste was tut, auf einen Blick. Steht dort, wo man am Handy zwischen Stick und Finger wählt. */
import type { ReactNode } from 'react';

import type { Rolle } from '@brauweg/schuhkarton-kern/jagd/typen';

import { t } from '../../../i18n';
import { Symbol } from '../../oberflaeche/rahmen/Symbole';
import { Padzeichen, tastenname, type Padzeichenart } from './Zeichen';

type Tat = 'laufen' | 'umsehen' | 'tun' | 'schleichen' | 'karte' | 'abbrechen' | 'hand' | 'greifen' | 'schlagen' | 'horchen' | 'uebersicht' | 'menue';
export const BELEGUNG: Readonly<Record<'tasten' | 'pad', Record<Rolle, readonly (readonly [Tat, ...string[]])[]>>> = {
  tasten: {
    mensch: [['laufen', 'WASD'], ['umsehen', 'maus'], ['tun', 'leer'], ['schleichen', 'umschalt'], ['karte', 'M'], ['abbrechen', 'Q'], ['menue', 'Esc']],
    alien: [['hand', 'maus', 'WASD'], ['greifen', 'E'], ['schlagen', 'leer'], ['horchen', 'Q'], ['uebersicht', '1'], ['menue', 'Esc']],
  },
  pad: {
    mensch: [['laufen', 'stickLinks'], ['umsehen', 'stickRechts'], ['tun', 'ja'], ['schleichen', 'lt'], ['karte', 'oben'], ['abbrechen', 'nein'], ['menue', 'start']],
    alien: [['hand', 'stickLinks'], ['greifen', 'ja'], ['schlagen', 'links'], ['horchen', 'oben'], ['uebersicht', 'nein'], ['menue', 'start']],
  },
};

export function Belegung({ rolle, geraet }: { rolle: Rolle; geraet: 'tasten' | 'pad' }): ReactNode {
  return (
    <div className="skj-steuer skj-belegung">
      <b>{t('schuhkarton.jagd.steuerung')}</b>
      <ul>
        {BELEGUNG[geraet][rolle].map(([tat, ...tasten]) => (
          <li key={tat}>{tasten.map((k) => (geraet === 'pad' ? <Padzeichen key={k} an={k as Padzeichenart} /> : k === 'maus' ? <Symbol key={k} art="maus" /> : <kbd key={k}>{tastenname(k)}</kbd>))}{t(`schuhkarton.jagd.belegung.${tat}`)}</li>
        ))}
      </ul>
    </div>
  );
}
