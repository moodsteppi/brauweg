/**
 * Die Tasten der Anzeige am PC. Laufen (WASD) und Umsehen (Maus) gehören der Eingabe der Fangjagd, nicht hierher.
 * Gelesen wird `code`, nicht `key`: Dann sitzen B und Q auf jeder Tastatur an derselben Stelle.
 */
export interface Tasten {
  bauen(): void;
  zeichen(): void;
  tun(an: boolean): void;
  springen(an: boolean): void;
  /** Meldet zurück, ob die Ziffer gerade etwas bedeutet. */
  ziffer(n: number): boolean;
  zurueck(): void;
}
const imFeld = (ziel: EventTarget | null): boolean => ziel instanceof HTMLElement && /^(?:INPUT|TEXTAREA|SELECT)$/.test(ziel.tagName);
const imMenue = (ziel: EventTarget | null): boolean => ziel instanceof HTMLElement && ziel.closest('[role=dialog]') !== null;

/** `jetzt` liefert bei jedem Druck die aktuellen Griffe; so muss nichts neu angemeldet werden, wenn sich die Lage ändert. */
export function verbindeTasten(jetzt: () => Tasten): () => void {
  const gehalten = new Set<string>();
  const runter = (e: KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey || imFeld(e.target)) return;
    // Im offenen Menü bedient die Leertaste den Knopf, auf dem der Fokus steht.
    if (e.code === 'Space' && imMenue(e.target)) return;
    const ziffer = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    if (e.repeat) { if (gehalten.has(e.code)) e.preventDefault(); return; }
    const t = jetzt();
    switch (e.code) {
      case 'KeyB': t.bauen(); break;
      case 'KeyQ': t.zeichen(); break;
      case 'KeyE': gehalten.add(e.code); t.tun(true); break;
      case 'Space': gehalten.add(e.code); t.springen(true); break;
      case 'Escape': t.zurueck(); break;
      default: if (!ziffer || !t.ziffer(Number(ziffer[1]))) return;
    }
    e.preventDefault();
  };
  const lass = (code: string): void => {
    if (!gehalten.delete(code)) return;
    if (code === 'KeyE') jetzt().tun(false); else jetzt().springen(false);
  };
  const hoch = (e: KeyboardEvent): void => lass(e.code);
  // Wer das Fenster wechselt, lässt die Taste woanders los; ohne das liefe das Halten ewig weiter.
  const weg = (): void => [...gehalten].forEach(lass);
  window.addEventListener('keydown', runter);
  window.addEventListener('keyup', hoch);
  window.addEventListener('blur', weg);
  return () => {
    window.removeEventListener('keydown', runter);
    window.removeEventListener('keyup', hoch);
    window.removeEventListener('blur', weg);
  };
}
