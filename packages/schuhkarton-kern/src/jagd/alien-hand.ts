/**
 * Die Hand: folgen, zupacken, danebengreifen, Dinge bewegen.
 *
 * Ablauf eines Griffs: Finger drückt → die Hand kommt an → gemeint ist, wer dort zu sehen ist, sonst das Ding darunter → ANLAUF, für
 * alle sichtbar, die Hand bleibt dabei über derselben Stelle → erst dann packt sie zu: ein Mensch, der JETZT dort ist, hängt in der Hand;
 * ein Tisch auch, ein Busch fliegt weg; sonst war es ein Fehlgriff.
 * Ein Druck ist ein Versuch. Loslassen im Anlauf bricht ab; bis er zu Ende gewesen wäre, beginnt kein neuer, sonst flackerte bei
 * hektischem Drücken ein Schatten nach dem anderen.
 * Mit einem Ding in der Hand fängt sie niemanden. Loslassen stellt es ab, danach hat sie kurz Pause (dinge.ts).
 *
 * Aktionen: keine; { art: 'hand' } hat runde.ts schon in alien.handZiel und alien.greift übersetzt.
 * Schreibt: alien.hand, anlauf, traegt, griffPause, fehlgriffBis; haelt und die Dinge über dinge.ts.
 * Meldet: griffAnlauf, fehlgriff, gegriffen. Hört auf: entwischt.
 * Wer gepackt ist (zustand 'zappelt', alien.traegt), den führt ab da fangen.ts, auch beim Loslassen.
 * Entwischt ihr jemand, egal wie, hat sie dieselbe Pause wie nach einem Fehlgriff: Sonst packte sie ihn im Fallen gleich wieder.
 * Zahlen: ALIEN, DINGWERTE.
 */
import { DINGE, DINGMASS, WAND, dingUnter, obersteFlaeche, raumBei } from './arena.js';
import { wirdGefuehrt } from './bewegung.js';
import { dingweise, hebe, stelleAb, wehe } from './dinge.js';
import { istWeg } from './sicht.js';
import type { Aktion, Alien, Flaeche, Kontext, Mensch, Punkt, RegelteilFabrik, Teilsicht, Welt } from './typen.js';
import { loesen } from './welt.js';
import { ALIEN, DINGWERTE, MENSCH } from './werte.js';

const EPS = 1e-6;
/** Zählt eine Pause herunter; der Rest einer Rundung gilt als abgelaufen, sonst dauert sie einen Takt zu lang. */
export const zaehle = (rest: number, dt: number): number => (rest - dt < EPS ? 0 : rest - dt);
/** Ist seit `seit` so viel Zeit vergangen? */
export const istUm = (welt: Welt, seit: number, dauer: number): boolean => welt.zeit >= seit + dauer - EPS;

/** Kann die Hand gerade etwas Neues anfangen? Die Pausen prüft jeder selbst. */
export function handFrei(welt: Welt): boolean {
  const a = welt.alien;
  return !a.traegt && !a.anlauf && !a.haelt;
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
const flaechenHoehe = (p: Punkt, fest: readonly Flaeche[]): number => obersteFlaeche(p.x, p.z, fest)?.y ?? 0;

// ---------------------------------------------------------------- Was die Hand bekommt

/** Wer sich versteckt, den darf auch das Zielen nicht verraten; deshalb fragen Zielen und Zupacken dasselbe. */
const greifbar = (welt: Welt, f: Mensch): boolean =>
  f.ort === 'haus' && f.imGlas === null && !wirdGefuehrt(f) && !f.verdeckt && welt.zeit >= f.unangreifbarBis && raumBei(f.x, f.z) !== null;

/** Der nächste greifbare Mensch, dessen Mitte höchstens `weite` von `p` weg ist. */
function naechster(welt: Welt, p: Punkt, weite: number): Mensch | null {
  let bester: Mensch | null = null;
  for (const f of welt.menschen) {
    const d = Math.hypot(f.x - p.x, f.z - p.z);
    if (d > weite || !greifbar(welt, f)) continue;
    bester = f;
    weite = d;
  }
  return bester;
}

// ---------------------------------------------------------------- Regelteil

export const alienHand: RegelteilFabrik = () => {
  let v: Punkt = { x: 0, z: 0 };
  let vHoch = 0;
  let drueckte = false;
  /** Der Finger drückt, aber die Hand ist noch unterwegs oder hat Pause. */
  let wartet = false;
  let gehoert = 0;

  function bewegen({ welt, fest }: Kontext, dt: number): void {
    const a = welt.alien;
    // Im Anlauf bleibt sie an der Stelle: Wer sieht, wohin sie greift, kann sich darauf verlassen.
    const ziel = a.anlauf ?? a.handZiel, s = handSchritt(a.hand, v, ziel, dt);
    // Sie steigt vor der Kante, nicht erst darüber.
    const weg = Math.hypot(ziel.x - s.ort.x, ziel.z - s.ort.z), weit = Math.min(weg, ALIEN.handTempo * ALIEN.voraus);
    let hoehe = flaechenHoehe(s.ort, fest);
    for (let d = SCHRITTWEITE; d < weit + SCHRITTWEITE; d += SCHRITTWEITE) {
      const t = Math.min(d, weit) / (weg || 1);
      hoehe = Math.max(hoehe, flaechenHoehe({ x: s.ort.x + (ziel.x - s.ort.x) * t, z: s.ort.z + (ziel.z - s.ort.z) * t }, fest));
    }
    // Was sie hält, hängt unter ihr und soll über die anderen Möbel hinweg.
    const last = a.haelt ? DINGMASS[DINGE[a.haelt.nr]!.art].h : 0;
    const h = handSchritt({ x: a.hand.y, z: 0 }, { x: vHoch, z: 0 }, { x: hoehe + ALIEN.schweben + last, z: 0 }, dt);
    vHoch = h.v.x;
    // Ist sie noch zu tief, wartet sie an der Kante, bis sie darüber hinwegkommt.
    const frei = h.ort.x >= flaechenHoehe(s.ort, fest) + ALIEN.luft;
    v = frei ? s.v : { x: 0, z: 0 };
    a.hand = { x: frei ? s.ort.x : a.hand.x, y: h.ort.x, z: frei ? s.ort.z : a.hand.z };
  }

  function beginneAnlauf(k: Kontext): void {
    const { welt } = k, a = welt.alien, f = naechster(welt, a.handZiel, ALIEN.umkreis + MENSCH.radius);
    const ding = f ? null : dingUnter(a.handZiel.x, a.handZiel.z, welt.dinge, DINGWERTE.umkreis), { x, z } = f ?? ding ?? a.handZiel;
    // Der Schatten liegt auf der Fläche, auf der das Ziel steht.
    const y = f ? Math.max(0, f.y) : Math.max(0, flaechenHoehe({ x, z }, k.fest));
    // Am besetzten Glas lauern soll sich nicht lohnen.
    const lauert = !ding && welt.glaeser.some((g) => g.insassen.length > 0 && Math.hypot(g.x - x, g.z - z) < ALIEN.lauerNaehe);
    a.anlauf = { x, y, z, seit: welt.zeit, dauer: ding ? DINGWERTE.anlauf : lauert ? ALIEN.anlaufLauern : ALIEN.anlauf, ding: ding?.nr ?? null };
    k.melde({ art: 'griffAnlauf', dauer: a.anlauf.dauer, x, y, z });
  }

  function zupacken(k: Kontext, p: NonNullable<Alien['anlauf']>): void {
    const { welt } = k, a = welt.alien;
    a.anlauf = null;
    if (p.ding !== null) { (dingweise(p.ding) === 'heben' ? hebe : wehe)(k, p.ding); return; }
    const mensch = naechster(welt, p, ALIEN.griffWeite + EPS);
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
      bewegen(k, dt);
      a.griffPause = zaehle(a.griffPause, dt);
      // fangen.ts und pflicht.ts lassen los, wenn die Hand für diesen Takt schon dran war; die Pause zählt ab dem Entwischen.
      // Nicht, solange es weg ist: Die Pause wäre bis zur Rückkehr um und verriete bis dahin nur, dass jemand frei ist.
      for (const e of k.ereignisseSeit(gehoert)) if (e.art === 'entwischt' && !istWeg(welt)) a.griffPause = Math.max(a.griffPause, zaehle(e.um + ALIEN.entwischtPause - welt.zeit, 0));
      gehoert = k.letztesEreignis;
      if (a.greift !== drueckte) wartet = a.greift;
      drueckte = a.greift;
      if (!a.greift) {
        stelleAb(k);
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
