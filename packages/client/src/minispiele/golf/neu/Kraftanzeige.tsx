/**
 * Die Kraftanzeige am rechten Rand: ein Messingrohr, das sich beim Ausholen
 * von unten füllt, daneben die Zahl (docs/GOLF-NEU-PLAN.md, Abschnitt 6).
 *
 * Die Farbe kommt aus `kraftfarbe` — derselben Tabelle wie der Kraftpfeil
 * des alten Golf. Die beiden Marken stehen bei einem und zwei Dritteln: Man
 * sieht, im wievielten Drittel man ist, ohne die Zahl zu lesen.
 *
 * Volle Kraft zeigt „MAX" statt 100, das Rohr glüht, und das Handy zuckt
 * einmal (Robin, 29.11.2026): Weiter ziehen bringt nichts mehr, und an der
 * Zahl allein sah man nicht, ob 99 oder schon das Ende erreicht war.
 *
 * Für Vorleser stumm: Die Kraft ändert sich mit jeder Fingerbewegung, und
 * eine vorgelesene Zahl je Bild wäre nur Lärm.
 */

import { useEffect, useRef } from 'react';

import { t } from '../../../i18n';
import { kraftfarbe } from '../zeichnen';
import stil from './neu.module.css';

export function Kraftanzeige({ kraft, zieht }: { kraft: number; zieht: boolean }): React.JSX.Element {
  const k = Math.min(1, Math.max(0, kraft));
  const voll = zieht && k >= 1;
  // Nur beim Erreichen zucken, nicht in jedem Bild, solange es voll bleibt.
  const warVoll = useRef(false);
  useEffect(() => {
    if (voll && !warVoll.current) {
      try {
        navigator.vibrate?.(25);
      } catch {
        // Kein Vibrieren (Desktop, gesperrt) — das Glühen reicht.
      }
    }
    warVoll.current = voll;
  }, [voll]);
  return (
    <>
      <div
        className={stil.kraftzahl}
        data-an={zieht && k > 0 ? 'ja' : 'nein'}
        data-max={voll ? 'ja' : 'nein'}
        data-golf-kraftzahl=""
        aria-hidden="true"
      >
        {voll ? t('golf.neu.kraft.max') : Math.round(k * 100)}
      </div>
      <div
        className={stil.kraft}
        data-an={zieht ? 'ja' : 'nein'}
        data-max={voll ? 'ja' : 'nein'}
        data-golf-kraft=""
        aria-hidden="true"
      >
        <div className={stil.kraftfuellung} style={{ height: `${k * 100}%`, background: kraftfarbe(k) }} />
        <div className={stil.kraftmarke} style={{ bottom: '33.3%' }} />
        <div className={stil.kraftmarke} style={{ bottom: '66.6%' }} />
      </div>
    </>
  );
}
