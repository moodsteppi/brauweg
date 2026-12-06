/**
 * Live-Blick fuers Team: welche Tische gerade warten oder laufen, und wer
 * daran sitzt (Robin, 06.12.2026).
 *
 * An dem Abend spielte Tom mit Freunden auf staging, und wir sahen nur
 * Zahlen: `/api/aktiv` sagte 9, `/api/games/doppelkopf/aktiv` auch 9 — aber
 * nicht, wie viele Tische, wer mit wem, wer Gast ist oder wer gerade von
 * einem Bot vertreten wird. Gespielt wird ueber die Live-Verbindung, die in
 * den Proxy-Logs nur als „/ws" auftaucht. Die Daten standen alle in der
 * Datenbank (`table_`, `table_seat`, `account`), es fehlte nur der Blick.
 *
 * Anders als team-statistik.ts nennt diese Antwort Personen — Anzeigenamen,
 * nie Mail-Adressen. Deshalb gibt es sie nur hinter dem Team-Schluessel
 * (team-routen.ts), wie alles andere unter /api/team. Gebraucht wird das vor
 * allem auf der Produktion: um zu sehen, ob eine Runde laeuft, bevor man
 * neu startet, und um einen anstoessigen Namen schnell zu finden.
 */

import { asc, eq, inArray } from 'drizzle-orm';

import type { Db } from './db/types.js';
import * as s from './db/schema.js';

export interface LiveSitz {
  readonly platz: number;
  /** null bei freiem Platz. */
  readonly name: string | null;
  readonly gast: boolean;
  readonly bot: boolean;
  /** Teamkonto (zaehlt nicht in den Statistiken). */
  readonly team: boolean;
  /** Hausspieler der Hausrunden (hausrunden.ts): ein Konto mit Namen, am Tisch immer ein Bot. */
  readonly haus: boolean;
  /** Hat die laufende Partie ausdruecklich verlassen (Sitz bleibt fuer die Punkte). */
  readonly verlassen: boolean;
}

export interface LiveTisch {
  readonly id: string;
  readonly spiel: string;
  readonly status: 'waiting' | 'running';
  readonly sichtbarkeit: string;
  readonly clan: string | null;
  readonly plaetze: number;
  readonly runden: number;
  readonly seit: string;
  readonly letzteAktivitaet: string;
  readonly pausiert: boolean;
  readonly sitze: LiveSitz[];
}

export interface TeamLive {
  readonly stand: string;
  readonly summe: {
    readonly tische: number;
    readonly laufend: number;
    readonly wartend: number;
    /**
     * Verschiedene echte Konten an allen Tischen — OHNE Hausspieler. `/api/aktiv`
     * zaehlt sie mit (am 06.12. waren 5 der 9 „Aktiven" auf staging Hausspieler).
     */
    readonly menschen: number;
    readonly gaeste: number;
    readonly hausspieler: number;
  };
  /** Je Spiel: wie viele Tische laufen/warten. */
  readonly spiele: Record<string, { readonly laufend: number; readonly wartend: number }>;
  readonly tische: LiveTisch[];
}

export async function teamLive(db: Db, jetzt = new Date()): Promise<TeamLive> {
  const tischZeilen = await db
    .select({
      id: s.gameTable.id,
      spiel: s.gameTable.gameId,
      status: s.gameTable.status,
      sichtbarkeit: s.gameTable.visibility,
      clan: s.club.name,
      plaetze: s.gameTable.seats,
      runden: s.gameTable.maxRounds,
      seit: s.gameTable.createdAt,
      letzteAktivitaet: s.gameTable.lastActivityAt,
      pausiert: s.gameTable.pausedAt,
    })
    .from(s.gameTable)
    .leftJoin(s.club, eq(s.gameTable.clubId, s.club.id))
    .where(inArray(s.gameTable.status, ['waiting', 'running']))
    .orderBy(asc(s.gameTable.createdAt));

  const ids = tischZeilen.map((t) => t.id);
  const sitzZeilen =
    ids.length === 0
      ? []
      : await db
          .select({
            tisch: s.tableSeat.tableId,
            platz: s.tableSeat.seatIndex,
            konto: s.tableSeat.accountId,
            bot: s.tableSeat.isBot,
            verlassenAm: s.tableSeat.verlassenAm,
            name: s.account.displayName,
            gastSeit: s.account.gastSeit,
            team: s.account.team,
            haus: s.account.hausspieler,
          })
          .from(s.tableSeat)
          .leftJoin(s.account, eq(s.tableSeat.accountId, s.account.id))
          .where(inArray(s.tableSeat.tableId, ids))
          .orderBy(asc(s.tableSeat.seatIndex));

  const sitzeJeTisch = new Map<string, LiveSitz[]>();
  const menschen = new Set<string>();
  const gaeste = new Set<string>();
  const haus = new Set<string>();
  for (const z of sitzZeilen) {
    const liste = sitzeJeTisch.get(z.tisch) ?? [];
    liste.push({
      platz: z.platz,
      name: z.name ?? null,
      gast: z.gastSeit != null,
      bot: z.bot,
      team: z.team ?? false,
      haus: z.haus ?? false,
      verlassen: z.verlassenAm != null,
    });
    sitzeJeTisch.set(z.tisch, liste);
    if (z.konto && z.haus) haus.add(z.konto);
    else if (z.konto) {
      menschen.add(z.konto);
      if (z.gastSeit != null) gaeste.add(z.konto);
    }
  }

  const spiele: Record<string, { laufend: number; wartend: number }> = {};
  const tische: LiveTisch[] = tischZeilen.map((t) => {
    const status = t.status as 'waiting' | 'running';
    const eintrag = (spiele[t.spiel] ??= { laufend: 0, wartend: 0 });
    if (status === 'running') eintrag.laufend++;
    else eintrag.wartend++;
    return {
      id: t.id,
      spiel: t.spiel,
      status,
      sichtbarkeit: t.sichtbarkeit,
      clan: t.clan ?? null,
      plaetze: t.plaetze,
      runden: t.runden,
      seit: t.seit.toISOString(),
      letzteAktivitaet: t.letzteAktivitaet.toISOString(),
      pausiert: t.pausiert != null,
      sitze: sitzeJeTisch.get(t.id) ?? [],
    };
  });

  const laufend = tische.filter((t) => t.status === 'running').length;
  return {
    stand: jetzt.toISOString(),
    summe: { tische: tische.length, laufend, wartend: tische.length - laufend, menschen: menschen.size, gaeste: gaeste.size, hausspieler: haus.size },
    spiele,
    tische,
  };
}
