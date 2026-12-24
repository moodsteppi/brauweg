/**
 * Was mit jemandem geschieht, den die Hand hat: tragen, zappeln, entwischen, ins Glas.
 *
 * Übernimmt von alien-hand.ts, sobald alien.traegt auf einen Menschen zeigt.
 *
 * Aktionen: { art: 'zappeln' } von dem, der in der Hand ist. Im Glas liefert es false, dann bekommt es glas.ts.
 * Schreibt: Ort der getragenen Figur (sie hängt an alien.hand), zappeln, faenge, endgueltig, imGlas, imGlasSeit,
 *   Glas.insassen, alien.traegt (leeren).
 * - Losgelassen über einem Glas: imGlas, zustand 'im_glas', faenge + 1, beim letzten Leben endgueltig.
 * - Losgelassen daneben, zu lange getragen oder geblendet: fallenLassen() aus bewegung.ts.
 * - Gefangen heißt: verliertAlles() aus welt.ts, an Ort und Stelle.
 * Meldet: entwischt (mit Grund), imGlas, endgueltig. Zahlen: TRAGEN, GLASWERTE.leben. Orte: GLAESER, GLASMASS.
 */
import { GLASMASS } from './arena.js';
import { fallenLassen } from './bewegung.js';
import { freieStelle } from './glas.js';
import { istGeblendet } from './sicht.js';
import type { Aktion, EreignisInhalt, Glas, Kontext, Mensch, RegelteilFabrik, Teilsicht, Welt } from './typen.js';
import { menschAnSitz, menschVon, verliertAlles, versetze } from './welt.js';
import { GLASWERTE, MENSCH, TRAGEN } from './werte.js';

type Grund = Extract<EreignisInhalt, { art: 'entwischt' }>['grund'];

/** Gegen die Rundung aufgelaufener Zeiten, sonst dauert es manchmal einen Takt länger. */
const EPS = 1e-9;

export const fangen: RegelteilFabrik = () => {
  /** Der Griff, dessen Beute schon alles verloren hat; `seit` unterscheidet zwei Griffe nach derselben Figur. */
  let griff: { id: number; seit: number } | null = null;

  /** Mit dem Kopf an der Hand, die Füße nie unter dem Boden. */
  function haengeAnHand(welt: Welt, f: Mensch): void {
    const { hand } = welt.alien;
    f.x = hand.x;
    f.y = Math.max(0, hand.y - MENSCH.hoehe);
    f.z = hand.z;
    f.zustand = 'zappelt';
  }

  function entwischt(k: Kontext, f: Mensch, grund: Grund): void {
    // Die Hand reicht über den Tisch und fährt durch Wände; die Figur darf dort weder landen noch in etwas stecken.
    Object.assign(f, freieStelle(k.welt, f));
    fallenLassen(f);
    f.zappeln = 0;
    k.melde({ art: 'entwischt', mensch: f.id, grund, x: f.x, y: f.y, z: f.z });
  }

  function insGlas(k: Kontext, f: Mensch, g: Glas): void {
    // Alle Insassen stehen in der Mitte; wer mehrere zeigt, rückt sie selbst auseinander (GLASPLAETZE im Client).
    versetze(f, { x: g.x, y: 0, z: g.z });
    f.zustand = 'im_glas';
    f.imGlas = g.nr;
    f.imGlasSeit = k.welt.zeit;
    f.zappeln = 0;
    f.faenge++;
    f.endgueltig = f.faenge >= GLASWERTE.leben;
    g.insassen.push(f.id);
    k.melde({ art: 'imGlas', mensch: f.id, glas: g.nr, faenge: f.faenge });
    if (f.endgueltig) k.melde({ art: 'endgueltig', mensch: f.id });
  }

  return {
    name: 'fangen',
    start(_k: Kontext): void {},
    schritt(k: Kontext, _dt: number): void {
      const { welt } = k, a = welt.alien, t = a.traegt?.art === 'mensch' ? a.traegt : null;
      // Hat ein anderer Regelteil die Hand geleert, hinge die Figur sonst für immer in der Luft.
      for (const f of welt.menschen) {
        if (f.id !== t?.id && (f.zustand === 'zappelt' || f.zustand === 'gehoben')) entwischt(k, f, istGeblendet(welt) ? 'geblendet' : 'losgelassen');
      }
      if (!t) { griff = null; return; }
      const f = menschVon(welt, t.id);
      if (!f || f.ort === 'frei' || f.imGlas !== null) { a.traegt = null; return; }
      if (griff?.id !== t.id || griff.seit !== t.seit) {
        griff = { id: t.id, seit: t.seit };
        f.zappeln = 0;
        // Vor dem Anheben: Die Teile bleiben dort, wo die Figur gestanden hat.
        verliertAlles(k, f);
      }
      haengeAnHand(welt, f);
      const hoechstens = TRAGEN.hoechstens - f.zappeln * (TRAGEN.hoechstens - TRAGEN.mindestens);
      const grund: Grund | null = istGeblendet(welt) ? 'geblendet' : welt.zeit - t.seit >= hoechstens - EPS ? 'gezappelt' : !a.greift ? 'losgelassen' : null;
      if (!grund) return;
      a.traegt = null;
      const g = grund === 'losgelassen' && welt.glaeser.find((e) => Math.hypot(e.x - a.hand.x, e.z - a.hand.z) <= GLASMASS.radius);
      if (g) insGlas(k, f, g);
      else entwischt(k, f, grund);
    },
    handeln({ welt }: Kontext, sitz: number, aktion: Aktion): boolean {
      if (aktion.art !== 'zappeln') return false;
      const f = menschAnSitz(welt, sitz), t = welt.alien.traegt;
      if (!f || t?.art !== 'mensch' || t.id !== f.id) return false;
      // Schnelleres Tippen als vorgesehen bringt nichts: Unter TRAGEN.mindestens geht es auch mit vollem Balken nicht.
      f.zappeln = Math.min(1, f.zappeln + TRAGEN.schritt / (TRAGEN.hoechstens - TRAGEN.mindestens));
      return true;
    },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
