/**
 * Morgen-Erinnerung ans Adventstuerchen (src/push/kalender-erinnerung.ts).
 *
 * Festgehalten:
 *   1. Vor 9 Uhr Berliner Zeit, ohne Kalender und an Tagen ohne Tuerchen:
 *      niemand.
 *   2. Ab 9 Uhr jedes Konto mit aktivem Geraet — ausser es hat das Spiel des
 *      Tuerchens schon gewonnen (Robins Wahl).
 *   3. Einmal am Tag: Ein zweiter Lauf (auch nach einem Neustart) findet
 *      niemanden mehr.
 *   4. Der Text nennt Tuer und Spiel, in der Sprache des Kontos.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { PushAnlaesse } from '../src/push/anlaesse.js';
import { erinnertMarke, faelligeKalenderErinnerungen } from '../src/push/kalender-erinnerung.js';
import type { Mitteilung, PushSender, Zustellung } from '../src/push/sender.js';
import { mitteilungstext } from '../src/push/texte.js';
import { siegMarke } from '../src/kalender-belohnung.js';
import type { Kalender } from '../src/kalender.js';
import { createTestContext, createVerifiedAccount, schema, seedInvite } from './helpers.js';

const still = (): void => {};

/** 7. Dezember 2026, Tuerchen 7 ist Cambio. */
const KALENDER: Kalender = {
  tueren: [
    { tag: 6, spiel: 'dreckbro' },
    { tag: 7, spiel: 'cambio' },
  ],
  heute: () => ({ jahr: 2026, monat: 12, tag: 7 }),
};
const MORGENS_8 = new Date('2026-12-07T07:30:00Z'); // 8:30 in Berlin
const MORGENS_9 = new Date('2026-12-07T08:05:00Z'); // 9:05 in Berlin

class Attrappe implements PushSender {
  readonly art = 'apns' as const;
  readonly gesendet: { token: string; mitteilung: Mitteilung }[] = [];
  async senden(token: string, mitteilung: Mitteilung): Promise<Zustellung> {
    this.gesendet.push({ token, mitteilung });
    return 'zugestellt';
  }
}

async function setup() {
  const ctx = await createTestContext();
  await seedInvite(ctx.db);
  const anna = await createVerifiedAccount(ctx, 'Anna');
  const bert = await createVerifiedAccount(ctx, 'Bert');
  const cleo = await createVerifiedAccount(ctx, 'Cleo');
  // Anna und Bert haben die App mit Mitteilungen, Cleo nur die Webseite.
  await ctx.db.insert(schema.geraetPush).values([
    { accountId: anna.accountId, plattform: 'ios', token: 'anna-token' },
    { accountId: bert.accountId, plattform: 'ios', token: 'bert-token' },
  ]);
  return { ctx, anna, bert, cleo };
}

test('vor 9 Uhr, ohne Kalender und ohne Tuerchen heute: niemand', async (t) => {
  const s = await setup();
  t.after(() => s.ctx.close());
  assert.equal(await faelligeKalenderErinnerungen(s.ctx.db, KALENDER, MORGENS_8), null);
  assert.equal(await faelligeKalenderErinnerungen(s.ctx.db, undefined, MORGENS_9), null);
  const ohneTuer: Kalender = { ...KALENDER, heute: () => ({ jahr: 2026, monat: 12, tag: 8 }) };
  assert.equal(await faelligeKalenderErinnerungen(s.ctx.db, ohneTuer, MORGENS_9), null);
});

test('ab 9 Uhr alle mit Geraet, ausser wer schon gewonnen hat — und nur einmal am Tag', async (t) => {
  const s = await setup();
  t.after(() => s.ctx.close());
  await s.ctx.db.insert(schema.accountCosmetic).values({ accountId: s.bert.accountId, itemId: siegMarke('cambio') });

  const erste = await faelligeKalenderErinnerungen(s.ctx.db, KALENDER, MORGENS_9);
  assert.deepEqual(erste, { tag: 7, spiel: 'cambio', konten: [s.anna.accountId] });

  // Zweiter Lauf im 15-Minuten-Takt oder nach einem Neustart: Anna ist erinnert.
  const zweite = await faelligeKalenderErinnerungen(s.ctx.db, KALENDER, new Date('2026-12-07T13:00:00Z'));
  assert.deepEqual(zweite?.konten, []);

  // Am naechsten Tag mit neuem Tuerchen wieder.
  const morgen: Kalender = {
    tueren: [...KALENDER.tueren, { tag: 8, spiel: 'skat' }],
    heute: () => ({ jahr: 2026, monat: 12, tag: 8 }),
  };
  const dritte = await faelligeKalenderErinnerungen(s.ctx.db, morgen, new Date('2026-12-08T08:05:00Z'));
  assert.deepEqual(new Set(dritte?.konten), new Set([s.anna.accountId, s.bert.accountId]));
  assert.equal(erinnertMarke(8), 'kalendererinnert-2026-08');
});

test('die Mitteilung nennt Tuer und Spiel und geht nur an die App', async (t) => {
  const s = await setup();
  t.after(() => s.ctx.close());
  const ios = new Attrappe();
  const android = new Attrappe();
  const push = new PushAnlaesse({ db: s.ctx.db, versand: { ios, android, schliessen: still }, protokoll: still });

  const faellig = await faelligeKalenderErinnerungen(s.ctx.db, KALENDER, MORGENS_9);
  assert.ok(faellig);
  push.kalenderErinnern(faellig.tag, faellig.spiel, faellig.konten);
  await push.ruhe();

  assert.deepEqual(ios.gesendet.map((g) => g.token).sort(), ['anna-token', 'bert-token']);
  const { mitteilung } = ios.gesendet[0];
  assert.equal(mitteilung.titel, 'Türchen 7 ist offen 🎄');
  assert.equal(mitteilung.text, 'Heute wartet Cambio. Gewinn eine Runde und hol dir deine Belohnung.');
  assert.deepEqual(mitteilung.daten, { anlass: 'kalender', gameId: 'cambio' });
});

test('Texte: Tuer und Spiel auf Deutsch und Englisch, Spiele ohne Modul mit Namen', () => {
  assert.deepEqual(mitteilungstext('kalender', { gameId: 'kartenmanufaktur', tag: 5 }, 'de'), {
    titel: 'Türchen 5 ist offen 🎄',
    text: 'Heute wartet Kartenmanufaktur. Gewinn eine Runde und hol dir deine Belohnung.',
  });
  assert.equal(mitteilungstext('kalender', { gameId: 'wizard', tag: 8 }, 'en').text, "Today it's Wizard. Win a round and claim your reward.");
});
