import { describe, expect, it, vi } from 'vitest';

import { Funk } from './funk';
import { HUP_PAUSE, hupen, hupZaehler } from './hupe';
import { onlineRennen, rennenSchritt, type Rennen } from './rennen';
import { baueStrecke } from './strecke';
import { BURGHOF_RING } from './strecken';

const strecke = baueStrecke(BURGHOF_RING);
const PLAETZE = [
  { name: 'Anna', farbe: '#3d9a4a', figur: 'basis', bot: false },
  { name: 'Bert', farbe: '#d9342b', figur: 'kuh', bot: false },
];

describe('Hupe', () => {
  it('zählt je Druck, aber nicht schneller als die Hup-Pause', () => {
    const r = onlineRennen(strecke, PLAETZE, 0);
    const f = r.fahrer[0]!;
    expect(hupen(r, 0)).toBe(true);
    expect(hupen(r, 0)).toBe(false);
    r.zeit += HUP_PAUSE + 0.01;
    expect(hupen(r, 0)).toBe(true);
    expect(hupZaehler(f)).toBe(2);
    expect(hupZaehler(r.fahrer[1]!)).toBe(0);
  });

  it('online: Die Hupe geht über den Funk, das andere Gerät zählt den fernen Fahrer hoch, ohne Echo zurück', () => {
    const leitung: { an: number; zeit: number; d: number[]; e: number[][] }[] = [];
    const geraet = (ich: number): { r: Rennen; funk: Funk; gehupt: ReturnType<typeof vi.spyOn> } => {
      const r = onlineRennen(strecke, PLAETZE, ich);
      const funk = new Funk(ich, { funke: (zeit, d, e) => leitung.push({ an: 1 - ich, zeit, d, e }), melde: () => undefined }, () => r.zeit);
      funk.menschen = [0, 1];
      const gehupt = vi.spyOn(funk, 'gehupt');
      r.netz = funk;
      return { r, funk, gehupt };
    };
    const a = geraet(0);
    const b = geraet(1);
    hupen(a.r, 0);
    expect(a.gehupt).toHaveBeenCalledTimes(1);
    for (let n = 0; n < 30; n += 1) {
      for (const m of leitung.splice(0)) {
        const g = m.an === 0 ? a : b;
        g.funk.empfange(g.r, 1 - m.an, m.zeit, m.d, m.e);
      }
      for (const g of [a, b]) rennenSchritt(g.r, { lenken: 0, drift: false }, false, 1 / 60);
    }
    expect(hupZaehler(b.r.fahrer[0]!)).toBe(1);
    // Drüben ist Anna fern: Ihre Hupe geht nicht noch einmal in den Funk.
    expect(b.gehupt).not.toHaveBeenCalled();
    expect(hupZaehler(a.r.fahrer[0]!)).toBe(1);
  });
});
