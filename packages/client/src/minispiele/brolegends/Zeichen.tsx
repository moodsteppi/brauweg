/**
 * BroLegends: die Zeichen des Spiels — selbst gezeichnet, als SVG.
 *
 * **Keine Emojis in diesem Spiel** (Tom, 08.12.2026): Sie sehen auf jedem Gerät anders aus und passen nicht zum
 * Rest. Jedes Bildchen — Fähigkeit, Ausrüstung, Münze, Knopf — steht hier als Zeichnung in einem Feld von
 * 24 × 24. Braucht es ein gemaltes Bild statt einer Strichzeichnung: bestellen (CLAUDE.md), nicht ein Emoji
 * nehmen. `kern/zeichen.test.ts` wacht darüber.
 *
 * Gezeichnet wird in der Schriftfarbe (`currentColor`); `farbe` setzt sie. Die Größe folgt der Schriftgröße (1em).
 */

const F = { fill: 'currentColor', stroke: 'none' } as const;

const BILDER: Record<string, React.ReactNode> = {
  // ---- Fähigkeiten ----
  zap: <polygon {...F} points="13.5,1.5 4,13.5 10.5,13.5 8.5,22.5 20,9.5 13,9.5" />,
  feuerfeld: (
    <>
      <path {...F} d="M12 2c.8 3.6 5 5.2 5 10a5 5 0 0 1-10 0c0-1.9.9-3.1 1.9-4.1.2 1.5.9 2.3 1.7 2.5C10.2 7.6 11 4.8 12 2z" />
      <path d="M3.5 21h17" />
    </>
  ),
  eisloch: (
    <>
      <ellipse cx="12" cy="14" rx="9.5" ry="5.5" />
      <ellipse {...F} cx="12" cy="14.5" rx="6" ry="3" />
      <path d="M12 2v6M9.5 5.5 12 8l2.5-2.5" />
    </>
  ),
  schneeball: (
    <>
      <circle {...F} cx="15" cy="12" r="6.5" />
      <path d="M2 7.5h5M1 12h5M2 16.5h5" />
    </>
  ),
  flossenhieb: (
    <>
      <path d="M12 3.5a8.5 8.5 0 1 1-8.2 6.3" strokeWidth="2.6" />
      <polygon {...F} points="1,12.5 4.2,5.5 8,11.5" />
      <circle {...F} cx="12" cy="12" r="2.4" />
    </>
  ),
  blitz: (
    <>
      <path {...F} d="M6.5 11.5a4 4 0 0 1 .6-7.9 5.2 5.2 0 0 1 9.7.6 3.7 3.7 0 0 1 .4 7.3z" />
      <polygon {...F} points="12.5,12.5 8,18 11,18 9.5,23 15.5,16 12.5,16 14,12.5" />
    </>
  ),
  eiswand: (
    <>
      <rect x="2.5" y="4.5" width="8.5" height="5" rx="1" />
      <rect x="13" y="4.5" width="8.5" height="5" rx="1" />
      <rect x="7" y="11" width="10" height="5" rx="1" />
      <rect x="2.5" y="17.5" width="8.5" height="4" rx="1" />
      <rect x="13" y="17.5" width="8.5" height="4" rx="1" />
    </>
  ),
  frostschock: (
    <>
      <path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7" />
      <path d="M9.5 3.5 12 6l2.5-2.5M9.5 20.5 12 18l2.5 2.5M3.2 10.4l3.4-.9-.9-3.4M20.8 13.6l-3.4.9.9 3.4M3.2 13.6l3.4.9-.9 3.4M20.8 10.4l-3.4-.9.9-3.4" strokeWidth="1.6" />
    </>
  ),
  maulsperre: (
    <>
      <path d="M4 4.5h16a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-7l-5 4.5v-4.5H4A1.5 1.5 0 0 1 2.5 15V6A1.5 1.5 0 0 1 4 4.5z" />
      <path d="m9 7.5 6 6M15 7.5l-6 6" strokeWidth="2.4" />
    </>
  ),
  spiegeleis: (
    <>
      <path d="M12 2.5 20 5.5v6c0 4.8-3.3 8.6-8 10.3-4.7-1.7-8-5.5-8-10.3v-6z" />
      <path d="M8 9.5 13.5 6M8 14l8-5.5" strokeWidth="1.8" />
    </>
  ),
  rutscher: (
    <>
      <ellipse {...F} cx="11.5" cy="15" rx="8" ry="4.2" />
      <circle {...F} cx="19.5" cy="10.5" r="3.2" />
      <polygon {...F} points="22,10 24,11.5 21.5,12.5" />
      <path d="M1 9.5h5M2 5.5h4M1 20.5h20" strokeWidth="1.8" />
    </>
  ),
  brocken: (
    <>
      <polygon {...F} points="9,9 16.5,7.5 21.5,13 19.5,20 11,21.5 6,16" />
      <path d="M2.5 2.5 7 7M8 1.5l3 3.5M1.5 8l3.5 3" />
    </>
  ),
  lawine: (
    <>
      <path d="M1.5 21 9.5 5l4.5 8 2.5-3.5L22.5 21z" />
      <circle {...F} cx="7" cy="18" r="2.2" />
      <circle {...F} cx="12.5" cy="18.5" r="1.7" />
      <circle {...F} cx="17" cy="18.2" r="2" />
    </>
  ),
  kaiser: (
    <>
      <path {...F} d="M3.5 17.5 2 6.5l5.5 4.5L12 3l4.5 8L22 6.5l-1.5 11z" />
      <path d="M4 21h16" strokeWidth="2.4" />
    </>
  ),
  harpune: (
    <>
      <path d="M3 21 16.5 7.5" strokeWidth="2.4" />
      <polygon {...F} points="22,2 12.5,5 19,11.5" />
      <path d="M3 21c-1-3 0-5 2.5-5.5M3 21c3 1 5 0 5.5-2.5" strokeWidth="1.6" />
    </>
  ),
  wirbel: <path d="M3 4.5h18M5 8.7h15M7.5 12.9h11M9.5 17.1h7M11 21.3h4" strokeWidth="2.6" />,

  // ---- Ausrüstung ----
  herz: <path {...F} d="M12 21.5S3 15.7 3 9.5a4.8 4.8 0 0 1 9-2.4 4.8 4.8 0 0 1 9 2.4c0 6.2-9 12-9 12z" />,
  klinge: (
    <>
      <path d="M20.5 3.5 8.5 15.5" strokeWidth="3" />
      <path d="M5 12l7 7M3.5 20.5 7 17" strokeWidth="2.4" />
    </>
  ),
  panzer: (
    <>
      <path d="M7 3l5 2 5-2 3.5 4.5-2.5 3V21H6V10.5l-2.5-3z" />
      <path d="M12 5v16M6 14h12" strokeWidth="1.5" />
    </>
  ),
  mantel: (
    <>
      <circle cx="12" cy="10.5" r="7.5" />
      <path d="M7 21.5h10M9 18.5l-1 3M15 18.5l1 3" />
      <path {...F} d="M12 6l1.2 3.3 3.3 1.2-3.3 1.2L12 15l-1.2-3.3-3.3-1.2 3.3-1.2z" />
    </>
  ),
  schuhe: <path {...F} d="M6.5 3h5.5v8.5l8 3.2c1 .400 1.5 1.2 1.5 2.3v3H3.5v-4.5l3-2z" />,
  stab: (
    <>
      <path d="M3.5 20.5 14 10" strokeWidth="2.6" />
      <path {...F} d="M17.5 1.5l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5z" />
    </>
  ),

  // ---- Knöpfe und Anzeigen ----
  schwerter: (
    <>
      <path d="M20.5 3.5 8 16M3.5 3.5 16 16" strokeWidth="2.6" />
      <path d="M5 13.5l5.5 5.5M19 13.5 13.5 19M3 21l3.5-3.5M21 21l-3.5-3.5" strokeWidth="2.2" />
    </>
  ),
  auge: (
    <>
      <path d="M1.5 12S5.5 5 12 5s10.5 7 10.5 7-4 7-10.5 7S1.5 12 1.5 12z" />
      <circle {...F} cx="12" cy="12" r="3.4" />
    </>
  ),
  drache: (
    <>
      <path {...F} d="M2.5 15 9 6.5l2 3L15.5 3l1 5.5 5.5 3.5-6 2-2 6-4.5-3.5z" />
      <circle cx="15" cy="11.5" r=".900" stroke="#0a1420" fill="#0a1420" />
    </>
  ),
  kraft: (
    <>
      <ellipse {...F} cx="12" cy="15.5" rx="5.5" ry="4.7" />
      <circle {...F} cx="5.5" cy="9" r="2.3" />
      <circle {...F} cx="12" cy="5.5" r="2.5" />
      <circle {...F} cx="18.5" cy="9" r="2.3" />
    </>
  ),
  blatt: (
    <>
      <path {...F} d="M4.5 19.5C4.5 9.5 10.5 4 20.5 4c0 10-5.5 15.5-16 15.5z" />
      <path d="M4 20.5 13 11" stroke="#0a1420" strokeWidth="1.4" />
    </>
  ),
  pokal: (
    <>
      <path {...F} d="M7 3h10v6.5a5 5 0 0 1-10 0z" />
      <path d="M7 5H3.5v2A3.5 3.5 0 0 0 7 10.5M17 5h3.5v2a3.5 3.5 0 0 1-3.5 3.5M12 14.5V19M7.5 21h9" />
    </>
  ),
  stick: (
    <>
      <circle cx="12" cy="12" r="9.5" />
      <circle {...F} cx="12" cy="12" r="4" />
    </>
  ),
  funken: (
    <>
      <path {...F} d="M10 2.5l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" />
      <path {...F} d="M18.5 14l1 3 3 1-3 1-1 3-1-3-3-1 3-1z" />
    </>
  ),
  hoch: <path d="M12 21V4M4.5 11.5 12 4l7.5 7.5" strokeWidth="2.6" />,
  weite: <path d="M2.5 12h19M7 7.5 2.5 12 7 16.5M17 7.5l4.5 4.5-4.5 4.5" />,
  zurueck: <path d="M8.5 5 3.5 10l5 5M3.5 10H14a6 6 0 0 1 0 12h-3" strokeWidth="2.4" />,
};

export type ZeichenName = string;

/** Die Münze hat eigene Farben: Gold mit dunklem Rand — sie soll überall gleich aussehen. */
function Muenze(): React.JSX.Element {
  return (
    <>
      <circle cx="12" cy="12" r="9.5" fill="#ffcf40" stroke="#a36a00" strokeWidth="2" />
      <circle cx="12" cy="12" r="5.5" fill="none" stroke="#a36a00" strokeWidth="1.6" />
      <path d="M12 8.5v7" stroke="#a36a00" strokeWidth="1.8" />
    </>
  );
}

export function Zeichen({ name, farbe, gross }: { name: ZeichenName; farbe?: string; gross?: number | string }): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      width={gross ?? '1em'}
      height={gross ?? '1em'}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      style={{ color: farbe, verticalAlign: '-0.14em', flex: 'none' }}
      data-zeichen={name}
    >
      {name === 'muenze' ? <Muenze /> : (BILDER[name] ?? <circle cx="12" cy="12" r="3" {...F} />)}
    </svg>
  );
}

/** Gibt es für diesen Namen eine Zeichnung? Für den Test: Jede Fähigkeit und jede Ware braucht eine. */
export const hatZeichen = (name: string): boolean => name === 'muenze' || name in BILDER;
