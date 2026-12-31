/**
 * Stimme und Notenschrift als Zahlen geprüft, ohne Browser: Jedes Rezept muss still enden, in die Stimmen passen
 * und ausgesteuert sein. Die Klänge der Jagd prüft jagd/klang/rezepte.test.ts.
 */
import { describe, expect, it } from 'vitest';
import { STIMME_DB } from './aussteuerung';
import { lies, midiAus } from './musik';
import { STIMMEN_HOECHSTENS, STIMMEN_MUSIK, STIMMEN_REST } from './pult';
import { gleichzeitig, zufallAus, type Bahn, type Rezept } from './schicht';
import { stimmeRezept, STIMMUNGEN } from './stimme';

const SAATEN = Array.from({ length: 25 }, (_, i) => i + 1);

const stimmenVon = (r: Rezept): number => gleichzeitig(r.map((s) => ({ von: s.ab, bis: s.ab + s.dauer })));

/** Sammelt Fehler als Text statt je Punkt ein `expect`: Bebende Töne haben hunderte Punkte. */
function fehlerIn(r: Rezept): string[] {
  const f: string[] = [];
  if (r.length === 0) f.push('leer');
  r.forEach((s, nr) => {
    const melde = (was: string): void => { f.push(`Schicht ${nr}: ${was}`); };
    const bahn = (name: string, b: Bahn): void => b.forEach(([t, w], i) => {
      if (!Number.isFinite(t) || !Number.isFinite(w)) melde(`${name} keine Zahl`);
      if (i > 0 && t < b[i - 1]![0]) melde(`${name} läuft rückwärts bei ${t}`);
      if (t > s.dauer * 1.06 + 1e-9) melde(`${name} länger als die Schicht`);
    });
    if (!(s.dauer > 0) || !(s.ab >= 0)) melde('Zeit');
    bahn('Hülle', s.huelle);
    const [anfang, ende] = [s.huelle[0]!, s.huelle.at(-1)!];
    // Beginnt oder endet eine Hülle nicht bei 0, knackt es.
    if (anfang[0] !== 0 || anfang[1] !== 0) melde('Hülle beginnt nicht bei 0');
    if (ende[1] !== 0 || Math.abs(ende[0] - s.dauer) > 1e-6) melde('Hülle endet nicht bei 0 am Schluss');
    if (s.huelle.some(([, w]) => w > 1)) melde('Hülle über 1');
    if (s.quelle !== 'rauschen' && !s.hoehe) melde('Ton ohne Höhe');
    if (s.hoehe) bahn('Höhe', s.hoehe);
    if (s.filter) bahn('Filter', s.filter.bahn);
    if (s.hoehe?.some(([, hz]) => hz <= 20)) melde('Höhe unter 20 Hz');
    if (s.filter?.bahn.some(([, hz]) => hz <= 20 || hz >= 20000)) melde('Filter außerhalb des Hörbaren');
  });
  return f;
}
const pruefeRezept = (r: Rezept): void => expect(fehlerIn(r)).toEqual([]);

describe('Stimme des Aliens', () => {
  it.each(STIMMUNGEN)('%s: sauberes Rezept, ausgesteuert für beide Sichten', (s) => {
    for (const saat of SAATEN) {
      const r = stimmeRezept(s, zufallAus(saat));
      pruefeRezept(r);
      expect(stimmenVon(r)).toBeLessThanOrEqual(4);
    }
    expect(STIMME_DB.mensch[s]).toBeTypeOf('number');
    expect(STIMME_DB.alien[s]).toBeTypeOf('number');
  });

  it('bleibt tief: der Grundton liegt nie über 200 Hz', () => {
    for (const s of STIMMUNGEN) for (const t of stimmeRezept(s, zufallAus(3))) for (const [, hz] of t.hoehe ?? []) expect(hz).toBeLessThan(200);
  });
});

describe('Musik', () => {
  it('liest Notenschrift', () => {
    expect(midiAus('A4')).toBe(69);
    expect(midiAus('C4')).toBe(60);
    expect(midiAus('F#4')).toBe(66);
    expect(() => midiAus('H4')).toThrow();
    expect(() => lies('C4 . .', 'bass', 1)).toThrow();
    expect(lies('C4 - . . E4 . . .', 'bass', 1).map((n) => [n.schlag, n.dauer])).toEqual([[0, 1], [2, 0.5]]);
  });

  it('teilt die 16 Stimmen ohne Rest', () => {
    expect(STIMMEN_HOECHSTENS).toBe(16);
    expect(STIMMEN_MUSIK + STIMMEN_REST).toBe(STIMMEN_HOECHSTENS);
  });
});
