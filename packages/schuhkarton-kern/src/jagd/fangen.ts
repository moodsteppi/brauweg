/**
 * Was mit jemandem geschieht, den die Hand hat: tragen, zappeln, entwischen, ins Glas.
 *
 * Übernimmt von alien-hand.ts, sobald alien.traegt auf einen Menschen zeigt.
 *
 * Aktionen: { art: 'zappeln' } von dem, der in der Hand ist. Im Glas liefert es false, dann bekommt es glas.ts.
 * Schreibt: Ort der getragenen Figur (sie hängt an alien.hand), zappeln, faenge, imGlas, imGlasSeit, glasspiel,
 *   Glas.insassen, alien.traegt (leeren).
 * Wann die Hand loslässt, sagt laesstLos() in alien-hand.ts: über einem Glas von allein, sonst dort, wohin getippt wurde.
 * - Losgelassen über einem Glas: imGlas, zustand 'im_glas', faenge + 1.
 * - Beim letzten Leben kommt er nicht ins Glas, sondern ist raus (behalte): Niemand kann ihn mehr befreien, und das Glas bleibt frei.
 *   Die anderen spielen weiter und brauchen ab da nur so viele Schlüssel, wie zu so wenigen nötig wären. Ob die Runde damit zu Ende ist, sagt wertung.ts.
 * - Losgelassen daneben oder zu lange getragen: fallenLassen() aus bewegung.ts.
 * Schreibt dabei auch: ort, Welt.schluessel.noetig.
 * Meldet: entwischt (mit Grund), imGlas, behalten. Zahlen: TRAGEN, GLASWERTE.leben, JE_ZAHL. Orte: GLAESER, GLASMASS.
 */
import { laesstLos } from './alien-hand.js';
import { GLASMASS, WAND } from './arena.js';
import { fallenLassen } from './bewegung.js';
import { freieStelle } from './glas.js';
import { neuesGlasspiel } from './glasspiel.js';
import type { Aktion, EreignisInhalt, Glas, Kontext, Mensch, Menschenzahl, RegelteilFabrik, Teilsicht, Welt } from './typen.js';
import { menschAnSitz, menschVon, versetze } from './welt.js';
import { GLASSPIEL, GLASWERTE, JE_ZAHL, MENSCH, TRAGEN } from './werte.js';

type Grund = Extract<EreignisInhalt, { art: 'entwischt' }>['grund'];

/** Gegen die Rundung aufgelaufener Zeiten, sonst dauert es manchmal einen Takt länger. */
const EPS = 1e-9;

export const fangen: RegelteilFabrik = () => {
  /** Der laufende Griff; `seit` unterscheidet zwei Griffe nach derselben Figur. */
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
    // Die Hand schwebt über den Wänden des kleinen Hauses; die Figur darf nicht oben auf einer landen.
    Object.assign(f, freieStelle(k.fest, { x: f.x, y: Math.min(f.y, WAND.hoehe - 1), z: f.z }));
    fallenLassen(f);
    f.zappeln = 0;
    k.melde({ art: 'entwischt', mensch: f.id, grund, x: f.x, y: f.y, z: f.z });
  }

  /** Raus für den Rest der Runde. */
  function behalte(k: Kontext, f: Mensch, g: Glas): void {
    const { menschen, schluessel } = k.welt;
    f.ort = 'raus';
    f.zustand = 'steht';
    k.melde({ art: 'imGlas', mensch: f.id, glas: g.nr, faenge: f.faenge });
    k.melde({ art: 'behalten', mensch: f.id });
    // Was für drei gedacht war, schafft einer allein nicht mehr. Schon geholte bleiben geholt, und mehr werden es nie.
    const uebrig = menschen.filter((m) => m.ort === 'haus').length;
    if (uebrig > 0) schluessel.noetig = Math.min(schluessel.noetig, Math.max(schluessel.da, JE_ZAHL[uebrig as Menschenzahl].schluessel));
  }

  function insGlas(k: Kontext, f: Mensch, g: Glas): void {
    // Alle Insassen stehen in der Mitte; wer mehrere zeigt, rückt sie selbst auseinander (GLASPLAETZE im Client).
    versetze(f, { x: g.x, y: 0, z: g.z });
    f.zappeln = 0;
    f.faenge++;
    if (f.faenge >= GLASWERTE.leben) { behalte(k, f, g); return; }
    f.zustand = 'im_glas';
    f.imGlas = g.nr;
    f.imGlasSeit = k.welt.zeit;
    g.insassen.push(f.id);
    const allein = k.welt.menschen.every((m) => m.ort !== 'haus' || m.imGlas !== null);
    f.glasspiel = neuesGlasspiel(allein ? GLASSPIEL.stellenAllein : GLASSPIEL.stellen, k.zufall, k.welt.zeit);
    k.melde({ art: 'imGlas', mensch: f.id, glas: g.nr, faenge: f.faenge });
  }

  return {
    name: 'fangen',
    start(_k: Kontext): void {},
    schritt(k: Kontext, _dt: number): void {
      const { welt } = k, a = welt.alien, t = a.traegt;
      // Hat ein anderer Regelteil die Hand geleert, hinge die Figur sonst für immer in der Luft.
      for (const f of welt.menschen) {
        if (f.id !== t?.id && f.zustand === 'zappelt') entwischt(k, f, 'losgelassen');
      }
      if (!t) { griff = null; return; }
      const f = menschVon(welt, t.id);
      if (!f || f.ort !== 'haus' || f.imGlas !== null) { a.traegt = null; return; }
      if (griff?.id !== t.id || griff.seit !== t.seit) {
        griff = { id: t.id, seit: t.seit };
        f.zappeln = 0;
      }
      haengeAnHand(welt, f);
      const hoechstens = TRAGEN.hoechstens - f.zappeln * (TRAGEN.hoechstens - TRAGEN.mindestens);
      const grund: Grund | null = welt.zeit - t.seit >= hoechstens - EPS ? 'gezappelt' : laesstLos(welt) ? 'losgelassen' : null;
      if (!grund) return;
      a.traegt = null;
      const g = grund === 'losgelassen' && welt.glaeser.find((e) => Math.hypot(e.x - a.hand.x, e.z - a.hand.z) <= GLASMASS.radius);
      if (g) insGlas(k, f, g);
      else entwischt(k, f, grund);
    },
    handeln({ welt }: Kontext, sitz: number, aktion: Aktion): boolean {
      if (aktion.art !== 'zappeln') return false;
      const f = menschAnSitz(welt, sitz), t = welt.alien.traegt;
      if (!f || t?.id !== f.id) return false;
      // Schnelleres Tippen als vorgesehen bringt nichts: Unter TRAGEN.mindestens geht es auch mit vollem Balken nicht.
      f.zappeln = Math.min(1, f.zappeln + TRAGEN.schritt / (TRAGEN.hoechstens - TRAGEN.mindestens));
      return true;
    },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
