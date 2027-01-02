/**
 * Die Gruppe der neuen Startseite — die Endpunkte (Dienst: src/gruppe/dienst.ts).
 *
 *   GET  /api/gruppe                      Stand (Gruppe, Einladungen, Freunde online) — im Takt, zugleich Lebenszeichen
 *   POST /api/gruppe/einladen/:kontoId    einen Freund einladen
 *   POST /api/gruppe/code                 Code der eigenen Gruppe (für Link und Code)
 *   POST /api/gruppe/beitreten/:code      per Code beitreten (auch ohne Freundschaft)
 *   POST /api/gruppe/einladung/:id/annehmen
 *   POST /api/gruppe/einladung/:id/ablehnen
 *   POST /api/gruppe/verlassen
 *   POST /api/gruppe/bereit               { bereit } — auch wer führt; sind alle bereit, läuft der Countdown
 *   PUT  /api/gruppe/vorschlag            { spiel, art?, config?, … } — wer nicht führt
 *   POST /api/gruppe/vorschlag/zuruecknehmen
 *   POST /api/gruppe/vorschlag/:kontoId/uebernehmen | ablehnen   { nr } — wer führt
 *   POST /api/gruppe/emote                { emote }
 *   PUT  /api/gruppe/modus                { spiel, art?, config? } — wer führt
 *   POST /api/gruppe/start                { spiel?, art?, config?, auffuellen? (bots | online | keine) } — wer führt: ein Tisch für alle
 *   POST /api/gruppe/suche/abbrechen      wer führt: gemeinsame Mitspielersuche abbrechen
 *
 * Alle Wege hängen am Umfang `startseite-gruppe` (FUNKTION_ZU_ROUTE in
 * app.ts, wie die Startseite im Client): Ohne ihn gibt es die Gruppe nicht.
 */

import type { FastifyInstance, FastifyRequest } from 'fastify';
import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';

import type { GameId } from '@brauweg/game-api';

import * as s from '../db/schema.js';
import type { Db } from '../db/types.js';
import { entitlementsFor } from '../entitlements.js';
import { kalenderErlaubt, kalenderGilt } from '../kalender.js';
import type { ArenaReservieren } from '../gruppe/dienst.js';
import { forbidden, notFound } from '../errors.js';
import { appRegeln, registry, requireSpielbar, spielbarAuf, type Plattform } from '../games/registry.js';
import { EMOTES, GRUPPENZIELE, GruppenDienst, HEIM_ARENEN, ZUBEHOER_PLAETZE, aussehenAus } from '../gruppe/dienst.js';
import type { PartyRuntime } from '../runtime/party.js';
import type { Vermittlung } from '../suche/vermittlung.js';
import { darfBenutzen } from '../tischware.js';
import { imUmfang, type Umfang } from '../umfang.js';

type Grenze = { max: number; timeWindow: string };

export interface GruppenRoutenDeps {
  readonly db: Db;
  readonly runtime: PartyRuntime;
  readonly gruppe?: GruppenDienst;
  readonly arenaReservieren?: ArenaReservieren;
  /** Die Mitspielersuche — ohne sie füllen nur Bots die freien Plätze. */
  readonly vermittlung?: Vermittlung;
  readonly umfang: Umfang;
  /** Woher die Anfrage kommt (app.ts `plattformVon`) — für die Freigabe je Plattform. */
  readonly plattform?: (request: FastifyRequest) => Plattform;
  readonly requireAccount: (request: FastifyRequest) => Promise<string>;
  readonly limitSchreiben: Grenze;
  readonly limitAllgemein: Grenze;
}

/** Die Umfang-Kennung der neuen Startseite (Client: GameSelect, `imUmfang('startseite-gruppe')`). */
export const GRUPPE_KENNUNG = 'startseite-gruppe';

const kennung = z.object({ id: z.string().uuid() });
const modusSchema = z.object({
  spiel: z.enum(registry.all().map((meta) => meta.id) as [GameId, ...GameId[]]),
  art: z.string().max(40).nullable().optional(),
  config: z.unknown().optional(),
  auffuellen: z.enum(['bots', 'online', 'keine']).optional(),
  // Gewünschte Tischgröße mit Bots (gruppe/dienst.ts, `modus.sitze`).
  sitze: z.number().int().min(1).max(12).optional(),
  // Gewünschte Rundenzahl (gruppe/dienst.ts, `modus.runden`).
  runden: z.number().int().min(1).max(100).optional(),
});
/** Start: Modus wie oben, dazu, wer die freien Plätze füllt. */
const startSchema = modusSchema.partial({ spiel: true }).extend({ countdown: z.boolean().optional(), auffuellen: z.enum(['bots', 'online', 'keine']).optional() });

export function gruppenRouten(app: FastifyInstance, deps: GruppenRoutenDeps): GruppenDienst {
  /**
   * Womit jedes Konto zuletzt nach der Gruppe gefragt hat. Die Startseite fragt
   * im 2-Sekunden-Takt, also steht hier, wovor es gerade sitzt. Gebraucht beim
   * Start: Führt jemand von der Webseite und sitzt einer in der App, gilt für
   * alle die jugendfreie Fassung (`APP_JUGENDFREI`) — sonst baute die Webseite
   * einen Trinktisch, an den der Mitspieler in der App nicht kommt.
   */
  const zuletztAuf = new Map<string, Plattform>();
  const regelnFuer = (spiel: GameId, config: unknown, kontoIds: readonly string[]): unknown => {
    const app = kontoIds.map((id) => zuletztAuf.get(id)).find((p) => p !== undefined && p !== 'web');
    if (!app) return config;
    requireSpielbar(spiel, app, deps.umfang);
    return appRegeln(spiel, config ?? undefined);
  };
  const dienst = deps.gruppe ?? new GruppenDienst(deps.db, deps.runtime, { vermittlung: deps.vermittlung, arenaReservieren: deps.arenaReservieren, regelnFuer });

  /**
   * Konto, Anzeigename, getragener Skin und Zubehör — der Name steht auf dem
   * Schild über dem Pinguin, Skin und Zubehör bestimmen den Pinguin. Eine Abfrage für beides: Der
   * Abruf läuft im 2-Sekunden-Takt.
   */
  const konto = async (request: FastifyRequest): Promise<{ id: string; name: string }> => {
    // Den Umfang prüft schon der Haken in app.ts (FUNKTION_ZU_ROUTE, `startseite-gruppe`).
    const id = await deps.requireAccount(request);
    if (deps.plattform) zuletztAuf.set(id, deps.plattform(request));
    // Eine Zeile je getragenem Stück (Skin, Hut, Brille, Oberteil) — der
    // Name steht in jeder; ohne Avatar kommt genau eine Zeile mit null.
    const zeilen = await deps.db
      .select({ name: s.account.displayName, slot: s.accountAvatar.slot, itemId: s.accountAvatar.itemId })
      .from(s.account)
      .leftJoin(s.accountAvatar, and(eq(s.accountAvatar.accountId, s.account.id), inArray(s.accountAvatar.slot, ['skin', ...ZUBEHOER_PLAETZE])))
      .where(eq(s.account.id, id));
    const { skin, zubehoer } = aussehenAus(zeilen);
    dienst.merkeSkin(id, skin, zubehoer);
    if (deps.plattform) dienst.merkePlattform(id, deps.plattform(request));
    return { id, name: zeilen[0]?.name ?? 'Spieler' };
  };
  const lesen = { config: { rateLimit: deps.limitAllgemein } };
  const schreiben = { config: { rateLimit: deps.limitSchreiben } };

  app.get('/api/gruppe', lesen, async (request, reply) => {
    const k = await konto(request);
    return reply.send(await dienst.abruf(k.id, k.name));
  });

  app.post('/api/gruppe/einladen/:id', schreiben, async (request, reply) => {
    const k = await konto(request);
    const { id } = kennung.parse(request.params);
    return reply.send(await dienst.einladen(k.id, k.name, id));
  });

  app.post('/api/gruppe/code', schreiben, async (request, reply) => {
    const k = await konto(request);
    return reply.send(dienst.code(k.id, k.name));
  });

  app.post('/api/gruppe/beitreten/:code', schreiben, async (request, reply) => {
    const k = await konto(request);
    const { code } = z.object({ code: z.string().min(3).max(12) }).parse(request.params);
    return reply.send(await dienst.beitreten(k.id, k.name, code));
  });

  app.post('/api/gruppe/einladung/:id/annehmen', schreiben, async (request, reply) => {
    const k = await konto(request);
    const { id } = kennung.parse(request.params);
    return reply.send(await dienst.annehmen(k.id, k.name, id));
  });

  app.post('/api/gruppe/einladung/:id/ablehnen', schreiben, async (request, reply) => {
    const k = await konto(request);
    const { id } = kennung.parse(request.params);
    dienst.ablehnen(k.id, id);
    return reply.send({ ok: true });
  });

  app.post('/api/gruppe/verlassen', schreiben, async (request, reply) => {
    const k = await konto(request);
    dienst.verlassen(k.id);
    return reply.send({ ok: true });
  });

  app.post('/api/gruppe/bereit', schreiben, async (request, reply) => {
    const k = await konto(request);
    const { bereit } = z.object({ bereit: z.boolean() }).parse(request.body);
    // Die Zusage der Führung kann den Start auslösen — gesperrte Spiele wie beim Start abweisen.
    const spiel = dienst.spielDerZusage(k.id) as GameId | undefined;
    if (bereit && spiel && deps.plattform) requireSpielbar(spiel, deps.plattform(request), deps.umfang);
    return reply.send(await dienst.bereit(k.id, bereit));
  });

  app.post('/api/gruppe/emote', schreiben, async (request, reply) => {
    const k = await konto(request);
    const { emote } = z.object({ emote: z.enum(EMOTES as unknown as [string, ...string[]]) }).parse(request.body);
    // Gekaufte Emotes (Katalog `lobbyemote`) nur, wenn man sie besitzt — sonst
    // tanzte jeder den Schneeball über einen selbst gebauten Aufruf.
    const [rechte] = await deps.db.select({ premiumUntil: s.account.premiumUntil, isStaff: s.account.isStaff }).from(s.account).where(eq(s.account.id, k.id));
    if (!(await darfBenutzen(deps.db, k.id, 'lobbyemote', emote, rechte ? entitlementsFor(rechte).ownsEverything : false))) throw forbidden('emoteNichtGekauft');
    return reply.send(dienst.emote(k.id, emote as (typeof EMOTES)[number]));
  });

  app.put('/api/gruppe/arena', schreiben, async (request, reply) => {
    const k = await konto(request);
    const { spiel, auffuellen } = z.object({spiel:z.enum(['ice-clash','tanks-online']), auffuellen:z.enum(['bots','online'])}).parse(request.body);
    const kalender = deps.umfang.kalender;
    if (!kalenderErlaubt(kalender, kalenderGilt(kalender, deps.plattform?.(request) ?? 'web'), 'ice-clash', true)) throw forbidden('spielGesperrt');
    return reply.send(dienst.arenaWaehlen(k.id, k.name, spiel, auffuellen));
  });

  // Spiel mit eigener Seite (Göttingen Raid, Schuhkarton) für die Gruppe wählen bzw. mit `los` alle hinschicken (12.12.2026).
  app.put('/api/gruppe/ziel', schreiben, async (request, reply) => {
    const k = await konto(request);
    const { ziel, los, teamgroesse, countdown } = z.object({ ziel: z.enum(GRUPPENZIELE).nullable(), los: z.boolean().optional(),
      teamgroesse: z.enum(['solo', 'duo', 'trio', 'squad']).optional(), countdown: z.boolean().optional() }).parse(request.body);
    if (ziel && !imUmfang(deps.umfang, ziel)) throw notFound('nichtImUmfang');
    return reply.send(dienst.zielWaehlen(k.id, k.name, ziel, los === true, teamgroesse, countdown === true));
  });

  app.put('/api/gruppe/modus', schreiben, async (request, reply) => {
    const k = await konto(request);
    const { spiel, art, config, auffuellen, sitze, runden } = modusSchema.parse(request.body);
    return reply.send(dienst.modus(k.id, k.name, spiel, art ?? null, config, auffuellen, sitze, runden));
  });

  app.post('/api/gruppe/start', schreiben, async (request, reply) => {
    const k = await konto(request);
    // Kommt der Modus mit, gilt er in diesem Aufruf (kein Wettlauf mit einem früheren PUT /modus).
    const rumpf = request.body ? startSchema.parse(request.body) : {};
    const wahl = rumpf.spiel ? { spiel: rumpf.spiel, art: rumpf.art ?? null, config: rumpf.config, ...(rumpf.sitze ? { sitze: rumpf.sitze } : {}), ...(rumpf.runden ? { runden: rumpf.runden } : {}) } : undefined;
    // Gesperrt ist, was auf dieser Plattform nicht spielbar ist — bis zum 01.12.2026
    // fragte der Gruppenstart das gar nicht, und mit dem strengen Kalender
    // (src/kalender.ts) liesse sich sonst ein Spiel vor seinem Tuerchen starten.
    const spiel = (wahl?.spiel ?? dienst.modusVon(k.id)) as GameId | undefined;
    if (spiel && deps.plattform) requireSpielbar(spiel, deps.plattform(request), deps.umfang);
    return reply.send(await dienst.starten(k.id, k.name, wahl, rumpf.auffuellen ?? 'bots', rumpf.countdown));
  });

  /** Ob es diese Wahl auf einer Plattform gibt — dieselben Sperren wie beim Wählen durch die Führung. */
  const kann = (spiel: string, plattform: Plattform): boolean => {
    if ((GRUPPENZIELE as readonly string[]).includes(spiel)) {
      if (!imUmfang(deps.umfang, spiel)) return false;
      // Die Seite des Raids fehlt im App-Bündel; PUT /ziel lässt ihn trotzdem zu, weil die Führung im Web ihn wählen darf.
      if (spiel === 'raid') return plattform === 'web';
      return kalenderErlaubt(deps.umfang.kalender, kalenderGilt(deps.umfang.kalender, plattform), spiel, true);
    }
    if ((HEIM_ARENEN as readonly string[]).includes(spiel)) {
      const kalender = deps.umfang.kalender;
      return kalenderErlaubt(kalender, kalenderGilt(kalender, plattform), 'ice-clash', true);
    }
    return spielbarAuf(spiel as GameId, plattform, deps.umfang);
  };
  const wunschSchema = modusSchema.extend({
    spiel: z.enum([...registry.all().map((meta) => meta.id), ...GRUPPENZIELE, ...HEIM_ARENEN] as [string, ...string[]]),
    teamgroesse: z.enum(['solo', 'duo', 'trio', 'squad']).optional(),
  });
  const nummer = z.object({ nr: z.number().int().min(1) });

  app.put('/api/gruppe/vorschlag', schreiben, async (request, reply) => {
    const k = await konto(request);
    const { art, ...wunsch } = wunschSchema.parse(request.body);
    if (deps.plattform && !kann(wunsch.spiel, deps.plattform(request))) throw notFound('gameNotPlayable');
    return reply.send(dienst.vorschlagen(k.id, { ...wunsch, art: art ?? null }));
  });

  app.post('/api/gruppe/vorschlag/zuruecknehmen', schreiben, async (request, reply) => {
    const k = await konto(request);
    return reply.send(dienst.vorschlagZuruecknehmen(k.id));
  });

  app.post('/api/gruppe/vorschlag/:id/uebernehmen', schreiben, async (request, reply) => {
    const k = await konto(request);
    const { id } = kennung.parse(request.params);
    const { nr } = nummer.parse(request.body);
    return reply.send(dienst.vorschlagUebernehmen(k.id, k.name, id, nr, kann));
  });

  app.post('/api/gruppe/vorschlag/:id/ablehnen', schreiben, async (request, reply) => {
    const k = await konto(request);
    const { id } = kennung.parse(request.params);
    const { nr } = nummer.parse(request.body);
    return reply.send(dienst.vorschlagAblehnen(k.id, id, nr));
  });

  app.post('/api/gruppe/countdown/abbrechen', schreiben, async (request, reply) => {
    const k = await konto(request);
    return reply.send(dienst.countdownAbbrechen(k.id));
  });

  app.post('/api/gruppe/suche/abbrechen', schreiben, async (request, reply) => {
    const k = await konto(request);
    return reply.send(dienst.sucheAbbrechen(k.id));
  });

  return dienst;
}
