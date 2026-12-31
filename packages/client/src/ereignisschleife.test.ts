/**
 * Die Pause nach jedem Test aus `vitest.setup.ts`: Ohne sie liest der Worker
 * zwischen synchronen Tests keine Antwort des Hauptprozesses, und eine Datei,
 * die zusammen über 60 s rechnet, färbt den Lauf rot („Timeout calling
 * onTaskUpdate"), obwohl alle Tests grün sind.
 *
 * Die beiden Tests gehören zusammen und laufen in dieser Reihenfolge. Die
 * falschen Uhren bleiben dazwischen absichtlich an: So fällt auch auf, wenn
 * die Pause das ersetzte `setImmediate` benutzt statt des echten.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const echtesSetImmediate = globalThis.setImmediate;
const echtesSetTimeout = globalThis.setTimeout;

/*
 * Muss der ERSTE Block der Datei bleiben. Die erste Prüfung läuft, während der
 * Worker gerade eine Nachricht liest; ein einzelnes `setImmediate` kommt dann
 * noch im selben Umlauf dran, ohne dass er weitere Antworten liest. So zählten
 * am 31.12.2026 die ersten beiden Prüfungen von `szene.test.ts` zusammen
 * (37 + 25 s) und rissen die 60 s. Ein abgelaufener Timer kommt erst im
 * nächsten vollen Umlauf und zeigt deshalb, ob es einen gab.
 */
describe('Ereignisschleife nach der ersten Prüfung einer Datei', () => {
  let umlauf = false;

  it('meldet einen Timer an und rechnet über seinen Ablauf hinweg', () => {
    echtesSetTimeout(() => {
      umlauf = true;
    }, 0);
    const bis = performance.now() + 20;
    while (performance.now() < bis);
    expect(umlauf).toBe(false);
  });

  it('findet ihn in der zweiten Prüfung erledigt', () => {
    expect(umlauf).toBe(true);
  });
});

describe('Ereignisschleife zwischen synchronen Tests', () => {
  let durchgelaufen = false;

  beforeAll(() => void vi.useFakeTimers());
  afterAll(() => void vi.useRealTimers());

  it('meldet einen echten Rückruf an, während die Uhren falsch gehen', () => {
    expect(globalThis.setImmediate).not.toBe(echtesSetImmediate);
    echtesSetImmediate(() => {
      durchgelaufen = true;
    });
    expect(durchgelaufen).toBe(false);
  });

  it('findet ihn im nächsten Test erledigt', () => {
    expect(durchgelaufen).toBe(true);
  });
});
