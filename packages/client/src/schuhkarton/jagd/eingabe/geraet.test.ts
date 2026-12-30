/** Womit gerade gespielt wird, und wie schnell sich die Kamera dreht. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { holeTempo, setzeTempo, TEMPO, tempoFaktor, vergissTempo } from './empfindlichkeit';
import { beiGeraet, holeGeraet, horcheGeraet, setzeGeraet, vergissGeraet } from './geraet';

let um = 0, weg: () => void;
function schicke(art: string, mehr: Record<string, unknown> = {}, ziel: EventTarget = window): void {
  const e = new Event(art, { bubbles: true });
  Object.defineProperty(e, 'timeStamp', { value: um });
  // Nachgestellte Ereignisse gelten sonst als vom Programm gemacht.
  for (const [k, v] of Object.entries({ isTrusted: true, ...mehr })) { try { Object.defineProperty(e, k, { value: v }); } catch { /* `isTrusted` lässt sich nicht überall setzen. */ } }
  ziel.dispatchEvent(e);
}
const maus = (weit: number): void => { um += 16; schicke('pointermove', { pointerType: 'mouse', movementX: weit, movementY: 0 }); };
beforeEach(() => { um = 10_000; vergissGeraet(); weg = horcheGeraet(); });
afterEach(() => { weg(); vergissGeraet(); });

describe('Gerät', () => {
  it('ohne Maus beginnt es mit dem Finger, die erste Taste wechselt sofort und ein Finger zurück', () => {
    const wechsel = vi.fn(), ab = beiGeraet(wechsel);
    expect(holeGeraet()).toBe('finger');
    schicke('keydown', { code: 'KeyW' }); expect(holeGeraet()).toBe('tasten');
    schicke('keydown', { code: 'KeyW' });
    um += 100; schicke('pointerdown', { pointerType: 'touch' }); expect(holeGeraet()).toBe('finger');
    expect(wechsel).toHaveBeenCalledTimes(2);
    ab();
  });
  it('ein Schubs an der Maus wechselt nichts, eine Bewegung und ein Klick schon', () => {
    setzeGeraet('pad');
    maus(3); um += 2000; maus(5); um += 2000; maus(20);
    expect(holeGeraet()).toBe('pad');
    for (let i = 0; i < 6; i++) maus(6);
    expect(holeGeraet()).toBe('tasten');
    setzeGeraet('pad'); um += 2000; schicke('pointerdown', { pointerType: 'mouse' });
    expect(holeGeraet()).toBe('tasten');
  });
  it('nach einem Tippen erfindet das Handy Mausereignisse, die nicht zählen', () => {
    schicke('pointerdown', { pointerType: 'touch' });
    um += 300; for (let i = 0; i < 9; i++) maus(9);
    schicke('pointerdown', { pointerType: 'mouse' });
    expect(holeGeraet()).toBe('finger');
  });
  it('wer am Handy einen Namen tippt, hat noch keine Tastatur', () => {
    const feld = document.body.appendChild(document.createElement('input'));
    schicke('keydown', { key: 'a' }, feld);
    expect(holeGeraet()).toBe('finger');
    feld.remove();
  });
  it('das nachgemachte Esc des Controllers ist keine Taste', () => {
    setzeGeraet('pad');
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
    expect(holeGeraet()).toBe('pad');
  });
});

describe('Kameratempo', () => {
  beforeEach(() => { localStorage.clear(); vergissTempo(); });
  it('ist in der Mitte neutral, wächst mit jeder Stufe und bleibt gemerkt', () => {
    expect([holeTempo(), tempoFaktor()]).toEqual([TEMPO.vorgabe, 1]);
    let vorher = 0;
    for (let s = TEMPO.von; s <= TEMPO.bis; s++) { setzeTempo(s); expect(tempoFaktor()).toBeGreaterThan(vorher); vorher = tempoFaktor(); }
    vergissTempo();
    expect(holeTempo()).toBe(TEMPO.bis);
  });
  it('Unsinn wird zur Grenze oder zur Vorgabe', () => {
    setzeTempo(99); expect(holeTempo()).toBe(TEMPO.bis);
    setzeTempo(NaN); expect(holeTempo()).toBe(TEMPO.vorgabe);
    localStorage.setItem('schuhkarton-kameratempo', 'quatsch'); vergissTempo();
    expect(holeTempo()).toBe(TEMPO.vorgabe);
  });
});
