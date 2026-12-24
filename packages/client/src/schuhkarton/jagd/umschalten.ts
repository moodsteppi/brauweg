/**
 * Wechselt mitten in der Runde auf ein leichteres Bild, ohne sie anzuhalten.
 *
 * Eine Szene in einem Zug neu zu bauen steht genau dem Gerät im Weg, das schon zu langsam ist: Modelle, Programme und
 * Hochladen hielten das Bild sekundenlang an. Deshalb läuft die alte Szene weiter, während die neue Stück für Stück
 * daneben entsteht, und erst die fertige löst sie ab. Zwischen zwei Stücken kommt der Browser zum Zeichnen.
 */

/** Pause zwischen zwei Stücken (ms). Kürzer, und ein langsames Gerät käme dazwischen zu keinem Bild. */
const PAUSE = 30;

export interface Wechselvorgabe<V extends { schritt(): boolean; entsorgen(): void }, S extends { entsorgen(): void }> {
  /** Der leichtere Vorrat; seine Modelle entstehen einzeln. */
  vorrat: V;
  /** Die neue Szene aus dem fertigen Vorrat. Ab hier gehört er ihr. */
  szene(vorrat: V): S;
  /** Übersetzt und lädt hoch, ein Stück je Schritt. */
  waerme(szene: S): Iterator<unknown>;
  /** Alles bereit: Jetzt löst die neue die alte ab. */
  tausche(szene: S): void;
  /** Die alte wegräumen, in einem eigenen Augenblick nach dem Tausch. */
  danach(): void;
}

/** Der Rückgabewert bricht ab und räumt weg, was noch nicht im Bild ist. Nach dem Tausch räumt er nur noch die alte Szene weg. */
export function wechsle<V extends { schritt(): boolean; entsorgen(): void }, S extends { entsorgen(): void }>(v: Wechselvorgabe<V, S>): () => void {
  let neu: S | null = null, waerme: Iterator<unknown> | null = null, getauscht = false, fertig = false;
  let uhr: ReturnType<typeof setTimeout> | undefined;

  const raeume = (): void => {
    clearTimeout(uhr);
    if (fertig) return;
    fertig = true;
    if (getauscht) v.danach(); else if (neu) neu.entsorgen(); else v.vorrat.entsorgen();
  };
  const schritt = (): void => {
    if (getauscht) { raeume(); return; }
    if (!neu) { if (!v.vorrat.schritt()) neu = v.szene(v.vorrat); } else {
      waerme ??= v.waerme(neu);
      if (waerme.next().done) { v.tausche(neu); getauscht = true; }
    }
  };
  const weiter = (): void => {
    try { schritt(); } catch (fehler) {
      // Ein langsames Bild ist besser als keines: Die alte Szene läuft einfach weiter.
      console.error('Schuhkarton: Güte', fehler);
      raeume();
    }
    if (!fertig) uhr = setTimeout(weiter, PAUSE);
  };
  uhr = setTimeout(weiter, PAUSE);
  return raeume;
}
