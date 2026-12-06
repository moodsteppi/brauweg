/**
 * Die Skalen fuer „Wellenlaenge" (seit dem 06.12.2026).
 *
 * Die Eintraege stehen in `daten/skalen.json`, geprueft von `schema.ts` beim
 * Import, im Build und im Test — wie alle JSON-Kataloge (Entscheidung P4).
 * Neue Eintraege hinten, mit der naechsten freien Kennung; nie umsortieren.
 */

import roh from './daten/skalen.json' with { type: 'json' };
import { ladeKatalog } from './schema.js';
import type { Skala } from './typen.js';

export const SKALEN: readonly Skala[] = ladeKatalog<Skala>('skalen', roh);
