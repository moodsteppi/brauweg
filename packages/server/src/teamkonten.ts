/**
 * Team-Konten aus der Tagesstatistik heraushalten (05.12.2026).
 *
 * Solange fast nur das Team spielt, ist jede Zahl im brotool-Dashboard
 * eine Zahl ueber uns selbst. Ein Konto mit `account.team` (oder ein
 * Testkonto, `isStaff`) zaehlt deshalb nirgends mit: nicht als aktives
 * Konto, nicht im Besuch, nicht am Tisch, wenn dort nur Team sitzt.
 *
 * **Warum ein Satz im Speicher:** `zaehle` (statistik.ts) wirft nie und
 * fragt nie die Datenbank — eine Partie darf nicht an der Statistik
 * haengen. Die Frage „ist das Team?" muss also ohne Abfrage gehen. Der
 * Satz wird beim Start und im Minutentakt (index.ts, mit dem Schreiben der
 * Statistik) aus der Datenbank geholt; Aenderungen ueber die
 * Team-Schnittstelle greifen sofort. Bis zum ersten Laden ist er leer —
 * dann zaehlt das Team eine Minute lang mit, lieber als gar nichts.
 *
 * Keine Rechte: Das Merkmal nimmt nur aus der Statistik heraus. Darum darf
 * es ueber die Team-Schnittstelle gesetzt werden (anders als `isStaff`).
 */

import { asc, eq, or, sql } from 'drizzle-orm';

import type { Db } from './db/types.js';
import * as s from './db/schema.js';

let team = new Set<string>();

/** Holt den Satz neu. Wirft nie — dann gilt der alte Stand weiter. */
export async function teamKontenLaden(db: Db): Promise<void> {
  try {
    const zeilen = await db
      .select({ id: s.account.id })
      .from(s.account)
      .where(or(eq(s.account.team, true), eq(s.account.isStaff, true)));
    team = new Set(zeilen.map((z) => z.id));
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('Team-Konten nicht geladen, alter Stand gilt weiter:', err);
  }
}

export function istTeam(accountId: string | null | undefined): boolean {
  return Boolean(accountId) && team.has(accountId!);
}

/**
 * Sitzen nur Team-Konten am Tisch? Ohne einen einzigen Menschen nein —
 * ein Tisch nur aus Bots ist kein Team-Tisch, sondern ein Fehler, den die
 * Statistik zeigen soll.
 */
export function nurTeam(konten: readonly (string | null | undefined)[]): boolean {
  const menschen = konten.filter((k): k is string => Boolean(k));
  return menschen.length > 0 && menschen.every((k) => team.has(k));
}

/** Wie viele dieser Konten zaehlen (nicht Team)? */
export function ohneTeam(konten: readonly (string | null | undefined)[]): number {
  return konten.filter((k) => k && !team.has(k)).length;
}

export interface TeamKonto {
  readonly id: string;
  readonly name: string;
  /** Testkonto ueber STAFF_EMAILS: zaehlt als Team, laesst sich hier nicht abwaehlen. */
  readonly testkonto: boolean;
  readonly gast: boolean;
}

export async function teamListe(db: Db): Promise<TeamKonto[]> {
  const zeilen = await db
    .select({
      id: s.account.id,
      name: s.account.displayName,
      testkonto: s.account.isStaff,
      gast: sql<boolean>`${s.account.gastSeit} is not null`,
    })
    .from(s.account)
    .where(or(eq(s.account.team, true), eq(s.account.isStaff, true)))
    .orderBy(asc(s.account.displayName));
  return zeilen.map((z) => ({ ...z, gast: Boolean(z.gast) }));
}

/**
 * Setzt oder nimmt das Merkmal, gesucht ueber den Anzeigenamen (eindeutig,
 * Gross-/Kleinschreibung egal). `null`, wenn es den Namen nicht gibt.
 */
export async function teamSetzen(db: Db, name: string, ja: boolean): Promise<TeamKonto | null> {
  const [konto] = await db
    .update(s.account)
    .set({ team: ja })
    .where(sql`lower(${s.account.displayName}) = lower(${name.trim()}) and ${s.account.anonymizedAt} is null`)
    .returning({
      id: s.account.id,
      name: s.account.displayName,
      testkonto: s.account.isStaff,
      gast: sql<boolean>`${s.account.gastSeit} is not null`,
    });
  if (!konto) return null;
  if (ja || konto.testkonto) team.add(konto.id);
  else team.delete(konto.id);
  return { ...konto, gast: Boolean(konto.gast) };
}

/** Nur Tests. */
export function teamKontenVergessen(): void {
  team = new Set();
}
