/**
 * Die Einblendungen der Lobby als Sprechblase (Tom, 27.12.2026, Entwurf 3):
 * Geht es um jemanden, kommt die Blase aus seinem Pinguin, mit Name groß und
 * Text darunter; alles andere steht im selben Stil ohne Spitze oben in der
 * Mitte. Der Text passt immer in zwei Zeilen — vorher passte er oft nicht.
 */

import { useLayoutEffect, useRef } from 'react';

export type MeldungsArt = 'beigetreten' | 'bereit' | 'hinweis';

function Zeichen({ art }: { art: MeldungsArt }): React.JSX.Element {
  return (
    <svg className="sg-sprech-zeichen" viewBox="0 0 40 40" aria-hidden="true" focusable="false">
      <circle cx="20" cy="20" r="18" fill={art === 'bereit' ? '#2fae5f' : '#f5c02e'} stroke="#fff6e3" strokeWidth="3" />
      {art === 'bereit' && <path d="M11 21l6 6 12-13" fill="none" stroke="#fff" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />}
      {art === 'beigetreten' && <path d="M20 11v18M11 20h18" stroke="#5a3418" strokeWidth="5.5" strokeLinecap="round" />}
      {art === 'hinweis' && <path d="M20 11v11M20 29v.5" stroke="#5a3418" strokeWidth="5.5" strokeLinecap="round" />}
    </svg>
  );
}

/** Schrift Punkt für Punkt kleiner, bis die Zeile passt; erst danach greift „…“. */
function einpassen(el: HTMLElement | null, mindestens: number): void {
  if (!el) return;
  el.style.fontSize = '';
  let groesse = parseFloat(getComputedStyle(el).fontSize);
  while (el.scrollWidth > el.clientWidth && groesse > mindestens) {
    groesse -= 1;
    el.style.fontSize = `${groesse}px`;
  }
}

export function Sprechblase({
  art,
  name,
  text,
  stil,
  eng = false,
}: {
  /** Kein Platz über den Köpfen: ohne Spitze oben in der Mitte. */
  eng?: boolean;
  art: MeldungsArt;
  name: string;
  text: string;
  /** Lage über dem Pinguin; `--spitze` sagt, wo die Spitze sitzt. */
  stil: React.CSSProperties;
}): React.JSX.Element {
  const oben = useRef<HTMLElement>(null);
  const unten = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    einpassen(oben.current, 15);
    einpassen(unten.current, 13);
  }, [name, text, stil.width]);
  return (
    <div className="sg-sprech" data-eng={eng || undefined} style={stil}>
      <Zeichen art={art} />
      <span className="sg-sprech-text">
        <strong ref={oben}>{name}</strong>{' '}
        <span ref={unten}>{text}</span>
      </span>
    </div>
  );
}

export function Kopfmeldung({ text, platzhalter }: { text: string; platzhalter?: boolean }): React.JSX.Element {
  return (
    // Ein Link, den man abschreiben muss, wird nie gekürzt.
    <div className="sg-meldung" data-link={text.includes('://') || undefined} style={platzhalter ? { visibility: 'hidden' } : undefined}>
      <Zeichen art="hinweis" />
      <span>{text}</span>
    </div>
  );
}
