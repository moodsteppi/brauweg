/** Die Brechstange unter dem Glas: links und rechts im Wechsel. Zweimal dieselbe Seite rutscht ab. */
import type { ReactNode } from 'react';

import type { Seite } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KNACKFELD } from '@brauweg/schuhkarton-kern/jagd/werte';

import { t } from '../../../i18n';
import { FARBE } from '../../farben';
import { RAND, type Aufgabe, type Spielteil } from './teil';

const Pfeil = ({ wohin }: { wohin: Seite }): ReactNode => (
  <svg className="skk-pfeil" viewBox="0 0 48 48" aria-hidden="true"><path d={wohin === 'links' ? 'M5 24 25 6V17H43V31H25V42Z' : 'M43 24 23 6V17H5V31H23V42Z'} fill={FARBE.creme} {...RAND} /></svg>
);

export const hebel: Spielteil<Aufgabe<'hebel'>> = {
  zieht: false,
  hand(tisch) {
    const zieh = (seite: Seite): void => { tisch.tu({ spiel: 'hebel', seite, um: tisch.zeit() }); };
    // Die ganze Hälfte der Karte zählt: So schnell zielt niemand auf einen Knopf.
    return { runter: ([x]) => zieh(x < KNACKFELD.b / 2 ? 'links' : 'rechts'), taste: (was) => { if (was === 'links' || was === 'rechts') zieh(was); } };
  },
  Bild({ aufgabe: { dran }, hand }) {
    const knopf = (seite: Seite): ReactNode => (
      // Der Finger kommt über die Karte; `detail` 0 ist ein Druck ohne Zeiger, etwa von einem Vorleseprogramm.
      <button type="button" aria-label={t(`schuhkarton.jagd.knack.${seite}`)} data-dran={(dran ?? seite) === seite || undefined} onClick={(e) => { if (e.detail === 0) hand.taste!(seite); }}>
        <Pfeil wohin={seite} /><kbd>{seite === 'links' ? '←' : '→'}</kbd>
      </button>
    );
    return (
      <div className="skk-hebel">
        {knopf('links')}
        {/* Steckt unter dem Glasrand und kippt mit jedem Zug zur anderen Seite. */}
        <svg className="skk-stange" viewBox="0 0 120 120" aria-hidden="true">
          <path d="M10 112H110" {...RAND} strokeWidth="8" />
          <g style={{ transform: `rotate(${dran === null ? 0 : dran === 'rechts' ? -20 : 20}deg)` }}>
            <path d="M60 110V24q0 -14 15 -14h9" fill="none" {...RAND} strokeWidth="17" /><path d="M60 110V24q0 -14 15 -14h9" fill="none" {...RAND} stroke={FARBE.terrakotta} strokeWidth="9" />
          </g>
        </svg>
        {knopf('rechts')}
      </div>
    );
  },
};
