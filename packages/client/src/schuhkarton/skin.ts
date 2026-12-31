/** Skins auf dem Gerät: wer welche Figur trägt (das sagt allein der Server) und welche man sich zuletzt ausgesucht hat. */
import { SKINS } from '@brauweg/schuhkarton-kern/jagd/skins';
import type { MenschId, Sitz, SkinId } from '@brauweg/schuhkarton-kern/jagd/typen';

/** Aussehen und Farbe gehören zum Skin, nie zur Nummer des Menschen. Fehlt der Sitz, ist es die Figur mit seiner Nummer. */
export const skinVon = (sitze: readonly Pick<Sitz, 'mensch' | 'skin'>[], id: MenschId): SkinId => sitze.find((s) => s.mensch === id)?.skin ?? id;

const ABLAGE = 'schuhkarton-skin';
/** Der Wunsch für den nächsten Raum; `undefined`, wenn noch nie einer ausgesucht wurde. */
export function gemerkterSkin(): SkinId | undefined {
  try { const roh = localStorage.getItem(ABLAGE); return SKINS.find((s) => String(s) === roh); } catch { return undefined; }
}
export function merkeSkin(s: SkinId): void {
  try { localStorage.setItem(ABLAGE, String(s)); } catch { /* Nur Bequemlichkeit. */ }
}
