/**
 * Die Bilder von DreckBro.
 *
 * Seit dem 30.11.2026 gemalt (Bestellung: docs/ASSETS-DRECKBRO.md, Originale
 * in brauweg-art/kartentisch/dreckbro): derselbe Pinguin in drei Dreckstufen,
 * ein Iglu-Bogen als eigene Ebene dahinter und acht Kartenmotive. Die
 * Schnittstelle ist dieselbe wie bei den SVG-Platzhaltern davor — Brett und
 * Probeseite merken vom Tausch nichts.
 *
 * Die drei Stufen muss man auf einen Blick unterscheiden koennen, auch klein
 * am Handy: sauber und genervt, ein paar Kleckse, ganz im Schlamm und gluecklich.
 */

import './bilder.css';
import type { KartenArt } from './sicht';

const ORDNER = '/kartentisch/dreckbro';

/** Ein Pinguin in seiner Dreckstufe (`dreck` 0 bis 2), wahlweise im Iglu-Tor. */
export function PinguinBild({ dreck, iglu, tuer, ableiter }: { dreck: number; iglu: boolean; tuer?: boolean; ableiter?: boolean }): React.JSX.Element {
  const stufe = Math.max(0, Math.min(2, dreck));
  return (
    <span className="db-figur" data-dreck={stufe} aria-hidden="true">
      <img className="db-figur-pinguin" src={`${ORDNER}/pinguin-${stufe}.webp`} alt="" draggable={false} />
      {iglu && <img className="db-figur-iglu" src={`${ORDNER}/${ableiter ? 'karte-ableiter' : 'iglu'}.webp`} alt="" draggable={false} />}
      {tuer && <img className="db-figur-tuer" src={`${ORDNER}/karte-iglutuer.webp`} alt="" draggable={false} />}
    </span>
  );
}

/** Das Motiv in der Mitte einer Spielkarte (Name und Regeltext setzt die Karte). */
export function KartenMotiv({ art }: { art: KartenArt }): React.JSX.Element {
  return <img className="db-motiv" src={`${ORDNER}/karte-${art}.webp`} alt="" draggable={false} />;
}

/** Die Rueckseite fuer den Stapel: Schneeflocke mit Schlammspritzer. */
export function KartenRuecken(): React.JSX.Element {
  return <img className="db-motiv" src={`${ORDNER}/karte-ruecken.webp`} alt="" draggable={false} />;
}
