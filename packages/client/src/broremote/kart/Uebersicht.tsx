/**
 * Das freie vierte Feld bei drei Fahrern: Streckenkarte und Rangliste. Es
 * zeichnet nur SVG und Text; eine vierte Kamera kostete den Gastgeber ein
 * ganzes Bild Rechenzeit mehr.
 */

import { MiniKarte } from '../../minispiele/kart/MiniKarte';
import type { Rennen } from '../../minispiele/kart/rennen';
import { zeitText } from '../../minispiele/kart/Rennbild';
import stil from './arena.module.css';

export function Uebersicht({ rennen, platz, sitze, schmal, hoch, ort }: {
  rennen: Rennen; platz: readonly number[]; sitze: readonly number[]; schmal: boolean; hoch: boolean; ort: React.CSSProperties;
}): React.JSX.Element {
  const reihe = rennen.fahrer.map((f, i) => ({ f, i, platz: platz[i]! })).sort((a, b) => a.platz - b.platz);
  return (
    <div className={stil.uebersicht} style={ort} data-schmal={schmal ? '' : undefined} data-hoch={hoch ? '' : undefined}>
      <MiniKarte strecke={rennen.strecke} rennen={rennen} gross={sitze} klasse={stil.karte} />
      <ol className={stil.rang}>
        {reihe.map(({ f, i, platz: n }) => (
          <li key={i} data-bot={sitze.includes(i) ? undefined : ''}>
            <b>{n}.</b>
            <span className={stil.punkt} style={{ background: f.farbe }} />
            <span className={stil.name}>{f.name}</span>
            {f.kart.ziel !== null && <em>{zeitText(f.kart.ziel)}</em>}
          </li>
        ))}
      </ol>
    </div>
  );
}
