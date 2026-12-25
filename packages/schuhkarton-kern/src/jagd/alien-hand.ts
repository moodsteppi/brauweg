/**
 * Die Hand: folgen, zupacken, danebengreifen.
 *
 * Ablauf eines Griffs: Finger drückt → die Hand kommt an → im Umkreis ist der nächste Mensch gemeint → ANLAUF, für alle sichtbar,
 * die Hand bleibt dabei über derselben Stelle → erst dann packt sie zu und nimmt, wer JETZT dort ist, sonst war es ein Fehlgriff.
 * Ein Druck ist ein Versuch. Loslassen im Anlauf bricht ab; bis er zu Ende gewesen wäre, beginnt kein neuer, sonst flackerte bei
 * hektischem Drücken ein Schatten nach dem anderen.
 *
 * Aktionen: keine; { art: 'hand' } hat runde.ts schon in alien.handZiel und alien.greift übersetzt.
 * Schreibt: alien.hand, anlauf, traegt, griffPause, fehlgriffBis.
 * Meldet: griffAnlauf, fehlgriff, gegriffen. Hört auf: entwischt.
 * Wer gepackt ist (zustand 'zappelt', alien.traegt), den führt ab da fangen.ts, auch beim Loslassen.
 * Entwischt ihr jemand, egal wie, hat sie dieselbe Pause wie nach einem Fehlgriff: Sonst packte sie ihn im Fallen gleich wieder.
 * Zahlen: ALIEN.
 */
import { WAND, griffHoehen, obersteFlaeche, raumBei } from './arena.js';
import { wirdGefuehrt } from './bewegung.js';
import { istWeg } from './sicht.js';
import type { Aktion, Kontext, Mensch, Punkt, Punkt3, RegelteilFabrik, Teilsicht, Welt } from './typen.js';
import { loesen } from './welt.js';
import { ALIEN, MENSCH } from './werte.js';

const EPS = 1e-6;
/** Zählt eine Pause herunter; der Rest einer Rundung gilt als abgelaufen, sonst dauert sie einen Takt zu lang. */
export const zaehle = (rest: number, dt: number): number => (rest - dt < EPS ? 0 : rest - dt);
/** Ist seit `seit` so viel Zeit vergangen? */
export const istUm = (welt: Welt, seit: number, dauer: number): boolean => welt.zeit >= seit + dauer - EPS;

/** Kann die Hand gerade etwas Neues anfangen? Die Pausen prüft jeder selbst. */
export function handFrei(welt: Welt): boolean {
  const a = welt.alien;
  return !a.traegt && !a.anlauf && !a.klopft;
}

// ---------------------------------------------------------------- Bewegung

/**
 * Ein Takt der Hand: Sie beschleunigt und bremst mit ALIEN.handKraft, wird nie schneller als ALIEN.handTempo und kommt genau
 * auf dem Ziel zur Ruhe, statt darüber hinauszuschwingen.
 */
export function handSchritt(ort: Punkt, v: Punkt, ziel: Punkt, dt: number): { ort: Punkt; v: Punkt } {
  const kraft = ALIEN.handKraft, dx = ziel.x - ort.x, dz = ziel.z - ort.z, d = Math.hypot(dx, dz);
  if (d < 2e-3 && Math.hypot(v.x, v.z) <= kraft * dt) return { ort: { x: ziel.x, z: ziel.z }, v: { x: 0, z: 0 } };
  // Größtes Tempo, bei dem dieser Takt samt Bremsweg noch bis zum Ziel reicht: v·dt + v²/2a = d.
  const soll = Math.min(ALIEN.handTempo, kraft * (Math.sqrt(dt * dt + (2 * d) / kraft) - dt)), f = d > 0 ? soll / d : 0;
  const ax = dx * f - v.x, az = dz * f - v.z, a = Math.hypot(ax, az), g = a > kraft * dt ? (kraft * dt) / a : 1;
  const neu = { x: v.x + ax * g, z: v.z + az * g };
  return { ort: { x: ort.x + neu.x * dt, z: ort.z + neu.z * dt }, v: neu };
}

/** Feiner als die Wand, sonst übersähe die Hand sie. */
const SCHRITTWEITE = WAND.dicke / 2;
const flaechenHoehe = (p: Punkt): number => obersteFlaeche(p.x, p.z)?.y ?? 0;

// ---------------------------------------------------------------- Was die Hand bekommt

/** Bekommt eine Hand, die an der Stelle `p` zugreift, diese Figur in der Höhe? */
const reichtHinauf = (f: Pick<Mensch, 'y' | 'hochzug'>, p: Punkt): boolean =>
  f.hochzug !== null || griffHoehen(p.x, p.z).some((h) => Math.abs(f.y - h) <= ALIEN.griffHoehe + EPS);
/**
 * Kommt ein Griff an der Stelle `p` überhaupt für diese Figur in Frage? Durch eine Wand nicht. Eine Figur, die das Alien nicht sieht,
 * darf auch das Zielen nicht verraten; deshalb fragen Zielen und Zupacken dasselbe.
 */
const greifbar = (welt: Welt, f: Mensch, p: Punkt): boolean =>
  f.ort === 'haus' && f.imGlas === null && !wirdGefuehrt(f) && !f.verdeckt && welt.zeit >= f.unangreifbarBis && raumBei(f.x, f.z) !== null && raumBei(f.x, f.z) === raumBei(p.x, p.z);

/** Wohin der Griff geht: Trifft der Finger nur knapp daneben, ist der nächste Mensch gemeint. Unter dessen Platte kommt die Hand nur, wenn er aufgescheucht ist. */
function gemeint(welt: Welt, p: Punkt): Mensch | null {
  let bester: Mensch | null = null, weite: number = ALIEN.umkreis;
  for (const f of welt.menschen) {
    const abstand = Math.max(0, Math.hypot(f.x - p.x, f.z - p.z) - MENSCH.radius);
    if (abstand > weite || !greifbar(welt, f, p) || !(aufgescheucht(welt, f) || reichtHinauf(f, f))) continue;
    bester = f;
    weite = abstand;
  }
  return bester;
}
/** Klopfen macht die Platte darüber für kurze Zeit wertlos: Die Hand greift dann auch darunter. */
const aufgescheucht = (welt: Welt, f: Mensch): boolean => welt.zeit < f.aufgescheuchtBis;

// ---------------------------------------------------------------- Regelteil

export const alienHand: RegelteilFabrik = () => {
  let v: Punkt = { x: 0, z: 0 };
  let vHoch = 0;
  let drueckte = false;
  /** Der Finger drückt, aber die Hand ist noch unterwegs oder hat Pause. */
  let wartet = false;
  let gehoert = 0;

  function bewegen(welt: Welt, dt: number): void {
    const a = welt.alien;
    // Im Anlauf bleibt sie an der Stelle: Wer sieht, wohin sie greift, kann sich darauf verlassen.
    const ziel = a.anlauf ?? a.klopft ?? a.handZiel, s = handSchritt(a.hand, v, ziel, dt);
    // Sie steigt vor der Kante, nicht erst darüber.
    const weg = Math.hypot(ziel.x - s.ort.x, ziel.z - s.ort.z), weit = Math.min(weg, ALIEN.handTempo * ALIEN.voraus);
    let hoehe = flaechenHoehe(s.ort);
    for (let d = SCHRITTWEITE; d < weit + SCHRITTWEITE; d += SCHRITTWEITE) {
      const t = Math.min(d, weit) / (weg || 1);
      hoehe = Math.max(hoehe, flaechenHoehe({ x: s.ort.x + (ziel.x - s.ort.x) * t, z: s.ort.z + (ziel.z - s.ort.z) * t }));
    }
    const h = handSchritt({ x: a.hand.y, z: 0 }, { x: vHoch, z: 0 }, { x: hoehe + ALIEN.schweben, z: 0 }, dt);
    vHoch = h.v.x;
    // Ist sie noch zu tief, wartet sie an der Kante, bis sie darüber hinwegkommt.
    const frei = h.ort.x >= flaechenHoehe(s.ort) + ALIEN.luft;
    v = frei ? s.v : { x: 0, z: 0 };
    a.hand = { x: frei ? s.ort.x : a.hand.x, y: h.ort.x, z: frei ? s.ort.z : a.hand.z };
  }

  function beginneAnlauf(k: Kontext): void {
    const { welt } = k, a = welt.alien, f = gemeint(welt, a.handZiel), { x, z } = f ?? a.handZiel;
    // Der Schatten liegt auf der Fläche, auf der das Ziel steht.
    const y = f ? Math.max(0, f.y) : griffHoehen(x, z)[0]!;
    // Am besetzten Glas lauern soll sich nicht lohnen.
    const lauert = welt.glaeser.some((g) => g.insassen.length > 0 && Math.hypot(g.x - x, g.z - z) < ALIEN.lauerNaehe);
    a.anlauf = { x, y, z, seit: welt.zeit, dauer: lauert ? ALIEN.anlaufLauern : ALIEN.anlauf };
    k.melde({ art: 'griffAnlauf', dauer: a.anlauf.dauer, x, y, z });
  }

  function zupacken(k: Kontext, p: Punkt3): void {
    const { welt } = k, a = welt.alien;
    a.anlauf = null;
    let mensch: Mensch | null = null, weite: number = ALIEN.griffWeite + EPS;
    for (const f of welt.menschen) {
      const d = Math.hypot(f.x - p.x, f.z - p.z);
      if (d > weite || !greifbar(welt, f, p) || !(aufgescheucht(welt, f) || reichtHinauf(f, p))) continue;
      mensch = f;
      weite = d;
    }
    if (mensch) {
      loesen(mensch);
      mensch.zustand = 'zappelt';
      a.traegt = { id: mensch.id, seit: welt.zeit };
      k.melde({ art: 'gegriffen', mensch: mensch.id, x: mensch.x, y: mensch.y, z: mensch.z });
      return;
    }
    a.griffPause = ALIEN.fehlgriffPause;
    a.fehlgriffBis = welt.zeit + ALIEN.fehlgriffPause;
    k.melde({ art: 'fehlgriff', x: p.x, y: p.y, z: p.z });
  }

  return {
    name: 'alien-hand',
    start(k: Kontext): void { gehoert = k.letztesEreignis; },
    schritt(k: Kontext, dt: number): void {
      const { welt } = k, a = welt.alien;
      bewegen(welt, dt);
      a.griffPause = zaehle(a.griffPause, dt);
      // fangen.ts und pflicht.ts lassen los, wenn die Hand für diesen Takt schon dran war; die Pause zählt ab dem Entwischen.
      // Nicht, solange es weg ist: Die Pause wäre bis zur Rückkehr um und verriete bis dahin nur, dass jemand frei ist.
      for (const e of k.ereignisseSeit(gehoert)) if (e.art === 'entwischt' && !istWeg(welt)) a.griffPause = Math.max(a.griffPause, zaehle(e.um + ALIEN.entwischtPause - welt.zeit, 0));
      gehoert = k.letztesEreignis;
      if (a.greift !== drueckte) wartet = a.greift;
      drueckte = a.greift;
      if (!a.greift) {
        if (!a.anlauf) return;
        a.griffPause = Math.max(a.griffPause, a.anlauf.seit + a.anlauf.dauer - welt.zeit);
        a.anlauf = null;
        return;
      }
      if (a.anlauf) {
        if (istUm(welt, a.anlauf.seit, a.anlauf.dauer)) zupacken(k, a.anlauf);
        return;
      }
      const { x, z } = a.handZiel;
      if (!wartet || a.griffPause > 0 || !handFrei(welt) || Math.hypot(x - a.hand.x, z - a.hand.z) > ALIEN.angekommen) return;
      // Draußen gibt es nichts zu greifen.
      if (raumBei(x, z) === null) return;
      wartet = false;
      beginneAnlauf(k);
    },
    handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
    // Alles, was man von der Hand sieht, steht schon in sicht.ts.
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
