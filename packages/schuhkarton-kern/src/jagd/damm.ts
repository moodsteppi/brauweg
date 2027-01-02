/**
 * Der Damm im Wildgarten: zu, wird gerade aufgekurbelt oder offen, für alle zu sehen (Sicht.damm). Davor staut sich der Fluss, und ist er offen, schießt das Wasser hindurch und reißt
 * das Papierboot mit. Alles folgt aus seinem Ausgang: Wie man ihn aufbekommt, steht in durchgang.ts und knack/kurbeln.ts, wie das Alien ihn wieder zuschießt, in waffen.ts.
 *
 * Aktionen: keine. Schreibt: welt.damm, nur das Quietschen der Kurbel schreibt knacken.ts hinein. An der Bewegung ändert er nichts: Die Strömung bleibt für Gerät und Server immer dieselbe.
 */
import { WILDWEGE } from './arena.js';
import { istKurbel } from './tun.js';
import type { Dammlage, Kontext, RegelteilFabrik, Teilsicht } from './typen.js';

export const DAMMWEG = WILDWEGE.find((d) => d.art === 'papierboot')!;

export const damm: RegelteilFabrik = () => ({
  name: 'damm',
  start(_k: Kontext): void {},
  schritt({ welt }: Kontext, _dt: number): void {
    const s = welt.durchgaenge[DAMMWEG.nr]!, offen = s.zustand === 'offen', lage: Dammlage = offen ? 'offen' : istKurbel(s) && s.knackt.length > 0 ? 'kurbelt' : 'zu';
    if (lage !== welt.damm.lage) Object.assign(welt.damm, { lage, seit: welt.zeit });
    welt.damm.weit = offen ? 1 : istKurbel(s) ? s.fortschritt : 0;
  },
  handeln: () => false,
  sicht: (_k: Kontext): Teilsicht | null => null,
});
