import { describe, expect, it } from 'vitest';

import type { Karte } from '../karte';
import { type Ball, type Partiezustand, neuePartie, starteLoch } from '../physik';
import { zauberAm, zaubertJemand } from './effekte3d';

/*
 * Wann `Ballzauber` überhaupt arbeiten muss (Codex-Review 29.11.2026): Ohne
 * sichtbaren Schweif oder Perlen ruht die Schar — kein Matrix-Upload, kein
 * Zeichenaufruf. Dafür muss die Frage „zaubert jemand?" genau dann Ja sagen,
 * wenn auch etwas zu sehen wäre.
 */

const BAHN: Karte = {
  id: 'test-ballzauber',
  name: 'Prüfbahn',
  schwierigkeit: 1,
  breite: 12,
  hoehe: 20,
  par: 3,
  schlagLimit: 8,
  zeitLimitS: 60,
  abschlaege: [
    [4, 17],
    [8, 17],
  ],
  loch: [6, 3],
  waende: [],
  zonen: [],
};

function partie(): Partiezustand {
  const karten = [BAHN];
  const z = neuePartie({ saat: 4711, sitze: 2, botSitze: [], loecher: 1, karten, modus: 'fun' });
  starteLoch(z, 0, 0, karten);
  return z;
}

describe('Ballzauber: wann die Schar arbeitet', () => {
  it('ruht ohne jede Wirkung — der Normalfall', () => {
    const z = partie();
    expect(zaubertJemand(z, 2)).toBe(false);
    expect(zauberAm(z.baelle[0])).toEqual({ turbo: false, magnet: false });
  });

  it('zeigt den Turbo-Schweif nur, solange der Ball rollt', () => {
    const z = partie();
    const b = z.baelle[1] as Ball;
    b.wirkung = 'turbo';
    b.ruht = false;
    expect(zauberAm(b).turbo).toBe(true);
    expect(zaubertJemand(z, 2)).toBe(true);
    b.ruht = true;
    expect(zauberAm(b).turbo).toBe(false);
    expect(zaubertJemand(z, 2)).toBe(false);
  });

  it('zeigt die Magnetperlen, solange der Magnet wirkt', () => {
    const z = partie();
    const b = z.baelle[0] as Ball;
    b.wirkung = 'magnet';
    expect(zauberAm(b).magnet).toBe(true);
    expect(zaubertJemand(z, 2)).toBe(true);
  });

  it('zeigt nichts für einen eingelochten Ball oder einen Sitz ohne Ball', () => {
    const z = partie();
    const b = z.baelle[0] as Ball;
    b.wirkung = 'magnet';
    b.eingelocht = true;
    expect(zauberAm(b)).toEqual({ turbo: false, magnet: false });
    expect(zauberAm(undefined)).toEqual({ turbo: false, magnet: false });
    // Ein Sitz jenseits der Bälle zählt nicht mit.
    expect(zaubertJemand(z, 5)).toBe(false);
  });
});
