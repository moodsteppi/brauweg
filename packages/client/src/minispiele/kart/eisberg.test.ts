import { describe, expect, it } from 'vitest';

import { CUPS } from '@brauweg/game-kart';

import { type Kart, botEingabe, schritt, startKart } from './physik';
import { baueStrecke, griffVon, hatFahrbahn, lageAuf } from './strecke';
import { EB, EISBERG, PLATEAU } from './strecken';

const strecke = baueStrecke(EISBERG);
const DT = 1 / 60;

/** Ein Bot fährt eine Runde (oder bis `bis` Sekunden); zählt mit, was passiert. */
function botRunde(k: Kart, bis = 150) {
  const start = k.weg;
  let t = 0;
  let rettungen = 0;
  let hoechst = -Infinity;
  let stand = 0;
  while (k.weg - start < strecke.laenge && t < bis) {
    const vorher = k.rettung;
    schritt(k, botEingabe(k, strecke, 0, false), strecke, DT, t);
    if (k.rettung > 0 && vorher <= 0) rettungen += 1;
    if (Math.abs(k.tempo) < 2 && t > 3) stand += 1;
    hoechst = Math.max(hoechst, k.y);
    t += DT;
  }
  return { t, rettungen, hoechst, stand: stand * DT };
}

describe('Eisberg-Gletscher (Cup 3, Gipfel-Cup, 09.12.2026)', () => {
  it('eine Runde dauert für einen Bot 80–95 s, ohne Rettungsmöwe und ohne Hängenbleiben', () => {
    const k = startKart(strecke, 0);
    botRunde(k);
    const r = botRunde(k);
    expect(r.rettungen).toBe(0);
    expect(r.stand).toBeLessThan(1);
    expect(r.t).toBeGreaterThan(80);
    expect(r.t).toBeLessThan(95);
    // Die Serpentine führt wirklich hinauf aufs Plateau mit den Gletscherspalten.
    expect(r.hoechst).toBeGreaterThan(PLATEAU - 1);
  });

  it('auf der Rutschpassage ist Eis: wenig Griff', () => {
    const eis = strecke.proben.filter((q) => q.art === 'eis');
    expect(eis.length).toBeGreaterThan(100);
    const q = eis[Math.floor(eis.length / 2)]!;
    expect(griffVon(lageAuf(strecke, q.x, q.z).art)).toBeLessThan(0.5);
  });

  it('hat Höhle, Brücken über die Spalten, einen Gleitflug zurück ins Dorf', () => {
    const arten = new Set(strecke.proben.map((q) => q.art));
    for (const a of ['tunnel', 'bruecke', 'eis', 'schnee', 'gleiter'] as const) expect(arten.has(a)).toBe(true);
    // Der Gleitflug hat keine Fahrbahn; alles andere schon.
    expect(hatFahrbahn('gleiter')).toBe(false);
    expect(EB.landung).toBeGreaterThan(EB.gleiter);
  });

  // Robin, 09.12.2026: „Lass Vulkan und mach eis in Cup 2“ — der Eisberg ist das dritte Rennen im Stern-Cup.
  it('ist das dritte Rennen im Stern-Cup', () => {
    expect(CUPS.stern[2]).toBe('eisberg');
  });
});
