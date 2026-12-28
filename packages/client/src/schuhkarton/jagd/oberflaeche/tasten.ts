/**
 * Die Tasten der Anzeige am PC. Laufen (WASD), Schleichen (Umschalt) und Umsehen (Maus) gehören der Eingabe der Fangjagd, nicht
 * hierher. Gelesen wird `code`, nicht `key`: Dann sitzt E auf jeder Tastatur an derselben Stelle.
 */
export interface Tasten {
  tun(): void;
  springen(an: boolean): void;
  /** Meldet zurück, ob die Ziffer gerade etwas bedeutet. */
  ziffer(n: number): boolean;
  /** Q: nur beim Alien. */
  horchen(): void;
  /** M: das ganze Haus. */
  karte(): void;
  zurueck(): void;
}
const imFeld = (ziel: EventTarget | null): boolean => ziel instanceof HTMLElement && /^(?:INPUT|TEXTAREA|SELECT)$/.test(ziel.tagName);
const imMenue = (ziel: EventTarget | null): boolean => ziel instanceof HTMLElement && ziel.closest('[role=dialog]') !== null;

/** `jetzt` liefert bei jedem Druck die aktuellen Griffe; so muss nichts neu angemeldet werden, wenn sich die Lage ändert. */
export function verbindeTasten(jetzt: () => Tasten): () => void {
  let springt = false;
  const runter = (e: KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey || imFeld(e.target)) return;
    // Im offenen Menü bedient die Leertaste den Knopf, auf dem der Fokus steht.
    if (e.code === 'Space' && imMenue(e.target)) return;
    const ziffer = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    if (e.repeat) { if (e.code === 'Space' || e.code === 'KeyE') e.preventDefault(); return; }
    const t = jetzt();
    switch (e.code) {
      case 'KeyE': t.tun(); break;
      case 'Space': springt = true; t.springen(true); break;
      case 'KeyQ': t.horchen(); break;
      case 'KeyM': t.karte(); break;
      case 'Escape': t.zurueck(); break;
      default: if (!ziffer || !t.ziffer(Number(ziffer[1]))) return;
    }
    e.preventDefault();
  };
  // Wer das Fenster wechselt, lässt die Taste woanders los; ohne das bliebe sie für immer unten.
  const lass = (): void => { if (springt) { springt = false; jetzt().springen(false); } };
  const hoch = (e: KeyboardEvent): void => { if (e.code === 'Space') lass(); };
  window.addEventListener('keydown', runter);
  window.addEventListener('keyup', hoch);
  window.addEventListener('blur', lass);
  return () => {
    window.removeEventListener('keydown', runter);
    window.removeEventListener('keyup', hoch);
    window.removeEventListener('blur', lass);
  };
}
