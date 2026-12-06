import { describe, expect, it } from 'vitest';

import { COUNTDOWN, fertig, neuesRennen, plaetze, rennenSchritt } from './rennen';
import { BURGHOF, baueStrecke } from './strecke';

const strecke = baueStrecke(BURGHOF);
const DT = 1 / 60;
const STILL = { lenken: 0, drift: false };

describe('Rennen', () => {
  it('steht während der Ampel still und fährt danach los', () => {
    const r = neuesRennen(strecke);
    const vorher = r.fahrer.map((f) => [f.kart.x, f.kart.z]);
    for (let t = 0; t < COUNTDOWN - 0.1; t += DT) rennenSchritt(r, STILL, false, DT);
    r.fahrer.forEach((f, i) => expect([f.kart.x, f.kart.z]).toEqual(vorher[i]));
    for (let t = 0; t < 1; t += DT) rennenSchritt(r, STILL, false, DT);
    expect(r.fahrer[r.ich]!.kart.tempo).toBeGreaterThan(5);
  });

  it('ein Würfel gibt die Fischrakete, und Zünden gibt Schub', () => {
    const r = neuesRennen(strecke);
    r.zeit = 0;
    const ich = r.fahrer[r.ich]!;
    const w = r.wuerfel[0]!;
    ich.kart.x = w.x;
    ich.kart.z = w.z;
    rennenSchritt(r, STILL, false, DT);
    expect(ich.item).toBe('fisch');
    expect(w.weg).toBeGreaterThan(0);
    rennenSchritt(r, STILL, true, DT);
    expect(ich.item).toBeNull();
    expect(ich.kart.boost).toBeGreaterThan(1);
  });

  it('mit Autopilot kommt das eigene Kart ins Ziel, und jeder hat einen Platz', () => {
    const r = neuesRennen(strecke, 'Du', '#3d9a4a', true);
    for (let t = 0; t < 150 && !fertig(r); t += DT) rennenSchritt(r, STILL, false, DT);
    expect(fertig(r)).toBe(true);
    expect([...plaetze(r)].sort()).toEqual([1, 2, 3, 4]);
  });
});
