/**
 * Tarnname — nur für Admins (Robin, 10.12.2026, src/tarnname.ts, Migrationen 0057/0058).
 *
 *   GET /api/me/tarnname   → { an, eigene, name }      403 für alle anderen
 *   PUT /api/me/tarnname   { an, eigene } → { an, eigene, name }, Liste bereinigt
 *
 * `name` ist der Name, den das Konto danach überall trägt.
 *
 * Die Einstellungen zeigen den Abschnitt nur, wenn GET nicht mit 403 antwortet.
 */

import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';

import type { AdminListe } from '../admin.js';
import type { Db } from '../db/types.js';
import { forbidden } from '../errors.js';
import { TARN_MAX_LAENGE, TARN_MAX_NAMEN, tarnStand, tarnungSetzen } from '../tarnname.js';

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
    return reply.send(await tarnStand(deps.db, accountId));
  });

  app.put('/api/me/tarnname', { config: { rateLimit: deps.limitSchreiben } }, async (request, reply) => {
    const accountId = await nurAdmin(request);
    const { an, eigene } = meldung.parse(request.body ?? {});
    return reply.send(await tarnungSetzen(deps.db, accountId, an, eigene));
  });
}
