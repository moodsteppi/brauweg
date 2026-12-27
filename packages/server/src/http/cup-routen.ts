/**
 * BroweGGames-Cup — der Stand für den Reiter „Cup" (src/cup.ts, src/cup-dienst.ts).
 *
 *   GET /api/cup   { phase, heute, plan, rangliste, cupSpiele, ich, … }
 *   GET /api/cup/verlauf?vor=…&anzahl=…   die EIGENEN Runden, seitenweise
 *
 * Nur lesen: Gebucht wird ausschließlich am Partie-Ende im Server. Gäste
 * dürfen fragen (sie sehen den Reiter und ihren eigenen Stand), stehen aber
 * nicht in der Rangliste.
 *
 * Dazu der Dev-Bereich (Seite `/dev/cup`, 21.12.2026), um das Turnier vor dem
 * 1.1. auf staging durchzuspielen:
 *
 *   GET  /api/cup/dev?tag=JJJJ-MM-TT   der Stand, als wäre dieser Tag heute
 *   POST /api/cup/dev/runde            eine Testrunde für sich selbst buchen
 *   POST /api/cup/dev/takt             die Cup-Hausspieler jetzt spielen lassen
 *   GET  /api/cup/dev/takt             wann die Hausspieler zuletzt/als Nächstes spielen
 *   GET/POST /api/cup/dev/probe        Probe-Cup für das eigene Konto an/aus
 *                                      (cup-probe.ts: dann ist überall dieser Tag)
 *
 * Nur außerhalb der Produktion und nur mit Kennwort in `x-dev-passwort`
 * (`CUP_DEV_PASSWORT`, Vorgabe „420"). Das Kennwort ist kein Schutz für
 * Geheimes — es hält nur Neugierige auf staging aus dem Bereich, in dem man
 * sich Pokale bucht. Auf der Produktion gibt es die Routen gar nicht.
 */

import { randomUUID } from 'node:crypto';

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';

import type { Db } from '../db/types.js';
import { VERLAUF_SEITE_MAX, cupBuchen, cupSpieleAuf, cupStand, cupVerlauf } from '../cup-dienst.js';
import { cupProbeSetzen, cupProbeTag } from '../cup-probe.js';
import { CUP_ENDE, CUP_START, boostFaktor, cupHeute } from '../cup.js';
import { CUP_SPIELE, TAKT_MS, cupTaktStand, pflegeCupHausspieler } from '../cup-hausspieler.js';
import { requireModule, type Plattform } from '../games/registry.js';
import type { Umfang } from '../umfang.js';
import { hausspielerKonten } from '../hausrunden.js';
import type { GameId } from '@brauweg/game-api';

type Grenze = { max: number; timeWindow: string };

export interface CupRoutenDeps {
  readonly db: Db;
  readonly requireAccount: (request: FastifyRequest) => Promise<string>;
  readonly limitAllgemein: Grenze;
  /** Cup-Hausspieler in der Rangliste zeigen (cup-hausspieler.ts, `CUP_HAUSSPIELER`). */
  readonly mitHausspielern: boolean;
  /** Der Dev-Bereich existiert nur außerhalb der Produktion. */
  readonly stage?: 'production' | 'staging' | 'development';
  readonly env?: NodeJS.ProcessEnv;
  /** Für die Liste der wählbaren Spiele: kein Poker in der App. */
  readonly plattform: (request: FastifyRequest) => Plattform;
  readonly umfang?: Umfang;
}

const DATUM = /^\d{4}-\d{2}-\d{2}$/;

const RundeSchema = z.object({
  spiel: z.string().refine((id) => CUP_SPIELE.includes(id), 'kein Cup-Spiel'),
  platz: z.number().int().min(1).max(12),
  gegner: z.enum(['bots', 'menschen']),
  tag: z.string().regex(DATUM).optional(),
});

const VerlaufSchema = z.object({
  vor: z.string().uuid().optional(),
  anzahl: z.coerce.number().int().min(1).max(VERLAUF_SEITE_MAX).optional(),
});

export function cupRouten(app: FastifyInstance, deps: CupRoutenDeps): void {
  const spieleFuerAnfrage = (request: FastifyRequest) => cupSpieleAuf(deps.plattform(request), deps.umfang);

  // Nur das eigene Konto: Es gibt bewusst keinen Parameter für ein anderes.
  app.get('/api/cup/verlauf', { config: { rateLimit: deps.limitAllgemein } }, async (request, reply) => {
    const accountId = await deps.requireAccount(request);
    return reply.send(await cupVerlauf(deps.db, accountId, VerlaufSchema.parse(request.query)));
  });

  app.get('/api/cup', { config: { rateLimit: deps.limitAllgemein } }, async (request, reply) => {
    const accountId = await deps.requireAccount(request);
    // Probe-Cup (cup-probe.ts): Auf der Produktion ist die Tabelle immer leer.
    const heute = cupProbeTag(accountId);
    return reply.send(
      await cupStand(deps.db, accountId, undefined, {
        mitHausspielern: deps.mitHausspielern,
        heute,
        spiele: spieleFuerAnfrage(request),
      }),
    );
  });

  if ((deps.stage ?? 'production') === 'production') return;
  const env = deps.env ?? process.env;
  const kennwort = env.CUP_DEV_PASSWORT?.trim() || '420';

  /** Konto und Kennwort prüfen; antwortet selbst und liefert null, wenn es nicht passt. */
  const zugang = async (request: FastifyRequest, reply: FastifyReply): Promise<string | null> => {
    const accountId = await deps.requireAccount(request);
    if (request.headers['x-dev-passwort'] !== kennwort) {
      await reply.code(403).send({ code: 'devPasswort', messageKey: 'error.forbidden' });
      return null;
    }
    return accountId;
  };

  app.get('/api/cup/dev', { config: { rateLimit: deps.limitAllgemein } }, async (request, reply) => {
    const accountId = await zugang(request, reply);
    if (!accountId) return reply;
    const tag = (request.query as { tag?: string }).tag;
    const heute = tag && DATUM.test(tag) ? tag : undefined;
    return reply.send(
      await cupStand(deps.db, accountId, undefined, {
        mitHausspielern: deps.mitHausspielern,
        heute,
        spiele: spieleFuerAnfrage(request),
      }),
    );
  });

  app.post('/api/cup/dev/runde', { config: { rateLimit: deps.limitAllgemein } }, async (request, reply) => {
    const accountId = await zugang(request, reply);
    if (!accountId) return reply;
    const wunsch = RundeSchema.parse(request.body);
    // Gebucht wird nur auf einen Cup-Tag: davor und danach bucht der Cup nichts.
    const tag = wunsch.tag && wunsch.tag >= CUP_START && wunsch.tag <= CUP_ENDE ? wunsch.tag : cupHeute();
    const meta = requireModule(wunsch.spiel as GameId).meta;
    const sitze = Math.max(2, meta.suchSitze ?? Math.max(...meta.seatCounts));
    const platz = Math.min(wunsch.platz, sitze);
    // Die anderen Plätze der Reihe nach; wer nicht ich ist, bekommt die übrigen Ränge.
    const andere = Array.from({ length: sitze }, (_, i) => i + 1).filter((p) => p !== platz);
    // Gegner: Bots, oder Hausspieler als echte Mitspieler (dann bekommen
    // auch sie ihre Pokale, wie nach einer echten Partie). Menschen ohne
    // Konto kennt die Buchung nicht — sie zählt nur Sitze mit Konto.
    const mitspieler =
      wunsch.gegner === 'menschen'
        ? (await hausspielerKonten(deps.db)).map((k) => k.id).filter((id) => id !== accountId).slice(0, andere.length)
        : [];
    const gebucht = await cupBuchen(deps.db, {
      partyId: randomUUID(),
      gameId: wunsch.spiel,
      tag,
      sitze: [
        { seat: 0, accountId, bot: false },
        ...andere.map((_, i) => ({ seat: i + 1, accountId: mitspieler[i] ?? null, bot: !mitspieler[i] })),
      ],
      standings: [
        { seat: 0, place: platz, left: false },
        ...andere.map((p, i) => ({ seat: i + 1, place: p, left: false })),
      ],
    });
    const meine = gebucht.find((g) => g.seat === 0);
    return reply.send({ tag, boost: boostFaktor(tag, wunsch.spiel), pokale: meine?.pokale ?? 0, plus: meine?.plus ?? 0, sitze, platz });
  });

  app.post('/api/cup/dev/takt', { config: { rateLimit: deps.limitAllgemein } }, async (request, reply) => {
    const accountId = await zugang(request, reply);
    if (!accountId) return reply;
    const tag = (request.body as { tag?: unknown } | null)?.tag;
    const fest = typeof tag === 'string' && tag >= CUP_START && tag <= CUP_ENDE ? tag : undefined;
    const fuer = fest ?? cupHeute();
    return reply.send({ gebucht: await pflegeCupHausspieler(deps.db, new Date(), undefined, fest), tag: fuer, imCup: fuer >= CUP_START && fuer <= CUP_ENDE });
  });

  app.get('/api/cup/dev/takt', { config: { rateLimit: deps.limitAllgemein } }, async (request, reply) => {
    const accountId = await zugang(request, reply);
    if (!accountId) return reply;
    // `tag`: Auf diesen Tag bucht der automatische Takt — das echte „heute“
    // (auf staging oft CUP_HEUTE), NICHT der Probe-Tag des Kontos.
    return reply.send({ ...cupTaktStand, taktMs: TAKT_MS, tag: cupHeute(), jetzt: new Date().toISOString() });
  });

  app.get('/api/cup/dev/probe', { config: { rateLimit: deps.limitAllgemein } }, async (request, reply) => {
    const accountId = await zugang(request, reply);
    if (!accountId) return reply;
    return reply.send({ tag: cupProbeTag(accountId) ?? null });
  });

  app.post('/api/cup/dev/probe', { config: { rateLimit: deps.limitAllgemein } }, async (request, reply) => {
    const accountId = await zugang(request, reply);
    if (!accountId) return reply;
    const tag = (request.body as { tag?: unknown } | null)?.tag;
    // Auch „vorher" und der Endstand sind erlaubt: Man soll jede Phase ansehen können.
    cupProbeSetzen(accountId, typeof tag === 'string' && DATUM.test(tag) ? tag : null);
    return reply.send({ tag: cupProbeTag(accountId) ?? null });
  });
}
