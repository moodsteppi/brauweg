/**
 * BroweGGames-Cup: buchen und lesen (Regeln in cup.ts, Tabelle `cup_pokal`).
 *
 * Gebucht wird am Partie-Ende (runtime/party.ts, `cupBuchen`), gelesen über
 * `GET /api/cup` (http/cup-routen.ts). Gäste bekommen ihre Pokale gebucht,
 * stehen aber nicht in der Rangliste: Ein Gastkonto entsteht mit einem Klick
 * (siehe `gastSeit` in db/schema.ts). Sichert der Gast sein Konto, fällt
 * `gastSeit` auf NULL — und seine Pokale erscheinen, ohne dass etwas
 * umgebucht werden muss. Genau das ist der Anreiz im Hinweis des Reiters.
 *
 * In `cup_pokal` steht JEDE Runde. Welche zählen (die besten drei je Konto,
 * Tag und Spiel, siehe cup.ts), entscheidet sich allein hier beim Lesen —
 * so braucht es keine Migration, und nichts muss nachgebucht oder gelöscht
 * werden, wenn eine bessere Runde eine schwächere verdrängt.
 */

import { cupProbeFuerKonten } from './cup-probe.js';
import { and, eq, gte, inArray, isNotNull, isNull, lte, sql, type SQL } from 'drizzle-orm';
import type { GameId } from '@brauweg/game-api';

import * as s from './db/schema.js';
import type { Db } from './db/types.js';
import {
  CUP_ENDE,
  CUP_SICHTBAR_BIS,
  CUP_START,
  RUNDEN_JE_SPIEL,
  boostFaktor,
  boostSicht,
  cupHeute,
  cupPhase,
  cupProbe,
  pokaleFuer,
  zaehlendeSumme,
  type Boost,
  type CupPhase,
} from './cup.js';

export interface CupSitz {
  readonly seat: number;
  readonly accountId: string | null;
  /** Bot oder Hausspieler — zählt als Gegner halb, bekommt selbst nichts. */
  readonly bot: boolean;
}

export interface CupStanding {
  readonly seat: number;
  readonly place: number;
  /** Wer den Tisch verlassen hat, hat die Runde nicht beendet. */
  readonly left: boolean;
}

export interface CupBuchung {
  readonly seat: number;
  readonly pokale: number;
  readonly boost: number;
  /**
   * Um wie viel die Runde den Cup-Stand verbessert hat. 0, wenn die drei
   * besten Runden dieses Spiels heute mindestens so gut waren.
   */
  readonly plus: number;
}

/**
 * Bucht die Cup-Pokale einer beendeten Runde. Außerhalb des Cups passiert
 * nichts. Je Konto und Partie höchstens eine Zeile; eine zweite Abrechnung
 * derselben Partie bucht nichts doppelt.
 */
export async function cupBuchen(
  db: Db,
  runde: {
    readonly partyId: string;
    readonly gameId: string;
    readonly sitze: readonly CupSitz[];
    readonly standings: readonly CupStanding[];
    readonly jetzt?: Date;
    /** Nur der Dev-Bereich (http/cup-routen.ts): bucht auf diesen Cup-Tag statt auf heute. */
    readonly tag?: string;
  },
): Promise<CupBuchung[]> {
  const kontoIds = runde.sitze.filter((sitz) => sitz.accountId && !sitz.bot).map((sitz) => sitz.accountId!);
  // Probe-Cup (cup-probe.ts): sitzt ein Konto mit Probe am Tisch, gilt dessen Tag.
  const tag = runde.tag ?? cupProbeFuerKonten(kontoIds) ?? cupHeute(runde.jetzt);
  if (cupPhase(tag) !== 'laeuft') return [];

  const plaetze = runde.standings.map((st) => st.place);
  // Gäste zählen als Gegner wie Bots (cup.ts, GAST_GEWICHT): ein Gastkonto
  // kostet einen Klick und taugte sonst als bestellter Verlierer.
  const gaeste = new Set(
    kontoIds.length === 0
      ? []
      : (
          await db
            .select({ id: s.account.id })
            .from(s.account)
            .where(and(inArray(s.account.id, kontoIds), isNotNull(s.account.gastSeit)))
        ).map((k) => k.id),
  );
  const vollMenschen = kontoIds.filter((id) => !gaeste.has(id)).length;
  const gegnerGesamt = Math.max(0, runde.standings.length - 1);
  const boost = boostFaktor(tag, runde.gameId);
  const gebucht: CupBuchung[] = [];

  for (const st of runde.standings) {
    if (st.left) continue;
    const sitz = runde.sitze.find((x) => x.seat === st.seat);
    if (!sitz?.accountId || sitz.bot) continue;

    const bisher = await db
      .select({ partyId: s.cupPokal.partyId, pokale: s.cupPokal.pokale })
      .from(s.cupPokal)
      .where(
        and(
          eq(s.cupPokal.accountId, sitz.accountId),
          eq(s.cupPokal.gameId, runde.gameId as GameId),
          eq(s.cupPokal.tag, tag),
        ),
      );

    // Der eigene Sitz zählt nicht als Gegner; ein Gast steht ohnehin nicht unter den Vollen.
    const gegnerMenschen = Math.max(0, vollMenschen - (gaeste.has(sitz.accountId) ? 0 : 1));
    const pokale = pokaleFuer({
      spiel: runde.gameId,
      platz: st.place,
      plaetze,
      gegnerMenschen,
      gegnerBots: Math.max(0, gegnerGesamt - gegnerMenschen),
      boost,
    });

    const zeilen = await db
      .insert(s.cupPokal)
      .values({
        accountId: sitz.accountId,
        partyId: runde.partyId,
        gameId: runde.gameId as GameId,
        tag,
        pokale,
        platz: st.place,
        sitze: runde.standings.length,
        boost,
      })
      .onConflictDoNothing()
      .returning({ pokale: s.cupPokal.pokale });
    if (zeilen.length === 0) continue;
    const davor = bisher.filter((z) => z.partyId !== runde.partyId).map((z) => z.pokale);
    const plus = zaehlendeSumme([...davor, pokale]) - zaehlendeSumme(davor);
    gebucht.push({ seat: st.seat, pokale, boost, plus });
  }

  return gebucht;
}

// ---------------------------------------------------------------------------
// Lesen
// ---------------------------------------------------------------------------

export interface CupZeile {
  readonly platz: number;
  readonly accountId: string;
  readonly name: string;
  /** Getragener Skin (Kennung aus kosmetik.ts) für das Porträt, null = Grundpinguin. */
  readonly skin: string | null;
  readonly pokale: number;
  /** Alle beendeten Runden, auch die, die nicht zählen. */
  readonly runden: number;
}

export interface CupSpielPlatz {
  readonly spiel: string;
  readonly platz: number;
  readonly von: number;
  readonly pokale: number;
}

/** Ein heute gespieltes Spiel und die Runden daraus, die zählen. */
export interface CupHeuteSpiel {
  readonly spiel: string;
  /** Summe der zählenden Runden. */
  readonly pokale: number;
  /** Höchstens `rundenJeSpiel` Einträge, die beste zuerst. */
  readonly runden: readonly { pokale: number; platz: number; boost: number }[];
}

export interface CupIch {
  readonly gast: boolean;
  /** Null, solange (noch) nichts gebucht ist oder für Gäste. */
  readonly platz: number | null;
  readonly pokale: number;
  readonly runden: number;
  /** Gezählte Pokale am heutigen Cup-Tag. */
  readonly heute: number;
  /** Je heute gespieltem Spiel, nach Pokalen absteigend. */
  readonly heuteSpiele: readonly CupHeuteSpiel[];
  readonly spiele: readonly CupSpielPlatz[];
}

export interface CupStand {
  readonly phase: CupPhase;
  readonly heute: string;
  readonly start: string;
  readonly ende: string;
  readonly sichtbarBis: string;
  /** Gesetzt, wenn `CUP_HEUTE` den Tag feststellt (nur staging). */
  readonly probeTag: string | null;
  readonly plan: { tag: string; boosts: readonly Boost[]; heute: boolean }[];
  readonly teilnehmer: number;
  readonly rangliste: readonly CupZeile[];
  /** Wie viele Runden je Spiel und Tag zählen — der Client zeigt so viele Plätze. */
  readonly rundenJeSpiel: number;
  readonly ich: CupIch;
}

/** Wie viele Zeilen die große Rangliste zeigt; die eigene Zeile kommt immer dazu. */
export const RANGLISTE_LAENGE = 100;

/** Rang mit Gleichstand: dieselbe Zahl Pokale, derselbe Platz („1, 2, 2, 4"). */
function mitRang<T extends { pokale: number }>(zeilen: readonly T[]): (T & { platz: number })[] {
  let vorher = Number.NaN;
  let platz = 0;
  return zeilen.map((z, i) => {
    if (z.pokale !== vorher) {
      platz = i + 1;
      vorher = z.pokale;
    }
    return { ...z, platz };
  });
}

const imCup = () => and(gte(s.cupPokal.tag, CUP_START), lte(s.cupPokal.tag, CUP_ENDE));
/**
 * Gäste und gelöschte Konten stehen nicht in der Rangliste. Hausspieler
 * (cup-hausspieler.ts) nur, solange ihr Schalter an ist: Wird er
 * ausgeschaltet, verschwinden sie sofort aus der Liste, ohne dass eine
 * Zeile gelöscht werden muss.
 */
const wertbar = (mitHausspielern: boolean) =>
  and(
    isNull(s.account.gastSeit),
    isNull(s.account.anonymizedAt),
    mitHausspielern ? undefined : eq(s.account.hausspieler, false),
  );

/**
 * Alle Cup-Runden, durchnummeriert je Konto, Tag und Spiel: `rang` 1 ist die
 * beste. Unter gleich hohen die früher gebuchte, dann die Partie-Kennung —
 * damit dieselbe Anfrage immer dieselbe Runde auswählt.
 */
function nummeriert(db: Db, bedingung?: SQL) {
  return db
    .select({
      accountId: s.cupPokal.accountId,
      gameId: s.cupPokal.gameId,
      tag: s.cupPokal.tag,
      pokale: s.cupPokal.pokale,
      platz: s.cupPokal.platz,
      boost: s.cupPokal.boost,
      rang: sql<number>`row_number() over (partition by ${s.cupPokal.accountId}, ${s.cupPokal.tag}, ${s.cupPokal.gameId} order by ${s.cupPokal.pokale} desc, ${s.cupPokal.erstellt}, ${s.cupPokal.partyId})`.as(
        'rang',
      ),
    })
    .from(s.cupPokal)
    .where(and(imCup(), bedingung))
    .as('nummeriert');
}

const vergleich = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export async function cupStand(
  db: Db,
  accountId: string,
  jetzt?: Date,
  optionen: { readonly mitHausspielern?: boolean; readonly heute?: string } = {},
): Promise<CupStand> {
  const mitHausspielern = optionen.mitHausspielern ?? false;
  // `heute` setzt nur der Dev-Bereich, um jeden Cup-Tag anzusehen.
  const heute = optionen.heute ?? cupHeute(jetzt);

  // Eine Abfrage für Rangliste UND Platz je Spiel: je Konto und Spiel die
  // Summe der zählenden Runden.
  const alle = nummeriert(db);
  const jeSpiel = await db
    .select({
      accountId: alle.accountId,
      name: s.account.displayName,
      skin: s.accountAvatar.itemId,
      spiel: alle.gameId,
      pokale: sql<number>`cast(sum(${alle.pokale}) filter (where ${alle.rang} <= ${RUNDEN_JE_SPIEL}) as integer)`,
      runden: sql<number>`cast(count(*) as integer)`,
    })
    .from(alle)
    .innerJoin(s.account, eq(s.account.id, alle.accountId))
    .leftJoin(s.accountAvatar, and(eq(s.accountAvatar.accountId, alle.accountId), eq(s.accountAvatar.slot, 'skin')))
    .where(wertbar(mitHausspielern))
    .groupBy(alle.accountId, s.account.displayName, s.accountAvatar.itemId, alle.gameId);

  const konten = new Map<string, Omit<CupZeile, 'platz'>>();
  for (const z of jeSpiel) {
    const bisher = konten.get(z.accountId);
    konten.set(z.accountId, {
      accountId: z.accountId,
      name: z.name,
      skin: z.skin,
      pokale: (bisher?.pokale ?? 0) + Number(z.pokale),
      runden: (bisher?.runden ?? 0) + Number(z.runden),
    });
  }
  const rangliste = mitRang(
    [...konten.values()].sort(
      (a, b) => b.pokale - a.pokale || vergleich(a.name, b.name) || vergleich(a.accountId, b.accountId),
    ),
  );

  const [konto] = await db
    .select({ gastSeit: s.account.gastSeit })
    .from(s.account)
    .where(eq(s.account.id, accountId));
  const gast = Boolean(konto?.gastSeit);

  // Die eigenen Zahlen auch für Gäste: Sie sehen, was sie mit einem Konto hätten.
  const meine = nummeriert(db, eq(s.cupPokal.accountId, accountId));
  const eigene = await db
    .select({
      spiel: meine.gameId,
      tag: meine.tag,
      pokale: meine.pokale,
      platz: meine.platz,
      boost: meine.boost,
      rang: meine.rang,
    })
    .from(meine)
    .orderBy(meine.rang);
  const gezaehlt = eigene.filter((z) => Number(z.rang) <= RUNDEN_JE_SPIEL);
  const summe = (zeilen: readonly { pokale: number }[]) => zeilen.reduce((n, z) => n + z.pokale, 0);

  const spiele: CupSpielPlatz[] = [];
  if (!gast) {
    for (const spiel of new Set(eigene.map((z) => z.spiel))) {
      const rang = mitRang(
        jeSpiel
          .filter((z) => z.spiel === spiel)
          .map((z) => ({ accountId: z.accountId, pokale: Number(z.pokale) }))
          .sort((a, b) => b.pokale - a.pokale),
      );
      const mein = rang.find((z) => z.accountId === accountId);
      if (mein) spiele.push({ spiel, platz: mein.platz, von: rang.length, pokale: mein.pokale });
    }
    spiele.sort((a, b) => a.platz - b.platz || b.pokale - a.pokale || vergleich(a.spiel, b.spiel));
  }

  const vonHeute = gezaehlt.filter((z) => z.tag === heute);
  const heuteSpiele: CupHeuteSpiel[] = [...new Set(vonHeute.map((z) => z.spiel))]
    .map((spiel) => {
      const runden = vonHeute
        .filter((z) => z.spiel === spiel)
        .map((z) => ({ pokale: z.pokale, platz: z.platz, boost: z.boost }));
      return { spiel, pokale: summe(runden), runden };
    })
    .sort((a, b) => b.pokale - a.pokale || vergleich(a.spiel, b.spiel));

  const mein = rangliste.find((z) => z.accountId === accountId);
  const ich: CupIch = {
    gast,
    platz: gast ? null : (mein?.platz ?? null),
    pokale: summe(gezaehlt),
    runden: eigene.length,
    heute: summe(vonHeute),
    heuteSpiele,
    spiele,
  };

  return {
    phase: cupPhase(heute),
    heute,
    start: CUP_START,
    ende: CUP_ENDE,
    sichtbarBis: CUP_SICHTBAR_BIS,
    // Im Dev-Bereich steht dort der gewählte Tag — der Bildschirm zeigt dann „Probebetrieb“.
    probeTag: optionen.heute ?? cupProbe(),
    plan: boostSicht(heute),
    teilnehmer: rangliste.length,
    rangliste: rangliste.slice(0, RANGLISTE_LAENGE),
    rundenJeSpiel: RUNDEN_JE_SPIEL,
    ich,
  };
}
