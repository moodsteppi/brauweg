/**
 * Eine Boost-Karte aus dem Fach einsetzen (POST /api/kisten/boost/:art/einsetzen).
 *
 * Alles in EINER Transaktion, die zuerst die Kontozeile sperrt — wie jede
 * andere Kisten-Änderung (kisten-dienst.ts, `kontoSperren`): Zwei Geräte, die
 * dieselbe Karte im selben Augenblick einsetzen, buchen sonst zweimal ab oder
 * starten zwei Uhren.
 *
 * Reihenfolge, die Absicht hat: erst prüfen, ob schon einer dieser Art wirkt
 * (dann Fehler, nichts abgebucht), dann den Vorrat senken, dann anlegen. Die
 * Abbuchung steht als bedingtes `update … where anzahl > 0`, nicht als Lesen
 * und Schreiben, damit der Vorrat nie unter 0 fällt.
 */

import { and, eq, sql } from 'drizzle-orm';

import type { Db } from './db/types.js';
import * as s from './db/schema.js';
import { badRequest, conflict, notFound } from './errors.js';
import { BOOST_DAUER_MS, SOFORT_BOOSTS, aktiveBoosts, istBoostArt, type AktiverBoost } from './boosts.js';
import { manufakturErtrag, type ErtragErgebnis } from './manufaktur/dienst.js';

export interface BoostEinsatz {
  readonly art: string;
  /** Der Vorrat dieser Karte nach dem Einsetzen. */
  readonly vorrat: number;
  /** Alle jetzt wirkenden Boosts. */
  readonly aktiv: readonly AktiverBoost[];
  /** Nur bei „manufaktur-ertrag": was die Stunde Produktion gebracht hat. */
  readonly ertrag?: ErtragErgebnis;
}

export async function boostEinsetzen(db: Db, accountId: string, art: string, jetzt = new Date()): Promise<BoostEinsatz> {
  if (!istBoostArt(art)) throw badRequest('boostUnbekannt');

  return db.transaction(async (tx0) => {
    const tx = tx0 as unknown as Db;
    const [konto] = await tx.select({ id: s.account.id }).from(s.account).where(eq(s.account.id, accountId)).for('update');
    if (!konto) throw notFound('accountUnknown');

    const sofort = SOFORT_BOOSTS.includes(art);
    if (!sofort && (await aktiveBoosts(tx, accountId, jetzt)).some((b) => b.art === art)) {
      throw conflict('boostLaeuftSchon');
    }

    const [rest] = await tx
      .update(s.kontoVorrat)
      .set({ anzahl: sql`${s.kontoVorrat.anzahl} - 1` })
      .where(
        and(
          eq(s.kontoVorrat.accountId, accountId),
          eq(s.kontoVorrat.art, 'boost'),
          eq(s.kontoVorrat.kennung, art),
          sql`${s.kontoVorrat.anzahl} > 0`,
        ),
      )
      .returning({ anzahl: s.kontoVorrat.anzahl });
    if (!rest) throw conflict('boostNichtImVorrat');

    let ertrag: ErtragErgebnis | undefined;
    if (sofort) {
      ertrag = await manufakturErtrag(tx, accountId, jetzt);
    } else {
      const dauer = BOOST_DAUER_MS[art];
      const bis = dauer === null ? null : new Date(jetzt.getTime() + dauer);
      await tx
        .insert(s.boostAktiv)
        .values({ accountId, art, eingesetztAm: jetzt, bis })
        .onConflictDoUpdate({ target: [s.boostAktiv.accountId, s.boostAktiv.art], set: { eingesetztAm: jetzt, bis } });
    }

    return { art, vorrat: rest.anzahl, aktiv: await aktiveBoosts(tx, accountId, jetzt), ...(ertrag ? { ertrag } : {}) };
  });
}
