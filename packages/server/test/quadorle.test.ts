import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SALZ, browortHeute } from '../src/browort/dienst.js';
import { quadorleHeute, quadorleRaten } from '../src/browort/quadorle.js';
import { farben, quadorleWoerter } from '../src/browort/regeln.js';
import { ERLAUBT } from '../src/browort/woerter.js';
import { AppError } from '../src/errors.js';
import { createTestContext, createVerifiedAccount, seedInvite } from './helpers.js';

test('Vier Tageswörter teilen sich neun Versuche, getrennt nach Konto, Modus und Berliner Tag', async t => {
  const c = await createTestContext();
  t.after(() => c.close());
  await seedInvite(c.db);
  const a = await createVerifiedAccount(c, 'Anna');
  const b = await createVerifiedAccount(c, 'Berta');
  const jetzt = new Date('2026-12-01T22:59:59Z');
  const morgen = new Date('2026-12-01T23:00:00Z');
  const tag = '2026-12-01';
  const loesungen = quadorleWoerter(tag, SALZ);
  assert.equal(new Set(loesungen).size, 4);
  const falsch = [...ERLAUBT].find(w => !loesungen.includes(w))!;
  const tipp = (wort: string, anzahl: number, id = a.accountId) =>
    quadorleRaten(c.db, id, { tag, wort, anzahl }, jetzt);
  const fehler = (code: string) => (err: unknown) => err instanceof AppError && err.code === code;

  assert.ok((await quadorleHeute(c.db, a.accountId, jetzt)).felder.every(f => f.loesung === null));
  await assert.rejects(tipp('QQQQQ', 0), fehler('browortUnbekannt'));
  const doppelt = await Promise.allSettled([tipp(falsch, 0), tipp(falsch, 0)]);
  assert.equal(doppelt.filter(r => r.status === 'fulfilled').length, 1);
  const erster = await quadorleHeute(c.db, a.accountId, jetzt);
  assert.deepEqual(erster.felder.map(f => f.versuche[0]?.farben), loesungen.map(w => farben(falsch, w)));
  assert.deepEqual(erster.versuche, [falsch]);

  for (const [i, wort] of loesungen.entries()) {
    const stand = await tipp(wort, i + 1);
    assert.equal(stand.felder[0]!.versuche.length, 2, 'gelöste Felder bleiben stehen');
    assert.equal(stand.geloest, i === 3);
    assert.equal(stand.fertig, i === 3);
    assert.deepEqual(stand.felder.map(f => f.loesung), loesungen.map((w, j) => j <= i ? w : null));
  }
  await assert.rejects(tipp(falsch, 5), fehler('browortFertig'));
  assert.equal((await browortHeute(c.db, a.accountId, jetzt)).versuche.length, 0);
  assert.equal((await quadorleHeute(c.db, b.accountId, jetzt)).versuche.length, 0);
  for (let i = 0; i < 9; i++) {
    const stand = await tipp(falsch, i, b.accountId);
    assert.equal(stand.fertig, i === 8);
    assert.equal(stand.geloest, false);
    if (stand.fertig) assert.deepEqual(stand.felder.map(f => f.loesung), loesungen);
  }
  await assert.rejects(tipp(falsch, 9, b.accountId), fehler('browortFertig'));
  await assert.rejects(quadorleRaten(c.db, a.accountId, { tag, wort: falsch, anzahl: 0 }, morgen), fehler('browortDoppelt'));
  const frisch = await quadorleHeute(c.db, a.accountId, morgen);
  assert.equal(frisch.tag, '2026-12-02');
  assert.equal(frisch.versuche.length, 0);
  assert.notDeepEqual(quadorleWoerter(frisch.tag, SALZ), loesungen);
});
