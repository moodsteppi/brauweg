/**
 * Tarnname am Tisch (Robin, 10.12.2026).
 *
 * Admins (src/admin.ts) können in den Einstellungen ein Häkchen setzen: Dann
 * heißen sie am Tisch nicht mehr wie ihr Konto, sondern wie einer der Bots
 * (src/botnamen.ts) — oder wie ein Name aus ihrer eigenen Liste, wenn sie eine
 * angelegt haben. So können sie mitspielen, ohne dass die Runde weiß, wer da
 * sitzt.
 *
 * Wie bei den Bot-Namen hängt der Name an Tisch und Konto: Am selben Tisch
 * bleibt er über Neuladen und Wiederverbinden gleich, am nächsten Tisch ist es
 * ein anderer. Gespeichert wird er deshalb nirgends.
 *
 * Getarnt wird nur, was die Mitspieler am Tisch sehen: der Name am Platz und
 * das eigene Profilbild (das verriete das Konto sonst sofort). Ranglisten,
 * Freundeslisten und das Konto selbst bleiben, wie sie sind.
 */

import { and, eq, inArray } from 'drizzle-orm';

import { BOTNAMEN } from './botnamen.js';
import type { Db } from './db/types.js';
import * as s from './db/schema.js';

/** Höchstens so viele eigene Namen, je höchstens so lang (passt aufs Namensschild wie die Bot-Namen). */
export const TARN_MAX_NAMEN = 30;
export const TARN_MAX_LAENGE = 16;

function streuwert(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Der Tarnname eines Kontos an einem Tisch: aus `eigene`, sonst aus der
 * Bot-Liste; nie gleich einem Namen in `belegt` (Groß/Klein egal). Findet sich
 * nichts Freies, bleibt es beim ersten Kandidaten — besser doppelt als echt.
 */
export function tarnnameFuer(
  tischId: string,
  accountId: string,
  eigene: readonly string[],
  belegt: readonly string[],
): string {
  const liste = eigene.length > 0 ? eigene : BOTNAMEN;
  const start = streuwert(`${tischId}:${accountId}`) % liste.length;
  const vergeben = new Set(belegt.map((n) => n.toLocaleLowerCase('de')));
  for (let i = 0; i < liste.length; i += 1) {
    const kandidat = liste[(start + i) % liste.length]!;
    if (!vergeben.has(kandidat.toLocaleLowerCase('de'))) return kandidat;
  }
  return liste[start]!;
}

/** Bereinigt eine eigene Liste: getrimmt, ohne Leere und Doppelte, gekürzt. */
export function saubereListe(namen: readonly string[]): string[] {
  const gesehen = new Set<string>();
  const aus: string[] = [];
  for (const roh of namen) {
    const name = roh.trim().slice(0, TARN_MAX_LAENGE);
    const schluessel = name.toLocaleLowerCase('de');
    if (!name || gesehen.has(schluessel)) continue;
    gesehen.add(schluessel);
    aus.push(name);
    if (aus.length >= TARN_MAX_NAMEN) break;
  }
  return aus;
}

/** Konten unter `accountIds` mit gesetztem Häkchen → ihre eigene Liste (leer = Bot-Namen). */
export async function eingeschalteteTarnungen(db: Db, accountIds: readonly string[]): Promise<Map<string, string[]>> {
  if (accountIds.length === 0) return new Map();
  const zeilen = await db
    .select({ id: s.adminTarnname.accountId, eigene: s.adminTarnname.eigene })
    .from(s.adminTarnname)
    .where(and(inArray(s.adminTarnname.accountId, [...accountIds]), eq(s.adminTarnname.an, true)));
  return new Map(zeilen.map((z) => [z.id, z.eigene]));
}
