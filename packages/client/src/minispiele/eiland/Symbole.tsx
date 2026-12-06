/**
 * Die kleinen Zeichen im Spielerkopf von Eiland (E10 der Ueberarbeitung vom
 * 06.12.2026): Statt „6/Runde" und „12 Haeuser" steht die Zahl neben einem
 * Zeichen. Gezeichnet und nicht als Emoji: Ein ⟳ oder ⌂ faellt je nach
 * Geraet anders aus (oder als leeres Kaestchen), und Emojis an Zahlen sind
 * eines der Merkmale, an denen man eine zusammengeklickte Oberflaeche
 * erkennt (DESIGN.md: „Emojis nur als Bildchen").
 *
 * Alle in `currentColor`, damit sie die Farbe der Zeile annehmen.
 */

/** Je Runde: ein Kreispfeil. */
export function RundenZeichen(): React.JSX.Element {
  return (
    <svg className="ei-zeichen" viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M13 8a5 5 0 1 1-1.6-3.7"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path d="M13.6 1.6v4.3H9.3z" fill="currentColor" />
    </svg>
  );
}

/** Eingesammelte Haeuser (Ornamente): ein Haus mit Giebel. */
export function HausZeichen(): React.JSX.Element {
  return (
    <svg className="ei-zeichen" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M2.2 7.6 8 2.6l5.8 5H12v6.2H4V7.6z" fill="currentColor" />
    </svg>
  );
}

/** Abgegeben: ein Haken. */
export function HakenZeichen(): React.JSX.Element {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M3.5 8.4 6.6 11.3 12.6 4.8"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
