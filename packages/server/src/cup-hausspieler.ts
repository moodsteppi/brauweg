/**
 * Cup-Hausspieler (21.12.2026): Die Cup-Rangliste soll nicht leer aussehen.
 *
 * Dieselben Konten wie in den Hausrunden (`account.hausspieler`, Namen und
 * Profilbilder aus hausrunden.ts) sammeln über den Tag verteilt Cup-Pokale —
 * nach derselben Formel wie echte Spieler (`pokaleFuer`), mit Platz, Gegnern,
 * Boost und Abnahme. Gespielt wird dafür nichts: Es entsteht nur die Zeile in
 * `cup_pokal`, die eine echte Partie auch hinterließe.
 *
 * Zusätzlich setzen sie sich an echte Tische: Findet die Online-Suche
 * während des Cups keine Mitspieler, nehmen Cup-Hausspieler die Bot-Plätze
 * ein (`cupHausspielerSetzen`, unten) — man spielt also gegen dieselben
 * Namen, die in der Rangliste stehen.
 *
 * Wie viel einer spielt, ist je Konto fest (`PROFILE`), damit die Liste
 * glaubwürdig bleibt: wenige Vielspieler, viele, die abends ein paar Runden
 * drehen. Über den Tag folgt das Ziel `TAGESKURVE` (abends mehr als nachts).
 * Jeder Takt holt nach, was bis jetzt hätte gespielt sein sollen — höchstens
 * `JE_TAKT` Runden, damit ein Neustart mittags nicht alles auf einmal bucht.
 *
 * Ein- und ausgeschaltet wird mit `CUP_HAUSSPIELER=an|aus`, Vorgabe wie bei
 * der Tarnung der Hausspieler: staging an, Produktion aus. Ausgeschaltet
 * bucht der Takt nichts, UND die Rangliste blendet die Konten aus
 * (`cupStand`, `mitHausspielern`) — schon gebuchte Zeilen bleiben liegen und
 * erscheinen wieder, wenn man ihn erneut einschaltet.
 *
 * Gewinne gibt es im Cup keine. Käme je ein Preis dazu, müssen Hausspieler
 * aus dessen Wertung heraus — sonst gewinnt ihn ein Konto, das nie gespielt hat.
 */

import { randomInt, randomUUID } from 'node:crypto';

import { and, count, eq, gte, inArray, isNotNull, isNull } from 'drizzle-orm';
import type { GameId } from '@brauweg/game-api';

import * as s from './db/schema.js';
import type { Db } from './db/types.js';
import { cupProbeFuerKonten } from './cup-probe.js';
import { BOOST_PLAN, boostFaktor, cupHeute, cupPhase, pokaleFuer } from './cup.js';
import { hausspielerKonten } from './hausrunden.js';
import { requireModule } from './games/registry.js';

/** Alle drei Minuten ein Takt; bei 28 Konten ein paar Dutzend kleine Abfragen. */
export const TAKT_MS = 3 * 60_000;
/** Mehr bucht ein Konto je Takt nicht nach. */
export const JE_TAKT = 2;

/**
 * Runden je Tag für die ersten Hausspieler-Konten (nach Kennung sortiert).
 * Länge = Zahl der Cup-Hausspieler; die übrigen Hausrunden-Konten bleiben
 * draußen, damit nicht jeder Name aus der Doppelkopf-Lobby auch im Cup steht.
 */
export const PROFILE: readonly number[] = [
  22, 18, 16, 14, 12, 11, 10, 9, 8, 8, 7, 7, 6, 6, 5, 5, 5, 4, 4, 4, 3, 3, 3, 2, 2, 2, 1, 1,
];

/** Gewicht je Berliner Stunde 0–23: In den Ferien wird auch tagsüber gespielt, abends am meisten. */
export const TAGESKURVE: readonly number[] = [
  0.8, 0.4, 0.2, 0.1, 0.1, 0.1, 0.2, 0.4, 0.7, 1, 1.2, 1.4, 1.5, 1.5, 1.6, 1.8, 2, 2.3, 2.6, 2.8, 2.8, 2.5, 2, 1.4,
];

/** Spiele, die im Cup werten (Tisch-Spiele aus dem Boost-Plan), ohne Doppelte. */
export const CUP_SPIELE: readonly string[] = [
  ...new Set(Object.values(BOOST_PLAN).flatMap((tag) => tag.map((b) => b.spiel))),
];

/**
 * Wann der Takt zuletzt lief und wann er wieder läuft — nur für den
 * Countdown im Dev-Bereich (`GET /api/cup/dev/takt`), damit man dort sieht,
 * wann die nächste Fake-Aktivität kommt. Geschrieben vom Intervall in
 * index.ts; ohne Takt (Schalter aus) bleibt `an` falsch.
 */
export const cupTaktStand: {
  an: boolean;
  letzter: string | null;
  letzteGebucht: number | null;
  naechster: string | null;
} = { an: false, letzter: null, letzteGebucht: null, naechster: null };

export function cupHausspielerAn(stage: string, env: NodeJS.ProcessEnv = process.env): boolean {
  const wert = env.CUP_HAUSSPIELER?.trim().toLowerCase();
  if (wert === 'an') return true;
  if (wert === 'aus') return false;
  return stage === 'staging';
}

/** Stunde und Minute in Berlin — der Tag der Hausspieler folgt derselben Uhr wie der Cup. */
function berlinerUhr(jetzt: Date): { stunde: number; minute: number; sekunde: number } {
  const teile = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Berlin',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(jetzt);
  const wert = (typ: string) => Number(teile.find((t) => t.type === typ)?.value ?? 0);
  return { stunde: wert('hour'), minute: wert('minute'), sekunde: wert('second') };
}

/** Anteil des Tagesziels, der bis `jetzt` gespielt sein sollte (0 … 1). */
export function tagesAnteil(jetzt: Date): number {
  const { stunde, minute } = berlinerUhr(jetzt);
  const gesamt = TAGESKURVE.reduce((a, b) => a + b, 0);
  const bisher = TAGESKURVE.slice(0, stunde).reduce((a, b) => a + b, 0) + TAGESKURVE[stunde]! * (minute / 60);
  return Math.min(1, bisher / gesamt);
}

/** Beginn des Berliner Tages als Zeitpunkt — zum Zählen, was heute schon gebucht ist. */
export function berlinerMitternacht(jetzt: Date): Date {
  const { stunde, minute, sekunde } = berlinerUhr(jetzt);
  return new Date(jetzt.getTime() - ((stunde * 60 + minute) * 60 + sekunde) * 1000 - jetzt.getMilliseconds());
}

/** Kleine feste Streuung je Konto und Tag (0,6 … 1,3), damit nicht jeder Tag gleich aussieht. */
export function tagesLaune(kontoId: string, tag: string): number {
  let h = 2166136261;
  for (const z of `${kontoId}:${tag}`) h = Math.imul(h ^ z.charCodeAt(0), 16777619);
  return 0.6 + ((h >>> 0) % 71) / 100;
}

/** Wie viele Sitze ein Tisch dieses Spiels bei der Suche hat — vom Modul, nicht geraten. */
function sitzeFuer(spiel: string): number {
  try {
    const meta = requireModule(spiel as GameId).meta;
    return meta.suchSitze ?? Math.max(...meta.seatCounts);
  } catch {
    return 4;
  }
}

export interface CupHausRunde {
  readonly spiel: string;
  readonly platz: number;
  readonly sitze: number;
  readonly gegnerMenschen: number;
}

/**
 * Eine ausgedachte Runde. Gut die Hälfte im geboosteten Spiel des Tages (so
 * verhalten sich echte Spieler auch), sonst eines von zwei Lieblingsspielen
 * des Kontos. Der Platz hängt an einem festen Können je Konto, damit nicht
 * alle gleich stark sind. Meist unter Menschen, manchmal mit Bot.
 */
export function denkeRundeAus(
  kontoIndex: number,
  tag: string,
  zufall: (n: number) => number = randomInt,
): CupHausRunde {
  const boosts = BOOST_PLAN[tag] ?? [];
  const lieblinge = [CUP_SPIELE[(kontoIndex * 5) % CUP_SPIELE.length]!, CUP_SPIELE[(kontoIndex * 11 + 3) % CUP_SPIELE.length]!];
  const spiel =
    boosts.length > 0 && zufall(100) < 55 ? boosts[zufall(boosts.length)]!.spiel : lieblinge[zufall(lieblinge.length)]!;
  const sitze = Math.max(2, sitzeFuer(spiel));
  // Können 0 … 1: Konto 0 am stärksten, aber nicht unschlagbar.
  const koennen = 1 - (kontoIndex % 10) / 12;
  const wurf = zufall(1000) / 1000;
  const platz = Math.min(sitze, 1 + Math.floor(Math.pow(wurf, 0.5 + koennen) * sitze));
  const gegnerMenschen = Math.max(0, sitze - 1 - (zufall(100) < 30 ? 1 : 0));
  return { spiel, platz, sitze, gegnerMenschen };
}

/**
 * Ein Takt: Für jeden Cup-Hausspieler so viele Runden nachbuchen, wie bis
 * jetzt nach Profil und Tageskurve gespielt sein sollten. Liefert die Zahl
 * gebuchter Runden (für Log und Test).
 */
export async function pflegeCupHausspieler(
  db: Db,
  jetzt: Date = new Date(),
  zufall: (n: number) => number = randomInt,
  /** Nur der Dev-Bereich: auf diesen Cup-Tag buchen statt auf heute. */
  tagFest?: string,
): Promise<number> {
  const tag = tagFest ?? cupHeute(jetzt);
  if (cupPhase(tag) !== 'laeuft') return 0;

  const konten = (await hausspielerKonten(db)).sort((a, b) => a.id.localeCompare(b.id)).slice(0, PROFILE.length);
  const anteil = tagesAnteil(jetzt);
  const seit = berlinerMitternacht(jetzt);
  let gebucht = 0;

  for (const [i, konto] of konten.entries()) {
    await skinFuer(db, konto.id, i);
    const ziel = Math.floor(PROFILE[i]! * tagesLaune(konto.id, tag) * anteil);
    // Gezählt wird, was seit Berliner Mitternacht entstand — auf staging steht
    // der Cup-Tag fest (CUP_HEUTE), der echte Tag wechselt trotzdem.
    const [heute] = await db
      .select({ n: count() })
      .from(s.cupPokal)
      .where(and(eq(s.cupPokal.accountId, konto.id), eq(s.cupPokal.tag, tag), gte(s.cupPokal.erstellt, seit)));
    const offen = Math.min(JE_TAKT, ziel - (heute?.n ?? 0));

    for (let k = 0; k < offen; k++) {
      const runde = denkeRundeAus(i, tag, zufall);
      const [bisher] = await db
        .select({ n: count() })
        .from(s.cupPokal)
        .where(
          and(eq(s.cupPokal.accountId, konto.id), eq(s.cupPokal.gameId, runde.spiel as GameId), eq(s.cupPokal.tag, tag)),
        );
      const boost = boostFaktor(tag, runde.spiel);
      const pokale = pokaleFuer({
        spiel: runde.spiel,
        platz: runde.platz,
        plaetze: Array.from({ length: runde.sitze }, (_, p) => p + 1),
        gegnerMenschen: runde.gegnerMenschen,
        gegnerBots: runde.sitze - 1 - runde.gegnerMenschen,
        rundeHeute: (bisher?.n ?? 0) + 1,
        boost,
      });
      await db.insert(s.cupPokal).values({
        accountId: konto.id,
        partyId: randomUUID(),
        gameId: runde.spiel as GameId,
        tag,
        pokale,
        platz: runde.platz,
        sitze: runde.sitze,
        boost,
        // Ausdrücklich die Uhr des Takts, nicht now() der Datenbank: Gezählt
        // wird oben gegen `seit`, und beide müssen dieselbe Uhr meinen.
        erstellt: jetzt,
      });
      gebucht++;
    }
  }
  return gebucht;
}

/**
 * Ein Skin fürs Porträt in der Rangliste. Ohne stünden dort 28 gleiche
 * Grundpinguine — echte Ranglisten sind bunter. Nur gesetzt, wenn das Konto
 * noch keinen trägt; nur Skins, die es im Katalog wirklich gibt (kosmetik.ts).
 */
const SKINS = ['skin-weihnacht', 'skin-lebkuchen', 'skin-basis', 'skin-kuh', 'skin-rennfahrer', 'skin-astronaut'];

async function skinFuer(db: Db, kontoId: string, index: number): Promise<void> {
  // Jeder Dritte bleibt beim Grundpinguin, wie bei echten Konten.
  if (index % 3 === 2) return;
  await db
    .insert(s.accountAvatar)
    .values({ accountId: kontoId, slot: 'skin', itemId: SKINS[index % SKINS.length]! })
    .onConflictDoNothing();
}

// ---------------------------------------------------------------------------
// Am Tisch: Hausspieler als Mitspieler aus der Suche
// ---------------------------------------------------------------------------

/**
 * Spiele, in denen Hausspieler nicht an den Tisch gesetzt werden. Golf
 * rechnet seine Bots auf den Geräten (docs/GOLF-PLAN.md); ein Bot-Sitz mit
 * Konto ist dort nie geprüft worden. Dann bleibt es bei den namentlichen
 * Bots der Suche.
 */
const NICHT_AM_TISCH: ReadonlySet<string> = new Set(['golf']);

/**
 * Setzt freie Cup-Hausspieler auf die leeren Plätze eines frisch gebauten
 * Suchtisches (suche/vermittlung.ts, `nachBau`), bevor die Bots auffüllen.
 *
 * Wer während des Cups online sucht und niemanden findet, spielt so gegen
 * Conny und Tina — dieselben Namen, die er im Cup-Reiter in der Rangliste
 * sieht —, statt gegen namentliche Bots, die dort nie auftauchen. Am Tisch
 * sitzen sie wie in den Hausrunden als Bot (`is_bot`): Die Laufzeit spielt
 * sie, sie bekommen nichts gebucht, und für die Pokale des Menschen zählen
 * sie als Bots. Ob sie als Bot GEKENNZEICHNET sind, entscheidet wie bisher
 * die Tarnung (`HAUSSPIELER_TARNEN`, iOS getrennt).
 *
 * Frei ist ein Hausspieler, der an keinem wartenden oder laufenden Tisch
 * sitzt. Reichen sie nicht, füllen für den Rest die gewohnten Bots auf.
 */
export async function cupHausspielerSetzen(
  db: Db,
  tischId: string,
  gameId: string,
  jetzt: Date = new Date(),
  zufall: (n: number) => number = randomInt,
): Promise<number> {
  if (NICHT_AM_TISCH.has(gameId)) return 0;
  const sitze = await db.select().from(s.tableSeat).where(eq(s.tableSeat.tableId, tischId));
  // Probe-Cup (cup-probe.ts): wer ihn an hat, bekommt auch die Hausspieler an den Tisch.
  const tag = cupProbeFuerKonten(sitze.map((sitz) => sitz.accountId)) ?? cupHeute(jetzt);
  if (cupPhase(tag) !== 'laeuft') return 0;

  const leer = sitze.filter((sitz) => !sitz.accountId && !sitz.isBot).sort((a, b) => a.seatIndex - b.seatIndex);
  if (leer.length === 0) return 0;

  const konten = (await hausspielerKonten(db)).sort((a, b) => a.id.localeCompare(b.id)).slice(0, PROFILE.length);
  const besetzt = new Set(
    (
      await db
        .select({ id: s.tableSeat.accountId })
        .from(s.tableSeat)
        .innerJoin(s.gameTable, eq(s.gameTable.id, s.tableSeat.tableId))
        .where(
          and(
            isNotNull(s.tableSeat.accountId),
            inArray(s.gameTable.status, ['waiting', 'running']),
            inArray(
              s.tableSeat.accountId,
              konten.map((k) => k.id),
            ),
          ),
        )
    ).map((z) => z.id),
  );
  const frei = konten.filter((k) => !besetzt.has(k.id)).map((k) => k.id);
  // Mischen, damit nicht immer dieselben drei am Tisch sitzen.
  for (let i = frei.length - 1; i > 0; i--) {
    const j = zufall(i + 1);
    [frei[i], frei[j]] = [frei[j]!, frei[i]!];
  }

  let gesetzt = 0;
  for (const [i, platz] of leer.entries()) {
    const konto = frei[i];
    if (!konto) break;
    const zeilen = await db
      .update(s.tableSeat)
      .set({ accountId: konto, isBot: true })
      .where(
        and(eq(s.tableSeat.tableId, tischId), eq(s.tableSeat.seatIndex, platz.seatIndex), isNull(s.tableSeat.accountId)),
      )
      .returning({ seat: s.tableSeat.seatIndex });
    gesetzt += zeilen.length;
  }
  return gesetzt;
}
