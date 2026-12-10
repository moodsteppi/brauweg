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
 * - Brosiedler: ebenso — eine Siedlung, die ab dem Türchen gesichert wurde.
 * - Bro Building Battle: eine gewonnene Runde (`building_runde`), ab dem Türchen.
 * - Bro Ice Clash: Die Arena kennt keine Konten. Der Client legt nach dem
 *   Partieende Raumcode und Sitzschlüssel vor, und der Server fragt die Arena,
 *   ob dieser Sitz die Partie gewonnen hat (`arenaSiegMerken`).
 */
import { and, eq, gte, inArray, isNotNull, sql } from 'drizzle-orm';

import type { Db } from './db/types.js';
import * as s from './db/schema.js';
import { conflict, notFound } from './errors.js';
import { schenken } from './kosmetik.js';
import { KALENDER_JAHR, type Kalender, kalenderProbe, kalenderTag, mitProbeTag, tuerZustand } from './kalender.js';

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
  // Ab 10.12.2026 (Tom: „jedes Kalendertürchen soll eine Belohnung haben —
  // bei 1 bis 7 gibt es das schon, aber danach hört das auf"). Je Spiel ein
  // anderes Stück, keins doppelt; die Reihenfolge ist die der Türchen 8 bis 24
  // auf staging. Hängt ein Spiel an einem anderen Tag, wandert sein Stück mit.
  wizard: 'hut-zylinder',
  easypoker: 'brille-sonnenbrille',
  'ice-clash': 'schuhe-schlittschuhe',
  mememory: 'hand-kartenfaecher',
  golf: 'hut-strohhut',
  tafelrunde: 'hut-krone',
  wuerfelglanz: 'aura-funken',
  schwimmen: 'schuhe-gummistiefel',
  eiland: 'aura-blaetter',
  brosiedler: 'hand-wanderstab',
  filler: 'oberteil-trikot',
  kegeln: 'schuhe-turnschuhe',
  building: 'hut-bergsteiger',
  brobluff: 'oberteil-weste',
  maumau: 'hand-kartenkiste',
  bauernskat: 'hand-laterne',
  partykiste: 'aura-sterne',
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

/**
 * Ab wann ein Solo-Sieg für dieses Türchen zählt. In der Produktion ist das
 * der Tag des Türchens. Mit einem Probetag (nur staging) liegt ein Türchen
 * aber in der Zukunft, und kein Sieg von heute käme je an sein Datum heran —
 * dann zählt ab dem echten Heute. Früher als das Türchen zählt nie etwas.
 */
function zaehltAb(kalender: Kalender, tag: number): string {
  const echt = kalenderProbe.exit(() => kalender.heute());
  const echterTag = kalenderTag(echt);
  return datumVon(echterTag >= 1 && echterTag < tag ? echterTag : tag);
}

/**
 * Sieg in einer Arena ohne Konten (Bro Ice Clash): `gewonnen` hat die Arena
 * anhand von Raumcode und Sitzschlüssel schon geprüft (realtime/ice.ts
 * `hatGewonnen`), hier fehlt nur noch das offene Türchen.
 */
export async function arenaSiegMerken(
  db: Db,
  kalender: Kalender | undefined,
  accountId: string,
  spiel: string,
  gewonnen: boolean,
): Promise<boolean> {
  if (!gewonnen || !KALENDER_BELOHNUNG[spiel] || tuerZustand(kalender, spiel) !== 'offen') return false;
  await db.insert(s.accountCosmetic).values({ accountId, itemId: siegMarke(spiel) }).onConflictDoNothing();
  return true;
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
    } else if (besitz.has(siegMarke(tuer.spiel)) || (await soloGewonnen(db, accountId, tuer.spiel, zaehltAb(kalender, tuer.tag)))) {
      ergebnis[tuer.spiel] = 'gewonnen';
    } else {
      ergebnis[tuer.spiel] = 'offen';
    }
  }
  return ergebnis;
}

/** Spiele ohne Tisch: Browort gelöst, Werkstatt oder Siedlung betrieben, Turm gewonnen — ab dem Tag des Türchens. */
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
  const abZeit = new Date(`${ab}T00:00:00+01:00`);
  if (spiel === 'brosiedler') {
    // `kopf` null ist der Grabstein eines gelöschten Platzes (schema.ts) — der zählt nicht.
    const z = await db
      .select({ platz: s.siedlungStand.platz })
      .from(s.siedlungStand)
      .where(and(eq(s.siedlungStand.accountId, accountId), isNotNull(s.siedlungStand.kopf), gte(s.siedlungStand.aktualisiert, abZeit)))
      .limit(1);
    return z.length > 0;
  }
  if (spiel === 'building') {
    // Das Ergebnis hat building.ts beim Eintragen geprüft (Platz 1, nicht aufgegeben).
    const z = await db
      .select({ partie: s.buildingRunde.partie })
      .from(s.buildingRunde)
      .where(
        and(
          eq(s.buildingRunde.accountId, accountId),
          gte(s.buildingRunde.ende, abZeit),
          sql`(${s.buildingRunde.ergebnis} ->> 'gewonnen') = 'true'`,
        ),
      )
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
