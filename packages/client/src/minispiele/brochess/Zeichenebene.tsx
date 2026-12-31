import stil from './BroChess.module.css';
import type { Farbe } from './sicht';
import { type Pfeil, SCHAFT_BREITE, pfeilForm } from './zeichnung';

/**
 * Die eigenen Pfeile ueber dem Brett (zeichnung.ts).
 *
 * Eine einzige SVG-Flaeche in Feldeinheiten (8 × 8) statt Elementen in Pixeln:
 * Sie waechst mit dem Brett, kennt den PC-Zoom nicht und muss bei einer
 * Groessenaenderung nichts nachmessen. Sie liegt UEBER den Figuren — ein Pfeil
 * zeigt auf eine Figur, er verschwindet nicht hinter ihr — und nimmt keinen
 * Zeiger an: Geklickt und gezogen wird weiter am Brett darunter.
 *
 * Die Feldmarkierungen stehen nicht hier, sondern als Klasse am Feld
 * (`markiert_<farbe>`): Sie gehoeren UNTER die Figur.
 */
export function Zeichenebene({
  pfeile,
  entwurf,
  unten,
}: {
  pfeile: readonly Pfeil[];
  /** Pfeil, der gerade gezogen wird — blasser, bis die Taste loslaesst. */
  entwurf: Pfeil | null;
  unten: Farbe | null;
}): React.JSX.Element | null {
  if (pfeile.length === 0 && !entwurf) return null;
  const male = (pfeil: Pfeil, blass: boolean): React.JSX.Element => {
    const { schaft, spitze } = pfeilForm(pfeil.von, pfeil.nach, unten);
    return (
      <g
        key={`${blass ? 'entwurf' : 'pfeil'}:${pfeil.von}${pfeil.nach}`}
        className={`${stil.pfeil} ${stil[`pfeil_${pfeil.farbe}`] ?? ''}${blass ? ` ${stil.pfeilEntwurf}` : ''}`}
        data-pfeil={`${pfeil.von}${pfeil.nach}`}
        data-farbe={pfeil.farbe}
      >
        <path d={schaft} strokeWidth={SCHAFT_BREITE} />
        <polygon points={spitze} />
      </g>
    );
  };
  return (
    <svg className={stil.zeichenebene} viewBox="0 0 8 8" aria-hidden="true">
      {pfeile.map((p) => male(p, false))}
      {entwurf && male(entwurf, true)}
    </svg>
  );
}
