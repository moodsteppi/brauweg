/**
 * Die Schilder an den Ausgängen: das mit dem laufenden Männchen, im Haus in der Farbe des Ausgangs und grün über jedem Gartentor, dazu die Tafel mit dem Werkzeug.
 *
 * Jedes merkt sich, wo es hängt (`SCHILDER`): Steht jemand dahinter, wird es durchscheinend (freihalten.ts).
 */
import { Matrix4 } from 'three';

import type { WerkzeugArt } from '@brauweg/schuhkarton-kern/jagd/typen';

import { FARBE, lage, type Bastler, type P2 } from '../../modelle/stil-haus';
import { SCHILDER_HOECHSTENS, type Schild } from '../freihalten';
import { werkzeugform } from './werkzeug';

/**
 * Alle Schilder, wo sie hängen; das erste hat die Nummer 1. Eine Liste für alle Häuser: Beim Wechsel der Güte steht es zweimal, und die Schilder hängen
 * beide Male an derselben Stelle. Was dort in drei Farben und mit Fragezeichen hängt, ist auch nur eines.
 * In den Orten und Höhen des Bilds, wie die Kamera und die Figuren.
 */
export const SCHILDER: Schild[] = [];
/** Was erst nach dem Bauen an seinen Platz gestellt wird, und wohin: die Garage. In ihrem Plan stünden ihre Schilder mitten bei den Terrarien, und dort suchte sie das Freihalten vergebens. */
const SPAETER = new WeakMap<Bastler, Matrix4>();
export const gestelltNach = (k: Bastler, stand: Matrix4): void => { SPAETER.set(k, stand); };
/** `unter`: So tief liegt die Unterkante unter dem Ursprung, in dem gebaut wird. */
const schild = (k: Bastler, b: number, h: number, unter: number, bau: () => void): void => k.schild((wo) => {
  const stand = SPAETER.get(k), e = (stand ? stand.clone().multiply(wo) : wo).elements, neu: Schild = { x: e[12]!, z: e[14]!, y: e[13]! - unter, dreh: Math.atan2(e[8]!, e[10]!), b, h };
  let nr = SCHILDER.findIndex((s) => Math.hypot(s.x - neu.x, s.y - neu.y, s.z - neu.z) < 0.3 && Math.abs(Math.sin((s.dreh - neu.dreh) / 2)) < 0.1);
  if (nr >= 0) { const s = SCHILDER[nr]!, oben = Math.max(s.y + s.h, neu.y + h); s.b = Math.max(s.b, b); s.y = Math.min(s.y, neu.y); s.h = oben - s.y; } else if (SCHILDER.length < SCHILDER_HOECHSTENS) nr = SCHILDER.push(neu) - 1;
  return nr + 1;
}, bau);

/** Von beiden Seiten zu lesen. Groß, denn man sucht es quer durchs Haus. */
export function fluchtmann(k: Bastler, x: number, y: number, z: number, dreh: number, g = 1.5, farbe: string = FARBE.laub): void { mann(k, x, y, z, dreh, g, farbe, () => 1); }
/** Derselbe an einer Gabelung: Er läuft nach links (`nach` −1) oder rechts, von vorn gesehen, und die Rückseite zeigt in dieselbe Richtung. */
export function wegschild(k: Bastler, x: number, y: number, z: number, dreh: number, g: number, farbe: string, nach: 1 | -1): void { mann(k, x, y, z, dreh, g, farbe, (s) => s * nach); }
/** `nach`: wohin er auf der Vorderseite (1) und der Rückseite (−1) läuft. */
function mann(k: Bastler, x: number, y: number, z: number, dreh: number, g: number, farbe: string, nach: (seite: number) => number): void {
  k.bei(lage(x, y, z, dreh), () => schild(k, 1.3 * g, 0.62 * g, 0, () => {
    k.quader(1.3 * g, 0.62 * g, 0.06, { farbe, muster: 'stift', linie: 1.3, licht: [0.25, 0.3] });
    for (const s of [1, -1]) k.bei(lage(0, 0.31 * g, s * 0.036, s > 0 ? 0 : Math.PI), () => {
      const v = nach(s), zug = (punkte: P2[], breite: number): void => k.zug(punkte.map(([a, b]): P2 => [a * g * v, b * g]), FARBE.creme, breite);
      k.bogen(-0.2 * g * v, 0.17 * g, 0.06 * g, FARBE.creme, 6, 0, 7, 8);
      zug([[-0.24, 0.08], [-0.3, -0.06], [-0.42, -0.2]], 6);
      zug([[-0.3, -0.06], [-0.16, -0.1], [-0.14, -0.22]], 6);
      zug([[-0.4, 0.02], [-0.24, 0.06], [-0.1, -0.01]], 6);
      zug([[0.06, 0], [0.42, 0]], 7);
      zug([[0.28, 0.13], [0.44, 0], [0.28, -0.13]], 7);
    });
  }));
}

/** Hier geht es mit dem Flitzer weiter: gelb, mit seinem Bild von der Seite. `nach`: 1 rechts, −1 links, 0 ohne Pfeil, geradeaus hindurch. */
export function autoschild(k: Bastler, x: number, y: number, z: number, dreh: number, g: number, nach: 1 | 0 | -1): void {
  k.bei(lage(x, y, z, dreh), () => schild(k, 1.3 * g, 0.62 * g, 0, () => {
    k.quader(1.3 * g, 0.62 * g, 0.06, { farbe: '#f2b632', muster: 'stift', linie: 1.3, licht: [0.25, 0.3] });
    for (const s of [1, -1]) k.bei(lage(0, 0.31 * g, s * 0.036, s > 0 ? 0 : Math.PI), () => {
      const v = (nach || 1) * s, mitte = nach ? -0.24 : 0, zug = (punkte: P2[], breite: number, zu = false): void => k.zug(punkte.map(([a, b]): P2 => [(a + mitte) * g * v, b * g]), FARBE.tinte, breite, 0.006, zu);
      zug([[-0.32, -0.08], [-0.32, 0.06], [-0.16, 0.08], [-0.12, 0.03], [0.02, 0.03], [0.06, 0.1], [0.2, 0.07], [0.32, 0], [0.32, -0.08]], 6, true);
      zug([[0.02, 0.05], [-0.03, 0.17]], 5);
      for (const a of [-0.18, 0.18]) k.bogen((a + mitte) * g * v, -0.12 * g, 0.075 * g, FARBE.tinte, 7, 0, 6.4, 9);
      if (nach) { zug([[0.42, 0], [0.8, 0]], 7); zug([[0.66, 0.13], [0.82, 0], [0.66, -0.13]], 7); }
    });
  }));
}

/** Der farbige Rand um die Tafel mit dem Werkzeug. */
export function tafelrahmen(k: Bastler, x: number, y: number, z: number, dreh: number, farbe: string): void {
  k.bei(lage(x, y, z, dreh), () => schild(k, 1.54, 1.2, 0.6, () => k.bei(lage(0, -0.6, -0.055), () => k.quader(1.54, 1.2, 0.04, { farbe, muster: 'stift', linie: 1.3, licht: [0.25, 0.3] }))));
}
/** Daneben hängt, was man dafür braucht. (x, y) ist die Mitte der Tafel. */
export function werkzeugtafel(k: Bastler, art: WerkzeugArt, x: number, y: number, z: number, dreh: number): void {
  k.bei(lage(x, y, z, dreh), () => schild(k, 1.24, 0.92, 0.46, () => {
    k.bei(lage(0, -0.46, -0.02), () => k.quader(1.24, 0.92, 0.05, { farbe: FARBE.creme, muster: 'papier', linie: 1.4 }));
    k.bei(lage(0, 0, 0.08, 0, 0, 0.42).multiply(new Matrix4().makeScale(0.76, 0.76, 0.4)), () => werkzeugform(k, art));
  }));
}
