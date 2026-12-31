/**
 * Der Dornenwerfer an der Schneise: Von links wächst eine Ranke hinüber, Samen für Samen. Jeder muss in Reichweite ihrer Spitze landen, und auf der Glut, die der Mäher zurückließ,
 * verbrennt er. Eile hilft nicht, man sucht sich einen Weg.
 */
import type { DornenAufgabe } from '../../typen.js';
import { SPIEL } from '../../werte.js';
import type { Spiel } from '../index.js';
import { MITTE, entfernt, klemme01, zwischen, type Feldort, type Schuss } from './gemeinsam.js';

const { dornen: Z } = SPIEL;
/** So viele Teile hat der Weg hinüber, für die Anzeige. */
export const DORNENTEILE = 4;

export const spitze = (a: Pick<DornenAufgabe, 'ranken'>): Feldort => a.ranken.at(-1)!;
export const inGlut = (a: Pick<DornenAufgabe, 'glut'>, p: Feldort): boolean => a.glut.some((g) => entfernt(g, p) < g.r);
/** Wie weit sie im besten Fall schon war, 0 bis 1. Zurück wachsen darf sie, das zählt nur nicht. */
export const hinueber = (a: Pick<DornenAufgabe, 'ranken'>): number => klemme01((Math.max(...a.ranken.map((p) => p.x)) - Z.anfang) / (Z.drueben - Z.anfang));
export const dornenstand = (a: Pick<DornenAufgabe, 'ranken'>): number => Math.floor(hinueber(a) * DORNENTEILE + 1e-6);

/** Wohin der nächste Samen gehört: auf die freie Seite der nächsten Glut zu, und hinter der letzten geradeaus. */
export function samenort(a: DornenAufgabe): Feldort {
  const { weit: reicht, drueben } = Z, von = spitze(a), g = a.glut.find((e) => e.x > von.x + 0.02), ziel = g ? { x: g.x, y: g.y < MITTE.y ? 0.78 : 0.22 } : { x: drueben + 0.04, y: von.y };
  const weg = entfernt(von, ziel), f = Math.min(1, (reicht * 0.92) / (weg || 1));
  const p = { x: von.x + (ziel.x - von.x) * f, y: von.y + (ziel.y - von.y) * f };
  return inGlut(a, p) ? { x: von.x, y: von.y + Math.sign(ziel.y - von.y) * reicht * 0.7 } : p;
}

export const dornen: Spiel<DornenAufgabe, Schuss<'dornen'>> = {
  neu(zufall) {
    // Mal oben, mal unten: Vorbei kommt man immer auf der anderen Seite.
    const glut = Z.glut.orte.map((x) => ({ x, y: MITTE.y + (zufall() < 0.5 ? -1 : 1) * zwischen(zufall, Z.glut.tief), r: Z.glut.r }));
    return { art: 'dornen', glut, ranken: [{ x: Z.anfang, y: MITTE.y }] };
  },
  zug(a, { x, y }) {
    if (hinueber(a) >= 1) return 'nichts';
    const p = { x, y }, weg = entfernt(spitze(a), p);
    // Zu dicht daneben ist kein neuer Knoten, sondern ein Zittern im Daumen.
    if (weg < Z.nah) return 'nichts';
    if (weg > Z.weit || inGlut(a, p)) return 'falsch';
    a.ranken.push(p);
    return 'gut';
  },
  schritt: () => 'nichts',
  fertig: (a) => hinueber(a) >= 1,
};
