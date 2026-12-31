import { describe, expect, it } from 'vitest';

import { type Kart, botEingabe, schritt, startKart } from './physik';
import { baueStrecke } from './strecke';
import { GOETTINGEN, WALLKRONE } from './strecken';

const strecke = baueStrecke(GOETTINGEN);
const DT = 1 / 60;

/** Ein Bot fährt eine Runde (oder bis `bis` Sekunden); zählt mit, was passiert. */
function botRunde(k: Kart, abkuerzung = false, bis = 200) {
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

describe('Göttingen (Stern-Cup, Robins Wahl vom 09.12.2026)', () => {
  it('eine Runde dauert für einen Bot 105–125 s, ohne Rettungsmöwe und ohne Hängenbleiben', () => {
    const k = startKart(strecke, 0);
    botRunde(k);
    const r = botRunde(k);
    expect(r.rettungen).toBe(0);
    expect(r.stand).toBeLessThan(1);
    expect(r.t).toBeGreaterThan(105);
    expect(r.t).toBeLessThan(125);
  });

  it('der Wall liegt auf Kronenhöhe', () => {
    const k = startKart(strecke, 0);
    const r = botRunde(k);
    expect(r.hoechst).toBeGreaterThan(WALLKRONE - 0.5);
  });

  it('die Abkürzung durch den Botanischen Garten ist befahrbar und kaum schneller', () => {
    const a = startKart(strecke, 0);
    botRunde(a, true);
    const mit = botRunde(a, true);
    const b = startKart(strecke, 0);
    botRunde(b);
    const ohne = botRunde(b);
    expect(mit.rettungen).toBe(0);
    expect(mit.neben).toBeGreaterThan(60);
    expect(mit.t).toBeLessThan(ohne.t + 1);
  });
});
