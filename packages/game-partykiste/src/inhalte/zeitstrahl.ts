/**
 * Die Ereignisse fuer den „Zeitstrahl" (seit dem 06.12.2026).
 *
 * Die Eintraege stehen in `daten/zeitstrahl.json`, geprueft von `schema.ts`
 * beim Import, im Build und im Test — wie alle JSON-Kataloge (Entscheidung
 * P4). Neue Eintraege hinten, mit der naechsten freien Kennung; nie
 * umsortieren. Das Jahr geht erst im Ergebnis ueber die Leitung (sicht.ts).
 */

import roh from './daten/zeitstrahl.json' with { type: 'json' };
import { ladeKatalog } from './schema.js';
import type { ZeitstrahlEreignis } from './typen.js';

export const ZEITSTRAHL: readonly ZeitstrahlEreignis[] = ladeKatalog<ZeitstrahlEreignis>('zeitstrahl', roh);
