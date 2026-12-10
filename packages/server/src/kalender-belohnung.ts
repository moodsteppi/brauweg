/**
 * Belohnung je Türchen (Tom, 01.12.2026): „Man kann jedes Türchen einmal
 * spielen — wer einmal einen Sieg holt, kriegt eine Belohnung, ein
 * Shop-Accessoire passend zum Spiel."
 *
 * Ablauf: Ein Sieg im Spiel eines offenen Türchens setzt eine Marke
 * (`kalendersieg-<jahr>-<spiel>` in `account_cosmetic` — Besitz mit freier
 * Kennung, keine Migration, siehe CLAUDE.md „Preise stehen im Katalog").
 * Abgeholt wird im Kalender; dann schenkt der Server das Stück aus dem
 * Katalog. Beides ist idempotent: ein Türchen, eine Belohnung.
 *
 * Was ein Sieg ist:
 * - Tischspiele: Platz 1 einer gewerteten Partie (runtime/party.ts `beiSieg`).
 * - Browort: das Tageswort gelöst, an einem Tag ab dem Türchen.
 * - Kartenmanufaktur: kein Sieg im eigentlichen Sinn — wer die Werkstatt ab
 *   dem Türchen betrieben hat, hat sie „gespielt".
 */
import { and, eq, gte, inArray } from 'drizzle-orm';

import type { Db } from './db/types.js';
import * as s from './db/schema.js';
import { conflict, notFound } from './errors.js';
import { schenken } from './kosmetik.js';
import { KALENDER_JAHR, type Kalender, kalenderTag, mitProbeTag, tuerZustand } from './kalender.js';

/** Stück je Spiel. Keins davon vergeben die Advents-Codes (muenzcodes.ts) — sonst gäbe es es doppelt. */
export const KALENDER_BELOHNUNG: Readonly<Record<string, string>> = {
  doppelkopf: 'hut-doktorhut',
  browort: 'brille-lesebrille',
  skat: 'oberteil-frack',
  brochess: 'brille-monokel',
  kartenmanufaktur: 'oberteil-meisterrobe',
  // Ab 01.12.2026 (Emile: fertig fuer iOS) — Tuerchen 6 und 7.
  cambio: 'hand-zauberstab',
  dreckbro: 'brille-taucherbrille',
};

export const siegMarke = (spiel: string): string => `kalendersieg-${KALENDER_JAHR}-${spiel}`;

const abholMarke = (spiel: string): string => `kalenderabgeholt-${KALENDER_JAHR}-${spiel}`;

export type BelohnungZustand = 'offen' | 'gewonnen' | 'abgeholt';

/** Für die Laufzeit: Sieg in einem Spiel mit offenem Türchen → Marke setzen. */
export function siegMerker(db: Db, kalender: Kalender | undefined) {
  return async (accountId: string, gameId: string): Promise<void> => {
    // Mit dem Probetag des Kontos: Der Sieg kommt aus der Laufzeit, nicht aus einer Anfrage.
    if (!KALENDER_BELOHNUNG[gameId] || mitProbeTag(accountId, () => tuerZustand(kalender, gameId)) !== 'offen') return;
    await db.insert(s.accountCosmetic).values({ accountId, itemId: siegMarke(gameId) }).onConflictDoNothing();
  };
}

function datumVon(tag: number): string {
  return `${KALENDER_JAHR}-12-${String(tag).padStart(2, '0')}`;
}

/** Zustand der Belohnung je offenem Türchen für ein Konto. */
export async function belohnungen(
  db: Db,
  kalender: Kalender,
  accountId: string,
): Promise<Record<string, BelohnungZustand>> {
  const heute = kalenderTag(kalender.heute());
  const offen = kalender.tueren.filter((t) => t.tag <= heute && KALENDER_BELOHNUNG[t.spiel]);
  if (offen.length === 0) return {};
  const ids = offen.flatMap((t) => [siegMarke(t.spiel), abholMarke(t.spiel)]);
  const besitz = new Set(
    (
      await db
        .select({ itemId: s.accountCosmetic.itemId })
        .from(s.accountCosmetic)
        .where(and(eq(s.accountCosmetic.accountId, accountId), inArray(s.accountCosmetic.itemId, ids)))
    ).map((z: { itemId: string }) => z.itemId),
  );
  const ergebnis: Record<string, BelohnungZustand> = {};
  for (const tuer of offen) {
    if (besitz.has(abholMarke(tuer.spiel))) {
      ergebnis[tuer.spiel] = 'abgeholt';
    } else if (besitz.has(siegMarke(tuer.spiel)) || (await soloGewonnen(db, accountId, tuer.spiel, datumVon(tuer.tag)))) {
      ergebnis[tuer.spiel] = 'gewonnen';
    } else {
      ergebnis[tuer.spiel] = 'offen';
    }
  }
  return ergebnis;
}

/** Solo-Spiele ohne Tisch: Browort gelöst bzw. Werkstatt betrieben — ab dem Tag des Türchens. */
async function soloGewonnen(db: Db, accountId: string, spiel: string, ab: string): Promise<boolean> {
  if (spiel === 'browort') {
    const z = await db
      .select({ tag: s.browortRunde.tag })
      .from(s.browortRunde)
      .where(and(eq(s.browortRunde.accountId, accountId), eq(s.browortRunde.geloest, true), gte(s.browortRunde.tag, ab)))
      .limit(1);
    return z.length > 0;
  }
  if (spiel === 'kartenmanufaktur') {
    const z = await db
      .select({ aktualisiert: s.manufaktur.aktualisiert })
      .from(s.manufaktur)
      .where(and(eq(s.manufaktur.accountId, accountId), gte(s.manufaktur.aktualisiert, new Date(`${ab}T00:00:00+01:00`))))
      .limit(1);
    return z.length > 0;
  }
  return false;
}

/** Abholen: nur, wenn gewonnen. Gibt das geschenkte Stück zurück (oder wirft). */
export async function belohnungAbholen(
  db: Db,
  kalender: Kalender,
  accountId: string,
  spiel: string,
): Promise<string> {
  const stand = await belohnungen(db, kalender, accountId);
  const zustand = stand[spiel];
  if (!zustand) throw notFound('keineBelohnung');
  if (zustand === 'offen') throw conflict('nochKeinSieg');
  const stueck = KALENDER_BELOHNUNG[spiel]!;
  await schenken(db, accountId, [stueck]);
  await db
    .insert(s.accountCosmetic)
    .values([
      { accountId, itemId: siegMarke(spiel) },
      { accountId, itemId: abholMarke(spiel) },
    ])
    .onConflictDoNothing();
  return stueck;
}
