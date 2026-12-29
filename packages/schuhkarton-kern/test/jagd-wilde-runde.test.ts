/** Ganze Runden, in denen alle Sitze zwischendurch Unsinn drücken. Was nach jedem Takt gelten muss, steht in jagd-rundenprobe.ts. */
import { test } from 'node:test';
import type { Menschenzahl } from '../src/jagd/typen.js';
import { AB, berichte, runden, spiele } from './jagd-rundenprobe.js';

const JE = runden(6);
test(`${JE} wilde Runden mit einem bis fünf Menschen: Auch wer Unsinn drückt, macht nichts kaputt`, (t) => {
  const alle = Array.from({ length: JE }, (_, i) => spiele(((i % 5) + 1) as Menschenzahl, AB + i, false));
  t.diagnostic(`entkommen ${alle.reduce((n, b) => n + b.fluchten.length, 0)}`);
  berichte(alle, (text) => t.diagnostic(text));
});
