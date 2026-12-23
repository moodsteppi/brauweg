import type { MouseEvent, PointerEvent } from 'react';

/**
 * Ein Knopf wirkt beim Aufsetzen des Fingers, nicht erst beim Loslassen; das spart die Zeit des ganzen Tippens.
 * preventDefault: Sonst nimmt der Knopf den Tastaturfokus, und die Leertaste löst ihn später im Spiel aus.
 * Wer mit Tab und Eingabe bedient, kommt über den Klick ohne Zeiger (detail 0) herein.
 */
export const beimDruck = (f: () => void): { onPointerDown: (e: PointerEvent) => void; onClick: (e: MouseEvent) => void } => ({
  onPointerDown: (e) => { if (e.button > 0) return; e.preventDefault(); f(); },
  onClick: (e) => { if (e.detail === 0) f(); },
});
