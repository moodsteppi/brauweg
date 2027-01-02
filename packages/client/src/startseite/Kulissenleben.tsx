import type { CSSProperties } from 'react';

import type { Kulisse } from './kulisse';
import { KARTONRAND, kulissenTeile, LOCH, type Teil } from './kulisse-teile';
import './kulissenleben.css';

/**
 * Das Leben in der Kulisse: Beim Golf dreht sich die Mühle, die Fahne weht, und
 * ab und zu rollt ein Ball ins Loch. Beim Schuhkarton wiegt sich das Alien über
 * dem Kartonrand, schaut sich um und blinzelt.
 *
 * Kleine Bilder, die CSS verschiebt und dreht (kulissenleben.css): ohne
 * JavaScript je Bild und ohne eine zweite WebGL-Fläche auf der Startseite.
 */
export function Kulissenleben({ kulisse }: { kulisse: Kulisse }): React.JSX.Element {
  const teile = kulissenTeile(kulisse);
  if (kulisse === 'golf') {
    const ball = teile.find((x) => x.name === 'ball')!.mass;
    const weg = { '--weit': `${(LOCH.x - ball.x - ball.b / 2).toFixed(2)}cqw`, '--hinauf': `${(LOCH.y - ball.y - ball.h + 0.5).toFixed(2)}cqw` } as CSSProperties;
    return <div className="kl" data-kulisse="golf" aria-hidden="true" style={weg}>{teile.map((x) => <Bild key={x.name} teil={x} />)}</div>;
  }
  const finger = (x: Teil): boolean => x.name.startsWith('finger');
  return (
    <div className="kl" data-kulisse="schuhkarton" aria-hidden="true">
      <div className="kl-alien" style={{ bottom: `${-KARTONRAND}cqw` }}>
        <div className="kl-heben">
          <div className="kl-wiegen">{teile.filter((x) => !finger(x)).map((x) => <Bild key={x.name} teil={x} ab={KARTONRAND} />)}</div>
        </div>
      </div>
      {teile.filter(finger).map((x) => <Bild key={x.name} teil={x} />)}
    </div>
  );
}

/**
 * `ab`: Höhe der Unterkante, an der das Bild hängt, wenn es nicht die der Bühne
 * ist. Ein Bildstreifen wird in seinem Fenster verschoben statt über
 * `background-position` umgeblättert: So macht auch das die Grafikkarte allein.
 */
function Bild({ teil: { name, bild, mass }, ab = 0 }: { teil: Teil; ab?: number }): React.JSX.Element {
  const ort = { left: `calc(50% + ${mass.x}cqw)`, top: `calc(100% + ${(mass.y - ab).toFixed(3)}cqw)`, width: `${mass.b}cqw`, height: `${mass.h}cqw` };
  const backgroundImage = `url(${bild})`;
  return mass.bilder
    ? <i className={`kl-${name}`} style={ort}><b style={{ width: `${100 * mass.bilder}%`, backgroundImage }} /></i>
    : <i className={`kl-${name}`} style={{ ...ort, backgroundImage }} />;
}
