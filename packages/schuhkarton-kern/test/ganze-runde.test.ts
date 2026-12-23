import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { HOECHSTENS, keineZahl } from './ganze-runde.js';

test('Die Suche nach kaputten Zahlen findet sie auch tief in der Welt', () => {
  assert.equal(keineZahl({ a: [1, { b: 2, c: null, d: 'NaN' }] }), null);
  assert.equal(keineZahl({ a: [1, { b: NaN }] }), '.a.1.b = NaN');
  assert.equal(keineZahl({ a: Infinity }), '.a = Infinity');
});

// Eine Runde rechnet über eine Sekunde. Fünf Prozesse nebeneinander halten die fünfzig unter einer halben Minute.
test('Fünfzig ganze Runden mit zufälligen Eingaben an vier Sitzen: kein Absturz, kein NaN, keine über zehn Minuten', { concurrency: true }, async (t) => {
  const programm = fileURLToPath(new URL('./ganze-runde.js', import.meta.url));
  await Promise.all([1, 11, 21, 31, 41].map((von) => t.test(`Startwerte ${von} bis ${von + 9}`, async () => {
    const aus = await new Promise<string>((fertig) => { execFile(process.execPath, [programm, String(von), '10'], (_fehler, stdout, stderr) => fertig(stdout + stderr)); });
    const zeilen = aus.trim().split('\n'), z = JSON.parse(zeilen.at(-1)!) as { runden: number; fehler: number; laengste: number };
    assert.deepEqual({ runden: z.runden, fehler: z.fehler }, { runden: 10, fehler: 0 }, aus);
    assert.ok(z.laengste <= HOECHSTENS, `${z.laengste} s`);
  })));
});
