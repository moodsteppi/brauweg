/**
 * Kästchen: In jedem steckt ein Schlüssel. Erst wenn genug gesammelt sind, lässt sich ein Ausgang knacken.
 *
 * Aktionen: { art: 'tun' } vor einem Kästchen, das noch zu ist: tutAn = { art: 'kasten', nr }, zustand 'knackt', bis sie losläuft oder es
 *   offen ist. Das Spiel dazu führt knacken.ts.
 * Schreibt: kaesten (zustand, knackt), schluessel, Mensch.tutAn/zustand. Meldet: schluessel.
 * Ausgelost wird in start(): So viele Kästchen, wie es Leute brauchen (JE_ZAHL.kaesten), sind zu, die übrigen stehen leer und offen da.
 */
import { KAESTEN } from './arena.js';
import { auslosen } from './durchgang.js';
import { vorKasten } from './tun.js';
import type { Aktion, Kontext, RegelteilFabrik, Teilsicht } from './typen.js';
import { menschAnSitz } from './welt.js';

export const kasten: RegelteilFabrik = () => ({
  name: 'kasten',
  start(k: Kontext): void {
    for (const nr of auslosen(KAESTEN.map((x) => x.nr), k.zahlen.kaesten, k.zufall)) k.welt.kaesten[nr]!.zustand = 'leer';
  },
  schritt(k: Kontext, _dt: number): void {
    const { menschen, kaesten, schluessel } = k.welt;
    for (const s of kaesten) {
      const daran = menschen.filter((f) => f.tutAn?.art === 'kasten' && f.tutAn.nr === s.nr);
      const knackt = s.zustand === 'zu' ? daran.filter((f) => f.zustand === 'knackt') : [];
      for (const f of daran) if (!knackt.includes(f)) f.tutAn = null;
      s.knackt = knackt.map((f) => f.id);
      if (s.zustand !== 'zu' || s.auf < s.riegel) continue;
      s.zustand = 'offen';
      s.fortschritt = 1;
      s.knackt = [];
      schluessel.da++;
      for (const f of daran) f.tutAn = null;
      const wo = KAESTEN[s.nr]!;
      k.melde({ art: 'schluessel', mensch: (knackt[0] ?? menschen[0]!).id, kasten: s.nr, fehlen: schluessel.noetig - schluessel.da, x: wo.x, y: wo.y, z: wo.z });
    }
  },
  handeln({ welt }: Kontext, sitz: number, aktion: Aktion): boolean {
    const f = menschAnSitz(welt, sitz);
    if (aktion.art !== 'tun' || !f) return false;
    const nr = vorKasten(f);
    if (nr === null || welt.kaesten[nr]!.zustand !== 'zu') return false;
    f.tutAn = { art: 'kasten', nr };
    f.zustand = 'knackt';
    return true;
  },
  sicht(_k: Kontext): Teilsicht | null { return null; },
});
