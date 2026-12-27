/**
 * Die Raid-Seiten sind für staging gedacht. In der Produktion (Release-Liste in
 * `UMFANG` ohne `raid`/`royale`) darf man sie auch per Adresse nicht bekommen —
 * die Titelbilder daneben aber schon.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { buildApp } from '../src/http/app.js';
import { PartyRuntime } from '../src/runtime/party.js';
import { umfangAusUmgebung } from '../src/umfang.js';
import { createTestContext } from './helpers.js';

const SEITEN = ['/raid/', '/raid/index.html', '/raid/br.html', '/raid/br.html?x=1', '//raid/', '/raid/%62r.html'];

test('Raid-Seiten: gesperrt, wo der Umfang sie nicht nennt; sonst wie bisher', async (t) => {
  const ordner = mkdtempSync(join(tmpdir(), 'raid-seiten-'));
  mkdirSync(join(ordner, 'raid'));
  for (const datei of ['index.html', 'raid/index.html', 'raid/br.html', 'raid/titel.webp']) {
    writeFileSync(join(ordner, datei), datei);
  }
  const ctx = await createTestContext();
  const runtime = new PartyRuntime(ctx.db, { botDelayMs: 0 });
  const basis = { db: ctx.db, runtime, auth: ctx.auth, cookieSecure: false, sessionTtlDays: 30, clientDir: ordner };
  const staging = await buildApp(basis);
  const produktion = await buildApp({ ...basis, umfang: umfangAusUmgebung('doppelkopf', []).umfang });
  t.after(async () => {
    runtime.shutdown();
    await staging.close();
    await produktion.close();
    await ctx.close();
    rmSync(ordner, { recursive: true, force: true });
  });

  for (const url of SEITEN) {
    assert.equal((await produktion.inject({ method: 'GET', url })).statusCode, 404, url);
    assert.match((await staging.inject({ method: 'GET', url })).body, /^raid\//, url);
  }
  assert.equal((await produktion.inject({ method: 'GET', url: '/raid/titel.webp' })).body, 'raid/titel.webp');
});
