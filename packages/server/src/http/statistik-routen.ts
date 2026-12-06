/**
 * Was nur der Client weiss (05.12.2026): Besuch, geoeffnetes Spiel,
 * aufgegangenes Kalendertuerchen.
 *
 *   POST /api/statistik/ereignis   { art: 'besuch', plattform }
 *                                  { art: 'spiel', spiel }
 *                                  { art: 'kalender', tag }
 *
 * Tracking Stufe 0 (statistik.ts) zaehlt bis hierher nur, was der Server
 * ohnehin erfaehrt. Damit blieb unsichtbar, ob ueberhaupt jemand die Seite
 * oeffnet, und alles, was rein auf dem Geraet laeuft (Siedler, Flying Bro,
 * Kalender). Diese drei Meldungen schliessen die Luecke nach dem Muster von
 * `/api/herkunft/besuch`: kein Cookie, nichts im Browser abgelegt, keine
 * Kennung in der Zeile — nur eine Summe je Tag. Ist jemand angemeldet,
 * wird die Sitzung nur gefragt, ob es ein Team-Konto ist (teamkonten.ts);
 * gespeichert wird davon nichts.
 *
 * Immer `ok`, auch bei Unbekanntem: Der Client wertet die Antwort nicht aus,
 * und wer probiert, soll nicht erfahren, was gezaehlt wurde.
 */

import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { registry, umfangKennungen } from '../games/registry.js';
import { istTeam } from '../teamkonten.js';
import { type SpielImHub, zaehle } from '../statistik.js';

type Grenze = { max: number; timeWindow: string };

export interface StatistikRoutenDeps {
  /** Das Konto hinter der Anfrage, falls jemand angemeldet ist — nie ein Fehler. */
  readonly kontoVielleicht: (request: FastifyRequest) => Promise<string | null>;
}

/**
 * Ein Besuch plus ein paar geoeffnete Spiele je Aufruf, eine Party hinter
 * einem WLAN mal zehn. Darueber treibt jemand die Zahl hoch.
 */
const LIMIT_EREIGNIS: Grenze = { max: 120, timeWindow: '15 minutes' };

/**
 * Spiele ohne Modul, die der Hub selbst oeffnet (GameSelect `soloStarten`,
 * App `onSolo`). Die Modulspiele kommen aus der Registry. Fest im Code, weil
 * `spiel` eine Spalte ist, in die nur Konstanten gehoeren (statistik.ts).
 */
const OHNE_MODUL = [
  'kartenmanufaktur',
  'flyingbro',
  'browort',
  'clanwort',
  'brosiedler',
  'prosubway',
  'runner',
  'schwimmen',
  'mehrkampf',
] as const;

let erlaubt: Set<string> | null = null;

/** Erst beim ersten Aufruf: Die Registry ist beim Laden dieser Datei vielleicht noch nicht fertig. */
function spielErlaubt(spiel: string): boolean {
  erlaubt ??= new Set<string>([
    ...registry.all().map((meta) => meta.id as string),
    ...umfangKennungen(),
    ...OHNE_MODUL,
  ]);
  return erlaubt.has(spiel);
}

/** Einzelspiele der Partykiste (`pk-busfahrer`) zaehlen als Partykiste. */
export function spielKennung(roh: string): SpielImHub | null {
  const spiel = roh.startsWith('pk-') ? 'partykiste' : roh;
  return spielErlaubt(spiel) ? (spiel as SpielImHub) : null;
}

const EREIGNIS = z.discriminatedUnion('art', [
  z.object({ art: z.literal('besuch'), plattform: z.enum(['web', 'ios', 'android']) }),
  z.object({ art: z.literal('spiel'), spiel: z.string().max(40) }),
  z.object({ art: z.literal('kalender'), tag: z.number().int().min(1).max(24) }),
]);

export function statistikRouten(app: FastifyInstance, deps: StatistikRoutenDeps): void {
  app.post('/api/statistik/ereignis', { config: { rateLimit: LIMIT_EREIGNIS } }, async (request, reply) => {
    const geprueft = EREIGNIS.safeParse(request.body);
    if (!geprueft.success) return reply.send({ ok: true });
    if (istTeam(await deps.kontoVielleicht(request))) return reply.send({ ok: true });

    const e = geprueft.data;
    if (e.art === 'besuch') zaehle('besuch', { modus: e.plattform });
    else if (e.art === 'kalender') zaehle('kalender_tuer', { ergebnis: String(e.tag) });
    else {
      const spiel = spielKennung(e.spiel);
      if (spiel) zaehle('spiel_geoeffnet', { spiel });
    }
    return reply.send({ ok: true });
  });
}
