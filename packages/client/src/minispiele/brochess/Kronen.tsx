import { useState } from 'react';

import { tf } from '../../i18n/einsetzen';
import stil from './BroChess.module.css';
import type { DreiSchachSicht, Farbe } from './sicht';

/**
 * Drei-Schach: die „Leben" eines Spielers als Kronen neben seinem Namen.
 * Jedes Schach, das er EINSTECKT, kostet eine Krone — sie wird grau und
 * faellt ab. Gerechnet wird nur Ziel minus gegebene Schachs des Gegners;
 * beides steht in der Sicht, die Regel selbst bleibt im Modul.
 *
 * Fallen darf eine Krone nur, wenn sie verloren geht, WAEHREND man zusieht.
 * Eine CSS-Animation laeuft auch beim ersten Zeichnen; an `kroneWeg` allein
 * gehaengt, fielen laengst verlorene Kronen bei jedem Neuladen, spaeten
 * Beitritt und Zuschauer noch einmal. Darum merkt sich die Leiste den vorigen
 * Stand und gibt `kroneFaellt` nur den Kronen, die seither dazukamen.
 */
export function Kronen({ drei, farbe }: { drei: DreiSchachSicht; farbe: Farbe }): React.JSX.Element {
  const eingesteckt = Math.min(drei.ziel, drei.gegeben[farbe === 'w' ? 'b' : 'w']);
  const rest = drei.ziel - eingesteckt;
  // `restVorher`: so viele Kronen standen vor dem letzten Schach. Beim ersten
  // Zeichnen gleich `rest` — dann faellt nichts. Im Zustand statt in einem Ref,
  // damit ein Serverfunk mitten in der Animation sie nicht abbricht.
  const [stand, setStand] = useState({ farbe, rest, restVorher: rest });
  if (stand.farbe !== farbe || stand.rest !== rest) {
    // Andere Farbe heisst anderer Spieler: dessen Stand ist kein Verlust.
    setStand({ farbe, rest, restVorher: stand.farbe === farbe ? stand.rest : rest });
  }
  const klasse = (i: number): string => {
    if (i < rest) return stil.krone!;
    return `${stil.krone} ${stil.kroneWeg}${i < stand.restVorher ? ` ${stil.kroneFaellt}` : ''}`;
  };
  return (
    <span className={stil.kronen} role="img" aria-label={tf('brochess.dreiSchach.lebenAria', { rest, ziel: drei.ziel })}>
      {Array.from({ length: drei.ziel }, (_, i) => (
        // Von rechts verlieren: Die vorderen Kronen bleiben am laengsten stehen.
        <svg key={i} viewBox="0 0 24 24" aria-hidden="true" className={klasse(i)}>
          <path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z" />
        </svg>
      ))}
    </span>
  );
}
