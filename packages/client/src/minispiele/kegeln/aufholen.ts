/**
 * Aufholen am Online-Tisch: Wann ein nachgespielter Wurf schneller läuft, und
 * wann ältere Würfe ganz wegfallen.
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

/** So lange braucht die Bühne etwa für einen Wurf in normalem Tempo. */
const WURF_MS = 9_000;

/** So viel Zeit soll danach für den eigenen Wurf bleiben. */
const WERFEN_MS = 10_000;

/** Holt die Bühne auf? `offen` zählt die ausstehenden Würfe samt dem, der gerade läuft. */
export function holtAuf(offen: number): boolean {
  return offen > RUHIG_BIS;
}

/**
 * Wie viele der ausstehenden Würfe fallen weg, damit die eigene Zugzeit
 * (`restMs`) noch zum Werfen reicht? Nach langer Abwesenheit stehen mehrere
 * Durchgänge aus, und die kämen auch im Schnelllauf nicht mehr rechtzeitig.
 * Dann bleiben nur die letzten zwei, und wenn es ganz knapp ist, keiner.
 */
export function faelltWeg(offen: number, restMs: number): number {
  const reicht = (zeigen: number): boolean => {
    const ruhig = Math.min(zeigen, RUHIG_BIS);
    return ruhig * WURF_MS + ((zeigen - ruhig) * WURF_MS) / VORSPUL_TEMPO + WERFEN_MS <= restMs;
  };
  if (reicht(offen)) return 0;
  return offen > RUHIG_BIS && reicht(RUHIG_BIS) ? offen - RUHIG_BIS : offen;
}

/**
 * Nach dem Ende drängt keine Zugzeit mehr, aber der Endstand wartet, bis der
 * letzte Wurf gezeigt ist. Den letzten Durchgang der anderen (je bis zu drei
 * Würfe) sieht man noch ganz. War man länger weg, bleiben nur die letzten zwei.
 * Beim Zuschauen sind alle am Tisch die anderen.
 */
export function faelltWegAmEnde(offen: number, andere: number): number {
  return offen > Math.max(RUHIG_BIS, 3 * andere) ? offen - RUHIG_BIS : 0;
}
