import type { Runde } from '../src/jagd/runde.js';
import type { PflichtSicht, Sicht, SpielArt, SpielSicht, SpielZug } from '../src/jagd/typen.js';
import { DT, SPIELE } from '../src/jagd/werte.js';
import { runde, rundeMitAlien, takte } from './jagd-hilfe.js';

type Eigen = NonNullable<PflichtSicht['eigen']>;
export const eigen = (r: Runde): Eigen | undefined => r.sichtFuer(0, r.letztesEreignis).alien.pflicht?.eigen;
export const gleich = <T extends object>(a: T, b: T, ...felder: (keyof T)[]): boolean => felder.every((f) => a[f] === b[f]);

/**
 * Spielt die Minispiele nur mit dem, was in der Sicht steht, so schnell wie ein geübter Mensch (`tempo` 1). Sieht alles um
 * `leitung` Takte verspätet, wie über eine echte Leitung.
 */
export function spieler(r: Runde, { tempo = 1, leitung = 0 } = {}): () => void {
  const gesehen: Sicht[] = [];
  let nr = 0, spielSeit = -1, zuletzt = 0, winkel = 0, drueckt = false, stand = -1;
  const sende = (zug: SpielZug): void => { r.handeln(0, { art: 'spiel', nr: ++nr, zug }); zuletzt = r.welt.takt; };
  return () => {
    gesehen.push(r.sichtFuer(0, r.letztesEreignis));
    const s = gesehen[Math.max(0, gesehen.length - 1 - leitung)]!, e = s.alien.pflicht?.eigen;
    if (gesehen.length > leitung + 1) gesehen.shift();
    if (!e?.aufgabe) { spielSeit = -1; return; }
    if (spielSeit !== e.seit) { spielSeit = e.seit; nr = 0; zuletzt = r.welt.takt; drueckt = false; stand = 0; }
    if (e.fertig || e.sperre > 0) { drueckt = false; return; }
    const ruht = (r.welt.takt - zuletzt) * DT * tempo, a = e.aufgabe;
    switch (a.art) {
      case 'kessel':
        if (!drueckt && ruht >= 0.5 && a.voll >= stand) { sende({ spiel: 'kessel', haelt: true }); drueckt = true; } else if (drueckt && a.becher && a.haeltSeit !== null && (s.zeit - a.haeltSeit) * a.becher.tempo >= (a.becher.von + a.becher.bis) / 2) {
          sende({ spiel: 'kessel', haelt: false }); drueckt = false; stand = a.voll + 1;
        }
        return;
      case 'fliege': if (ruht >= 1) sende({ spiel: 'fliege', x: a.x, y: a.y }); return;
      case 'suppe':
        winkel += 2 * Math.PI * Math.min(1.25, tempo) * DT;
        if (winkel > Math.PI) winkel -= 2 * Math.PI;
        sende({ spiel: 'suppe', winkel });
        return;
      default: { const zug = ruht >= 1.3 ? richtigerZug(a) : null; if (zug) sende(zug); }
    }
  };
}

/** Der nächste richtige Zug bei Kabeln und Socken. */
export function richtigerZug(a: SpielSicht): SpielZug | null {
  if (a.art === 'kabel') {
    const kabel = a.verbunden.indexOf(null);
    return kabel < 0 ? null : { spiel: 'kabel', kabel, stecker: a.stecker.findIndex((s) => gleich(s, a.kabel[kabel]!, 'farbe', 'form')) };
  }
  if (a.art !== 'socken') return null;
  for (let i = 0; i < a.socken.length; i++) for (let j = i + 1; j < a.socken.length; j++) {
    if (!a.socken[i]!.weg && !a.socken[j]!.weg && gleich(a.socken[i]!, a.socken[j]!, 'farbe', 'muster')) return { spiel: 'socken', a: i, b: j };
  }
  return null;
}

/** Spult vor, bis `wann` gilt; wirft, wenn es bis zum Ende der Runde nicht so weit ist. */
export function bis(r: Runde, wann: (r: Runde) => boolean, jeTakt: () => void = () => {}): Runde {
  while (!wann(r)) {
    if (r.vorbei) throw new Error('Die Runde ist vorher zu Ende.');
    r.schritt();
    jeTakt();
  }
  return r;
}
export const stufe = (r: Runde): string | null => r.welt.alien.pflicht?.stufe ?? null;

/** Eine Runde, in der gerade dieses Spiel beginnt: Beim Anpfiff repariert das Alien schon etwas. Das Licht nie, dorthin wird es geschickt. */
export function rundeMit(art: SpielArt, ab = 1): Runde {
  if (art === 'kabel') {
    const r = rundeMitAlien(2, ab);
    r.welt.alien.pannen.push({ spiel: art, seit: r.welt.zeit });
    r.handeln(0, { art: 'reparieren', spiel: art });
    return bis(r, () => stufe(r) === 'weg');
  }
  for (let s = ab; s < ab + 200; s++) {
    const r = runde(2, s);
    if (r.welt.alien.pflicht!.spiel === art) return r;
  }
  throw new Error(`${art} kommt in ${200} Runden nie als Erstes.`);
}
export { SPIELE, takte };
