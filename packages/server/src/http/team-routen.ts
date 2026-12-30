/**
 * Team-Schnittstelle fuers brotool (Tab „Spielen", 27.10.2026) und das
 * Einloesen der Muenz-Codes.
 *
 *   GET  /api/team/statistik           Tagessummen + Bestandszahlen   (Schluessel)
 *   GET  /api/team/live                wartende/laufende Tische mit Namen (Schluessel)
 *   GET  /api/team/codes               die letzten Codes mit Stand    (Schluessel)
 *   POST /api/team/codes               Einmal-Codes erzeugen          (Schluessel)
 *   POST /api/team/codes/:id/sperren   einen offenen Code sperren     (Schluessel)
 *   GET  /api/team/teamkonten          Konten, die nicht mitzaehlen   (Schluessel)
 *   POST /api/team/teamkonten          { name, team } setzen/nehmen   (Schluessel)
 *   POST /api/me/code                  einen Code einloesen           (Konto, nur Webseite)
 *   …    /api/team/news…               News-Fenster: news-routen.ts   (Schluessel)
 *
 * Die Team-Routen ruft der bro-server, kein Mensch im Browser: Schluessel
 * `TEAM_SCHLUESSEL` in `x-team-schluessel`, wie `x-herkunft-schluessel` bei
 * der Werbelink-Auswertung (herkunft-routen.ts). Nicht in `authorization`,
 * dort sucht der Server ein Sitzungstoken. Ohne gesetzten Schluessel sind sie
 * zu — und antworten 404, damit niemand an der Antwort erkennt, dass es sie gibt.
 *
 * Wer die Codes erzeugen darf (nur Admins), entscheidet der bro-server; hier
 * gilt der Schluessel.
 */

import { timingSafeEqual } from 'node:crypto';

import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';

import type { AdminListe } from '../admin.js';
import type { Db } from '../db/types.js';
import { forbidden, notFound } from '../errors.js';
import { erzeugeCodes, listeCodes, loeseCodeEin, MAX_ANZAHL, MAX_MUENZEN, sperreCode } from '../muenzcodes.js';
import { teamListe, teamSetzen } from '../teamkonten.js';
import { teamStatistik } from '../team-statistik.js';
import { teamLive } from '../team-live.js';
import { standVon } from '../waehrung.js';

type Grenze = { max: number; timeWindow: string };

export interface TeamRoutenDeps {
  readonly db: Db;
  /** `TEAM_SCHLUESSEL`; ohne ihn sind die Team-Routen zu. */
  readonly schluessel: string | null;
  readonly requireAccount: (request: FastifyRequest) => Promise<string>;
  readonly istApp: (origin: string | undefined) => boolean;
  readonly limitAllgemein: Grenze;
  /** Nur wenn die Admin-Vertretung an ist (admin.ts): dann gilt auch `ADMIN_CODE`. */
  readonly admins?: Pick<AdminListe, 'loeseCodeEin'>;
}

/**
 * Wer Codes durchprobiert, soll dafuer Jahre brauchen. Zehn Versuche je
 * Viertelstunde reichen jedem, der sich vertippt.
 */
const LIMIT_EINLOESEN = { max: 10, timeWindow: '15 minutes' };

const TAG = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Wirft 404 ohne passenden Schluessel — auch fuer news-routen.ts, damit es EINE Pruefung bleibt. */
export function teamSperre(schluessel: string | null): (request: FastifyRequest) => Promise<void> {
  return async (request) => {
    if (!schluesselPasst(schluessel, request)) throw notFound('notFound');
  };
}

function schluesselPasst(erwartet: string | null, request: FastifyRequest): boolean {
  const roh = request.headers['x-team-schluessel'];
  const gereicht = Array.isArray(roh) ? roh[0] : roh;
  if (!erwartet || !gereicht) return false;
  const a = Buffer.from(gereicht);
  const b = Buffer.from(erwartet);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function teamRouten(app: FastifyInstance, deps: TeamRoutenDeps): void {
  const nurTeam = teamSperre(deps.schluessel);

  app.get('/api/team/statistik', { config: { rateLimit: deps.limitAllgemein } }, async (request, reply) => {
    await nurTeam(request);
    const bereich = z.object({ von: TAG.optional(), bis: TAG.optional() }).parse(request.query);
    void reply.header('cache-control', 'no-store');
    return reply.send(await teamStatistik(deps.db, bereich));
  });

  // Wer gerade wo spielt (team-live.ts) — nennt Anzeigenamen, deshalb nur mit Schluessel.
  app.get('/api/team/live', { config: { rateLimit: deps.limitAllgemein } }, async (request, reply) => {
    await nurTeam(request);
    void reply.header('cache-control', 'no-store');
    return reply.send(await teamLive(deps.db));
  });

  app.get('/api/team/codes', { config: { rateLimit: deps.limitAllgemein } }, async (request, reply) => {
    await nurTeam(request);
    const { grenze } = z.object({ grenze: z.coerce.number().int().min(1).max(1000).optional() }).parse(request.query);
    void reply.header('cache-control', 'no-store');
    return reply.send({ codes: await listeCodes(deps.db, grenze) });
  });

  app.post('/api/team/codes', { config: { rateLimit: deps.limitAllgemein } }, async (request, reply) => {
    await nurTeam(request);
    const auftrag = z
      .object({
        anzahl: z.number().int().min(1).max(MAX_ANZAHL),
        muenzen: z.number().int().min(1).max(MAX_MUENZEN),
        notiz: z.string().max(200).optional(),
        gueltigBis: z.string().datetime({ offset: true }).optional(),
      })
      .parse(request.body);
    const codes = await erzeugeCodes(deps.db, {
      ...auftrag,
      gueltigBis: auftrag.gueltigBis ? new Date(auftrag.gueltigBis) : null,
    });
    return reply.code(201).send({ codes });
  });

  app.post('/api/team/codes/:id/sperren', { config: { rateLimit: deps.limitAllgemein } }, async (request, reply) => {
    await nurTeam(request);
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    await sperreCode(deps.db, id);
    return reply.send({ ok: true });
  });

  /*
   * Team-Konten (src/teamkonten.ts): nehmen sich aus der Statistik heraus,
   * sonst nichts. Gesucht wird ueber den Anzeigenamen, weil das brotool keine
   * Konto-Kennungen kennt und kennen soll. Die Liste nennt Namen — sie ist
   * die einzige Team-Route, die das tut, und nennt nur Team-Konten.
   */
  app.get('/api/team/teamkonten', { config: { rateLimit: deps.limitAllgemein } }, async (request, reply) => {
    await nurTeam(request);
    void reply.header('cache-control', 'no-store');
    return reply.send({ konten: await teamListe(deps.db) });
  });

  app.post('/api/team/teamkonten', { config: { rateLimit: deps.limitAllgemein } }, async (request, reply) => {
    await nurTeam(request);
    const { name, team } = z.object({ name: z.string().trim().min(1).max(60), team: z.boolean() }).parse(request.body);
    const konto = await teamSetzen(deps.db, name, team);
    // 400 statt 404: 404 heisst hier „Schluessel falsch", und das waere eine falsche Spur.
    if (!konto) return reply.code(400).send({ code: 'kontoUnbekannt' });
    return reply.send({ konto });
  });

  app.post('/api/me/code', { config: { rateLimit: LIMIT_EINLOESEN } }, async (request, reply) => {
    // Apple 3.1.1: keine eigenen Freischalt-Codes in der App (muenzcodes.ts).
    if (deps.istApp(request.headers.origin)) throw forbidden('codeNurImWeb');
    const accountId = await deps.requireAccount(request);
    const { code } = z.object({ code: z.string().min(1).max(40) }).parse(request.body);
    // Der Admin-Code laeuft durch dieselbe Ratengrenze wie die Muenz-Codes:
    // Wer ihn durchprobieren will, braucht dafuer genauso lange.
    if (await deps.admins?.loeseCodeEin(accountId, code)) {
      const { coins } = await standVon(deps.db, accountId);
      return reply.send({ ok: true, muenzen: 0, stand: coins, items: [], admin: true });
    }
    return reply.send({ ok: true, ...(await loeseCodeEin(deps.db, accountId, code)) });
  });
}
