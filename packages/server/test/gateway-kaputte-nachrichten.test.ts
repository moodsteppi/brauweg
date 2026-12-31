/**
 * Eine kaputte Nachricht trifft nur ihre eigene Verbindung (src/realtime/gateway.ts).
 *
 * ws meldet Protokollfehler als 'error' an der Verbindung. Ohne Zuhoerer wirft Node, und der
 * ganze Prozess endet — alle Tische aller Leute. Jede Probe schickt deshalb erst den Fehler und
 * laesst danach eine zweite, ehrliche Verbindung an ihrem Tisch weiterspielen.
 */
import { test } from 'node:test';

import { WebSocket } from 'ws';

import { createTable } from '../src/tables/service.js';
import { TestClient } from './client.js';
import { CONFIG, startHarness } from './harness.js';
import { createVerifiedAccount } from './helpers.js';
import { geschlossen, kaputteRahmen, keinAbsturz } from './kaputt.js';

const EIGENE = 'https://www.brauweg-spielen.de';
/** maxPayload des Gateways */
const GRENZE = 64 * 1024;

test('kaputte Nachricht an den Gateway', async (t) => {
  const h = await startHarness({}, 0, { allowedOrigins: [EIGENE] });
  t.after(() => h.close());
  const konto = await createVerifiedAccount(h.ctx, 'Anna');
  const bert = await createVerifiedAccount(h.ctx, 'Bert');
  const bertsKeks = await h.cookieFor(bert.accountId);
  const tisch = (await createTable(h.ctx.db, {
    accountId: konto.accountId, gameId: 'doppelkopf', config: CONFIG, seats: 4, rounds: 4, fillWithBots: true,
  })).id;
  const anna = await TestClient.connect(h.wsUrl, await h.cookieFor(konto.accountId), 'Anna');
  t.after(() => anna.close());
  anna.passive = true;
  anna.join(tisch);
  await anna.waitFor(() => anna.lastView !== null, 'erste Sicht');

  /** Anna zieht wieder: Ihr eigener Zug muss ankommen und der Tisch darueber hinaus weiterlaufen. */
  const annaSpieltWeiter = async (): Promise<void> => {
    await anna.waitForRuhe();
    const vorher = anna.lastView!.revision;
    anna.passive = false;
    anna.join(tisch);
    await anna.waitFor(() => anna.lastView!.revision > vorher + 1, 'Fortgang nach der kaputten Nachricht');
    anna.passive = true;
  };

  const absender: readonly (readonly [string, Record<string, string>])[] = [
    ['angemeldet', { cookie: bertsKeks }],
    // Ohne Sitzung und von fremder Seite schliesst der Gateway selbst, liest bis dahin aber noch mit.
    ['ohne Sitzung', {}],
    ['von fremder Seite', { origin: 'https://boese.example' }],
  ];
  for (const [wer, headers] of absender) {
    for (const [was, senden] of kaputteRahmen(GRENZE)) {
      await t.test(`${was}, ${wer}: Verbindung zu, der Tisch nebenan spielt weiter`, async () => {
        const ws = new WebSocket(h.wsUrl, { headers });
        ws.on('error', () => {});
        // Noch im 'open': Einen Wimpernschlag spaeter hat der Client das Schliessen des Gateways
        // schon beantwortet, und der liest dann nicht mehr mit.
        ws.once('open', () => senden(ws));
        await geschlossen(ws);
        await annaSpieltWeiter();
        keinAbsturz();
      });
    }
  }
});
