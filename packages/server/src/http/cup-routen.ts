/**
 * BroweGGames-Cup — der Stand für den Reiter „Cup" (src/cup.ts, src/cup-dienst.ts).
 *
 *   GET /api/cup   { phase, heute, plan, rangliste, ich, … }
 *
 * Nur lesen: Gebucht wird ausschließlich am Partie-Ende im Server. Gäste
 * dürfen fragen (sie sehen den Reiter und ihren eigenen Stand), stehen aber
 * nicht in der Rangliste.
 */

import type { FastifyInstance, FastifyRequest } from 'fastify';

import type { Db } from '../db/types.js';
import { cupStand } from '../cup-dienst.js';

type Grenze = { max: number; timeWindow: string };

export interface CupRoutenDeps {
  readonly db: Db;
  readonly requireAccount: (request: FastifyRequest) => Promise<string>;
  readonly limitAllgemein: Grenze;
  /** Cup-Hausspieler in der Rangliste zeigen (cup-hausspieler.ts, `CUP_HAUSSPIELER`). */
  readonly mitHausspielern: boolean;
}

export function cupRouten(app: FastifyInstance, deps: CupRoutenDeps): void {
  app.get('/api/cup', { config: { rateLimit: deps.limitAllgemein } }, async (request, reply) => {
    const accountId = await deps.requireAccount(request);
    return reply.send(await cupStand(deps.db, accountId, undefined, { mitHausspielern: deps.mitHausspielern }));
  });
}
