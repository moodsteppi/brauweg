/**
 * Was nur der Client weiss (05.12.2026): Besuch, geoeffnetes Spiel,
 * aufgegangenes Kalendertuerchen.
 *
 *   POST /api/statistik/ereignis   { art: 'besuch', plattform, quelle? }
 *                                  { art: 'spiel', spiel }
 *                                  { art: 'kalender', tag }
 *                                  { art: 'schritt', schritt }          (11.12.2026)
 *                                  { art: 'weg', spiel, klicks, sekunden } (11.12.2026)
 *                                  { art: 'installation', plattform }    (11.12.2026)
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

/**
 * Herkunftstoepfe fuer den Besuch (11.12.2026). Der Client ordnet
 * `document.referrer` selbst einem Topf zu und schickt nur den Topf, nie die
 * Adresse: Eine Verweis-URL kann Suchbegriffe, Profilnamen oder Kennungen
 * tragen, und dann stuende Freitext in `stats_tag`. Was hier fehlt, landet
 * unter `andere` — ein neuer Topf ist eine Zeile hier und eine im Client
 * (packages/client/src/herkunft-topf.ts).
 */
export const QUELLEN = [
  'direkt',
  'flyer',
  'google',
  'bing',
  'duckduckgo',
  'ecosia',
  'instagram',
  'tiktok',
  'facebook',
  'whatsapp',
  'youtube',
  'reddit',
  'x',
  'discord',
  'twitch',
  'appstore',
  'playstore',
  'eigene',
  'andere',
] as const;

/**
 * Die Trichterschritte, in der Reihenfolge des Weges (docs/TRACKING.md).
 * Server-seitig bekannte Schritte (`konto_erstellt`, `mail_bestaetigt`,
 * `online_runde_gestartet`) zaehlt der Server selbst; hier steht nur, was
 * allein das Geraet sieht.
 */
export const TRICHTER_SCHRITTE = [
  /** Der Anmeldebildschirm war zu sehen (wer ohne Sitzung kommt). */
  'anmeldung_gezeigt',
  /** „Als Gast spielen“ gewaehlt. */
  'gast_gewaehlt',
  /** Formular „Konto anlegen“ geoeffnet. */
  'registrieren_gewaehlt',
  /** Mit Google oder Apple angemeldet — angekommen, auch nach der Nachfrage unten. */
  'anbieter_gewaehlt',
  /**
   * Erstanmeldung mit Apple/Google: Spielername und Geburtsdatum werden
   * gefragt (15.12.2026). Ohne Abschluss entsteht kein Konto — am 14.12. ist
   * genau hier jemand aus der App verschwunden.
   */
  'anbieter_nachfrage',
  /** Registrierung abgeschickt und angenommen — wartet jetzt auf die Mail. */
  'registriert',
  /** Die Startseite mit den Spielen ist erreicht (angemeldet oder als Gast). */
  'hub_erreicht',
  /** Erstes Spiel dieses Aufrufs geoeffnet (Lobby oder lokales Spiel). */
  'spiel_geoeffnet',
  /** Erstmals an einem Servertisch angekommen. */
  'am_tisch',
] as const;

/** Klickstufen fuer `weg_bis_spiel`. Obergrenzen einschliesslich. */
const KLICK_STUFEN: readonly [number, string][] = [
  [2, '1-2'],
  [5, '3-5'],
  [10, '6-10'],
  [20, '11-20'],
];
/** Zeitstufen in Sekunden fuer `weg_bis_spiel`. */
const ZEIT_STUFEN: readonly [number, string][] = [
  [10, '0-10s'],
  [30, '11-30s'],
  [60, '31-60s'],
  [180, '1-3min'],
  [600, '3-10min'],
];

/** Genaue Zahl → Stufe. Eine Konstante, damit `modus` nie eine freie Zahl wird. */
export function klickStufe(klicks: number): string {
  for (const [bis, name] of KLICK_STUFEN) if (klicks <= bis) return name;
  return '21+';
}

export function zeitStufe(sekunden: number): string {
  for (const [bis, name] of ZEIT_STUFEN) if (sekunden <= bis) return name;
  return '10min+';
}

const EREIGNIS = z.discriminatedUnion('art', [
  z.object({
    art: z.literal('besuch'),
    plattform: z.enum(['web', 'ios', 'android']),
    // Optional: Clients vor dem 11.12.2026 schicken sie nicht.
    quelle: z.enum(QUELLEN).optional(),
  }),
  z.object({ art: z.literal('spiel'), spiel: z.string().max(40) }),
  z.object({ art: z.literal('kalender'), tag: z.number().int().min(1).max(24) }),
  z.object({ art: z.literal('schritt'), schritt: z.enum(TRICHTER_SCHRITTE) }),
  z.object({
    art: z.literal('weg'),
    spiel: z.string().max(40),
    klicks: z.number().int().min(0).max(100_000),
    sekunden: z.number().int().min(0).max(10_000_000),
  }),
  // Erster Start einer frisch installierten App (statistik-ereignis.ts).
  z.object({ art: z.literal('installation'), plattform: z.enum(['ios', 'android']) }),
]);

export function statistikRouten(app: FastifyInstance, deps: StatistikRoutenDeps): void {
  app.post('/api/statistik/ereignis', { config: { rateLimit: LIMIT_EREIGNIS } }, async (request, reply) => {
    const geprueft = EREIGNIS.safeParse(request.body);
    if (!geprueft.success) return reply.send({ ok: true });
    if (istTeam(await deps.kontoVielleicht(request))) return reply.send({ ok: true });

    const e = geprueft.data;
    if (e.art === 'besuch') zaehle('besuch', { modus: e.plattform, ergebnis: e.quelle ?? '' });
    else if (e.art === 'kalender') zaehle('kalender_tuer', { ergebnis: String(e.tag) });
    else if (e.art === 'schritt') zaehle('trichter', { modus: e.schritt });
    else if (e.art === 'installation') zaehle('app_installiert', { modus: e.plattform });
    else if (e.art === 'weg') {
      const spiel = spielKennung(e.spiel);
      if (spiel) {
        zaehle('weg_bis_spiel', {
          spiel,
          modus: klickStufe(e.klicks),
          ergebnis: zeitStufe(e.sekunden),
        });
      }
    } else {
      const spiel = spielKennung(e.spiel);
      if (spiel) zaehle('spiel_geoeffnet', { spiel });
    }
    return reply.send({ ok: true });
  });
}
