/**
 * Aufholen am Online-Tisch: Wann ein nachgespielter Wurf schneller läuft.
 *
 * Der Server rechnet Bot-Würfe sofort, die Bühne braucht für jeden acht bis
 * zehn Sekunden. Zu acht sammeln sich bis zum eigenen Zug vierzehn Würfe an,
 * und die eigene Zugzeit (90 s) läuft, seit der letzte davon gerechnet ist. In
 * normalem Tempo war sie vorbei, bevor man die Bahn bekam, und ein Bot warf.
 *
 * Nur die Entscheidung, ohne three und ohne React, damit sie sich prüfen lässt.
 */

/** So viel schneller läuft ein Wurf beim Vorspulen, ob angetippt oder beim Aufholen. */
export const VORSPUL_TEMPO = 2.6;

/** So viele ausstehende Würfe laufen noch in normalem Tempo: der Durchgang eines Mitspielers. */
export const RUHIG_BIS = 2;

/** Holt die Bühne auf? `offen` zählt die ausstehenden Würfe samt dem, der gerade läuft. */
export function holtAuf(offen: number): boolean {
  return offen > RUHIG_BIS;
}
