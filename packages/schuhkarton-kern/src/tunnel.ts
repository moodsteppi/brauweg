/**
 * Weg 2: Tunnel mit Löffel oder Feder, unter Bett oder Teppich.
 *
 * Aufgabe: Graben, solange die Figur hält und ein Werkzeug hat; mehrere graben gemeinsam schneller. Nach
 * k.zahlen.grabzeit Sekunden ist er fertig, dann führt `benutzen` hinaus.
 *
 * Aktionen: { art: 'halten', an } und { art: 'benutzen' }, beide nur an einer Grabstelle; wird vor moebel.ts gefragt.
 * Schreibt: welt.wege.tunnel (id eigene Zählung, siehe typen.ts), verdecktVon in jedem Takt nach der Lage der
 *   Möbel, Mensch.zustand 'graebt'; hinaus mit aufDenTisch() aus welt.ts.
 * Meldet: gegraben (nur an Menschen), tunnelEntdeckt, draussen ({ weg: 'tunnel' }). Geräusche: graben.
 * Zahlen: TUNNEL, k.zahlen.grabzeit. Entdeckt wird er offen liegend im scharfen Bereich oder durch pruefen.ts.
 * Nichts über einen unentdeckten Tunnel unter sicht().alle ablegen, nur unter nurMenschen.
 */
import type { Aktion, Kontext, RegelteilFabrik, Teilsicht } from './typen.js';

export const tunnel: RegelteilFabrik = () => ({
  name: 'tunnel',
  start(_k: Kontext): void {},
  schritt(_k: Kontext, _dt: number): void {},
  handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
  sicht(_k: Kontext): Teilsicht | null { return null; },
});
