/**
 * Die Tasche des Alien: Jeder Fehlgriff und jede Befreiung kostet es ein Teil.
 *
 * Sie füllt sich nur langsam nach. Wer wild danebengreift, hat sie bald leer und liefert dann nichts mehr; umgekehrt kann das
 * Alien sich nicht dadurch schonen, dass es sie leer hält.
 *
 * Hört in schritt() über k.ereignisseSeit(nr) zu und merkt sich die Nummer in der Fabrik; so weiß alien-hand.ts nichts von
 *   ihr.
 * Aktionen: keine.
 * Schreibt: alien.tasche. Wirft das Teil in Höhe der Hand ab bzw. am Glas, lager.ts lässt es fallen.
 * Meldet: nachschubDa (weg 'tasche') über nachschubKam(). Zahlen: TASCHE. Was in der Tasche steckt, sieht nur das Alien,
 *   die Zahl alle.
 */
import { GLAESER, GLASMASS } from '../arena.js';
import type { Aktion, Kontext, Punkt3, RegelteilFabrik, Teilsicht } from '../typen.js';
import { nachschubKam } from '../welt.js';
import { TASCHE } from '../werte.js';
import { imTempo, wirfAb, ziehe } from './lager.js';

/** Alle so viele Sekunden kommt eins nach, bis so viele darin sind. Gehört nach TASCHE in werte.ts, dort fehlen die Zahlen noch. */
export const NACHFUELLEN = { alle: 20, hoechstens: 4 } as const;
/** Spiel für die Rundung beim Vergleichen von Zeiten. */
const EPS = 1e-6;

function steckeEin(k: Kontext, anzahl: number): void {
  const { tasche } = k.welt.alien;
  // Verschieden vom Teil davor in der Tasche, nicht vom zuletzt gefallenen: In dieser Reihenfolge fallen sie heraus.
  tasche.push(...ziehe(k, 'tasche', anzahl, tasche.at(-1) ?? k.welt.nachschub.lager.zuletzt.tasche));
}

function verliere(k: Kontext, anzahl: number, ort: Punkt3): void {
  for (const art of k.welt.alien.tasche.splice(0, anzahl)) {
    const { x, y, z } = wirfAb(k.welt, art, ort);
    nachschubKam(k, 'tasche', [art], { x, y, z });
  }
}

export const tasche: RegelteilFabrik = () => {
  let gehoert = 0;
  /** Dann kommt das nächste Teil nach; null, solange sie voll ist. */
  let fuellUm: number | null = null;
  return {
    name: 'tasche',
    start(k: Kontext): void { gehoert = k.letztesEreignis; steckeEin(k, TASCHE.fuellung - k.welt.alien.tasche.length); },
    schritt(k: Kontext, _dt: number): void {
      const { welt } = k, { alien } = welt, neu = k.ereignisseSeit(gehoert);
      gehoert = k.letztesEreignis;
      for (const e of neu) {
        if (e.art === 'fehlgriff') verliere(k, TASCHE.jeFehlgriff, { x: e.x, y: Math.max(e.y, alien.hand.y), z: e.z });
        // Auf das Glas gezielt, von dort rutscht es daneben (wirfAb).
        else if (e.art === 'befreit') verliere(k, TASCHE.jeBefreiung, { x: GLAESER[e.glas]!.x, y: GLASMASS.hoehe, z: GLAESER[e.glas]!.z });
      }
      if (alien.tasche.length >= NACHFUELLEN.hoechstens) { fuellUm = null; return; }
      const dauer = imTempo(welt, NACHFUELLEN.alle);
      // Beginnt der Endspurt mitten im Warten, gilt gleich die kürzere Zeit.
      fuellUm = Math.min(fuellUm ?? Infinity, welt.zeit + dauer);
      if (welt.zeit < fuellUm - EPS) return;
      steckeEin(k, 1);
      fuellUm = welt.zeit + dauer;
    },
    handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
