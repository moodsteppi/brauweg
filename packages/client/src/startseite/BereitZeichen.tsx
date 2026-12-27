/**
 * Die gezeichneten Zeichen fürs Bereitmelden (Tom, 27.12.2026: der Haken war
 * ein kleiner grüner Punkt am Namen). Holzring, Goldmünze, Haken — als SVG,
 * damit es kein Bild zu laden gibt und auf jedem Gerät gleich aussieht.
 */

/** Verläufe stehen je Zeichen mit eigenem Namen: Zwei gleiche `id` in einem Dokument gewinnt die erste, auch wenn sie unsichtbar ist. */
export function Haken({ kennung = 'h' }: { kennung?: string }): React.JSX.Element {
  return (
    <svg className="sg-haken" viewBox="0 0 40 40" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`sg-gold-${kennung}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff2ae" />
          <stop offset="0.5" stopColor="#f5c02e" />
          <stop offset="1" stopColor="#c57d0c" />
        </linearGradient>
      </defs>
      <circle cx="20" cy="20" r="18.5" fill="#5a3418" stroke="#2a1608" strokeWidth="2" />
      <circle cx="20" cy="20" r="14.5" fill={`url(#sg-gold-${kennung})`} stroke="#8a5a12" strokeWidth="1.5" />
      <path d="M12.5 20.5l5.2 5.4L28 14.6" fill="none" stroke="#7a4a0a" strokeWidth="6.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12.5 20.5l5.2 5.4L28 14.6" fill="none" stroke="#fffdf2" strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Noch offen: ein leerer Holzring mit drei Punkten — „fehlt noch“, ohne den Pinguin grau zu machen. */
function Offen(): React.JSX.Element {
  return (
    <svg className="sg-offen" viewBox="0 0 40 40" aria-hidden="true" focusable="false">
      <circle cx="20" cy="20" r="16" fill="rgba(46,29,16,0.82)" stroke="#d9a64a" strokeWidth="2.5" strokeDasharray="6 4.05" />
      <g fill="#ffe9b0">
        <circle cx="13" cy="20" r="2.6" />
        <circle cx="20" cy="20" r="2.6" />
        <circle cx="27" cy="20" r="2.6" />
      </g>
    </svg>
  );
}

export function BereitAbzeichen({ bereit, kennung, text }: { bereit: boolean; kennung: string; text: string }): React.JSX.Element {
  return (
    // `key`: Beim Wechsel entsteht das Element neu, damit das Einrasten wieder abläuft.
    <span key={String(bereit)} className="sg-abzeichen" data-bereit={bereit || undefined} role="img" aria-label={text}>
      {bereit ? <Haken kennung={kennung} /> : <Offen />}
      {bereit && (
        <svg className="sg-funkeln" viewBox="0 0 60 60" aria-hidden="true" focusable="false">
          {[[9, 14], [50, 10], [53, 44], [8, 46], [31, 3]].map(([x, y]) => (
            <path key={`${x}-${y}`} d={`M${x} ${y! - 6}l1.6 4.4 4.4 1.6-4.4 1.6-1.6 4.4-1.6-4.4-4.4-1.6 4.4-1.6z`} fill="#fff3b0" />
          ))}
        </svg>
      )}
    </span>
  );
}
