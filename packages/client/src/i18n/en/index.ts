/**
 * Das englische Wörterbuch: jede Datei dieses Ordners ein Bereich, derselbe
 * Name wie in `de/`.
 *
 * Englisch ist Pflicht: Zu jeder `de/<bereich>.ts` gehört eine
 * `en/<bereich>.ts` mit genau denselben Schlüsseln, sonst wird `i18n.test.ts`
 * rot. Dass darin kein deutscher Text stehen bleibt, hält
 * `deutsche-reste.test.ts` fest.
 *
 * Hier wird nichts eingetragen: Die Dateien sammelt `import.meta.glob` selbst
 * ein (Begründung in `../bereiche.ts`).
 */
import { bereicheAus } from '../bereiche';

export const en = bereicheAus(
  import.meta.glob(['./*.ts', '!./index.ts', '!./*.test.ts'], { eager: true }),
);
