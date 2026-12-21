/**
 * Wasserstrecke (09.12.2026): In der Piratenbucht geht es nach dem Gleitflug unter Wasser. Das Kart muss dort
 * wirklich tauchen, darf nicht von der Rettungsmöwe geholt werden (die Fahrbahn liegt unter der Wasserlinie),
 * und kommt am Strand wieder heraus.
 */

import { describe, expect, it } from 'vitest';

import { abtastungBei, baueStrecke } from './strecke';
import { STRECKEN } from './strecken';
import { rennenSchritt, zeitfahrRennen } from './rennen';

const strecke = baueStrecke(STRECKEN.piratenbucht!);
const DT = 1 / 60;

describe('Wasserstrecke Piratenbucht', () => {
  it('liegt hinter dem Gleitflug unter der Wasserlinie und endet am Strand', () => {
    let tiefste = Infinity;
    let davor = '';
    let danach = '';
    let vorher = '';
    for (let s = 0; s < strecke.laenge; s += 1) {
      const q = abtastungBei(strecke, s);
      if (q.art === 'unterwasser') {
        tiefste = Math.min(tiefste, q.y);
        if (vorher !== 'unterwasser') davor = vorher;
      } else if (vorher === 'unterwasser') danach = q.art;
      vorher = q.art;
    }
    expect(tiefste).toBeLessThan(strecke.wasser - 4);
    expect(davor).toBe('gleiter');
    expect(danach).toBe('strand');
  });

  it('im Autopiloten: taucht gut zwei Sekunden, ohne Möwe, und kommt wieder hoch', () => {
    const r = zeitfahrRennen(strecke, 'Du', '#3d9a4a', true);
    const k = r.fahrer[0]!.kart;
    let getaucht = 0;
    let rettung = false;
    let danachOben = false;
    for (let n = 0; n < 60 * 40; n += 1) {
      rennenSchritt(r, { lenken: 0, drift: false }, false, DT);
      if (k.rettung > 0) rettung = true;
      if (k.tauchen) {
        getaucht += DT;
        expect(k.y).toBeLessThan(strecke.wasser);
      } else if (getaucht > 0 && k.y > strecke.wasser) danachOben = true;
    }
    expect(rettung).toBe(false);
    expect(getaucht).toBeGreaterThan(2);
    expect(danachOben).toBe(true);
  });
});
