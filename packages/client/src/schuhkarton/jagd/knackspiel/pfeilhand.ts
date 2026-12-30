/**
 * Pfeiltasten, Steuerkreuz oder Stick für Spiele, bei denen etwas so lange wandert, wie sie liegen. Was vom vorigen Spiel noch liegt, gilt erst nach
 * dem Loslassen, sonst zöge es hier schon los, bevor man hinsieht. Schräg ist nicht schneller, und ein halb gezogener Stick zählt halb.
 */
import type { Tisch } from './teil';

export function pfeilhand(tisch: Pick<Tisch, 'pfeile'>): () => { x: number; y: number } {
  let los = false;
  return () => {
    const { x, y } = tisch.pfeile(), l = Math.max(1, Math.hypot(x, y));
    if (!x && !y) los = true;
    return los ? { x: x / l, y: y / l } : { x: 0, y: 0 };
  };
}
