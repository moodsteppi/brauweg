/**
 * Rascheln: Im Grünen (gruen.ts) sieht das Alien niemanden, ewig darin sitzen soll trotzdem keiner. Wer zu lange in derselben Deckung bleibt, dem juckt das Laub in der
 * Nase: Es raschelt, und das Alien hört es wie einen Krachmacher (krach.ts), nur grob, aus einer von acht Richtungen. Danach geht die Zeit von vorn los.
 *
 * Ob er dabei steht oder schleicht, ist gleich: Sonst genügte ein Schritt hin und her. Heraus und wieder hinein hilft, aber dann ist er draußen zu sehen.
 *
 * Aktionen: keine. Schreibt: Mensch.lautBis. Meldet: raschelt (wo, für die Menschen) und laerm (nur die Richtung, nur für das Alien). Zahlen: GARTENWERTE.raschelt.
 */
import { wirdGefuehrt } from './bewegung.js';
import { gruenBei } from './gruen.js';
import { laermt } from './krach.js';
import type { Kontext, MenschId, RegelteilFabrik, Teilsicht } from './typen.js';
import { GARTENWERTE, KRACH } from './werte.js';

export const rascheln: RegelteilFabrik = () => {
  /** In welchem Grün jeder steckt, und seit wann dort nichts geraschelt hat. */
  const drin = new Map<MenschId, { nr: number; seit: number }>();
  return {
    name: 'rascheln',
    start(_k: Kontext): void {},
    schritt(k: Kontext, _dt: number): void {
      const { welt } = k;
      for (const f of welt.menschen) {
        const g = f.ort === 'haus' && !wirdGefuehrt(f) ? gruenBei(f) : null, da = drin.get(f.id);
        if (!g) { drin.delete(f.id); continue; }
        if (da?.nr !== g.nr) { drin.set(f.id, { nr: g.nr, seit: welt.zeit }); continue; }
        if (welt.zeit - da.seit < GARTENWERTE.raschelt - 1e-6) continue;
        da.seit = welt.zeit;
        f.lautBis = Math.max(f.lautBis, welt.zeit + KRACH.laut);
        k.melde({ art: 'raschelt', mensch: f.id, x: f.x, y: f.y, z: f.z });
        laermt(k, f);
      }
    },
    handeln: () => false,
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
