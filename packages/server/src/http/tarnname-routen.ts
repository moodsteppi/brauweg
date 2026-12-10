/**
 * Tarnname am Tisch — nur für Admins (Robin, 10.12.2026, src/tarnname.ts, Migration 0057).
 *
 *   GET /api/me/tarnname   { an, eigene }      403 für alle anderen
 *   PUT /api/me/tarnname   { an, eigene }  →   derselbe Stand, bereinigt
 *
 * Die Einstellungen zeigen den Abschnitt nur, wenn GET nicht mit 403 antwortet.
 */

import type { FastifyInstance, FastifyRequest } from 'fastify';
import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';

import type { AdminListe } from '../admin.js';
import * as s from '../db/schema.js';
import type { Db } from '../db/types.js';
import { forbidden } from '../errors.js';
import { TARN_MAX_LAENGE, TARN_MAX_NAMEN, saubereListe } from '../tarnname.js';

type Grenze = { max: number; timeWindow: string };

export interface TarnnameRoutenDeps {
  readonly db: Db;
  readonly admins?: Pick<AdminListe, 'istAdmin'>;
  readonly requireAccount: (request: FastifyRequest) => Promise<string>;
  readonly limitSchreiben: Grenze;
  readonly limitAllgemein: Grenze;
}

const meldung = z.object({
  an: z.boolean(),
  eigene: z.array(z.string().max(TARN_MAX_LAENGE * 2)).max(TARN_MAX_NAMEN * 2),
});

export function tarnnameRouten(app: FastifyInstance, deps: TarnnameRoutenDeps): void {
  const nurAdmin = async (request: FastifyRequest): Promise<string> => {
    const accountId = await deps.requireAccount(request);
    if (!(await deps.admins?.istAdmin(accountId))) throw forbidden('nurAdmin');
    return accountId;
  };

  app.get('/api/me/tarnname', { config: { rateLimit: deps.limitAllgemein } }, async (request, reply) => {
    const accountId = await nurAdmin(request);
    const [zeile] = await deps.db
      .select({ an: s.adminTarnname.an, eigene: s.adminTarnname.eigene })
      .from(s.adminTarnname)
      .where(eq(s.adminTarnname.accountId, accountId));
    return reply.send({ an: zeile?.an ?? false, eigene: zeile?.eigene ?? [] });
  });

  app.put('/api/me/tarnname', { config: { rateLimit: deps.limitSchreiben } }, async (request, reply) => {
    const accountId = await nurAdmin(request);
    const { an, eigene: roh } = meldung.parse(request.body ?? {});
    const eigene = saubereListe(roh);
    await deps.db
      .insert(s.adminTarnname)
      .values({ accountId, an, eigene })
      .onConflictDoUpdate({ target: s.adminTarnname.accountId, set: { an, eigene, aktualisiert: sql`now()` } });
    return reply.send({ an, eigene });
  });
}
