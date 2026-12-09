/**
 * Anmeldung im PC-Client über den Standardbrowser.
 *
 * Google lässt sich in eingebetteten Fenstern nicht anmelden („Dieser Browser
 * ist möglicherweise nicht sicher“), und Electron ist so eines. Darum meldet
 * man sich im richtigen Browser an — dort ist man bei Google meist schon — und
 * reicht die Anmeldung an den PC-Client weiter (apps/windows).
 *
 * Der Ablauf ist PKCE nachgebaut, und zwar aus einem bestimmten Grund: Ein
 * einfacher „Gerätecode“ ließe sich ausnutzen. Ein Angreifer startet die
 * Anmeldung an SEINEM PC, schickt den Link einem Opfer, das Opfer klickt im
 * eigenen Browser auf „Verbinden“ — und der Angreifer-PC sitzt im Konto des
 * Opfers. Hier gibt es das nicht:
 *
 *  1. Die Hülle würfelt ein Geheimnis `v` und öffnet den Browser mit
 *     `c = sha256(v)` (`/pc-anmeldung?c=…`). `v` verlässt den Rechner nie,
 *     bevor es eingelöst wird.
 *  2. Im Browser bestätigt der angemeldete Nutzer; der Server merkt sich
 *     `c → Konto` und gibt einen Einmalcode aus.
 *  3. Der Browser übergibt den Code per `broweggames://`-Link — und der landet
 *     auf dem Rechner, auf dem der Browser läuft, nicht beim Angreifer.
 *  4. Die Hülle löst Code + `v` ein; der Server prüft `sha256(v) = c` und
 *     setzt das Sitzungscookie.
 *
 * Im Speicher, nicht in der Datenbank — derselbe Grund wie bei den Nonces
 * (auth/nonce.ts): ein Prozess, und ein Neustart kostet einen zweiten Klick.
 */

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { createSession, type AuthDeps } from '../auth/service.js';
import { badRequest, notFound } from '../errors.js';

type Grenze = { max: number; timeWindow: string };

/** base64url von 32 Bytes SHA-256: genau 43 Zeichen. */
const PRUEFWERT = /^[A-Za-z0-9_-]{43}$/;
/** Das Geheimnis der Hülle: 32 Zufallsbytes, base64url. */
const GEHEIMNIS = /^[A-Za-z0-9_-]{43,128}$/;

export function pruefwertVon(geheimnis: string): string {
  return createHash('sha256').update(geheimnis).digest('base64url');
}

interface Freigabe {
  readonly pruefwert: string;
  readonly accountId: string;
  readonly ablauf: number;
}

export class PcFreigaben {
  private readonly offen = new Map<string, Freigabe>();
  private readonly gueltigMs: number;
  private readonly hoechstens: number;
  private readonly jetzt: () => number;

  constructor(optionen: { gueltigMs?: number; hoechstens?: number; jetzt?: () => number } = {}) {
    // Fünf Minuten: Zwischen Klick im Browser und dem Öffnen der Hülle liegt
    // nur Windows' Rückfrage „BroweGGames öffnen?“.
    this.gueltigMs = optionen.gueltigMs ?? 5 * 60_000;
    // Ausgeben braucht eine Anmeldung; die Grenze ist nur das Netz darunter.
    this.hoechstens = optionen.hoechstens ?? 5_000;
    this.jetzt = optionen.jetzt ?? Date.now;
  }

  freigeben(pruefwert: string, accountId: string): string {
    this.aufraeumen();
    while (this.offen.size >= this.hoechstens) {
      const aelteste = this.offen.keys().next().value;
      if (aelteste === undefined) break;
      this.offen.delete(aelteste);
    }
    const code = randomBytes(24).toString('base64url');
    this.offen.set(code, { pruefwert, accountId, ablauf: this.jetzt() + this.gueltigMs });
    return code;
  }

  /** Das Konto genau beim ersten passenden Einlösen, sonst null. */
  einloesen(code: string, geheimnis: string): string | null {
    const freigabe = this.offen.get(code);
    if (!freigabe) return null;
    // Auch ein falsches Geheimnis verbraucht den Code: Raten bekommt keinen
    // zweiten Versuch.
    this.offen.delete(code);
    if (freigabe.ablauf < this.jetzt()) return null;
    const erwartet = Buffer.from(freigabe.pruefwert);
    const gegeben = Buffer.from(pruefwertVon(geheimnis));
    if (erwartet.length !== gegeben.length || !timingSafeEqual(erwartet, gegeben)) return null;
    return freigabe.accountId;
  }

  private aufraeumen(): void {
    const jetzt = this.jetzt();
    for (const [code, f] of this.offen) if (f.ablauf < jetzt) this.offen.delete(code);
  }
}

export interface PcAnmeldungDeps {
  readonly auth: AuthDeps;
  readonly freigaben?: PcFreigaben;
  readonly setSession: (reply: FastifyReply, token: string) => void;
  readonly requireAccount: (request: FastifyRequest) => Promise<string>;
  readonly limitAuth: Grenze;
}

const FreigebenRumpf = z.object({ c: z.string().regex(PRUEFWERT) });
const EinloesenRumpf = z.object({
  code: z.string().min(16).max(64),
  v: z.string().regex(GEHEIMNIS),
});

export function pcAnmeldungRouten(app: FastifyInstance, deps: PcAnmeldungDeps): void {
  const freigaben = deps.freigaben ?? new PcFreigaben();

  /** Im Browser: „Ja, diesen PC-Client mit meinem Konto verbinden.“ */
  app.post('/api/auth/pc/freigeben', { config: { rateLimit: deps.limitAuth } }, async (request, reply) => {
    const accountId = await deps.requireAccount(request);
    const rumpf = FreigebenRumpf.safeParse(request.body);
    if (!rumpf.success) throw badRequest('invalidRequest');
    return reply.send({ code: freigaben.freigeben(rumpf.data.c, accountId) });
  });

  /** In der Hülle: Code aus dem Link plus eigenes Geheimnis gegen eine Sitzung. */
  app.post('/api/auth/pc/einloesen', { config: { rateLimit: deps.limitAuth } }, async (request, reply) => {
    const rumpf = EinloesenRumpf.safeParse(request.body);
    if (!rumpf.success) throw badRequest('invalidRequest');
    const accountId = freigaben.einloesen(rumpf.data.code, rumpf.data.v);
    if (!accountId) throw notFound('pcAnmeldungAbgelaufen');
    deps.setSession(reply, await createSession(deps.auth, accountId));
    return reply.send({ ok: true });
  });
}
