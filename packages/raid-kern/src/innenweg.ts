// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/innenweg.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Wege durch Häuser mit Trennwänden (13.12.): Türlücken aus der Einrichtung lesen und Routen so ergänzen, dass jede Teilstrecke
// frei ist – für Bots, die Beute hinter einer Trennwand holen (vorher liefen sie gegen die Wand und ließen den Punkt aus).
import type { Grundrisse } from './kollision.js';
import type { Kasten } from './haeuser.js';

export interface Luecke { x: number; y: number; nx: number; ny: number }

/** Türlücken eines Hauses: zwei Wandstücke derselben Schnittlinie, deren Enden sich mit 0,6–1,6 m Abstand gegenüberstehen */
export function luecken(hs: { einrichtung(h: number): unknown }, h: number): Luecke[] {
  // der Raum kennt die Häuser nur als HausQuelle (ohne Kästen im Typ) – die echte Einrichtung hat sie
  const ws = ((hs.einrichtung(h) as { kaesten?: Kasten[] }).kaesten ?? []).filter((k) => k.art === 'wand');
  const aus: Luecke[] = [];
  for (let i = 0; i < ws.length; i++) for (let j = i + 1; j < ws.length; j++) {
    const a = ws[i], b = ws[j];
    if (Math.abs(a.ux * b.ux + a.uy * b.uy) < 0.99) continue;
    if (Math.abs((b.x - a.x) * -a.uy + (b.y - a.y) * a.ux) > 0.05) continue; // nicht auf derselben Linie
    const s = (b.x - a.x) * a.ux + (b.y - a.y) * a.uy, sg = Math.sign(s) || 1;
    const lueckeL = Math.abs(s) - a.w / 2 - b.w / 2;
    if (lueckeL < 0.6 || lueckeL > 1.6) continue;
    const m = sg * (a.w / 2 + lueckeL / 2);
    aus.push({ x: a.x + a.ux * m, y: a.y + a.uy * m, nx: -a.uy, ny: a.ux });
  }
  return aus;
}

/** Route ergänzen: ist eine Teilstrecke verstellt, vor und hinter der passenden Lücke je einen Punkt einfügen (höchstens zwei Lücken
 *  hintereinander). Eingefügte Punkte tragen nehmen = false. */
export function wegDurchLuecken<P extends { x: number; y: number; nehmen: boolean }>(welt: Grundrisse, ls: Luecke[], punkte: P[], z: number, neu: (x: number, y: number) => P): P[] {
  if (!ls.length) return punkte;
  const frei = (ax: number, ay: number, bx: number, by: number) => welt.strahl(ax, ay, bx, by, z) >= 1;
  const aus: P[] = [punkte[0]];
  for (let i = 1; i < punkte.length; i++) {
    let a = aus[aus.length - 1];
    const b = punkte[i];
    for (let runde = 0; runde < 2 && !frei(a.x, a.y, b.x, b.y); runde++) {
      let best: [number, number, number, number] | null = null, bd = Infinity;
      for (const l of ls) {
        const s = (a.x - l.x) * l.nx + (a.y - l.y) * l.ny >= 0 ? 0.75 : -0.75;
        const vx = l.x + l.nx * s, vy = l.y + l.ny * s, hx = l.x - l.nx * s, hy = l.y - l.ny * s;
        if (!frei(a.x, a.y, vx, vy) || !frei(vx, vy, hx, hy)) continue;
        // in der letzten Runde muss das Ziel von hinter der Lücke frei sein, sonst reicht ein Schritt näher
        const d = Math.hypot(vx - a.x, vy - a.y) + Math.hypot(b.x - hx, b.y - hy) + (frei(hx, hy, b.x, b.y) ? 0 : 50);
        if (d < bd) { bd = d; best = [vx, vy, hx, hy]; }
      }
      if (!best) break;
      aus.push(neu(best[0], best[1]), neu(best[2], best[3]));
      a = aus[aus.length - 1];
    }
    aus.push(b);
  }
  return aus;
}
