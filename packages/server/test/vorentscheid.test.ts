/**
 * Der Vorentscheid beim Einreihen (`src/suche/vorentscheid.ts`, 08.12.2026):
 * Beim Kartrennen wird „Zufall“ schon in der Suche zur echten Strecke, damit
 * die Geräte sie vorladen können, bevor der Tisch steht.
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import { kart, STRECKEN } from '@brauweg/game-kart';

import { STANDARD_VORENTSCHEID } from '../src/suche/vorentscheid.js';

const vorentscheid = STANDARD_VORENTSCHEID.kart!;

test('Zufall wird zu einer echten Strecke, die Spielart bleibt (sie trennt den Topf)', () => {
  const gesehen = new Set<string>();
  for (let i = 0; i < 200; i += 1) {
    const aus = vorentscheid({ strecke: 'zufall', runden: 3, variante: 'zufall' }) as Record<string, unknown>;
    assert.equal(aus['variante'], 'zufall');
    assert.equal(aus['runden'], 3);
    assert.ok((STRECKEN as readonly unknown[]).includes(aus['strecke']), `keine Strecke: ${String(aus['strecke'])}`);
    // Das Modul nimmt den entschiedenen Regelsatz an wie eine gewählte Strecke.
    assert.deepEqual(kart.validateConfig(aus, 4, 1).filter((p) => p.severity === 'error'), []);
    gesehen.add(aus['strecke'] as string);
  }
  assert.ok(gesehen.size >= 3, `kaum gestreut: ${[...gesehen].join(', ')}`);
  assert.equal(gesehen.has('burgnacht'), false, 'die Nacht ist nur eine Fassung des Burghofs und kommt im Zufall nicht vor');
});

test('Gewählte Strecken, Cups und Fremdes bleiben, wie sie sind', () => {
  const gewaehlt = { strecke: 'bergwerk', runden: 3, variante: 'bergwerk' };
  assert.equal(vorentscheid(gewaehlt), gewaehlt);
  const cup = { strecke: 'burghof', cup: 'bro', strecken: ['burghof'], runden: 3, variante: 'cup-bro' };
  assert.equal(vorentscheid(cup), cup);
  assert.equal(vorentscheid(null), null);
  assert.equal(vorentscheid('kaputt'), 'kaputt');
});
