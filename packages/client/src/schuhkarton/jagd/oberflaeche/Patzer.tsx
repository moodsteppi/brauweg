/**
 * Nicht geschafft: ein kurzer großer Ruf, warum. Bei allem, was Geschick braucht, ist es derselbe: an den Knöpfen (Knoepfe.tsx), auf der Karte beim
 * Knacken (knackspiel/) und in den Minispielen des Alien (minispiele/). Wo er steht, sagt deren Stylesheet. Er nimmt keinen Finger an und ist nach
 * knapp einer Sekunde wieder weg; das Wackeln macht, wer ihn zeigt, denn nur der weiß, was wackeln soll.
 */
import { useEffect, useRef, type ReactNode } from 'react';

import { t } from '../../../i18n';
import { fuehle } from '../../oberflaeche/fuehlbar';
import './patzer.css';

export type Ruf = 'frueh' | 'spaet' | 'schnell' | 'daneben' | 'verfehlt' | 'passtNicht' | 'falsch' | 'falscheTonne' | 'beruehrt' | 'gekippt' | 'klingelt' | 'klebt' | 'nochZu' | 'schief' | 'geweckt' | 'zuViel';

/** Ruft in ein Element mit der Klasse `skj-patzer`, an React vorbei, und lässt das Gerät kurz zittern. `nach`: Sekunden, bis man ihn sieht. */
export function rufe(el: HTMLElement, ruf: Ruf, nach = 0): void {
  fuehle('gesperrt');
  el.textContent = t(`schuhkarton.jagd.patzer.${ruf}`);
  el.style.setProperty('--nach', `${nach}s`);
  // Der Wechsel zwischen 0 und 1 lässt ihn jedes Mal neu aufspringen, auch zweimal hintereinander mit demselben Wort.
  el.setAttribute('data-ruft', el.getAttribute('data-ruft') === '1' ? '0' : '1');
}

/** Je Patzer ein neues Objekt; `null`, solange noch keiner war. */
export function Patzer({ ruf }: { ruf: { wort: Ruf; nach?: number } | null }): ReactNode {
  const el = useRef<HTMLElement>(null);
  useEffect(() => { if (ruf) rufe(el.current!, ruf.wort, ruf.nach); }, [ruf]);
  return <em ref={el} className="skj-patzer" aria-hidden="true" />;
}
