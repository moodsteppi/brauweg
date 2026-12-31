/**
 * Boost-Karten: wie lange sie wirken und wer gerade einen aktiv hat.
 *
 * Kisten legen gefundene Karten als Vorrat ab (`konto_vorrat`, art 'boost').
 * Eingesetzt wird von Hand (boosts-einsetzen.ts); ab da steht der Boost in
 * `boost_aktiv`, und die Zeit läuft in Echtzeit. Hier steht nur das Lesen und
 * das Verbrauchen — ohne Verweis auf Kisten oder Manufaktur, damit jedes
 * Spielmodul (XP, Münzen, Manufaktur, Runner, Flying Bro) es einbinden kann,
 * ohne einen Kreis zu schließen.
 *
 * Regeln (Robin, 07.12.2026):
 *  - Von jeder Art wirkt höchstens einer zugleich.
 *  - Boosts wirken nicht aufs Öffnen von Kisten und nicht auf Stufen-Belohnungen.
 *  - In Online-Spielen gegen andere wirken nur XP und Münzen.
 *  - Es gibt keinen Trophäen-Boost. Wer hier eine Zeile ergänzt, die Trophäen
 *    verdoppelt, bricht die Rangliste.
 *
 * Abgelaufen heißt `bis` <= jetzt. Die Zeile bleibt liegen: Gelesen wird immer
 * mit dieser Bedingung, und ein erneutes Einsetzen überschreibt sie.
 */

import { and, eq, gt, isNull, or } from 'drizzle-orm';

import type { Db } from './db/types.js';
import * as s from './db/schema.js';
import { BOOST_ARTEN, type BoostArt } from './kisten.js';

export const MINUTE_MS = 60_000;

/**
 * Wie lange eine Karte wirkt. `null`: keine Zeit, sondern ein Ereignis —
 * Startschild und Zweites Leben warten bis zum nächsten Lauf bzw. Flug,
 * Manufaktur-Ertrag wirkt sofort und legt gar keinen aktiven Boost an.
 */
export const BOOST_DAUER_MS: Readonly<Record<BoostArt, number | null>> = {
  xp: 30 * MINUTE_MS,
  muenzen: 30 * MINUTE_MS,
  'manufaktur-schub': 15 * MINUTE_MS,
  'manufaktur-ertrag': null,
  'siedler-eile': 15 * MINUTE_MS,
  startschild: null,
  'zweites-leben': null,
};

/** Karten, die nie als aktiver Boost stehen, weil sie beim Einsetzen schon wirken. */
export const SOFORT_BOOSTS: readonly BoostArt[] = ['manufaktur-ertrag'];

/** Faktor des Manufaktur-Schubs: Produktion +50 %. */
export const SCHUB_FAKTOR = 1.5;

/** Eine Stunde Produktion für „Manufaktur-Ertrag". */
export const ERTRAG_MS = 60 * MINUTE_MS;

/** Gültige Kennung? Über die Liste, nicht über ein Objekt: `__proto__` ist keine Karte. */
export function istBoostArt(wert: unknown): wert is BoostArt {
  return typeof wert === 'string' && (BOOST_ARTEN as readonly string[]).includes(wert);
}

export interface AktiverBoost {
  readonly art: BoostArt;
  /** Ende als ISO-Zeit; `null` = wartet auf seinen Verbrauch (Startschild, Zweites Leben). */
  readonly bis: string | null;
}

/** Nur nicht abgelaufene Zeilen. */
function nochAktiv(jetzt: Date) {
  return or(isNull(s.boostAktiv.bis), gt(s.boostAktiv.bis, jetzt));
}

/** Alle Boosts, die dieses Konto jetzt wirken hat. */
export async function aktiveBoosts(db: Db, accountId: string, jetzt = new Date()): Promise<AktiverBoost[]> {
  const zeilen = await db
    .select({ art: s.boostAktiv.art, bis: s.boostAktiv.bis })
    .from(s.boostAktiv)
    .where(and(eq(s.boostAktiv.accountId, accountId), nochAktiv(jetzt)));
  return zeilen
    .filter((z) => istBoostArt(z.art))
    .map((z) => ({ art: z.art as BoostArt, bis: z.bis ? z.bis.toISOString() : null }))
    .sort((a, b) => BOOST_ARTEN.indexOf(a.art) - BOOST_ARTEN.indexOf(b.art));
}

/** Wirkt diese Art gerade? */
export async function boostWirkt(db: Db, accountId: string, art: BoostArt, jetzt = new Date()): Promise<boolean> {
  const [zeile] = await db
    .select({ art: s.boostAktiv.art })
    .from(s.boostAktiv)
    .where(and(eq(s.boostAktiv.accountId, accountId), eq(s.boostAktiv.art, art), nochAktiv(jetzt)));
  return zeile !== undefined;
}

/**
 * Das Fenster eines zeitbasierten Boosts in ms (Eingesetzt, Ende) — oder null,
 * wenn keiner steht. Auch ein abgelaufenes Fenster wird geliefert: Die
 * Manufaktur rechnet Zeit nach, und die Hälfte eines Offline-Stücks kann in
 * ein Fenster fallen, das inzwischen vorbei ist.
 */
export async function boostFenster(db: Db, accountId: string, art: BoostArt): Promise<{ von: number; bis: number } | null> {
  const [zeile] = await db
    .select({ von: s.boostAktiv.eingesetztAm, bis: s.boostAktiv.bis })
    .from(s.boostAktiv)
    .where(and(eq(s.boostAktiv.accountId, accountId), eq(s.boostAktiv.art, art)));
  if (!zeile || !zeile.bis) return null;
  return { von: zeile.von.getTime(), bis: zeile.bis.getTime() };
}

/**
 * Einen wartenden Boost verbrauchen (Startschild, Zweites Leben). Ein einziger
 * `delete … returning`: Zwei Meldungen im selben Augenblick verbrauchen ihn
 * zusammen nur einmal. Der Aufruf gehört in dieselbe Transaktion wie das
 * Speichern des Laufs, damit ein Abbruch nach dem Verbrauch ihn nicht ohne
 * Lauf schluckt.
 */
export async function boostVerbrauchen(db: Db, accountId: string, art: BoostArt, jetzt = new Date()): Promise<boolean> {
  const weg = await db
    .delete(s.boostAktiv)
    .where(and(eq(s.boostAktiv.accountId, accountId), eq(s.boostAktiv.art, art), nochAktiv(jetzt)))
    .returning({ art: s.boostAktiv.art });
  return weg.length > 0;
}

/**
 * XP-Boost: XP aus Partien doppelt, solange die Karte wirkt. Nur XP — die
 * Trophäen rechnet awardForParty und kennt keinen Boost. Ein Fehler beim
 * Nachsehen darf die Schlussabrechnung einer Partie nie abbrechen (sie ist
 * auch die der Tagesaufgaben), dann gilt der Grundwert.
 */
export async function xpMitBoost(db: Db, accountId: string, xp: number, boostsAn: boolean, jetzt = new Date()): Promise<number> {
  if (!boostsAn || xp <= 0) return xp;
  try {
    return (await boostWirkt(db, accountId, 'xp', jetzt)) ? xp * 2 : xp;
  } catch {
    return xp;
  }
}
