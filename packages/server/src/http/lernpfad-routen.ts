/**
 * Doppelkopf lernen — die Endpunkte des Lernpfads (lernpfad.ts).
 *
 *   GET  /api/lernpfad                    Pfad, erledigte Lektionen, Serie
 *   GET  /api/lernpfad/lektion/:id        die Schritte einer Lektion
 *   POST /api/lernpfad/lektion/:id/fertig Lektion geschafft → Spieltag
 *   POST /api/lernpfad/uebung             Uebungstisch gegen Bots aufmachen
 *
 * Dieselben vier gibt es je Spiel unter `/api/lernpfad/spiel/:spiel/…`
 * (Robin, 03.12.2026: ein Lernpfad fuer jedes Spiel, Tafelrunde zuerst). Die
 * alten Wege bleiben als Doppelkopf stehen: Die App im Store kennt nur sie,
 * und bis zum naechsten Update fragt sie weiter dort.
 *
 * Die Lektion geht mit ihren richtigen Antworten hinaus. Das ist Absicht: Es
 * gibt dabei nichts zu gewinnen ausser der Serie, und eine Pruefung hin und
 * her ueber die Leitung machte jeden Tipp traege — gerade das, was sich wie
 * Duolingo anfuehlen soll. Ausgerechnet hat die Antworten trotzdem die
 * Engine, nicht der Client (game-doppelkopf/src/lernen.ts).
 */

import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { doppelkopf } from '@brauweg/game-doppelkopf';
import { skat } from '@brauweg/game-skat';
import { TAFEL_UEBUNGS_REGELN, tafelrunde } from '@brauweg/game-tafelrunde';

import type { Db } from '../db/types.js';
import { notFound } from '../errors.js';
import { type LernSpiel, istLernSpiel, lektionAbschliessen, lektionDes, lernpfadVon } from '../lernpfad.js';
import { zaehleFuer } from '../statistik.js';
import { createTable } from '../tables/service.js';

type Grenze = { max: number; timeWindow: string };

export interface LernpfadRoutenDeps {
  readonly db: Db;
  readonly requireAccount: (request: FastifyRequest) => Promise<string>;
  readonly limitSchreiben: Grenze;
  readonly limitAllgemein: Grenze;
}

const kennung = z.object({ id: z.string().regex(/^[a-z][a-z-]{1,39}$/) });
const spielKennung = z.object({ spiel: z.string().refine(istLernSpiel) });

/**
 * Der Uebungstisch je Spiel: ein Sitz fuer dich, der Rest Bots der leichtesten Stufe,
 * nicht in der Lobby (`on_request`) und ohne Rangliste (`training`).
 *
 * Doppelkopf spielt EINE Runde — die Tischregel verlangt die volle
 * Geberrotation, der Tisch endet aber nach der ersten Abrechnung (`uebung`,
 * runtime/party.ts). Tafelrunde hat keine Runden zum Abrechnen; dort laeuft
 * die Partie bis zum Ende, mit dem Uebungsregelsatz des Moduls (weniger
 * Leben, mehr Zeit zum Ruesten). Skat sitzt zu dritt und spielt wie
 * Doppelkopf ein Spiel; Kontra/Re bleibt dort aus, weil der Pfad es nicht
 * erklaert — ein Knopf, den man nicht versteht, ist am ersten Tisch nur Laerm.
 * Ramsch bleibt an: Ohne ihn wuerde bei drei Passen neu gegeben, und die
 * Uebung zaehlte eine Runde, in der man keine Karte gelegt hat.
 */
const UEBUNGSTISCH: Partial<Record<LernSpiel, () => { config: object; rounds: number; seats: number }>> = {
  doppelkopf: () => ({
    config: { ...doppelkopf.defaultConfig(), training: true },
    rounds: doppelkopf.meta.rotationSize(4),
    seats: 4,
  }),
  tafelrunde: () => ({ config: { ...TAFEL_UEBUNGS_REGELN, training: true }, rounds: tafelrunde.meta.rotationSize(4), seats: 4 }),
  skat: () => ({ config: { ...skat.defaultConfig(), kontraRe: false, training: true }, rounds: skat.meta.rotationSize(3), seats: 3 }),
};

export function lernpfadRouten(app: FastifyInstance, deps: LernpfadRoutenDeps): void {
  const pfad = async (request: FastifyRequest, spiel: LernSpiel): Promise<unknown> => {
    const accountId = await deps.requireAccount(request);
    return lernpfadVon(deps.db, accountId, new Date(), spiel);
  };

  const lektion = async (request: FastifyRequest, spiel: LernSpiel): Promise<unknown> => {
    await deps.requireAccount(request);
    const { id } = kennung.parse(request.params);
    const gefunden = lektionDes(spiel, id);
    if (!gefunden) throw notFound('lektionUnbekannt');
    return gefunden;
  };

  const fertig = async (request: FastifyRequest, spiel: LernSpiel): Promise<unknown> => {
    const accountId = await deps.requireAccount(request);
    const { id } = kennung.parse(request.params);
    const spieltag = await lektionAbschliessen(deps.db, accountId, id, new Date(), spiel);
    // Ohne die Lektion: Welche es war, ist eine Frage fuer Stufe 1 (statistik.ts).
    zaehleFuer(accountId, 'lektion_fertig');
    return { ...spieltag, pfad: await lernpfadVon(deps.db, accountId, new Date(), spiel) };
  };

  const uebung = async (request: FastifyRequest, spiel: LernSpiel): Promise<unknown> => {
    const accountId = await deps.requireAccount(request);
    const erstelle = UEBUNGSTISCH[spiel];
    if (!erstelle) throw notFound('lektionUnbekannt');
    const { config, rounds, seats } = erstelle();
    const tisch = await createTable(deps.db, {
      accountId,
      gameId: spiel,
      name: 'Übungsrunde',
      config,
      seats,
      rounds,
      visibility: 'on_request',
      fillWithBots: true,
      botLevel: 'anfaenger',
      uebung: true,
    });
    return { tableId: tisch.id };
  };

  const spielAus = (request: FastifyRequest): LernSpiel => spielKennung.parse(request.params).spiel as LernSpiel;
  const lesen = { config: { rateLimit: deps.limitAllgemein } };
  const schreiben = { config: { rateLimit: deps.limitSchreiben } };

  // Die alten Wege: Doppelkopf.
  app.get('/api/lernpfad', lesen, async (request, reply) => reply.send(await pfad(request, 'doppelkopf')));
  app.get('/api/lernpfad/lektion/:id', lesen, async (request, reply) => reply.send(await lektion(request, 'doppelkopf')));
  app.post('/api/lernpfad/lektion/:id/fertig', schreiben, async (request, reply) => reply.send(await fertig(request, 'doppelkopf')));
  app.post('/api/lernpfad/uebung', schreiben, async (request, reply) => reply.send(await uebung(request, 'doppelkopf')));

  // Je Spiel.
  app.get('/api/lernpfad/spiel/:spiel', lesen, async (request, reply) => reply.send(await pfad(request, spielAus(request))));
  app.get('/api/lernpfad/spiel/:spiel/lektion/:id', lesen, async (request, reply) =>
    reply.send(await lektion(request, spielAus(request))),
  );
  app.post('/api/lernpfad/spiel/:spiel/lektion/:id/fertig', schreiben, async (request, reply) =>
    reply.send(await fertig(request, spielAus(request))),
  );
  app.post('/api/lernpfad/spiel/:spiel/uebung', schreiben, async (request, reply) =>
    reply.send(await uebung(request, spielAus(request))),
  );
}
