/**
 * Die Kraftanzeige am rechten Rand: ein Messingrohr, das sich beim Ausholen
 * von unten füllt, daneben die Zahl (docs/GOLF-NEU-PLAN.md, Abschnitt 6).
 *
 * Die Farbe kommt aus `kraftfarbe` — derselben Tabelle wie der Kraftpfeil
 * des alten Golf. Die beiden Marken stehen bei einem und zwei Dritteln: Man
 * sieht, im wievielten Drittel man ist, ohne die Zahl zu lesen.
 *
 * Für Vorleser stumm: Die Kraft ändert sich mit jeder Fingerbewegung, und
 * eine vorgelesene Zahl je Bild wäre nur Lärm.
 */

import { kraftfarbe } from '../zeichnen';
import stil from './neu.module.css';

export function Kraftanzeige({ kraft, zieht }: { kraft: number; zieht: boolean }): React.JSX.Element {
  const k = Math.min(1, Math.max(0, kraft));
  return (
    <>
      <div className={stil.kraftzahl} data-an={zieht && k > 0 ? 'ja' : 'nein'} aria-hidden="true">
        {Math.round(k * 100)}
      </div>
      <div className={stil.kraft} data-an={zieht ? 'ja' : 'nein'} data-golf-kraft="" aria-hidden="true">
        <div className={stil.kraftfuellung} style={{ height: `${k * 100}%`, background: kraftfarbe(k) }} />
        <div className={stil.kraftmarke} style={{ bottom: '33.3%' }} />
        <div className={stil.kraftmarke} style={{ bottom: '66.6%' }} />
      </div>
    </>
  );
}
