/** Was in Tropfstadt dasteht und was die Karte dort zeigt: die Ungeduld der Käfer, der eine Handel, und dass draußen nichts davon zu sehen ist. */
import { stadtOrt, TORHOEHE } from '@brauweg/schuhkarton-kern/jagd/stadt';
import { TUSCHELN, type Fund, type Stadtlage } from '@brauweg/schuhkarton-kern/jagd/stadtleben';
import type { MenschId, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { describe, expect, it } from 'vitest';

import { hatText } from '../../../i18n';
import { frischeSicht, ich } from '../proben/spielbilder';
import { kartenlage } from './Minikarte';
import { STADTKURZ, stadtsatz, stadtseit, type Stadtseit } from './stadthinweis';

const FUND: Fund = { art: 'knopf', ort: 2, mensch: null, fertig: false };
function inDerStadt(was: Partial<Stadtlage> = {}, zeit = 20): Sicht {
  const s = frischeSicht('mensch'); s.zeit = zeit;
  Object.assign(ich(s), stadtOrt(8.3, 0.3, 3.4), { gang: null });
  const lage: Stadtlage = { wurf: 5, druck: 0.4, fund: FUND, unruhe: {}, ...was };
  s.zusatz.stadt = lage as unknown as Sicht['zusatz'][string];
  return s;
}
const satz = (s: Sicht, seit: Stadtseit = stadtseit(null, s)): string | null => stadtsatz(s, ich(s), seit)?.text ?? null;

describe('Tropfstadt in der Anzeige', () => {
  it('sagt nur beim ersten Mal, wo man ist, und das nicht lange', () => {
    const s = inDerStadt(), seit = stadtseit(null, s);
    expect(satz(s, seit)).toBe('stadt');
    s.zeit += STADTKURZ.da + 0.1; expect(satz(s, stadtseit(seit, s))).toBeNull();
    const draussen = frischeSicht('mensch'); expect(satz(draussen)).toBeNull(); expect(stadtseit(seit, draussen).da).toBe(20);
  });
  it('erst tuscheln die Käfer, dann schlagen sie Lärm; gehört wird nur, wer drin ist', () => {
    const id = ich(inDerStadt()).id;
    expect(satz(inDerStadt({ unruhe: { [id]: TUSCHELN } }))).toBe('stadtTuschelt'); expect(satz(inDerStadt({ unruhe: { [id]: 1 } }))).toBe('stadtGlocke'); expect(satz(inDerStadt({ unruhe: { [id]: 0.3 } }))).toBe('stadt');
    expect(satz(inDerStadt({ unruhe: { [id + 1]: 1 } }))).toBe('stadt');
  });
  it('der Finder erfährt, wer es haben will, und danach, dass er auf die Karte schauen soll', () => {
    const id = ich(inDerStadt()).id;
    for (const art of ['knopf', 'murmel', 'muenze'] as const) expect(satz(inDerStadt({ fund: { ...FUND, art, mensch: id } }))).toBe(`stadtFund.${art}`);
    expect(satz(inDerStadt({ fund: { ...FUND, mensch: id, fertig: true } }))).toBe('stadtTausch'); expect(satz(inDerStadt({ fund: { ...FUND, mensch: (id + 1) as MenschId } }))).toBe('stadt');
  });
  it('jeder dieser Sätze steht im Wörterbuch', () => { for (const n of ['stadt', 'stadtTuschelt', 'stadtGlocke', 'stadtTausch', 'stadtFund.knopf', 'stadtFund.murmel', 'stadtFund.muenze']) expect(hatText(`schuhkarton.jagd.hinweis.${n}`), n).toBe(true); });
  it('die Karte zeigt die Stadt, solange man darin ist, und den Händler nur dem, der den Fund hat', () => {
    const id = ich(inDerStadt()).id;
    expect(kartenlage(frischeSicht('mensch'), 0)!.stadt).toBeNull(); expect(kartenlage(inDerStadt(), 0)!.stadt).toEqual({ andere: [], handel: [] });
    expect(kartenlage(inDerStadt({ fund: { ...FUND, mensch: id } }), 0)!.stadt!.handel.length).toBeGreaterThan(0); expect(kartenlage(inDerStadt({ fund: { ...FUND, mensch: id, fertig: true } }), 0)!.stadt!.handel).toEqual([]);
    const s = inDerStadt(), freund = s.menschen.find((m) => m.id !== id)!; Object.assign(freund, stadtOrt(0, TORHOEHE, 1)); expect(kartenlage(s, 0)!.stadt!.andere).toEqual([freund.id]);
  });
});
