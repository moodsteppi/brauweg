/**
 * BroLegends: die Zeichen des Spiels — selbst gezeichnet, als SVG.
 *
 * **Keine Emojis in diesem Spiel** (Tom, 08.12.2026): Sie sehen auf jedem Gerät anders aus und passen nicht zum
 * Rest. Jedes Bildchen — Fähigkeit, Ausrüstung, Münze, Knopf — steht hier als Zeichnung in einem Feld von
 * 24 × 24. Braucht es ein gemaltes Bild statt einer Strichzeichnung: bestellen (CLAUDE.md), nicht ein Emoji
 * nehmen. `kern/zeichen.test.ts` wacht darüber. Die gemalten Bilder aus `docs/brolegends-bildbestellung.md`
 * ersetzen diese Zeichnungen, sobald sie da sind (`Siegel.tsx`); bis dahin stehen sie hier als Platzhalter.
 *
 * Gezeichnet wird in der Schriftfarbe (`currentColor`); `farbe` setzt sie. Die Größe folgt der Schriftgröße (1em).
 */

const F = { fill: 'currentColor', stroke: 'none' } as const;

const BILDER: Record<string, React.ReactNode> = {
  // ---- Übersicht ----
  turm: (
    <>
      <path {...F} d="M6.5 22V10h11v12z" />
      <path {...F} d="M5 9.5V3.5h3V6h2.5V3.5h3V6H16V3.5h3v6z" />
      <path d="M10.5 22v-4.5a1.5 1.5 0 0 1 3 0V22" stroke="#0b1a2a" />
    </>
  ),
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

  // ---- Fähigkeiten im Draft (kern/elemente.ts, seit 14.12.2026) ----
  feuerball: (
    <>
      <circle {...F} cx="15" cy="9" r="6" />
      <path d="M10.5 13.5 3 21M9 9.5 2.5 12.5M14.5 15 11.5 21.5" />
      <circle cx="16.5" cy="7.5" r="1.8" fill="#0a1420" stroke="none" opacity=".35" />
    </>
  ),
  flammensprung: (
    <>
      <path d="M2.5 19C4.5 8 12 4 17 9" />
      <path d="M17.5 4 17 9l-5 .5" />
      <path {...F} d="M18 12c.5 2.4 3.5 3.4 3.5 6.5a3.5 3.5 0 0 1-7 0c0-1.3.6-2.1 1.3-2.8.1 1 .6 1.6 1.2 1.7-.2-2 .3-3.9 1-5.4z" />
    </>
  ),
  meteor: (
    <>
      <circle {...F} cx="16" cy="16" r="6" />
      <path d="M11.5 11.5 2.5 2.5M10 15 4 9M15 10 9 4" />
      <circle cx="14.2" cy="14.5" r="1.4" fill="#0a1420" stroke="none" opacity=".45" />
      <circle cx="18" cy="18" r="1" fill="#0a1420" stroke="none" opacity=".45" />
    </>
  ),
  blitzsprung: (
    <>
      <circle cx="4.5" cy="19" r="2.6" strokeWidth="1.6" strokeDasharray="2 2" />
      <path d="M7 16.5 10 13.5" strokeWidth="1.6" strokeDasharray="1.5 2" />
      <polygon {...F} points="16.5,1 10,11 14.5,11 12,20 21,7.5 16,7.5 19,1" />
    </>
  ),
  donnerspeer: (
    <>
      <path d="M3 21 15.5 8.5" strokeWidth="2.4" />
      <polygon {...F} points="22,2 12.5,5.5 18.5,11.5" />
      <path d="M4.5 12.5l3 1.2-1.3 2.8 3.3 1.5" strokeWidth="1.6" />
    </>
  ),
  felsspalt: (
    <>
      <path d="M1.5 15h21" />
      <path d="M12 15l-2 3 3 2-1.5 2.5" strokeWidth="1.8" />
      <polygon {...F} points="3.5,14 6,7 8.5,14" />
      <polygon {...F} points="9.5,14 12.5,2.5 15.5,14" />
      <polygon {...F} points="16.5,14 19,8.5 21.5,14" />
    </>
  ),
  wurzelgriff: (
    <>
      <path d="M12 22v-9M12 13c0-4-3-6-6.5-6M12 13c0-4 3-6 6.5-6M12 17c-3 0-5.5-1.5-7-4.5M12 17c3 0 5.5-1.5 7-4.5" />
      <path d="M5.5 7C4.5 5 5 3.5 6.5 2M18.5 7c1-2 .5-3.5-1-5" strokeWidth="1.6" />
    </>
  ),
  steinhaut: (
    <>
      <path {...F} d="M12 2.5 20 5.5v6c0 4.8-3.3 8.6-8 10.3-4.7-1.7-8-5.5-8-10.3v-6z" />
      <path d="M4.5 10h15M12 4.5V10M8 10v5.5M16 10v5.5M6.5 15.5h11" stroke="#0a1420" strokeWidth="1.3" />
    </>
  ),
  treibsand: (
    <>
      <ellipse cx="12" cy="15.5" rx="10" ry="5.5" />
      <path d="M7 15.5c0-2 2.2-3 5-3s5 1 5 3-2.2 2.5-4.5 2.5S9 17 9 15.5s1.5-1.5 3-1.5" strokeWidth="1.6" />
      <circle {...F} cx="5" cy="6" r="1.1" />
      <circle {...F} cx="9.5" cy="3.5" r="1.1" />
      <circle {...F} cx="15.5" cy="4.5" r="1.1" />
      <circle {...F} cx="19.5" cy="7.5" r="1.1" />
    </>
  ),

  // ---- Fähigkeiten aus der Zeit der Champions (bis 13.12.2026), im Draft nicht mehr im Angebot ----
  kopfnuss: (
    <>
      <path d="M3 21.5 12.5 9.5" strokeWidth="3.2" />
      <ellipse {...F} cx="15" cy="7.5" rx="4.2" ry="3" transform="rotate(-38 15 7.5)" />
      <path d="M19.5 2.5 21 1M21.5 6.5h2M17 1.5V.5" strokeWidth="1.7" />
    </>
  ),
  halsschwung: (
    <>
      <path d="M4 20.5C4 11.5 11 4.5 20 4.5" strokeWidth="3.2" />
      <circle {...F} cx="20" cy="4.8" r="2.9" />
      <path d="M9.5 21.5c1-5.5 5.5-10 11.5-11.5M15 21.5c.7-3 3-5.5 6.5-6.5" strokeWidth="1.5" />
    </>
  ),
  galopp: (
    <>
      <path d="M10 20.5V11a5 5 0 0 1 10 0v9.5" strokeWidth="3.4" />
      <path d="M1.5 7.5h4.5M1 12.5h5.5M2 17.5h4" strokeWidth="1.8" />
    </>
  ),
  stampfer: (
    <>
      <path {...F} d="M9 1.5h6V10l3.5 5h-13L9 10z" />
      <path d="M2 18.5h20M5.5 22h13" strokeWidth="2" />
      <path d="M3.5 14 2 11.5M20.5 14 22 11.5" strokeWidth="1.8" />
    </>
  ),

  bambussnack: (
    <>
      <path d="M8.5 22V3.5" strokeWidth="4.2" />
      <path d="M6 9.5h5M6 16h5" stroke="#0a1420" strokeWidth="1.4" />
      <path {...F} d="M11 8c2.5-3.5 6-4.5 10-3-1.5 3.5-5.5 4.8-10 3zM11 14.5c3-2 6-2 9 0-2 2.5-6 2.5-9 0z" />
    </>
  ),
  riesenpanda: (
    <>
      <path {...F} d="M7 5.5 6.5 1l3 2L12 .5 14.5 3l3-2-.5 4.5z" />
      <circle cx="5.5" cy="9.5" r="2.8" fill="#0a1420" />
      <circle cx="18.5" cy="9.5" r="2.8" fill="#0a1420" />
      <circle {...F} cx="12" cy="15" r="7.5" />
      <ellipse cx="9" cy="14" rx="1.9" ry="2.5" transform="rotate(20 9 14)" fill="#0a1420" stroke="none" />
      <ellipse cx="15" cy="14" rx="1.9" ry="2.5" transform="rotate(-20 15 14)" fill="#0a1420" stroke="none" />
      <ellipse cx="12" cy="18.2" rx="1.4" ry=".9" fill="#0a1420" stroke="none" />
    </>
  ),

  // Felshaken: Kette schräg nach oben, vorn ein Haken mit Spitze.
  haken: (
    <>
      <path d="M2.5 21.5 11 13" strokeWidth="2.4" strokeDasharray="2.2 2.4" />
      <path d="M11 13 16.5 7.5" strokeWidth="2.6" />
      <path d="M16.5 7.5c-3-1.5-3.5-5-1-6.5 2.5-1.5 6 .2 6.5 3.2.4 2.4-1 4.6-3.6 5.3" strokeWidth="2.4" />
      <polygon {...F} points="19.2,9.4 22.5,11.5 18.3,12.6" />
    </>
  ),
  // Entzünden: eine Flamme, die auf ein Ziel fällt (Ring unten).
  entzuenden: (
    <>
      <path {...F} d="M12 2c1 3.5 5.5 5.5 5.5 10.5A5.5 5.5 0 0 1 6.5 12.5c0-2.5 1.3-4 2.6-5.2.2 2 1 3 2.2 3.5C10.6 8 11 4.5 12 2z" />
      <ellipse cx="12" cy="20.5" rx="7.5" ry="2" strokeWidth="1.8" />
    </>
  ),
  // Wirbelsturm: ein Trichter aus Bögen, unten eng, oben weit.
  wirbelsturm: (
    <>
      <path d="M2.5 3.5c6 1.6 13 1.6 19 0" strokeWidth="2.4" />
      <path d="M4.5 8.2c4.8 1.4 10.2 1.4 15 0" strokeWidth="2.3" />
      <path d="M7 12.8c3.4 1.1 6.6 1.1 10 0" strokeWidth="2.2" />
      <path d="M9.3 17c1.8.8 3.6.8 5.4 0" strokeWidth="2.1" />
      <path d="M11.2 21c.6.4 1 .4 1.6 0" strokeWidth="2" />
    </>
  ),
  // ---- Dunkel (Toms neunte Runde, 14.12.2026) ----
  // Seelenstrahl: ein zuckender Strahl von der Hand zu einer kleinen Seele rechts oben.
  seelenstrahl: (
    <>
      <path d="M2.5 20.5 7 15l2 2 3.5-5 2 2 3-4.5" strokeWidth="2.4" />
      <path {...F} d="M18.5 2.5c2 0 3.5 1.5 3.5 3.4 0 1.6-.9 2.6-2 3.4l.5 2.2-1.8-1.1-1.8 1.1.5-2.2c-1.1-.8-2-1.8-2-3.4 0-1.9 1.5-3.4 3.1-3.4z" />
    </>
  ),
  // Fluch: ein Auge in einem Siegelkreis mit vier Zacken.
  fluch: (
    <>
      <circle cx="12" cy="12" r="9.5" strokeWidth="1.8" strokeDasharray="3 2" />
      <path d="M4.5 12c2-3.5 4.6-5 7.5-5s5.5 1.5 7.5 5c-2 3.5-4.6 5-7.5 5s-5.5-1.5-7.5-5z" strokeWidth="2" />
      <circle {...F} cx="12" cy="12" r="2.4" />
    </>
  ),
  // Schattenschritt: ein Fußabdruck, der hinter Schleiern verschwindet.
  schattenschritt: (
    <>
      <path {...F} d="M7 21.5c-2 0-3-1.4-2.6-3.4l1-4.6c.4-1.7 2.2-2.3 3.4-1.1 1 1 1 2.3.6 3.7l-1 3.7c-.3 1-.6 1.7-1.4 1.7z" />
      <path d="M13 5.5h8M14.5 10h6.5M16 14.5h5M17.5 19h3.5" strokeWidth="2" />
    </>
  ),
  // Seelenernte: eine Sense über einer Seele.
  seelenernte: (
    <>
      <path d="M5 21.5 15.5 4" strokeWidth="2.4" />
      <path {...F} d="M15.5 4C11.5 1.5 5.5 2 2 6c4-1.2 8-.7 11.8 1.6z" />
      <path {...F} d="M17.5 13c1.8 0 3.2 1.3 3.2 3.1 0 1.4-.8 2.4-1.8 3.1l.5 2-1.9-1-1.9 1 .5-2c-1-.7-1.8-1.7-1.8-3.1 0-1.8 1.4-3.1 3.2-3.1z" />
    </>
  ),
  // ---- Gegenstände beim Händler (kern/laden.ts): erst die Grundteile, dann die Meisterstücke ----
  schwert: (
    <>
      <path d="M20.5 3.5 9 15" strokeWidth="2.8" />
      <path d="M6 12l6 6" strokeWidth="2.4" />
      <path d="M7.5 16.5 3 21" strokeWidth="3" />
    </>
  ),
  morgenstern: (
    <>
      <path d="M3 21 10.5 13.5" strokeWidth="2.8" />
      <circle {...F} cx="15" cy="9" r="5" />
      <path d="M15 1.5V4M15 14v2.5M7.5 9H10M20 9h2.5M9.7 3.7l1.8 1.8M18.5 12.5l1.8 1.8M20.3 3.7l-1.8 1.8" strokeWidth="1.8" />
    </>
  ),
  lebenskristall: (
    <>
      <path {...F} d="M12 1.5 19 9l-7 13.5L5 9z" />
      <path d="M5 9h14M9 9l3 13.5L15 9M9 9l3-7.5L15 9" stroke="#0a1420" strokeWidth="1.1" />
    </>
  ),
  kettenhemd: (
    <>
      <path d="M8 3 5 5.5l-2 4 3 2V21h12v-9.5l3-2-2-4L16 3c-.8 2-2.2 3-4 3S8.8 5 8 3z" />
      <circle cx="9.5" cy="11" r="1.4" strokeWidth="1.2" />
      <circle cx="14.5" cy="11" r="1.4" strokeWidth="1.2" />
      <circle cx="12" cy="14.5" r="1.4" strokeWidth="1.2" />
      <circle cx="9.5" cy="18" r="1.4" strokeWidth="1.2" />
      <circle cx="14.5" cy="18" r="1.4" strokeWidth="1.2" />
    </>
  ),
  runenmantel: (
    <>
      <path {...F} d="M12 3c2 0 3.5 1 4 2.5l4.5 15c-3 1.3-5.8 1.3-8.5 0-2.7 1.3-5.5 1.3-8.5 0L8 5.5C8.5 4 10 3 12 3z" />
      <path d="M12 8.5v10M12 11l2.5-2M12 14l-2.5-2M12 15.5l2.5 2" stroke="#0a1420" strokeWidth="1.4" />
    </>
  ),
  windstiefel: (
    <>
      <path {...F} d="M9.5 3h5v8l6 2.8c1 .4 1.5 1.2 1.5 2.2v3H7.5v-4.5l2-2z" />
      <path d="M1.5 9h4.5M1 13.5h4M2 18h3" strokeWidth="1.8" />
    </>
  ),
  kampfhandschuh: (
    <>
      <path {...F} d="M7.5 21.5v-5.5L5 12a1.7 1.7 0 0 1 2.9-1.8L9.5 12V5.5a1.5 1.5 0 0 1 3 0V4a1.5 1.5 0 0 1 3 0v1.5a1.5 1.5 0 0 1 3 0v8.5c0 3-1 5-2 6.5v1z" />
      <path d="M7.5 18.5h9" stroke="#0a1420" strokeWidth="1.3" />
    </>
  ),
  riesenmorgenstern: (
    <>
      <path d="M2.5 21.5 9 15M5.5 13l5.5 5.5" strokeWidth="2.4" />
      <circle {...F} cx="15" cy="9" r="6.3" />
      <path d="M15 .8v2M15 15.3v2M6.8 9h2M21.2 9h2M9.2 3.2l1.4 1.4M19.4 13.4l1.4 1.4M20.8 3.2l-1.4 1.4" strokeWidth="2" />
      <circle cx="15" cy="9" r="2.2" fill="#0a1420" stroke="none" opacity=".5" />
    </>
  ),
  engel: (
    <>
      <ellipse cx="12" cy="3" rx="4" ry="1.5" strokeWidth="1.6" />
      <path {...F} d="M11 8C7.5 6 3.5 6.5 1.5 9c2 .5 3 1.3 3.5 2.5-1.3.2-2 .8-2.5 1.8 2 .3 3.3 1 4 2.2-1 .3-1.5.9-1.8 1.8 3 .3 5.5-1.3 6.3-4.3z" />
      <path {...F} d="M13 8c3.5-2 7.5-1.5 9.5 1-2 .5-3 1.3-3.5 2.5 1.3.2 2 .8 2.5 1.8-2 .3-3.3 1-4 2.2 1 .3 1.5.9 1.8 1.8-3 .3-5.5-1.3-6.3-4.3z" />
      <path d="M12 8.5V21" strokeWidth="1.8" />
    </>
  ),
  // Ring der Macht: ein schwerer Ring mit glühender Schrift.
  ring: (
    <>
      <ellipse cx="12" cy="13" rx="8.5" ry="7.5" strokeWidth="3.2" />
      <path d="M7.5 12.5c1-.8 2-.8 3 0s2 .8 3 0 2-.8 3 0" strokeWidth="1.3" />
      <path {...F} d="M12 1.5 13.3 4 12 5.5 10.7 4z" />
    </>
  ),
  frostzepter: (
    <>
      <path d="M3.5 21 13 11.5" strokeWidth="2.6" />
      <path d="M17 2.5v9M12.5 7h9M13.8 3.8l6.4 6.4M20.2 3.8l-6.4 6.4" strokeWidth="1.7" />
    </>
  ),
  glutfoliant: (
    <>
      <path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5z" />
      <path d="M4 21.5h16" />
      <path {...F} d="M12.5 4.5c.5 2.2 3.2 3.2 3.2 6.2a3.3 3.3 0 0 1-6.6 0c0-1.2.6-2 1.2-2.6.1 1 .6 1.5 1.1 1.6-.1-2 .4-3.7 1.1-5.2z" />
    </>
  ),
  donnerklinge: (
    <>
      <path d="M20.5 3.5 9.5 14.5" strokeWidth="2.8" />
      <path d="M6.5 11.5l6 6" strokeWidth="2.4" />
      <path d="M8 16 3 21" strokeWidth="3" />
      <polygon {...F} points="6.5,1 2.5,7 5,7 3.5,11.5 8.5,5.5 6,5.5 7.5,1" />
    </>
  ),
  wildherz: (
    <>
      <path {...F} d="M12 21S3.5 15.5 3.5 9.5A4.6 4.6 0 0 1 12 7.2a4.6 4.6 0 0 1 8.5 2.3c0 6-8.5 11.5-8.5 11.5z" />
      <path d="M8.5 9.5 10 15M12 9l1 6.5M15.5 9.5 14.5 15" stroke="#0a1420" strokeWidth="1.4" />
    </>
  ),
  felsenpanzer: (
    <>
      <path {...F} d="M5 2.5h14l2.5 5.5-3 3v7.5L12 22l-6.5-3.5V11l-3-3z" />
      <path d="M7 8l3 2.5 4-1 3 2.5M8 15l4-2 4 2" stroke="#0a1420" strokeWidth="1.3" />
    </>
  ),
  sternenmantel: (
    <>
      <path d="M12 3c2 0 3.5 1 4 2.5l4.5 15c-3 1.3-5.8 1.3-8.5 0-2.7 1.3-5.5 1.3-8.5 0L8 5.5C8.5 4 10 3 12 3z" />
      <path {...F} d="M12 8.5l1.2 3 3.2.3-2.4 2.1.7 3.1L12 15.4 9.3 17l.7-3.1-2.4-2.1 3.2-.3z" />
    </>
  ),

  // ---- Die fünf Elemente (kern/elemente.ts) ----
  'el-eis': (
    <>
      <path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7" strokeWidth="2.2" />
      <circle {...F} cx="12" cy="12" r="2.4" />
    </>
  ),
  'el-feuer': <path {...F} d="M12 1.5c1 4.2 6.5 6 6.5 12a6.5 6.5 0 0 1-13 0c0-2.4 1.1-4 2.4-5.2.3 1.9 1.1 3 2.2 3.2C9.6 7.5 10.6 4.2 12 1.5z" />,
  'el-blitz': <polygon {...F} points="14,1 4.5,13.5 11,13.5 9,23 19.5,9.5 13,9.5 15.5,1" />,
  'el-tier': (
    <>
      <ellipse {...F} cx="12" cy="16" rx="5.5" ry="4.8" />
      <ellipse {...F} cx="5" cy="10" rx="2.2" ry="2.8" />
      <ellipse {...F} cx="9.5" cy="5.5" rx="2.2" ry="2.8" />
      <ellipse {...F} cx="14.5" cy="5.5" rx="2.2" ry="2.8" />
      <ellipse {...F} cx="19" cy="10" rx="2.2" ry="2.8" />
    </>
  ),
  // Dunkel: eine Mondsichel mit einem Stern in ihrer Höhlung.
  'el-dunkel': (
    <>
      <path {...F} d="M14.5 2.5A9.8 9.8 0 1 0 21.5 17 8 8 0 0 1 14.5 2.5z" />
      <path {...F} d="m18 5 .8 1.9 2 .2-1.5 1.3.5 2-1.8-1.1-1.8 1.1.5-2L15.2 7l2-.2z" />
    </>
  ),
  'el-erde': (
    <>
      <path {...F} d="M1.5 20.5 8.5 7l3.5 5.5L15.5 4l7 16.5z" />
      <path d="M8.5 7 7 11M15.5 4l-1.5 5" stroke="#0a1420" strokeWidth="1.3" />
    </>
  ),

  // ---- Anzeigen ----
  herz: <path {...F} d="M12 21.5S3 15.7 3 9.5a4.8 4.8 0 0 1 9-2.4 4.8 4.8 0 0 1 9 2.4c0 6.2-9 12-9 12z" />,
  klinge: (
    <>
      <path d="M20.5 3.5 8.5 15.5" strokeWidth="3" />
      <path d="M5 12l7 7M3.5 20.5 7 17" strokeWidth="2.4" />
    </>
  ),
  schuhe: <path {...F} d="M6.5 3h5.5v8.5l8 3.2c1 .400 1.5 1.2 1.5 2.3v3H3.5v-4.5l3-2z" />,
  zauberbuch: (
    <>
      <path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5z" />
      <path d="M4 21.5h16" />
      <path {...F} d="M12.5 5.5l1.3 3 3 1.3-3 1.3-1.3 3-1.3-3-3-1.3 3-1.3z" />
    </>
  ),
  sanduhr: (
    <>
      <path d="M6 2.5h12M6 21.5h12M7.5 2.5c0 5 4.5 6 4.5 9.5s-4.5 4.5-4.5 9.5M16.5 2.5c0 5-4.5 6-4.5 9.5s4.5 4.5 4.5 9.5" />
      <path {...F} d="M9 20c.5-2 2-3 3-3.5 1 .5 2.5 1.5 3 3.5z" />
    </>
  ),
  sturmstiefel: (
    <>
      <path {...F} d="M10.5 4h5v8l5 2.5c1 .5 1.5 1.2 1.5 2.2V20H8.5v-5l2-2z" />
      <path d="M8.5 9.5C5.5 9.5 3 8 1.5 5c3 0 5.5.5 7 2M8.5 13c-2.5 0-4.3-.8-5.5-2.5" strokeWidth="1.7" />
    </>
  ),
  eisenstiefel: (
    <>
      <path {...F} d="M7.5 3h6v8.5l6.5 2.8c1 .4 1.5 1.2 1.5 2.2V20.5h-16v-5l2-2z" />
      <path d="M7.5 7.5h6M6 16.5h15.5" stroke="#0a1420" strokeWidth="1.5" />
      <circle cx="10.5" cy="5.2" r=".8" fill="#0a1420" stroke="none" />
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
  // Die Wirkzeit auf den Wertmarken (karteninfo.ts).
  uhr: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 6.5V12l3.8 2.4" />
    </>
  ),
  // ---- Wirkarten (kern/wirkarten.ts, Tom, 19.12.2026): je Art ein Zeichen, `wa-<kennung>` ----
  'wa-betaeubt': (
    <>
      <path {...F} d="M12 2l1.1 2.4 2.4 1.1-2.4 1.1L12 9l-1.1-2.4L8.5 5.5l2.4-1.1z" />
      <path {...F} d="M5 7.5l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z" />
      <path {...F} d="M19 7.5l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z" />
      <path d="M4 17.5c2.5 3.5 13.5 3.5 16 0" />
    </>
  ),
  'wa-wurzel': (
    <>
      <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
      <rect {...F} x="5" y="10.5" width="14" height="10.5" rx="2.2" />
    </>
  ),
  'wa-stumm': (
    <>
      <path d="M3.5 4.5h17v11H11.5l-4.5 4v-4H3.5z" />
      <path d="M9 7.5l6 5M15 7.5l-6 5" />
    </>
  ),
  'wa-langsam': <path d="M5.5 5.5 12 11l6.5-5.5M5.5 13 12 18.5 18.5 13" strokeWidth="2.6" />,
  'wa-schwach': (
    <>
      <path d="M12 2.5v5.5M12 12v4M7.5 16h9M12 16v5.5" strokeWidth="2.6" />
      <path d="M8.5 8.5l7 2.5" />
    </>
  ),
  'wa-wund': (
    <>
      <path d="M12 2.5l8 3v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10v-6z" />
      <path d="M13.5 6.5l-3.5 5h4l-3 5.5" />
    </>
  ),
  'wa-brennt': <path {...F} d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-2.3 1-3.8 2.2-5 .3 1.8 1 2.8 2 3C9.8 8.6 10.8 5.4 12 2z" />,
  'wa-flaeche': (
    <>
      <circle {...F} cx="12" cy="12" r="3.2" />
      <circle cx="12" cy="12" r="8.5" strokeDasharray="3.4 3.3" />
    </>
  ),
  'wa-zug': (
    <>
      <circle {...F} cx="12" cy="12" r="2.4" />
      <path d="M2 12h5.5M5 9.5 7.5 12 5 14.5M22 12h-5.5M19 9.5 16.5 12l2.5 2.5" />
    </>
  ),
  'wa-stoss': (
    <>
      <circle {...F} cx="5" cy="12" r="2.6" />
      <path d="M11 6.5l5 5.5-5 5.5M16.5 6.5l5 5.5-5 5.5" />
    </>
  ),
  'wa-kombo': (
    <>
      <circle cx="8.8" cy="12" r="5.6" />
      <circle cx="15.2" cy="12" r="5.6" />
    </>
  ),
  'wa-sperre': <path d="M3 5.5h18v13H3zM3 12h18M9 5.5V12M15 5.5V12M12 12v6.5" />,
  'wa-ruf': (
    <>
      <ellipse {...F} cx="12" cy="16" rx="4.8" ry="4" />
      <circle {...F} cx="5.5" cy="11" r="2" />
      <circle {...F} cx="9.6" cy="6.5" r="2.1" />
      <circle {...F} cx="14.4" cy="6.5" r="2.1" />
      <circle {...F} cx="18.5" cy="11" r="2" />
    </>
  ),
  'wa-sprung': <path d="M3 20c1.5-11 11-14.5 17-7.5M20.5 5.5v7H13.5" strokeWidth="2.4" />,
  'wa-tempo': <path d="M4.5 5.5 10 12l-5.5 6.5M12.5 5.5 18 12l-5.5 6.5" strokeWidth="2.6" />,
  'wa-unsichtbar': (
    <>
      <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z" />
      <circle cx="12" cy="12" r="2.4" />
      <path d="M4.5 20 19.5 4" strokeWidth="2.4" />
    </>
  ),
  'wa-schild': <path {...F} d="M12 2.5l8 3v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10v-6z" />,
  'wa-heilung': <path {...F} d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z" />,
  'wa-rettung': (
    <>
      <ellipse cx="12" cy="4.5" rx="5.5" ry="2" />
      <path {...F} d="M12 21.5s-7-4-7-8.6a3.7 3.7 0 0 1 7-1.8 3.7 3.7 0 0 1 7 1.8c0 4.6-7 8.6-7 8.6z" />
    </>
  ),
  'wa-standfest': (
    <>
      <circle cx="12" cy="4.8" r="2.3" />
      <path d="M12 7.1V21M4.5 13a7.5 7.5 0 0 0 15 0M8.5 10.5h7" />
    </>
  ),
  'wa-dornen': <polygon {...F} points="12,1.5 14,8 20.5,5.5 17,11.5 22.5,14 16.5,15 17.5,21.5 12,17.5 6.5,21.5 7.5,15 1.5,14 7,11.5 3.5,5.5 10,8" />,
  'wa-staerke': <path d="M5.5 11 12 5.5 18.5 11M5.5 18.5 12 13l6.5 5.5" strokeWidth="2.6" />,
  'wa-last': (
    <>
      <circle cx="12" cy="5.5" r="2.5" />
      <path {...F} d="M7.5 9h9L20 21.5H4z" />
    </>
  ),

  // ---- Auto-Angriffe (19.12.2026), je Element einer; die gemalten Bilder liegen als auto-<element>.webp bei den Fähigkeiten ----
  // Eissplitter: ein langer Splitter, schräg im Flug, mit zwei Funkeln.
  'auto-eis': (
    <>
      <polygon {...F} points="20.5,3 15.5,5.5 4,20 9.5,18.5 18.500,8.500" />
      <path d="M5 4.5v4.5M2.750 6.750h4.500M19 15v4.500M16.750 17.250h4.500" strokeWidth="1.7" />
    </>
  ),
  // Glutwurf: ein glühender Brocken, hinter dem Flammen herziehen.
  'auto-feuer': (
    <>
      <circle {...F} cx="15" cy="15" r="5.500" />
      <path d="M10 9.500 4.500 4M14 7.500 11.500 2.500M7.500 13 2.500 11" strokeWidth="2.2" />
    </>
  ),
  // Funkenschlag: ein kleiner Blitz zwischen Funken, die nach beiden Seiten springen.
  'auto-blitz': (
    <>
      <polygon {...F} points="13.500,3 7.500,12.500 11.500,12.500 10,21 16.500,10.500 12.500,10.500" />
      <path d="M2.500 7 5.500 8.500M2 13.500h3.500M18.500 15.500l3 1.500M18.500 10.500H22" strokeWidth="1.8" />
    </>
  ),
  // Flossenklatscher: die Flosse im Schwung, davor der Bogen des Schlags.
  'auto-tier': (
    <>
      <path {...F} d="M3.500 20.500C3 13 6.500 6.500 13.500 4c2.500 3.500 2.500 7.500 0 11-2.500 3.500-6 5.500-10 5.500z" />
      <path d="M17 5.500c2.500 3.500 2.500 8.500-.500 12.500M20.500 8c1.500 2.500 1.500 6-.500 8.500" strokeWidth="1.8" />
    </>
  ),
  // Kieselwurf: ein kantiger Stein im Flug.
  'auto-erde': (
    <>
      <polygon {...F} points="10,7.500 17,6 21.500,11 20,17.500 12.500,19.500 8,14.500" />
      <path d="M2.500 8h4M2 12.500h3.500M3 17h3.500" strokeWidth="2" />
    </>
  ),
  // Schattenbiss: zwei Kiefer mit Zähnen, die zuschnappen.
  'auto-dunkel': (
    <>
      <path {...F} d="M2.500 7.500c4-3.500 15-3.500 19 0l-2.500 1-1.500 4.500-2.500-4-2.500 4.500-2.500-4.500-2.500 4-1.500-4.500z" />
      <path {...F} d="M4.500 20c3 1.500 12 1.500 15 0l-1.500-4-2 2.500-2.500-3-1.500 3-1.500-3-2.500 3-2-2.500z" />
    </>
  ),

  // ---- Begleiter (19.12.2026); die gemalten Bilder liegen unter derselben Kennung bei den Fähigkeiten ----
  // Wurzelbrut: eine kleine Krabbe über Wurzeln, die aus dem Boden brechen.
  wurzelbrut: (
    <>
      <ellipse {...F} cx="12" cy="9" rx="5" ry="3.400" />
      <path d="M7 8 4 5.500M17 8l3-2.500M7.500 11 5 13M16.500 11l2.500 2M10 6V4M14 6V4" strokeWidth="1.8" />
      <path d="M3 21c2-1 2.500-3.500 4.500-3.500S10 20 12 20s2.500-2.500 4.500-2.500S19 20 21 21" strokeWidth="2" />
    </>
  ),
  // Möwenschwarm: drei Möwen im Flug.
  moewen: (
    <path d="M2.500 9c2-2.500 4-2.500 5.500 0 1.500-2.500 3.500-2.500 5.500 0M11 16c2-2.500 4-2.500 5.500 0 1.500-2.500 3.500-2.500 5.500 0M14.500 6.500c1.200-1.500 2.400-1.500 3.300 0 .900-1.500 2.100-1.500 3.300 0" strokeWidth="2" />
  ),
  // Schneemann: zwei Kugeln, Mohrrübe, Zweigarme.
  schneemann: (
    <>
      <circle {...F} cx="12" cy="7" r="3.600" />
      <circle {...F} cx="12" cy="16" r="5.400" />
      <path d="M12 7.500l3.500 1M6.800 14.500 3.500 12M17.200 14.500l3.300-2.500" strokeWidth="1.8" />
    </>
  ),
  // Irrlichter: drei kleine Flammen auf einer Kreisbahn.
  irrlichter: (
    <>
      <circle cx="12" cy="12.500" r="7" strokeWidth="1.2" strokeDasharray="2 3" />
      <path {...F} d="M12 2.500c1.800 1.600 2.300 3 1.300 4.700-.600 1-2 1-2.600 0-1-1.700-.500-3.100 1.300-4.700z" />
      <path {...F} d="M5 14c1.800 1.600 2.300 3 1.300 4.700-.600 1-2 1-2.600 0-1-1.700-.500-3.100 1.300-4.700z" />
      <path {...F} d="M19 14c1.800 1.600 2.300 3 1.300 4.700-.600 1-2 1-2.600 0-1-1.700-.500-3.100 1.300-4.700z" />
    </>
  ),
  // Fledermausschwarm: eine Fledermaus mit gezackten Flügeln, dahinter zwei kleine.
  fledermaeuse: (
    <>
      <path {...F} d="M12 9.500c.800-1.800 1.600-1.800 2 0 2.500-2.500 5.500-2.500 8 0-1.500.500-2 1.500-2 3-1.500-1-2.500-.800-3 1-1-1-2-1-2.500.500-.500 1.500-.800 2.500-2.500 3.500-1.700-1-2-2-2.500-3.500-.500-1.500-1.500-1.500-2.500-.500-.500-1.800-1.500-2-3-1 0-1.500-.500-2.500-2-3 2.500-2.500 5.500-2.500 8 0 .400-1.800 1.200-1.800 2 0z" />
      <path d="M4 5c1-1.200 2-1.200 2.800 0 .800-1.200 1.800-1.200 2.800 0M15 4.500c1-1.200 2-1.200 2.800 0 .800-1.200 1.800-1.200 2.800 0" strokeWidth="1.6" />
    </>
  ),
  // Krabbennest: ein Nest aus Zweigen, aus dem eine Krabbe schaut.
  krabbennest: (
    <>
      <path {...F} d="M3 13h18c0 4.500-4 7.500-9 7.500S3 17.500 3 13z" />
      <path d="M5 16.500l14-1M6.500 19l11-2.500" strokeWidth="1.4" />
      <ellipse {...F} cx="12" cy="9.500" rx="3.600" ry="2.600" />
      <path d="M9 8 6.500 5M15 8l2.500-3M10.800 7V5M13.200 7V5" strokeWidth="1.8" />
    </>
  ),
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

/** Gibt es für diesen Namen eine Zeichnung? Für den Test: Jede Fähigkeit, jeder Gegenstand und jedes Element braucht eine. */
export const hatZeichen = (name: string): boolean => name === 'muenze' || name in BILDER;
