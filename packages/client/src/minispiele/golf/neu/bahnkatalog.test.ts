import { describe, expect, it } from 'vitest';

import type { Karte } from '../karte';
import { KARTEN } from '../karten';
import { GOLF_NEU_KARTEN, NEUE_BAHNEN_HIER, ersteBahn, mitZusatz } from './bahnkatalog';
import { istNeueBahn } from './filter';
import { BURGTOR } from './probe-bahn';

/*
 * Der Katalog, mit dem „Golf neu" rechnet. Geprüft wird die Anbindung, nicht
 * die Bahnen selbst (die gehören Paket D und haben ihren eigenen Vertrag,
 * vertrag/golf-neu.test.ts): Alte und neue Bahnen stehen darin, keine
 * Kennung doppelt — eine doppelte hieße, dass zwei Geometrien um dieselbe
 * Partie streiten.
 */

function bahn(id: string, kurs?: string): Karte {
  return { ...BURGTOR, id, kurs };
}

describe('Bahnkatalog von Golf neu', () => {
  it('enthält den ganzen alten Katalog — wer an einen alten Tisch zurückkehrt, löst dessen Bahnen auf', () => {
    const ids = new Set(GOLF_NEU_KARTEN.map((k) => k.id));
    for (const karte of KARTEN) expect(ids.has(karte.id)).toBe(true);
  });

  it('führt keine Kennung doppelt', () => {
    const ids = GOLF_NEU_KARTEN.map((k) => k.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('kennt die erste Bahn des Burghofs — von Paket D oder, solange sie fehlt, als Probebahn', () => {
    expect(GOLF_NEU_KARTEN.some((k) => k.id === BURGTOR.id)).toBe(true);
    expect(ersteBahn('burghof')?.id.startsWith('neu-burghof-1-')).toBe(true);
    expect(ersteBahn('gibt-es-nicht')).toBeNull();
  });

  it('sammelt unter karten/neu nur neue Bahnen ein — der alte Katalog bleibt ohne sie', () => {
    for (const karte of NEUE_BAHNEN_HIER) expect(istNeueBahn(karte.id)).toBe(true);
    // Das alte Golf rechnet mit `KARTEN`: Dort steht keine neue Bahn.
    expect(KARTEN.some((k) => istNeueBahn(k.id))).toBe(false);
  });
});

describe('mitZusatz', () => {
  it('hängt an, was fehlt, und lässt weg, was es schon gibt', () => {
    const katalog = [bahn('a'), bahn('b')];
    const ergebnis = mitZusatz(katalog, [bahn('b'), bahn('c'), bahn('c')]);
    expect(ergebnis.map((k) => k.id)).toEqual(['a', 'b', 'c']);
    // Die Bahn des Katalogs gewinnt gegen einen gleichnamigen Zusatz.
    expect(ergebnis[1]).toBe(katalog[1]);
  });

  it('gibt denselben Katalog zurück, wenn nichts dazukommt', () => {
    const katalog = [bahn('a')];
    expect(mitZusatz(katalog, [bahn('a')])).toBe(katalog);
    expect(mitZusatz(katalog, [])).toBe(katalog);
  });
});
