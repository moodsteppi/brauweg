/**
 * Einen Menschen hochheben und freizappeln.
 *
 * Aufgabe: Schließt sich die Hand über einer sichtbaren Figur im Haus, hebt das Alien sie hoch, jede nur
 * einmal am Tag. Nach ALIEN.hebenDauer setzt es sie ab; Zappeln verkürzt das. Den Anlauf davor macht
 * alien-hand.ts; wer in dieser Zeit weit genug ausweicht, ist entkommen und wurde an dem Tag nicht gehoben.
 *
 * Liest: alien.anlauf, alien.hand, alien.greift. Aktion: { art: 'zappeln' } vom Menschen.
 * Auslöser: welt.uhr.frisch bei Phase 'tag' leert alien.gehobenHeute.
 * Schreibt: alien.haelt (nur Art 'mensch'), alien.gehobenHeute; Mensch.x/y/z, zustand 'gehoben'/'zappelt',
 *   zappeln. Vorher loslassen(); abgesetzt wird auf sichererPlatz() (alien-hand.ts), nie in Wand oder Möbel.
 * Meldet: gehoben, abgesetzt ({ frei: true }, wenn freigezappelt). Zahlen: ALIEN.hebenDauer, MENSCH.zappelSchritt, HEBEN.
 * Nicht hier: Fangen auf dem Tisch (tischflucht.ts).
 */
import { anlaufReif, greifbarerMensch, sichererPlatz } from './alien-hand.js';
import { HAUS } from './haus.js';
import type { Aktion, Kontext, Mensch, MenschId, RegelteilFabrik, Teilsicht } from './typen.js';
import { ALIEN, GRIFF, HEBEN, MENSCH } from './werte.js';
import { loslassen, menschAnSitz, menschVon } from './welt.js';

export const hochheben: RegelteilFabrik = () => {
  let zuletztGezappelt = -Infinity;

  function packen(k: Kontext): void {
    const { welt } = k, a = welt.alien;
    const f = menschVon(welt, a.anlauf!.id as MenschId);
    a.anlauf = null;
    if (!f || !greifbarerMensch(welt, f) || Math.hypot(f.x - a.hand.x, f.z - a.hand.z) > GRIFF.zugriff) return;
    loslassen(welt, f);
    f.zappeln = 0;
    f.tempo = 0;
    f.zustand = 'gehoben';
    f.zustandBis = 0;
    zuletztGezappelt = -Infinity;
    a.haelt = { art: 'mensch', id: f.id, seit: welt.zeit };
    a.gehobenHeute.push(f.id);
    k.melde({ art: 'gehoben', mensch: f.id });
  }

  /** false: Im ganzen Haus ist kein Platz, die Figur hängt noch einen Takt länger. */
  function absetzen(k: Kontext, f: Mensch, frei: boolean): boolean {
    const platz = sichererPlatz(k.welt, f);
    if (!platz) return false;
    Object.assign(f, platz, { y: 0, zustand: 'steht', zustandBis: 0, zappeln: 0 });
    k.welt.alien.haelt = null;
    k.melde({ art: 'abgesetzt', mensch: f.id, frei });
    return true;
  }

  return {
    name: 'hochheben',
    start(_k: Kontext): void {},
    schritt(k: Kontext, _dt: number): void {
      const { welt } = k, a = welt.alien;
      if (welt.uhr.frisch && welt.uhr.phase === 'tag') a.gehobenHeute = [];
      if (anlaufReif(welt, 'mensch')) packen(k);
      if (a.haelt?.art !== 'mensch') return;
      const f = menschVon(welt, a.haelt.id);
      if (!f || f.ort !== 'haus') { a.haelt = null; return; }
      f.x = a.hand.x;
      f.z = a.hand.z;
      f.y = Math.max(0, a.hand.y - HAUS.boden - HEBEN.unterHand);
      f.zustand = welt.zeit - zuletztGezappelt < HEBEN.zappelPause ? 'zappelt' : 'gehoben';
      const um = welt.zeit - a.haelt.seit;
      const vorbei = um >= ALIEN.hebenDauer * (1 - f.zappeln) - 1e-9;
      // Nur wer durch Zappeln früher freikommt, hat sich befreit; Loslassen ist die Entscheidung des Alien.
      if (vorbei || !a.greift) absetzen(k, f, vorbei && f.zappeln > 0);
    },
    handeln({ welt }: Kontext, sitz: number, aktion: Aktion): boolean {
      if (aktion.art !== 'zappeln') return false;
      const f = menschAnSitz(welt, sitz), h = welt.alien.haelt;
      if (!f || h?.art !== 'mensch' || h.id !== f.id) return false;
      // Schnelleres Tippen (oder ein Skript) bringt nichts.
      if (welt.zeit - zuletztGezappelt < HEBEN.zappelPause - 1e-9) return false;
      zuletztGezappelt = welt.zeit;
      f.zappeln = Math.min(1, f.zappeln + MENSCH.zappelSchritt);
      return true;
    },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
