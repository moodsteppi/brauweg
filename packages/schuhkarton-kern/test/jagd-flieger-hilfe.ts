/** Gemeinsames für die Tests am Weg durch die Luft und am Steigrohr. */
import { FLIEGERWEG } from '../src/jagd/arena.js';
import { KANONENPLATZ } from '../src/jagd/fliegerplatz.js';
import type { Runde } from '../src/jagd/runde.js';
import type { Eingabe, Mensch } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { handUeber, rundeMitAlien } from './jagd-hilfe.js';

export const druecke = (r: Runde, f: Mensch): boolean => r.handeln(f.sitz, { art: 'tun' });
export const lenke = (r: Runde, f: Mensch, e: Partial<Eingabe>): boolean => r.handeln(f.sitz, { art: 'laufen', x: 0, z: 0, springen: false, ...e });
/** Der Käfig ist noch zu, der Erste steht davor, und die Hand ist weit weg. */
export function vorDemKaefig(): { r: Runde; f: Mensch } {
  const r = rundeMitAlien(2), f = r.welt.menschen[0]!;
  handUeber(r, { x: 5, z: 5 });
  versetze(f, KANONENPLATZ);
  return { r, f };
}
export function kaefigAuf(): { r: Runde; f: Mensch } {
  const l = vorDemKaefig();
  l.r.welt.durchgaenge[FLIEGERWEG.nr]!.zustand = 'offen';
  return l;
}
