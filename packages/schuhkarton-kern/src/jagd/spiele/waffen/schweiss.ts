/**
 * Der Schweißstrahler am Lüftungsgitter: Zwei Bleche stoßen in einer krummen Naht aneinander. Der Brenner fährt von allein an ihr entlang, solange er brennt; man führt ihn nur auf
 * und ab. Neben der Naht bleibt er stehen, und viel zu weit daneben spritzt es.
 */
import type { SchweissAufgabe } from '../../typen.js';
import { SPIEL } from '../../werte.js';
import type { Spiel } from '../index.js';
import { klemme01, type Schuss } from './gemeinsam.js';

const { schweiss: Z } = SPIEL;
const VIERTEL = 4;
/** Das letzte Haar schließt sich von selbst: Das Gerät bekommt `weit` gerundet und hielte die Naht sonst für fertig, während sie hier noch auf einen Zug wartet, der nie mehr kommt. */
const HAAR = 0.002;

/** Höhe der Naht bei `weit` (0 links, 1 rechts). */
export const nahthoehe = ({ bogen }: Pick<SchweissAufgabe, 'bogen'>, weit: number): number => Z.hub.reduce((y, hub, i) => y + hub * Math.sin(2 * Math.PI * Z.wellen[i]! * weit + bogen[i]!), 0.5);

export const schweiss: Spiel<SchweissAufgabe, Schuss<'schweiss'>> = {
  neu: (zufall) => ({ art: 'schweiss', bogen: Z.hub.map(() => zufall() * 2 * Math.PI), weit: 0, um: null }),
  zug(a, { y }, zeit) {
    if (a.weit >= 1 || (a.um !== null && zeit < a.um)) return 'nichts';
    const gebrannt = a.um !== null && zeit - a.um <= Z.absetzen ? zeit - a.um : 0, daneben = Math.abs(y - nahthoehe(a, a.weit)), vorher = a.weit;
    a.um = zeit;
    // Erst wenn er brennt: Beim Ansetzen darf man die Naht noch suchen.
    if (daneben > Z.daneben && gebrannt > 0) { a.um = null; return 'falsch'; }
    if (daneben > Z.trifft) return 'weiter';
    const weit = klemme01(a.weit + Z.tempo * gebrannt);
    a.weit = weit > 1 - HAAR ? 1 : weit;
    return Math.floor(a.weit * VIERTEL) > Math.floor(vorher * VIERTEL) ? 'gut' : 'weiter';
  },
  schritt: () => 'nichts',
  fertig: (a) => a.weit >= 1,
};
