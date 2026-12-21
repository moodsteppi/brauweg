/**
 * BroweGGames-Cup: buchen und lesen (Regeln in cup.ts, Tabelle `cup_pokal`).
 *
 * Gebucht wird am Partie-Ende (runtime/party.ts, `cupBuchen`), gelesen über
 * `GET /api/cup` (http/cup-routen.ts). Gäste bekommen ihre Pokale gebucht,
 * stehen aber nicht in der Rangliste: Ein Gastkonto entsteht mit einem Klick
 * (siehe `gastSeit` in db/schema.ts). Sichert der Gast sein Konto, fällt
 * `gastSeit` auf NULL — und seine Pokale erscheinen, ohne dass etwas
 * umgebucht werden muss. Genau das ist der Anreiz im Hinweis des Reiters.
 */

import { cupProbeFuerKonten } from './cup-probe.js';
import { and, count, desc, eq, gte, inArray, isNotNull, isNull, lte, sql } from 'drizzle-orm';
import type { GameId } from '@brauweg/game-api';

import * as s from './db/schema.js';
import type { Db } from './db/types.js';
import {
  CUP_ENDE,
  CUP_SICHTBAR_BIS,
  CUP_START,
  boostFaktor,
  boostSicht,
  cupHeute,
  cupPhase,
  cupProbe,
  pokaleFuer,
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

    const [bisher] = await db
      .select({ n: count() })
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
      rundeHeute: (bisher?.n ?? 0) + 1,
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
    if (zeilen.length > 0) gebucht.push({ seat: st.seat, pokale, boost });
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
  readonly runden: number;
}

export interface CupSpielPlatz {
  readonly spiel: string;
  readonly platz: number;
  readonly von: number;
  readonly pokale: number;
}

export interface CupIch {
  readonly gast: boolean;
  /** Null, solange (noch) nichts gebucht ist oder für Gäste. */
  readonly platz: number | null;
  readonly pokale: number;
  readonly runden: number;
  /** Pokale am heutigen Cup-Tag. */
  readonly heute: number;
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

export async function cupStand(
  db: Db,
  accountId: string,
  jetzt?: Date,
  optionen: { readonly mitHausspielern?: boolean; readonly heute?: string } = {},
): Promise<CupStand> {
  const mitHausspielern = optionen.mitHausspielern ?? false;
  // `heute` setzt nur der Dev-Bereich, um jeden Cup-Tag anzusehen.
  const heute = optionen.heute ?? cupHeute(jetzt);
  const summe = sql<number>`cast(sum(${s.cupPokal.pokale}) as integer)`;
  const runden = sql<number>`cast(count(*) as integer)`;

  const gesamt = await db
    .select({
      accountId: s.cupPokal.accountId,
      name: s.account.displayName,
      skin: s.accountAvatar.itemId,
      pokale: summe,
      runden,
    })
    .from(s.cupPokal)
    .innerJoin(s.account, eq(s.account.id, s.cupPokal.accountId))
    .leftJoin(
      s.accountAvatar,
      and(eq(s.accountAvatar.accountId, s.cupPokal.accountId), eq(s.accountAvatar.slot, 'skin')),
    )
    .where(and(imCup(), wertbar(mitHausspielern)))
    .groupBy(s.cupPokal.accountId, s.account.displayName, s.accountAvatar.itemId)
    .orderBy(desc(summe), s.account.displayName);

  const rangliste = mitRang(gesamt.map((z) => ({ ...z, pokale: Number(z.pokale), runden: Number(z.runden) })));

  const [konto] = await db
    .select({ gastSeit: s.account.gastSeit })
    .from(s.account)
    .where(eq(s.account.id, accountId));
  const gast = Boolean(konto?.gastSeit);

  // Die eigenen Zahlen auch für Gäste: Sie sehen, was sie mit einem Konto hätten.
  const eigene = await db
    .select({ spiel: s.cupPokal.gameId, tag: s.cupPokal.tag, pokale: s.cupPokal.pokale })
    .from(s.cupPokal)
    .where(and(eq(s.cupPokal.accountId, accountId), imCup()));

  // Platz je Spiel: alle wertbaren Konten dieses Spiels nach Pokalen.
  const meineSpiele = [...new Set(eigene.map((z) => z.spiel))];
  const spiele: CupSpielPlatz[] = [];
  if (!gast) {
    for (const spiel of meineSpiele) {
      const zeilen = await db
        .select({ accountId: s.cupPokal.accountId, pokale: summe })
        .from(s.cupPokal)
        .innerJoin(s.account, eq(s.account.id, s.cupPokal.accountId))
        .where(and(imCup(), wertbar(mitHausspielern), eq(s.cupPokal.gameId, spiel)))
        .groupBy(s.cupPokal.accountId)
        .orderBy(desc(summe));
      const rang = mitRang(zeilen.map((z) => ({ ...z, pokale: Number(z.pokale) })));
      const mein = rang.find((z) => z.accountId === accountId);
      if (mein) spiele.push({ spiel, platz: mein.platz, von: rang.length, pokale: mein.pokale });
    }
    spiele.sort((a, b) => a.platz - b.platz || b.pokale - a.pokale);
  }

  const mein = rangliste.find((z) => z.accountId === accountId);
  const ich: CupIch = {
    gast,
    platz: gast ? null : (mein?.platz ?? null),
    pokale: eigene.reduce((n, z) => n + z.pokale, 0),
    runden: eigene.length,
    heute: eigene.filter((z) => z.tag === heute).reduce((n, z) => n + z.pokale, 0),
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
    ich,
  };
}
