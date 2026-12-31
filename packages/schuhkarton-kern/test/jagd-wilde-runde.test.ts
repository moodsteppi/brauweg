/** Ganze Runden, in denen alle Sitze zwischendurch Unsinn drücken. Was nach jedem Takt gelten muss, steht in jagd-rundenprobe.ts. */
import { test } from 'node:test';
import { BESETZUNGEN } from './jagd-hilfe.js';
import { AB, berichte, runden, spiele } from './jagd-rundenprobe.js';

const JE = runden(7);
test(`${JE} wilde Runden, jede Besetzung einmal: Auch wer Unsinn drückt, macht nichts kaputt`, (t) => {
  const alle = Array.from({ length: JE }, (_, i) => spiele(BESETZUNGEN[i % BESETZUNGEN.length]!, AB + i, false));
  t.diagnostic(`entkommen ${alle.reduce((n, b) => n + b.fluchten.length, 0)}`);
  berichte(alle, (text) => t.diagnostic(text));
});
