import { describe, expect, it } from 'vitest';

import { BOT_STIL, botEingabe, schritt, startKart } from './physik';
import { zufallsStufe } from './rennen';
import { baueStrecke } from './strecke';
import { BURGHOF_RING } from './strecken';

const strecke = baueStrecke(BURGHOF_RING);
const DT = 1 / 60;

function runde(stufe: keyof typeof BOT_STIL): { zeit: number; drifts: number } {
  const k = startKart(strecke, 0, BOT_STIL[stufe].motor);
  let t = 0;
  let drifts = 0;
  let war = false;
  while (k.weg < strecke.laenge && t < 150) {
    schritt(k, botEingabe(k, strecke, 0, false, BOT_STIL[stufe]), strecke, DT, t);
    if (k.drift !== 0 && !war) drifts += 1;
    war = k.drift !== 0;
    t += DT;
  }
  return { zeit: t, drifts };
}

describe('Bot-Stufen (09.12.2026)', () => {
  it('Leicht driftet nie, Schwer driftet und ist schneller als Mittel und Leicht', () => {
    const l = runde('leicht');
    const m = runde('mittel');
    const s = runde('schwer');
    expect(l.drifts).toBe(0);
    // Bis zum 09.12. driftete kein Bot: Er ließ den Knopf nach dem Anhüpfer gleich wieder los.
    expect(s.drifts).toBeGreaterThan(5);
    expect(s.zeit).toBeLessThan(m.zeit);
    expect(m.zeit).toBeLessThan(l.zeit);
  });

  it('online würfelt jedes Gerät dieselbe Stärke je Bot', () => {
    expect(zufallsStufe('sofie', 3, 'Kalle')).toBe(zufallsStufe('sofie', 3, 'Kalle'));
    const alle = new Set(Array.from({ length: 30 }, (_, i) => zufallsStufe('burghof', i, `Bot ${i}`)));
    expect(alle.size).toBe(3);
  });
});
