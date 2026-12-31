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
