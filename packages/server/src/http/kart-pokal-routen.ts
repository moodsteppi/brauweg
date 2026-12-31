/**
 * Kartrennen allein — Sterne und Kronen der Pokale am Konto (09.12.2026, Migration 0056).
 *
 *   GET  /api/kart/pokale   { pokale: { <pokal>: { sterne, krone } } }
 *   POST /api/kart/pokale   { pokale: { <pokal>: { sterne, krone } } } → derselbe Stand nach dem Zusammenführen
 *
 * Gefahren wird allein gegen Bots auf dem Gerät; der Server spielt nicht mit.
 * Bis hierher lag der Stand nur im `localStorage`: Am Handy freigefahren, war
 * der Stern-Cup am PC trotzdem gesperrt, und ein gelöschtes Safari nahm alle
 * Sterne mit (Robin, 09.12.2026: „Wieso wird das auf dem Gerät und nicht
 * Account gespeichert“). Das Gerät bleibt der schnelle Zwischenspeicher, das
 * Konto die Wahrheit, die beide Seiten beim Öffnen des Menüs abgleichen
 * (client: minispiele/kart/pokal.ts).
 *
 * Darum keine Prüfung, ob die Sterne „echt“ sind: Es gibt dafür keine Münzen,
 * keine Trophäen und keine Rangliste — wer fälscht, schaltet sich selbst einen
 * Pokal frei. Sobald es dort Belohnungen gibt, muss der Server mitrechnen.
 *
 * Zusammengeführt wird nur nach oben (mehr Sterne, Krone dazu). Ein Gerät mit
 * altem Stand, das eine Woche offline lag, setzt also nichts zurück.
 */

import type { FastifyInstance, FastifyRequest } from 'fastify';
import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';

import * as s from '../db/schema.js';
import type { Db } from '../db/types.js';

type Grenze = { max: number; timeWindow: string };

export interface KartPokalRoutenDeps {
  readonly db: Db;
  readonly requireAccount: (request: FastifyRequest) => Promise<string>;
  readonly limitSchreiben: Grenze;
  readonly limitAllgemein: Grenze;
}

/**
 * Kennungen wie im Client (`POKALE` in pokal.ts: 'bro', 'stern', …). Der Server
 * kennt die Liste nicht, damit ein neuer Pokal kein Server-Update braucht
 * (Release-Takt: der Server zieht erst mit der nächsten App nach). Er begrenzt
 * nur Form und Zahl, damit niemand das Konto mit Müll füllt.
 */
const pokalName = z.string().regex(/^[a-z][a-z0-9-]{0,23}$/);
const eintrag = z.object({ sterne: z.number().int().min(0).max(3), krone: z.boolean() });
const meldung = z.object({ pokale: z.record(pokalName, eintrag).refine((p) => Object.keys(p).length <= 16, 'zuViele') });

type Stand = Record<string, { sterne: number; krone: boolean }>;

async function standVon(db: Db, accountId: string): Promise<Stand> {
  const zeilen = await db
    .select({ pokal: s.kartPokal.pokal, sterne: s.kartPokal.sterne, krone: s.kartPokal.krone })
    .from(s.kartPokal)
    .where(eq(s.kartPokal.accountId, accountId));
  const stand: Stand = {};
  for (const z of zeilen) stand[z.pokal] = { sterne: z.sterne, krone: z.krone };
  return stand;
}

export function kartPokalRouten(app: FastifyInstance, deps: KartPokalRoutenDeps): void {
  app.get('/api/kart/pokale', { config: { rateLimit: deps.limitAllgemein } }, async (request, reply) => {
    const accountId = await deps.requireAccount(request);
    return reply.send({ pokale: await standVon(deps.db, accountId) });
  });

  app.post('/api/kart/pokale', { config: { rateLimit: deps.limitSchreiben } }, async (request, reply) => {
    const accountId = await deps.requireAccount(request);
    const { pokale } = meldung.parse(request.body ?? {});
    for (const [pokal, e] of Object.entries(pokale)) {
      // Nur nach oben: GREATEST und OR in der Datenbank, nicht im Speicher — zwei Geräte zugleich verlieren so nichts.
      await deps.db
        .insert(s.kartPokal)
        .values({ accountId, pokal, sterne: e.sterne, krone: e.krone })
        .onConflictDoUpdate({
          target: [s.kartPokal.accountId, s.kartPokal.pokal],
          set: {
            sterne: sql`GREATEST(${s.kartPokal.sterne}, excluded.sterne)`,
            krone: sql`(${s.kartPokal.krone} OR excluded.krone)`,
            aktualisiert: sql`now()`,
          },
        });
    }
    return reply.send({ pokale: await standVon(deps.db, accountId) });
  });
}
