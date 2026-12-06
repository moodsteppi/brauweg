/**
 * Die Item-Bilder für Fach und Knopf, gezeichnet nach dem Konzeptbild
 * (`entwuerfe/kartrennen/roh/c-kart-items.png`). Vorher standen dort Emojis
 * — die sehen auf jedem Gerät anders aus, und ⚪ für einen Schneeball oder 🛢️
 * für einen Ölfleck trafen das Spiel nicht (Robin, 06.12.: „die Power-ups
 * sehen auch noch nicht so gut aus").
 *
 * Als SVG im Code statt als Bilddatei: Bilder werden hier bestellt
 * (CLAUDE.md Regel 5), und bis dahin soll kein `<img>` auf eine Datei zeigen,
 * die es nicht gibt. Die Formen sind schlicht genug, um bei 40 px zu lesen.
 */

import { useId } from 'react';

import type { Item } from './items';

/** Welche Zeichnung zu welchem Item gehört; die Dreierpacks zeigen dasselbe Bild, die Zahl steht daneben. */
type Motiv = 'fisch' | 'schneeball' | 'oel' | 'eisring' | 'qualle' | 'wolke' | 'sturm';

const MOTIV: Record<Item, Motiv> = {
  fisch: 'fisch',
  fisch3: 'fisch',
  schneeball: 'schneeball',
  schneeball3: 'schneeball',
  oel: 'oel',
  eisring: 'eisring',
  qualle: 'qualle',
  wolke: 'wolke',
  sturm: 'sturm',
};

/** `useId` liefert Doppelpunkte; in `url(#…)` brechen die manche Browser. */
function useKennung(): (name: string) => { id: string; url: string } {
  const basis = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (name) => ({ id: `${basis}${name}`, url: `url(#${basis}${name})` });
}

function Fisch(): React.JSX.Element {
  const k = useKennung();
  const gold = k('gold');
  const flamme = k('flamme');
  return (
    <>
      <defs>
        <linearGradient id={gold.id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe48a" />
          <stop offset="0.5" stopColor="#f2b51e" />
          <stop offset="1" stopColor="#b8730c" />
        </linearGradient>
        <linearGradient id={flamme.id} x1="1" y1="0" x2="0" y2="0">
          <stop offset="0" stopColor="#fff3a0" />
          <stop offset="0.45" stopColor="#ffb02e" />
          <stop offset="1" stopColor="#ff5a1f" stopOpacity="0.2" />
        </linearGradient>
      </defs>
      {/* Flamme aus dem Düsenrohr */}
      <path d="M20 32 C14 25 8 26 2 22 C6 29 4 31 1 33 C6 34 8 37 3 42 C10 39 14 40 20 34 Z" fill={flamme.url} />
      {/* Düse */}
      <rect x="17" y="25" width="9" height="15" rx="3" fill="#c8892a" stroke="#7a4a10" strokeWidth="1.2" />
      {/* Körper */}
      <path d="M24 32 C26 20 42 16 54 24 C59 27 61 30 61 32 C61 34 59 37 54 40 C42 48 26 44 24 32 Z" fill={gold.url} stroke="#8a5a0c" strokeWidth="1.4" />
      {/* Rücken- und Bauchflosse */}
      <path d="M36 21 C38 13 45 12 48 15 C45 17 43 19 42 21 Z" fill="#f6c443" stroke="#8a5a0c" strokeWidth="1.2" />
      <path d="M38 43 C39 49 44 51 47 49 C44 47 43 45 43 43 Z" fill="#e7a520" stroke="#8a5a0c" strokeWidth="1.2" />
      {/* Schuppenbögen */}
      <path d="M34 28 q3 4 0 8 M40 27 q3 5 0 10" fill="none" stroke="#b97a12" strokeWidth="1.3" strokeLinecap="round" />
      {/* Auge und Glanz */}
      <circle cx="51" cy="29" r="3.6" fill="#ffffff" />
      <circle cx="52" cy="29.3" r="2.2" fill="#1b1410" />
      <ellipse cx="38" cy="23" rx="7" ry="2" fill="#ffffff" opacity="0.55" />
    </>
  );
}

function Schneeball(): React.JSX.Element {
  const k = useKennung();
  const schnee = k('schnee');
  return (
    <>
      <defs>
        <radialGradient id={schnee.id} cx="0.38" cy="0.32" r="0.75">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.6" stopColor="#e4efff" />
          <stop offset="1" stopColor="#9fb8e8" />
        </radialGradient>
      </defs>
      <ellipse cx="32" cy="57" rx="18" ry="3.5" fill="#6d86c0" opacity="0.35" />
      <circle cx="32" cy="32" r="22" fill={schnee.url} stroke="#a9bfe9" strokeWidth="1.2" />
      {/* Klumpige Oberfläche: ein paar hellere Buckel */}
      {[
        [24, 22, 6],
        [38, 20, 5],
        [44, 32, 5.5],
        [27, 37, 6],
        [37, 44, 5],
      ].map(([x, y, r]) => (
        <circle key={`${x}${y}`} cx={x} cy={y} r={r} fill="#ffffff" opacity="0.55" />
      ))}
      <circle cx="11" cy="52" r="2.5" fill="#dfeaff" />
      <circle cx="54" cy="54" r="2" fill="#dfeaff" />
    </>
  );
}

function Oel(): React.JSX.Element {
  const k = useKennung();
  const rot = k('rot');
  return (
    <>
      <defs>
        <linearGradient id={rot.id} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#9e1c12" />
          <stop offset="0.45" stopColor="#e3412c" />
          <stop offset="1" stopColor="#a61f14" />
        </linearGradient>
      </defs>
      {/* Pfütze */}
      <ellipse cx="44" cy="55" rx="15" ry="5" fill="#1a1414" />
      <ellipse cx="41" cy="53.5" rx="6" ry="1.4" fill="#ffffff" opacity="0.35" />
      {/* Kanne, leicht gekippt */}
      <g transform="rotate(-14 24 38)">
        <rect x="10" y="26" width="26" height="28" rx="5" fill={rot.url} stroke="#5e0f08" strokeWidth="1.4" />
        <rect x="10" y="35" width="26" height="7" fill="#f6efe6" />
        <path d="M14 26 C14 16 30 16 30 26" fill="none" stroke="#b62a1a" strokeWidth="4" strokeLinecap="round" />
        {/* Ausguss */}
        <path d="M34 30 L52 22" stroke="#aab1b8" strokeWidth="4" strokeLinecap="round" />
        <circle cx="52" cy="22" r="2.4" fill="#7d858c" />
      </g>
      {/* Tropfen */}
      <path d="M50 30 C48 34 47 36 49 38 C51 39 53 37 52 34 Z" fill="#1a1414" />
    </>
  );
}

function Eisring(): React.JSX.Element {
  const k = useKennung();
  const eis = k('eis');
  // Zehn Kristalle im Kreis, abwechselnd groß und klein.
  const kristalle = Array.from({ length: 10 }, (_, i) => {
    const w = (i / 10) * Math.PI * 2;
    const lang = i % 2 === 0 ? 11 : 8;
    return { x: 32 + Math.cos(w) * 19, y: 32 + Math.sin(w) * 19, grad: (w * 180) / Math.PI + 90, lang };
  });
  return (
    <>
      <defs>
        <linearGradient id={eis.id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.5" stopColor="#a9dcff" />
          <stop offset="1" stopColor="#3f9ef2" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="19" fill="none" stroke="#bfe6ff" strokeWidth="5" opacity="0.6" />
      {kristalle.map((c) => (
        <polygon
          key={c.grad}
          transform={`translate(${c.x} ${c.y}) rotate(${c.grad})`}
          points={`0,${-c.lang} 4.5,${-c.lang * 0.35} 4.5,${c.lang * 0.5} 0,${c.lang * 0.8} -4.5,${c.lang * 0.5} -4.5,${-c.lang * 0.35}`}
          fill={eis.url}
          stroke="#2f86d6"
          strokeWidth="1"
        />
      ))}
    </>
  );
}

function Qualle(): React.JSX.Element {
  const k = useKennung();
  const glocke = k('glocke');
  return (
    <>
      <defs>
        <radialGradient id={glocke.id} cx="0.4" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#ffd4f6" />
          <stop offset="0.55" stopColor="#f07ad8" />
          <stop offset="1" stopColor="#a83bd0" />
        </radialGradient>
      </defs>
      {/* Lunte mit Funken */}
      <path d="M38 13 C41 8 45 8 47 5" fill="none" stroke="#5a3a22" strokeWidth="2" strokeLinecap="round" />
      <path d="M47 5 l2 -3 M47 5 l3.5 0 M47 5 l2 3 M47 5 l-1 -3.5" stroke="#ffcf3a" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="47" cy="5" r="1.8" fill="#fff6b0" />
      {/* Fangarme */}
      {[16, 24, 32, 40, 48].map((x, i) => (
        <path
          key={x}
          d={`M${x} 36 C${x - 3} 44 ${x + 3} 48 ${x - 1 + (i % 2) * 2} 58`}
          fill="none"
          stroke="#e46cd0"
          strokeWidth="4"
          strokeLinecap="round"
          opacity="0.9"
        />
      ))}
      {/* Glocke */}
      <path d="M10 37 C10 20 20 12 32 12 C44 12 54 20 54 37 C48 40 44 36 40 39 C36 36 28 36 24 39 C20 36 16 40 10 37 Z" fill={glocke.url} stroke="#9a2fa8" strokeWidth="1.2" />
      <ellipse cx="25" cy="21" rx="7" ry="3.5" fill="#ffffff" opacity="0.6" />
    </>
  );
}

function Wolke(): React.JSX.Element {
  const k = useKennung();
  const grau = k('grau');
  const tropfen = k('tropfen');
  return (
    <>
      <defs>
        <linearGradient id={grau.id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#9aa9c2" />
        </linearGradient>
        <linearGradient id={tropfen.id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#bfe8ff" />
          <stop offset="1" stopColor="#2f8fe8" />
        </linearGradient>
      </defs>
      {[
        [20, 44],
        [32, 49],
        [44, 44],
        [26, 56],
        [39, 58],
      ].map(([x, y]) => (
        <path key={`${x}${y}`} d={`M${x} ${y - 6} C${x - 3} ${y - 1} ${x - 3} ${y + 2} ${x} ${y + 2} C${x + 3} ${y + 2} ${x + 3} ${y - 1} ${x} ${y - 6} Z`} fill={tropfen.url} />
      ))}
      <path d="M12 38 C4 38 4 26 13 26 C13 16 26 12 31 20 C35 10 52 12 51 25 C60 25 61 38 52 38 Z" fill={grau.url} stroke="#8796b2" strokeWidth="1.3" />
    </>
  );
}

function Sturm(): React.JSX.Element {
  const k = useKennung();
  const wirbel = k('wirbel');
  return (
    <>
      <defs>
        <linearGradient id={wirbel.id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e9fbff" />
          <stop offset="1" stopColor="#3fb7e8" />
        </linearGradient>
      </defs>
      {/* Ein Wirbel aus drei Bögen, nach unten enger — die Windhose der Sturmflosse. */}
      <path d="M8 14 C8 6 56 6 56 14 C56 22 8 22 8 14 Z" fill="none" stroke={wirbel.url} strokeWidth="5" strokeLinecap="round" />
      <path d="M14 28 C14 21 50 21 50 28 C50 35 14 35 14 28" fill="none" stroke={wirbel.url} strokeWidth="5" strokeLinecap="round" />
      <path d="M21 41 C21 35 43 35 43 41 C43 47 21 47 21 41" fill="none" stroke={wirbel.url} strokeWidth="4.5" strokeLinecap="round" />
      <path d="M28 52 C28 49 38 49 37 53 C36 57 30 57 31 60" fill="none" stroke={wirbel.url} strokeWidth="4" strokeLinecap="round" />
      {/* Die Flosse oben drauf */}
      <path d="M36 5 C40 -1 50 0 52 3 C47 3 44 5 42 8 Z" fill="#2f6fc0" />
    </>
  );
}

const ZEICHNUNG: Record<Motiv, () => React.JSX.Element> = {
  fisch: Fisch,
  schneeball: Schneeball,
  oel: Oel,
  eisring: Eisring,
  qualle: Qualle,
  wolke: Wolke,
  sturm: Sturm,
};

/** Ein Item als Bild; `gross` ist die Kantenlänge in Pixeln. */
export function ItemBild({ item, gross }: { item: Item; gross: number }): React.JSX.Element {
  const Zeichnung = ZEICHNUNG[MOTIV[item]];
  return (
    <svg viewBox="0 0 64 64" width={gross} height={gross} aria-hidden="true" style={{ display: 'block', filter: 'drop-shadow(0 2px 2px rgba(0,0,0,0.35))' }}>
      <Zeichnung />
    </svg>
  );
}
