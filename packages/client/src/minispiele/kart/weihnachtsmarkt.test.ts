import { describe, expect, it } from 'vitest';

import { type Kart, botEingabe, schritt, startKart } from './physik';
import { baueStrecke, griffVon, lageAuf } from './strecke';
import { DACHSTEG, WEIHNACHTSMARKT } from './strecken';

const strecke = baueStrecke(WEIHNACHTSMARKT);
const DT = 1 / 60;

/** Ein Bot fährt eine Runde (oder bis `bis` Sekunden); zählt mit, was passiert. */
function botRunde(k: Kart, abkuerzung = false, bis = 150) {
  const start = k.weg;
  let t = 0;
  let rettungen = 0;
  let neben = 0;
  let hoechst = -Infinity;
  let stand = 0;
  while (k.weg - start < strecke.laenge && t < bis) {
    const vorher = k.rettung;
    schritt(k, botEingabe(k, strecke, 0, abkuerzung), strecke, DT, t);
    if (k.rettung > 0 && vorher <= 0) rettungen += 1;
    if (k.neben >= 0) neben += 1;
    if (Math.abs(k.tempo) < 2 && t > 3) stand += 1;
    hoechst = Math.max(hoechst, k.y);
    t += DT;
  }
  return { t, rettungen, neben, hoechst, stand: stand * DT };
}

describe('Weihnachtsmarkt (Cup 2, Robins Wahl vom 09.12.2026)', () => {
  it('eine Runde dauert für einen Bot 80–95 s, ohne Rettungsmöwe und ohne Hängenbleiben', () => {
    const k = startKart(strecke, 0);
    botRunde(k);
    const r = botRunde(k);
    expect(r.rettungen).toBe(0);
    expect(r.stand).toBeLessThan(1);
    expect(r.t).toBeGreaterThan(80);
    expect(r.t).toBeLessThan(95);
  });

  it('die Abkürzung über die Dächer ist befahrbar und führt auf Steghöhe', () => {
    const k = startKart(strecke, 0);
    botRunde(k, true);
    const r = botRunde(k, true);
    expect(r.rettungen).toBe(0);
    expect(r.neben).toBeGreaterThan(60);
    expect(r.hoechst).toBeGreaterThan(DACHSTEG - 1);
  });

  it('auf dem Marktplatz ist Eis: wenig Griff', () => {
    const eis = strecke.proben.filter((q) => q.art === 'eis');
    expect(eis.length).toBeGreaterThan(100);
    const q = eis[Math.floor(eis.length / 2)]!;
    expect(griffVon(lageAuf(strecke, q.x, q.z).art)).toBeLessThan(0.5);
  });
});
