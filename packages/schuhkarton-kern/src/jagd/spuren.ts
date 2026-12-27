/**
 * Spuren: Im Schnee bleibt jeder Tritt stehen. Wer in Farbe oder Mehl tritt, färbt danach eine Weile überall ab. Das Alien sieht sie
 * in seinem Licht und kann ihnen folgen.
 *
 * Aktionen: keine. Schreibt: welt.spuren, Mensch.sohle. Meldet: bekleckst. Zahlen: SPUR, Flächen: SCHNEE, LACHEN.
 */
import { LACHEN, SCHNEE, aufFleck } from './arena.js';
import { wirdGefuehrt } from './bewegung.js';
import type { Aktion, Kontext, Mensch, MenschId, Punkt, RegelteilFabrik, Teilsicht } from './typen.js';
import { SPUR } from './werte.js';

/** Wie lange ein Abdruck zu sehen ist. */
export const spurDauer = (farbe: number): number => (farbe === 0 ? SPUR.schnee : SPUR.farbe);

export const spuren: RegelteilFabrik = () => {
  let naechste = 0;
  const zuletzt = new Map<MenschId, Punkt & { links: boolean }>();

  function trete(k: Kontext, f: Mensch, links: boolean): void {
    const { welt } = k, lache = LACHEN.find((l) => aufFleck(l, f.x, f.z));
    if (lache) {
      if (f.sohle?.farbe !== lache.farbe) k.melde({ art: 'bekleckst', mensch: f.id, farbe: lache.farbe, x: f.x, y: f.y, z: f.z });
      f.sohle = { farbe: lache.farbe, tritte: SPUR.tritte };
    }
    const schnee = SCHNEE.some((s) => aufFleck(s, f.x, f.z));
    // In der Lache selbst sieht man keinen Tritt.
    if (lache || (!schnee && !f.sohle)) return;
    const seite = links ? 1 : -1;
    welt.spuren[naechste] = {
      x: f.x + Math.cos(f.winkel) * SPUR.breite * seite, z: f.z - Math.sin(f.winkel) * SPUR.breite * seite, winkel: f.winkel, links, farbe: f.sohle?.farbe ?? 0, um: welt.zeit,
    };
    naechste = (naechste + 1) % SPUR.plaetze;
    if (f.sohle && --f.sohle.tritte <= 0) f.sohle = null;
  }

  return {
    name: 'spuren',
    start(_k: Kontext): void {},
    schritt(k: Kontext, _dt: number): void {
      const { welt } = k;
      welt.spuren.forEach((s, i) => { if (s && welt.zeit - s.um >= spurDauer(s.farbe)) welt.spuren[i] = null; });
      for (const f of welt.menschen) {
        if (f.ort !== 'haus' || f.imGlas !== null || f.gang || wirdGefuehrt(f) || !f.amBoden || f.y > 0.05) { zuletzt.delete(f.id); continue; }
        const z = zuletzt.get(f.id);
        if (z && Math.hypot(f.x - z.x, f.z - z.z) < SPUR.schritt) continue;
        const links = !(z?.links ?? false);
        zuletzt.set(f.id, { x: f.x, z: f.z, links });
        // Der erste Halt an einer Stelle ist noch kein Tritt.
        if (z) trete(k, f, links);
      }
    },
    handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
