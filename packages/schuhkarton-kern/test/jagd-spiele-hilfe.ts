import type { Runde } from '../src/jagd/runde.js';
import type { Pannenart, PflichtSicht, Sicht, SpielSicht, SpielZug } from '../src/jagd/typen.js';
import { funkt } from '../src/jagd/spiele/motor.js';
import { hilft } from '../src/jagd/spiele/heizung.js';
import { passt } from '../src/jagd/spiele/rohr.js';
import { schalterLoesung } from '../src/jagd/spiele/schalter.js';
import { wackelt } from '../src/jagd/spiele/teller.js';
import { istWaffenaufgabe } from '../src/jagd/bots/waffen.js';
import { DT, SPIELE, STOERT } from '../src/jagd/werte.js';
import { repariere, runde, rundeMitAlien, takte } from './jagd-hilfe.js';
import { waffenzug } from './jagd-waffen-hilfe.js';

type Eigen = NonNullable<PflichtSicht['eigen']>;
export const eigen = (r: Runde): Eigen | undefined => r.sichtFuer(0, r.letztesEreignis).alien.pflicht?.eigen;
export const gleich = <T extends object>(a: T, b: T, ...felder: (keyof T)[]): boolean => felder.every((f) => a[f] === b[f]);

/**
 * Spielt die Minispiele nur mit dem, was in der Sicht steht, so schnell wie ein geübter Mensch (`tempo` 1). Sieht alles um
 * `leitung` Takte verspätet, wie über eine echte Leitung.
 */
export function spieler(r: Runde, { tempo = 1, leitung = 0 } = {}): () => void {
  const gesehen: Sicht[] = [];
  let nr = 0, spielSeit = -1, zuletzt = 0, winkel = 0, drueckt = false, stand = -1, korb = 0.5;
  const sende = (zug: SpielZug): void => { r.handeln(0, { art: 'spiel', nr: ++nr, zug }); zuletzt = r.welt.takt; };
  return () => {
    gesehen.push(r.sichtFuer(0, r.letztesEreignis));
    const s = gesehen[Math.max(0, gesehen.length - 1 - leitung)]!, e = s.alien.pflicht?.eigen;
    if (gesehen.length > leitung + 1) gesehen.shift();
    if (!e?.aufgabe) { spielSeit = -1; return; }
    if (spielSeit !== e.seit) { spielSeit = e.seit; nr = 0; zuletzt = r.welt.takt; drueckt = false; stand = 0; korb = 0.5; }
    if (e.fertig || e.sperre > 0) { drueckt = false; return; }
    const ruht = (r.welt.takt - zuletzt) * DT * tempo, a = e.aufgabe;
    if (istWaffenaufgabe(a)) { const zug = waffenzug(a, s.zeit, ruht); if (zug) sende(zug); return; }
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
      case 'planet':
        winkel -= 2 * Math.PI * 0.6 * DT;
        if (winkel < -Math.PI) winkel += 2 * Math.PI;
        sende({ spiel: 'planet', winkel });
        return;
      case 'teller': { const wer = a.faellt.findIndex((_, i) => wackelt(a, i, s.zeit) > 0.1); if (ruht >= 0.3 && wer >= 0) sende({ spiel: 'teller', teller: wer, um: s.zeit }); return; }
      case 'buecher': {
        // Der Server wertet jedes Buch etwas später, als es auf dem Bildschirm unten ankommt.
        const buch = a.plan.find((b) => b.landet > s.zeit), weg = (buch?.x ?? korb) - korb;
        korb += Math.sign(weg) * Math.min(Math.abs(weg), 1.6 * DT);
        sende({ spiel: 'buecher', x: korb, um: s.zeit });
        return;
      }
      default: { const zug = ruht >= RUHE[a.art as keyof typeof RUHE] ? richtigerZug(a, s.zeit) : null; if (zug) sende(zug); }
    }
  };
}

/** So lange braucht ein geübter Mensch von einem Zug zum nächsten. An den Schaltern muss er vor jedem überlegen. */
const RUHE = { kabel: 1.3, socken: 1.3, rohr: 0.5, muell: 0.55, katze: 1.3, lampe: 1.4, schalter: 2.1, fernseher: 0.6, motor: 0.7, wanne: 0.6, heizung: 0.9 } as const;
/** Der nächste richtige Zug in den Spielen, in denen einer nach dem anderen kommt. */
export function richtigerZug(a: SpielSicht, um: number): SpielZug | null {
  switch (a.art) {
    case 'rohr': { const teil = a.teile.findIndex((t, i) => i >= a.voll && !passt(t)); return teil < 0 ? null : { spiel: 'rohr', teil }; }
    case 'muell': { const s = a.stuecke[a.getan]; return !s || um < a.tauschtBis ? null : { spiel: 'muell', seite: (s.sorte === 'glas') === a.glasLinks ? 'links' : 'rechts', um }; }
    case 'katze': return a.treffer < a.naepfe.length ? { spiel: 'katze', winkel: a.naepfe[a.treffer]!.winkel } : null;
    case 'lampe': { const nr = a.drin.indexOf(false), s = a.sicherungen[nr]; return s ? { spiel: 'lampe', nr, lang: s.lang, kurz: s.kurz } : null; }
    case 'schalter': { const [nr] = schalterLoesung(a.an); return nr === undefined ? null : { spiel: 'schalter', nr }; }
    case 'fernseher': return a.an ? { spiel: 'fernseher' } : null;
    case 'motor': { const stecker = a.raus.findIndex((raus, i) => !raus && !funkt(a, i, um) && !funkt(a, i, um + 0.1)); return stecker < 0 ? null : { spiel: 'motor', stecker, um }; }
    case 'wanne': { const griff = a.plan[a.dran]; return griff === undefined ? null : { spiel: 'wanne', griff: griff === 0 ? 0 : 1 }; }
    case 'heizung': { const [ventil] = hilft(a.rohre); return ventil === undefined ? null : { spiel: 'heizung', ventil }; }
    default:
  }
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

/** Eine Runde, in der gerade dieses Spiel beginnt: Beim Anpfiff repariert das Alien schon etwas. Das Licht, der Fernseher, der Motor, die Wanne, die Heizung und die Inkursion nie, dorthin wird es geschickt. */
export function rundeMit(art: Pannenart, ab = 1): Runde {
  if (STOERT[art] === 'dunkel' || art === 'fernseher' || art === 'motor' || art === 'wanne' || art === 'heizung' || art === 'planet') {
    const r = rundeMitAlien(2, ab);
    r.welt.pannen.push({ spiel: art, seit: r.welt.zeit });
    repariere(r, art);
    return bis(r, () => stufe(r) === 'weg');
  }
  for (let s = ab; s < ab + 200; s++) {
    const r = runde(2, s);
    if (r.welt.alien.pflicht!.spiel === art) return bis(r, () => stufe(r) === 'weg');
  }
  throw new Error(`${art} kommt in ${200} Runden nie als Erstes.`);
}
export { SPIELE, takte };
