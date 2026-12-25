/**
 * Klopfen: Wer in der Nähe ist, steht kurz benommen da und verrät sich, auch unter Tisch und Bett.
 *
 * Aktionen: { art: 'klopfen' }, dort, wo die Hand gerade ist, wenn klopfPause 0 und die Hand frei ist. Nach dem kurzen Anlauf trifft
 *   der Schlag alle im Umkreis, die im selben Raum sind. Aufgescheucht schützt sie eine Weile kein Möbel mehr.
 *   Nicht getroffen wird, wer unter dem Boden ist oder gerade in einem Durchgang steckt: Er bliebe sonst in der Wand liegen.
 * Schreibt: alien.klopft (bis zum Schlag), alien.klopfPause (ab dem Drücken; sie steht, solange das Alien weg ist), Figuren über
 *   betaeuben() aus welt.ts, Mensch.aufgescheuchtBis. Meldet: geklopft. Zahlen: KLOPFEN.
 */
import { handFrei, istUm, zaehle } from './alien-hand.js';
import { obersteFlaeche, raumBei } from './arena.js';
import { wirdGefuehrt } from './bewegung.js';
import { istWeg } from './sicht.js';
import type { Aktion, Kontext, Punkt3, RegelteilFabrik, Teilsicht, Welt } from './typen.js';
import { betaeuben } from './welt.js';
import { KLOPFEN } from './werte.js';

function schlag(k: Kontext, ort: Punkt3): void {
  const { welt } = k, raum = raumBei(ort.x, ort.z);
  k.melde({ art: 'geklopft', x: ort.x, y: ort.y, z: ort.z });
  for (const f of welt.menschen) {
    if (f.ort !== 'haus' || wirdGefuehrt(f) || f.gang || welt.zeit < f.unangreifbarBis || raumBei(f.x, f.z) !== raum) continue;
    if (Math.hypot(f.x - ort.x, f.z - ort.z) > KLOPFEN.umkreis) continue;
    betaeuben(f, KLOPFEN.benommen);
    f.aufgescheuchtBis = welt.zeit + KLOPFEN.aufgescheucht;
  }
}

/** Über dem Schreibtisch ginge der Schlag ins Leere und kostete trotzdem die Pause. */
const kannKlopfen = (welt: Welt): boolean => welt.alien.klopfPause === 0 && handFrei(welt) && raumBei(welt.alien.hand.x, welt.alien.hand.z) !== null;

export const klopfen: RegelteilFabrik = () => {
  return {
    name: 'klopfen',
    start(_k: Kontext): void {},
    schritt(k: Kontext, dt: number): void {
      const { welt } = k, a = welt.alien;
      // Solange das Alien weg ist, steht sie: Sonst wäre sie bei der Rückkehr immer um, und ein schnelles Minispiel brächte nichts.
      if (!istWeg(welt)) a.klopfPause = zaehle(a.klopfPause, dt);
      if (!a.klopft || !istUm(welt, a.klopft.seit, KLOPFEN.anlauf)) return;
      const { x, y, z } = a.klopft;
      a.klopft = null;
      schlag(k, { x, y, z });
    },
    handeln({ welt }: Kontext, _sitz: number, aktion: Aktion): boolean {
      if (aktion.art !== 'klopfen' || !kannKlopfen(welt)) return false;
      const a = welt.alien, { x, z } = a.hand;
      a.klopft = { x, y: obersteFlaeche(x, z)!.y, z, seit: welt.zeit };
      a.klopfPause = KLOPFEN.pause;
      return true;
    },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
