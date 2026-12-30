/**
 * Routen des News-Fensters (src/news.ts).
 *
 *   GET  /api/news                      was dieses Konto noch nicht gesehen hat (Konto)
 *   POST /api/news/:id/gesehen          { geklickt? } geschlossen oder angetippt  (Konto)
 *   GET  /api/news/:id/bild             das Bild einer eingeschalteten News       (offen)
 *   GET  /api/team/news                 alle News mit Stand und Zaehlern          (Schluessel)
 *   POST /api/team/news                 anlegen                                   (Schluessel)
 *   POST /api/team/news/:id             aendern                                   (Schluessel)
 *   POST /api/team/news/:id/aktiv       { aktiv } ein- oder ausschalten           (Schluessel)
 *   POST /api/team/news/:id/loeschen    loeschen                                  (Schluessel)
 *   GET  /api/team/news/:id/bild        das Bild als data-URL, auch vom Entwurf   (Schluessel)
 *
 * Eigene Datei neben team-routen.ts, weil die Haelfte der Routen Spielern
 * gehoert. Der Schluessel ist derselbe (`nurTeam` von dort). Aendern und
 * Loeschen laufen als POST, weil der bro-server an dieser Schnittstelle nur
 * GET und POST spricht.
 */

import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';

import type { Db } from '../db/types.js';
import { notFound } from '../errors.js';
import type { Plattform } from '../games/registry.js';
import {
  NEWS_BILD_MAX,
  NEWS_PLATTFORMEN,
  aendereNews,
  legeNewsAn,
  loescheNews,
  newsBild,
  newsBildRoh,
  newsGesehen,
  newsSpiele,
  offeneNews,
  schalteNews,
  teamNews,
  type NewsEingabe,
} from '../news.js';
import type { Umfang } from '../umfang.js';

type Grenze = { max: number; timeWindow: string };

export interface NewsRoutenDeps {
  readonly db: Db;
  readonly umfang: Umfang;
  readonly nurTeam: (request: FastifyRequest) => Promise<void>;
  readonly requireAccount: (request: FastifyRequest) => Promise<string>;
  readonly plattform: (request: FastifyRequest) => Plattform;
  readonly limitAllgemein: Grenze;
  readonly limitSchreiben: Grenze;
}

/** Bild plus Texte; der globale Rumpf (128 KB) reicht dafuer nicht. */
const NEWS_BODY_LIMIT = NEWS_BILD_MAX + 64 * 1024;

const ID = z.object({ id: z.string().uuid() });
/** Leer und weggelassen heisst dasselbe: nichts da. */
const freiwillig = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((wert) => wert || null);
const zeit = z
  .string()
  .datetime({ offset: true })
  .nullish()
  .transform((wert) => (wert ? new Date(wert) : null));

const EINGABE = z.object({
  titel: z.string().trim().min(1).max(80),
  text: z.string().trim().min(1).max(2000),
  titelEn: freiwillig(80),
  textEn: freiwillig(2000),
  knopf: freiwillig(30),
  knopfEn: freiwillig(30),
  ziel: freiwillig(500),
  bild: z.string().nullable().optional(),
  plattformen: z.array(z.enum(NEWS_PLATTFORMEN)).min(1).max(NEWS_PLATTFORMEN.length).default([...NEWS_PLATTFORMEN]),
  aktiv: z.boolean().default(false),
  von: zeit,
  bis: zeit,
});

const eingabeAus = (body: unknown): NewsEingabe => EINGABE.parse(body);

export function newsRouten(app: FastifyInstance, deps: NewsRoutenDeps): void {
  const lesen = { config: { rateLimit: deps.limitAllgemein } };
  const gross = { bodyLimit: NEWS_BODY_LIMIT, ...lesen };

  app.get('/api/news', lesen, async (request, reply) => {
    const accountId = await deps.requireAccount(request);
    void reply.header('cache-control', 'no-store');
    return reply.send({ news: await offeneNews(deps.db, accountId, deps.plattform(request), deps.umfang) });
  });

  app.post('/api/news/:id/gesehen', { config: { rateLimit: deps.limitSchreiben } }, async (request, reply) => {
    const accountId = await deps.requireAccount(request);
    const { id } = ID.parse(request.params);
    const { geklickt } = z.object({ geklickt: z.boolean().default(false) }).parse(request.body ?? {});
    await newsGesehen(deps.db, accountId, id, geklickt);
    return reply.send({ ok: true });
  });

  app.get('/api/news/:id/bild', lesen, async (request, reply) => {
    const bild = await newsBild(deps.db, ID.parse(request.params).id);
    if (!bild) throw notFound('notFound');
    return (
      reply
        .header('content-type', bild.typ)
        // Die Adresse traegt eine Marke (`?v=`), also darf der Browser das Bild behalten.
        .header('cache-control', 'public, max-age=86400')
        // Ohne diese Kopfzeile verwirft WebKit das Bild in der App (app.ts, BILD_FUER_ALLE).
        .header('cross-origin-resource-policy', 'cross-origin')
        .send(bild.bytes)
    );
  });

  app.get('/api/team/news', lesen, async (request, reply) => {
    await deps.nurTeam(request);
    void reply.header('cache-control', 'no-store');
    return reply.send({ news: await teamNews(deps.db), spiele: newsSpiele() });
  });

  app.post('/api/team/news', gross, async (request, reply) => {
    await deps.nurTeam(request);
    return reply.code(201).send({ news: await legeNewsAn(deps.db, eingabeAus(request.body)) });
  });

  app.post('/api/team/news/:id', gross, async (request, reply) => {
    await deps.nurTeam(request);
    const { id } = ID.parse(request.params);
    return reply.send({ news: await aendereNews(deps.db, id, eingabeAus(request.body)) });
  });

  app.post('/api/team/news/:id/aktiv', lesen, async (request, reply) => {
    await deps.nurTeam(request);
    const { id } = ID.parse(request.params);
    const { aktiv } = z.object({ aktiv: z.boolean() }).parse(request.body);
    return reply.send({ news: await schalteNews(deps.db, id, aktiv) });
  });

  app.post('/api/team/news/:id/loeschen', lesen, async (request, reply) => {
    await deps.nurTeam(request);
    await loescheNews(deps.db, ID.parse(request.params).id);
    return reply.send({ ok: true });
  });

  app.get('/api/team/news/:id/bild', lesen, async (request, reply) => {
    await deps.nurTeam(request);
    void reply.header('cache-control', 'no-store');
    return reply.send({ bild: await newsBildRoh(deps.db, ID.parse(request.params).id) });
  });
}
