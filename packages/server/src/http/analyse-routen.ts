/**
 * Nutzungsanalyse mit Einwilligung (Tracking Stufe 2, 11.12.2026) — siehe
 * src/analyse.ts und docs/TRACKING.md.
 *
 *   POST /api/analyse/ereignisse      Sendung vom Geraet (nur nach „Zulassen“)
 *   POST /api/analyse/widerruf        { geraet } — loescht alles zur Kennung
 *   GET  /api/analyse/uebersicht      Team: Trichter (Stufe 1) + Wege (Stufe 2)
 *   GET  /api/analyse/sitzung/:id     Team: ein einzelner Weg
 *
 * Die Sendung antwortet immer `ok`, wie /api/statistik/ereignis: Der Client
 * wertet nichts aus, und eine Analyse darf nie eine Fehlermeldung zeigen.
 */

import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';

import type { Db } from '../db/types.js';
import {
  ANALYSE_ARTEN,
  EREIGNISSE_JE_SENDUNG,
  analyseSitzung,
  analyseSpeichern,
  analyseUebersicht,
  analyseWiderruf,
  trichterSummen,
} from '../analyse.js';
import { istTeam } from '../teamkonten.js';
import { heute } from '../truhen.js';
import { QUELLEN } from './statistik-routen.js';

type Grenze = { max: number; timeWindow: string };

export interface AnalyseRoutenDeps {
  readonly db: Db;
  readonly kontoVielleicht: (request: FastifyRequest) => Promise<string | null>;
  /** Aufsicht (Staff-Konto oder Diagnose-Schluessel), wirft sonst 403. */
  readonly requireAufsicht: (request: FastifyRequest) => Promise<void>;
  readonly limitAllgemein: Grenze;
}

/** Eine Sendung alle ~10 s, Tab im Hintergrund mal zwei. Darueber spammt jemand. */
const LIMIT_SENDUNG: Grenze = { max: 200, timeWindow: '15 minutes' };

const SENDUNG = z.object({
  geraet: z.string().uuid(),
  sitzung: z.string().uuid(),
  plattform: z.enum(['web', 'ios', 'android']),
  quelle: z.enum(QUELLEN).optional(),
  ereignisse: z
    .array(
      z.object({
        t: z.number().int().nonnegative(),
        art: z.enum(ANALYSE_ARTEN),
        // Knopfbeschriftungen und Ansichtsnamen sind kurz; was laenger ist,
        // ist kein Knopf, sondern Text, den wir nicht haben wollen.
        name: z.string().min(1).max(60),
        wert: z.string().max(60).optional(),
      }),
    )
    .max(EREIGNISSE_JE_SENDUNG),
});

export function analyseRouten(app: FastifyInstance, deps: AnalyseRoutenDeps): void {
  app.post('/api/analyse/ereignisse', { config: { rateLimit: LIMIT_SENDUNG } }, async (request, reply) => {
    const geprueft = SENDUNG.safeParse(request.body);
    if (!geprueft.success) return reply.send({ ok: true });
    const konto = await deps.kontoVielleicht(request);
    // Das Team klickt sich beim Testen durch alles — das verzerrte jeden Weg.
    if (istTeam(konto)) return reply.send({ ok: true });
    try {
      await analyseSpeichern(deps.db, geprueft.data, konto);
    } catch (err) {
      request.log.error({ err }, 'analyseSpeichern');
    }
    return reply.send({ ok: true });
  });

  app.post('/api/analyse/widerruf', { config: { rateLimit: LIMIT_SENDUNG } }, async (request, reply) => {
    const geprueft = z.object({ geraet: z.string().uuid() }).safeParse(request.body);
    if (geprueft.success) await analyseWiderruf(deps.db, geprueft.data.geraet);
    return reply.send({ ok: true });
  });

  app.get(
    '/api/analyse/uebersicht',
    { config: { rateLimit: deps.limitAllgemein }, preHandler: deps.requireAufsicht },
    async (request, reply) => {
      const { tage } = z
        .object({ tage: z.coerce.number().int().min(1).max(90).default(7) })
        .parse(request.query);
      const von = heute(new Date(Date.now() - (tage - 1) * 86_400_000));
      const [stufe1, stufe2] = await Promise.all([
        trichterSummen(deps.db, von),
        analyseUebersicht(deps.db, tage),
      ]);
      return reply.send({ stufe1, stufe2 });
    },
  );

  app.get(
    '/api/analyse/sitzung/:sitzung',
    { config: { rateLimit: deps.limitAllgemein }, preHandler: deps.requireAufsicht },
    async (request, reply) => {
      const { sitzung } = z.object({ sitzung: z.string().uuid() }).parse(request.params);
      return reply.send({ ereignisse: await analyseSitzung(deps.db, sitzung) });
    },
  );
}
