/**
 * Namensfilter (src/anstand.ts).
 *
 * Festgehalten:
 *   1. Das Grobe faellt auf — auch verkleidet: Leetspeak, Punkte, Wiederholungen,
 *      kyrillische Doppelgaenger, mitten im Namen.
 *   2. Harmlose Namen, die ein schlechtes Wort nur streifen, kommen durch
 *      („Nazira", „Grape", „Essex", „Nigeria", „Scunthorpe").
 *   3. Gast, Clanname und Wahlspruch werfen `nameUnzulaessig` /
 *      `mottoUnzulaessig`; ein anstoessiger Anbieter-Vorschlag faellt still
 *      auf „Spieler" zurueck.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { istAnstoessig } from '../src/anstand.js';
import { gastKonto } from '../src/auth/service.js';
import { namensvorschlag, type AnbieterProfil } from '../src/auth/anbieter.js';
import { createClub } from '../src/clubs/service.js';
import { AppError } from '../src/errors.js';
import { createTestContext, createVerifiedAccount, seedInvite } from './helpers.js';

const BOESE = [
  'Nigga',
  'N.i.g.g.a',
  'N1gg@',
  'Niiiigga',
  'Nигга',
  'neger',
  'xXHitlerXx',
  'sieg heil',
  'Hurensohn99',
  'F.U.C.K',
  'Nazi',
  'rape',
  'Missgeburt',
];

const HARMLOS = [
  'Robin',
  'Tom-9170',
  'Clemens',
  'Nazira',
  'Grape',
  'Essex',
  'Niger',
  'Nigeria',
  'Scunthorpe',
  'Dickens',
  'Hannah',
  'Basti',
  'Assassine',
  'Kartenkönig',
  'Spieler',
];

test('das Grobe faellt auf, auch verkleidet', () => {
  for (const name of BOESE) assert.equal(istAnstoessig(name), true, name);
});

test('harmlose Namen kommen durch', () => {
  for (const name of HARMLOS) assert.equal(istAnstoessig(name), false, name);
  assert.equal(istAnstoessig(''), false);
  assert.equal(istAnstoessig('  ...  '), false);
});

function code(fehler: unknown): string {
  assert.ok(fehler instanceof AppError, String(fehler));
  return fehler.code;
}

test('Gast und Clan werfen nameUnzulaessig, der Wahlspruch mottoUnzulaessig', async (t) => {
  const ctx = await createTestContext();
  t.after(() => ctx.close());
  await seedInvite(ctx.db);

  await assert.rejects(gastKonto(ctx.auth, 'N1gga'), (e) => code(e) === 'nameUnzulaessig');
  const gast = await gastKonto(ctx.auth, 'Nazira');
  assert.equal(gast.displayName, 'Nazira');

  const anna = await createVerifiedAccount(ctx, 'Anna');
  await assert.rejects(
    createClub(ctx.db, anna.accountId, { name: 'Hitlerjugend', crest: 'wappen-1', joinMode: 'open' }),
    (e) => code(e) === 'nameUnzulaessig',
  );
  await assert.rejects(
    createClub(ctx.db, anna.accountId, { name: 'Nette Leute', crest: 'wappen-1', joinMode: 'open', motto: 'fuck you' }),
    (e) => code(e) === 'mottoUnzulaessig',
  );
});

test('ein anstoessiger Anbieter-Vorschlag faellt still auf „Spieler" zurueck', () => {
  const profil: AnbieterProfil = {
    anbieter: 'apple',
    sub: 'a-1',
    email: 'xx.n1gga@example.com',
    emailVerified: true,
    relay: false,
    name: 'Hurensohn Mueller',
  };
  assert.equal(namensvorschlag(profil, profil.email!), 'Spieler');
  assert.equal(namensvorschlag({ ...profil, name: 'Anna Mueller' }, profil.email!), 'Anna');
});
