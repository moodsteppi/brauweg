/**
 * Morgen-Erinnerung ans Adventstuerchen (Robin, 06.12.2026: „fuer die User,
 * dass eins wartet, waer auch gut").
 *
 * Ab 9 Uhr Berliner Zeit bekommt jedes Konto mit aktivem Push-Geraet EINE
 * Mitteilung am Tag: „Tuerchen 7 ist offen — heute wartet Cambio". Wer das
 * Spiel des heutigen Tuerchens schon gewonnen hat (Siegmarke aus
 * kalender-belohnung.ts), wird nicht mehr gestoert — Robins Wahl.
 *
 * Wer schon erinnert wurde, steht als Marke `kalendererinnert-<jahr>-<tag>`
 * in `account_cosmetic` — derselbe Weg wie die Siegmarke (Besitz mit freier
 * Kennung, keine Migration). Ein Neustart am Nachmittag schickt deshalb
 * nichts doppelt. Die Marke wird VOR dem Versand gesetzt: Lieber faellt eine
 * Erinnerung aus, als dass eine zweimal klingelt.
 *
 * Abschaltbar wie jede andere Mitteilung (Anlass `kalender`, siehe
 * kennungen.ts); ohne Kalender in der Umgebung gibt es nichts zu erinnern.
 */

import { and, eq, inArray } from 'drizzle-orm';

import type { Db } from '../db/types.js';
import * as s from '../db/schema.js';
import { KALENDER_JAHR, type Kalender, kalenderTag } from '../kalender.js';
import { siegMarke } from '../kalender-belohnung.js';

/** Ab dieser Stunde (Berlin) erinnert der Server ans heutige Tuerchen. */
export const KALENDER_ERINNERUNG_AB_STUNDE = 9;

export const erinnertMarke = (tag: number): string =>
  `kalendererinnert-${KALENDER_JAHR}-${String(tag).padStart(2, '0')}`;

function berlinStunde(jetzt: Date): number {
  // Aus den Teilen, nicht aus dem fertigen Text — siehe lernpfad.ts.
  const teil = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: 'numeric', hourCycle: 'h23' })
    .formatToParts(jetzt)
    .find((p) => p.type === 'hour');
  return Number(teil?.value ?? 0);
}

export interface KalenderErinnerung {
  readonly tag: number;
  readonly spiel: string;
  readonly konten: readonly string[];
}

/**
 * Wer heute ans Tuerchen erinnert werden soll — markiert die Konten zugleich
 * als erinnert. `null`, wenn es nichts zu erinnern gibt (zu frueh, kein
 * Kalender, heute kein Tuerchen).
 */
export async function faelligeKalenderErinnerungen(
  db: Db,
  kalender: Kalender | undefined,
  jetzt = new Date(),
): Promise<KalenderErinnerung | null> {
  if (!kalender || berlinStunde(jetzt) < KALENDER_ERINNERUNG_AB_STUNDE) return null;
  const tag = kalenderTag(kalender.heute());
  const tuer = kalender.tueren.find((t) => t.tag === tag);
  if (!tuer) return null;

  const mitGeraet = await db
    .selectDistinct({ accountId: s.geraetPush.accountId })
    .from(s.geraetPush)
    .where(eq(s.geraetPush.aktiv, true));
  const kandidaten = mitGeraet.map((z) => z.accountId);
  if (kandidaten.length === 0) return { tag, spiel: tuer.spiel, konten: [] };

  const marke = erinnertMarke(tag);
  const schon = await db
    .select({ accountId: s.accountCosmetic.accountId })
    .from(s.accountCosmetic)
    .where(
      and(
        inArray(s.accountCosmetic.accountId, kandidaten),
        inArray(s.accountCosmetic.itemId, [marke, siegMarke(tuer.spiel)]),
      ),
    );
  const raus = new Set(schon.map((z) => z.accountId));
  const konten = kandidaten.filter((id) => !raus.has(id));
  if (konten.length > 0) {
    await db
      .insert(s.accountCosmetic)
      .values(konten.map((accountId) => ({ accountId, itemId: marke })))
      .onConflictDoNothing();
  }
  return { tag, spiel: tuer.spiel, konten };
}
