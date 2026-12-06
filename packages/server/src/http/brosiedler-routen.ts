/**
 * Brosiedler — Sicherung der Spielstände (05.12.2026, Migration 0050).
 *
 *   GET  /api/brosiedler                      die Köpfe aller Plätze (ohne Daten)
 *   GET  /api/brosiedler/platz/:platz         Kopf und Daten eines Platzes
 *   POST /api/brosiedler/platz/:platz         { kopf, daten } sichern
 *   POST /api/brosiedler/platz/:platz/loeschen { gespeichert } löschen
 *
 * Gerechnet wird nur auf dem Gerät: Der Kern liegt im Client und ist
 * deterministisch, aber der Server spielt nicht mit. Er verwahrt nur, damit
 * eine Siedlung einen Gerätewechsel, ein gelöschtes Safari oder eine neu
 * installierte App übersteht (bis hierher lag sie nur im `localStorage`).
 * Darum keine Prüfung des Inhalts: Wer den Stand fälscht, betrügt sich in
 * einem Solospiel ohne Rangliste selbst. Es gibt keine Münzen oder Edelsteine
 * aus Brosiedler — sobald es die gibt, muss der Server mitrechnen.
 *
 * Der neuere Stand gewinnt (`gespeichert`, Uhr des Geräts). Ein älterer wird
 * abgewiesen statt überschrieben: Sonst sicherte ein Handy, das eine Woche im
 * Flugmodus lag, seine alte Siedlung über die neue vom Tablet.
 */

import type { FastifyInstance, FastifyRequest } from 'fastify';
import { and, eq, lte, sql } from 'drizzle-orm';
import { z } from 'zod';

import * as s from '../db/schema.js';
import type { Db } from '../db/types.js';

type Grenze = { max: number; timeWindow: string };

export interface BrosiedlerRoutenDeps {
  readonly db: Db;
  readonly requireAccount: (request: FastifyRequest) => Promise<string>;
  readonly limitSchreiben: Grenze;
  readonly limitAllgemein: Grenze;
}

/** Wie im Client (oberflaeche/speicher.ts). */
export const BROSIEDLER_PLAETZE = 3;

/**
 * Größter gepackter Stand (Base64). Die Demo-Siedlung nach fünf Spielstunden
 * ist roh 600 kB und gepackt rund 60 kB; Luft für sehr lange Partien, aber
 * weit unter dem, was eine Zeile in Postgres verträgt.
 */
export const BROSIEDLER_MAX_DATEN = 1_500_000;

const platzParam = z.object({ platz: z.coerce.number().int().min(0).max(BROSIEDLER_PLAETZE - 1) });

/** Die Kopfzeile des Menüs — dieselben Felder wie `Kopfzeile` im Client. */
const kopfSchema = z.object({
  name: z.string().max(80),
  takt: z.number().finite().min(0),
  // Darf krumm sein: Das Zeitkonto des Spiels rechnet in Bruchteilen von Millisekunden.
  gespeichert: z.number().finite().min(0),
  bewohner: z.number().finite().min(0),
  stufe: z.number().int().min(0).max(3),
  saat: z.number().finite(),
});

const sichernSchema = z.object({
  kopf: kopfSchema,
  // Base64 (gzip). Nur die Zeichen prüfen, nicht entpacken: Der Server liest den Stand nie.
  daten: z.string().min(1).max(BROSIEDLER_MAX_DATEN).regex(/^[A-Za-z0-9+/]+=*$/),
});

const loeschenSchema = z.object({ gespeichert: z.number().finite().min(0) });

export function brosiedlerRouten(app: FastifyInstance, deps: BrosiedlerRoutenDeps): void {
  app.get('/api/brosiedler', { config: { rateLimit: deps.limitAllgemein } }, async (request, reply) => {
    const accountId = await deps.requireAccount(request);
    const zeilen = await deps.db
      .select({ platz: s.siedlungStand.platz, kopf: s.siedlungStand.kopf, gespeichert: s.siedlungStand.gespeichert })
      .from(s.siedlungStand)
      .where(eq(s.siedlungStand.accountId, accountId));
    return reply.send({
      plaetze: zeilen
        .filter((zl) => zl.platz >= 0 && zl.platz < BROSIEDLER_PLAETZE)
        .sort((a, b) => a.platz - b.platz)
        .map((zl) => ({ platz: zl.platz, kopf: zl.kopf ?? null, gespeichert: zl.gespeichert })),
    });
  });

  app.get('/api/brosiedler/platz/:platz', { config: { rateLimit: deps.limitAllgemein } }, async (request, reply) => {
    const accountId = await deps.requireAccount(request);
    const { platz } = platzParam.parse(request.params);
    const [zeile] = await deps.db
      .select({ kopf: s.siedlungStand.kopf, daten: s.siedlungStand.daten, gespeichert: s.siedlungStand.gespeichert })
      .from(s.siedlungStand)
      .where(and(eq(s.siedlungStand.accountId, accountId), eq(s.siedlungStand.platz, platz)));
    if (!zeile || zeile.kopf === null || zeile.daten === null) {
      return reply.code(404).send({ code: 'nichtGefunden', messageKey: 'error.notFound' });
    }
    return reply.send({ kopf: zeile.kopf, daten: zeile.daten, gespeichert: zeile.gespeichert });
  });

  // Das Spiel sichert alle paar Minuten und beim Verlassen; die Grenze lässt
  // drei Plätze und ein paar Wiederholungen nach einem Funkloch locker durch.
  app.post(
    '/api/brosiedler/platz/:platz',
    { config: { rateLimit: { max: 60, timeWindow: '1 minute' } }, bodyLimit: BROSIEDLER_MAX_DATEN + 16 * 1024 },
    async (request, reply) => {
      const accountId = await deps.requireAccount(request);
      const { platz } = platzParam.parse(request.params);
      const { kopf, daten } = sichernSchema.parse(request.body ?? {});
      const zeit = Math.floor(kopf.gespeichert);
      const angenommen = await deps.db
        .insert(s.siedlungStand)
        .values({ accountId, platz, kopf, daten, gespeichert: zeit })
        .onConflictDoUpdate({
          target: [s.siedlungStand.accountId, s.siedlungStand.platz],
          set: { kopf, daten, gespeichert: zeit, aktualisiert: sql`now()` },
          // Nur über Älteres oder Gleichaltes: Ein Gerät mit veraltetem Stand überschreibt nichts.
          setWhere: lte(s.siedlungStand.gespeichert, zeit),
        })
        .returning({ platz: s.siedlungStand.platz });
      return reply.send({ ok: angenommen.length > 0 });
    },
  );

  app.post(
    '/api/brosiedler/platz/:platz/loeschen',
    { config: { rateLimit: deps.limitSchreiben } },
    async (request, reply) => {
      const accountId = await deps.requireAccount(request);
      const { platz } = platzParam.parse(request.params);
      const zeit = Math.floor(loeschenSchema.parse(request.body ?? {}).gespeichert);
      // Grabstein statt DELETE (siehe schema.ts): Ein zweites Gerät soll erfahren, dass der Platz weg ist.
      const angenommen = await deps.db
        .insert(s.siedlungStand)
        .values({ accountId, platz, kopf: null, daten: null, gespeichert: zeit })
        .onConflictDoUpdate({
          target: [s.siedlungStand.accountId, s.siedlungStand.platz],
          set: { kopf: null, daten: null, gespeichert: zeit, aktualisiert: sql`now()` },
          setWhere: lte(s.siedlungStand.gespeichert, zeit),
        })
        .returning({ platz: s.siedlungStand.platz });
      return reply.send({ ok: angenommen.length > 0 });
    },
  );
}
