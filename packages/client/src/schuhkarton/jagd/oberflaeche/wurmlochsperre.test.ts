/** Während der Inkursion ist das Wurmloch zu: Das sagen auch der Knopf und der Pfeil. */
import { WURMLOCH } from '@brauweg/schuhkarton-kern/jagd/arena';
import { describe, expect, it } from 'vitest';

import { frischeSicht, ich, kenntAusgaenge, stelle } from '../proben/spielbilder';
import { merke, STILLE } from './hinweis';
import { lageAus } from './lage';
import { wasTutTun } from './tun';

const vorDemRing = (gesperrt: boolean) => {
  const s = frischeSicht('mensch');
  stelle(s, WURMLOCH.a);
  kenntAusgaenge(s);
  Object.assign(s.durchgaenge[WURMLOCH.nr]!, { zustand: 'offen', drin: true, ...(gesperrt && { gesperrt: true }) });
  return { s, lage: lageAus(s, merke(null, s), { gier: Math.PI, uebersicht: false }, STILLE) };
};

describe('Das Wurmloch während der Inkursion', () => {
  it('der Knopf sagt „später“ und der Pfeil zeigt es zu', () => {
    const { s, lage } = vorDemRing(true);
    expect(wasTutTun(s, ich(s)).pause).toMatchObject({ lage: 'spaeter' });
    expect(lage.auswege.find((a) => a.art === 'ausgang' && a.nr === WURMLOCH.nr)).toMatchObject({ offen: false, zu: true });
    expect(lage.hinweis?.text).toBe('wurmloch.zu');
  });
  it('ohne Inkursion ist nichts davon zu sehen', () => {
    const { s, lage } = vorDemRing(false);
    expect(wasTutTun(s, ich(s)).pause).toBeUndefined();
    expect(lage.auswege.find((a) => a.art === 'ausgang' && a.nr === WURMLOCH.nr)).toMatchObject({ offen: true, zu: false });
  });
});
