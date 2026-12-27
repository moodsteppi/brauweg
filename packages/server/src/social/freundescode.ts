/**
 * Freundescode (Tom, 27.12.2026): Jedes Konto hat einen festen Code, den es
 * weitergeben kann; wer ihn eingibt, schickt eine ganz normale
 * Freundschaftsanfrage (social/service.ts).
 *
 * Zufällig und nicht aus der Kontokennung gerechnet — sonst verriete der Code
 * sie. Acht Zeichen aus 31 sind rund 850 Milliarden Möglichkeiten; zusammen mit
 * der Ratengrenze der Route lohnt Raten nicht. Länger als der Gruppencode (fünf
 * Zeichen), damit man die beiden unterscheiden kann.
 */

import { randomInt } from 'node:crypto';

import { and, eq, sql } from 'drizzle-orm';

import * as s from '../db/schema.js';
import type { Db } from '../db/types.js';
import { notFound } from '../errors.js';
import { CODE_ZEICHEN } from '../tables/service.js';
import { requestFriendship } from './service.js';

export const FREUNDESCODE_LAENGE = 8;

/** Bindestriche, Leerzeichen und Kleinschreibung beim Abtippen sind egal. */
export const freundescodeNormalisieren = (eingabe: string): string => eingabe.toUpperCase().replace(/[^A-Z0-9]/g, '');

export async function eigenerFreundescode(db: Db, accountId: string): Promise<string> {
  for (let versuch = 0; versuch < 5; versuch += 1) {
    const [da] = await db.select({ code: s.freundescode.code }).from(s.freundescode).where(eq(s.freundescode.accountId, accountId));
    if (da) return da.code;
    let code = '';
    for (let i = 0; i < FREUNDESCODE_LAENGE; i += 1) code += CODE_ZEICHEN[randomInt(CODE_ZEICHEN.length)];
    // Zweites Gerät gleichzeitig oder (kaum je) derselbe Code: nichts tun und neu lesen.
    await db.insert(s.freundescode).values({ accountId, code }).onConflictDoNothing();
  }
  throw new Error('Kein freier Freundescode');
}

/**
 * Anfrage an das Konto hinter dem Code. Unbekannt, gelöscht und blockiert
 * antworten gleich — sonst ließe sich an der Antwort ablesen, wer blockiert hat.
 */
export async function anfrageMitCode(
  db: Db,
  vonId: string,
  eingabe: string,
  blockiert: (a: string, b: string) => Promise<boolean>,
): Promise<{ status: 'pending' | 'accepted'; name: string }> {
  const [ziel] = await db
    .select({ id: s.account.id, name: s.account.displayName })
    .from(s.freundescode)
    .innerJoin(s.account, eq(s.account.id, s.freundescode.accountId))
    .where(and(
      eq(s.freundescode.code, freundescodeNormalisieren(eingabe)),
      sql`${s.account.anonymizedAt} is null`,
      eq(s.account.hausspieler, false),
    ));
  if (!ziel || (ziel.id !== vonId && (await blockiert(vonId, ziel.id)))) throw notFound('freundescodeUnbekannt');
  const { status } = await requestFriendship(db, vonId, ziel.id);
  return { status, name: ziel.name };
}
