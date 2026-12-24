/**
 * Die Hand: folgen, zupacken, daneben greifen, abreißen, Wagen heben.
 *
 * Ablauf eines Griffs: Finger drückt → die Hand kommt an → im Umkreis ist der nächste Mensch gemeint, sonst die nächste Sache
 * → ANLAUF, für alle sichtbar, die Hand bleibt dabei über derselben Stelle → erst dann packt sie zu und nimmt, was JETZT dort
 * ist: zuerst einen Menschen, sonst das nächste Bauwerk oder den nächsten Wagen, sonst war es ein Fehlgriff. Ein Druck ist ein
 * Versuch. Loslassen im Anlauf bricht ab; bis er zu Ende gewesen wäre, beginnt kein neuer, sonst flackerte bei hektischem
 * Drücken ein Schatten nach dem anderen.
 *
 * Aktionen: keine; { art: 'hand' } hat runde.ts schon in alien.handZiel und alien.greift übersetzt.
 * Schreibt: alien.hand, anlauf, traegt, reisst, griffPause, fehlgriffBis, Bauwerk.wackelt (und entfernt Abgerissenes),
 *   Wagen.gehoben, den Ort der Ladung eines gehobenen Wagens.
 * Meldet: griffAnlauf, fehlgriff, gegriffen, bauwerkWackelt (einmal je Griff), bauwerkAbgerissen, teilAbgelegt.
 * Wer gepackt ist (zustand 'zappelt', alien.traegt), den führt ab da fangen.ts, auch beim Loslassen. Einen Wagen setzt die
 *   Hand selbst wieder ab. Ein Pappdach fängt den Griff ab: Darunter ist man verdeckt, und die Hand bekommt nur das Dach.
 * Geblendet lässt sie alles fallen und tut nichts. Zahlen: ALIEN, BAUWERK[...].abreissen, BAUEN.zurueck.
 */
import { BAUMASS, INNEN, RAND, griffHoehen, grundriss, hoeheAuf, klemme, obersteFlaeche } from './arena.js';
import { wirdGefuehrt } from './bewegung.js';
import { istGeblendet } from './sicht.js';
import type { Aktion, Bauwerk, Flaeche, Kontext, Mensch, Punkt, Punkt3, Rechteck, RegelteilFabrik, TeilArt, Teilsicht, Welt } from './typen.js';
import { beweglicheFlaechen, legeTeil, loesen, teilVon, verdecktIn } from './welt.js';
import { ALIEN, BAUEN, BAUWERK, MENSCH } from './werte.js';

const EPS = 1e-6;
/** Zählt eine Pause herunter; der Rest einer Rundung gilt als abgelaufen, sonst dauert sie einen Takt zu lang. */
export const zaehle = (rest: number, dt: number): number => (rest - dt < EPS ? 0 : rest - dt);
/** Ist seit `seit` so viel Zeit vergangen? */
export const istUm = (welt: Welt, seit: number, dauer: number): boolean => welt.zeit >= seit + dauer - EPS;

/** Kann die Hand gerade etwas Neues anfangen? Die Pausen prüft jeder selbst. */
export function handFrei(welt: Welt): boolean {
  const a = welt.alien;
  return !istGeblendet(welt) && !a.traegt && !a.reisst && !a.anlauf && !a.klopft && !a.schuettelt;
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

/** Feiner als der schmalste Rand, sonst übersähe die Hand den Sims. */
const SCHRITTWEITE = RAND.breite / 2;
function flaechenHoehe(p: Punkt, flaechen: readonly Flaeche[]): number {
  const f = obersteFlaeche(p.x, p.z, flaechen);
  return f ? hoeheAuf(f, p.x, p.z) : 0;
}

// ---------------------------------------------------------------- Was die Hand bekommt

const naechsterPunkt = (p: Punkt, r: Rechteck): Punkt => ({ x: klemme(p.x, r.x - r.b / 2, r.x + r.b / 2), z: klemme(p.z, r.z - r.t / 2, r.z + r.t / 2) });
export function abstandZu(p: Punkt, r: Rechteck): number {
  const n = naechsterPunkt(p, r);
  return Math.hypot(p.x - n.x, p.z - n.z);
}

/**
 * Bekommt eine Hand, die an der Stelle `p` zugreift, diese Figur in der Höhe? Wer hängt, gehört zu keiner Ebene: An ihm kommt die
 * Hand auf dem Weg nach unten vorbei, deshalb zählt für ihn nur, dass er nicht tiefer hängt, als sie reicht.
 */
export function reichtHinauf(f: Pick<Mensch, 'y' | 'klettertAn' | 'hochzug'>, p: Punkt, flaechen: readonly Flaeche[]): boolean {
  const hoehen = griffHoehen(p.x, p.z, flaechen);
  if (f.klettertAn !== null || f.hochzug) return f.y >= hoehen.at(-1)! - ALIEN.griffHoehe - EPS;
  return hoehen.some((h) => Math.abs(f.y - h) <= ALIEN.griffHoehe + EPS);
}
/** Eine Figur, die das Alien nicht sieht, darf auch das Zielen nicht verraten; deshalb fragen beide dasselbe. */
const greifbar = (welt: Welt, f: Mensch): boolean =>
  f.ort === 'arena' && f.imGlas === null && !wirdGefuehrt(f) && !f.verdeckt && welt.zeit >= f.unangreifbarBis;

type Sache = { art: 'bauwerk'; bauwerk: Bauwerk } | { art: 'wagen'; nr: number };
type Fund = Sache & { ort: Punkt; abstand: number; oben: number };

/** Das nächste Bauwerk oder der nächste Wagen, an den man von oben herankommt; liegen zwei übereinander, das obere. */
function naechsteSache(welt: Welt, flaechen: readonly Flaeche[], p: Punkt, weite: number): Fund | null {
  let beste: Fund | null = null;
  const pruefe = (sache: Sache, r: Rechteck, unten: number, oben: number, andere: readonly Flaeche[]): void => {
    const abstand = abstandZu(p, r);
    if (abstand > weite + EPS || (beste && (abstand > beste.abstand + EPS || (abstand > beste.abstand - EPS && oben <= beste.oben)))) return;
    // Die Mitte zählt: Der Fuß einer Leiter liegt genau an der Kante, zu der sie führt, und gälte dort als verdeckt.
    if (verdecktIn(welt, { x: r.x, y: unten, z: r.z }, andere)) return;
    const ort = naechsterPunkt(p, r);
    if (!griffHoehen(ort.x, ort.z, flaechen).some((h) => h >= unten - ALIEN.griffHoehe && h <= oben + ALIEN.griffHoehe)) return;
    beste = { ...sache, ort, abstand, oben };
  };
  for (const b of welt.bauwerke) {
    // Der Korb ist dort, wohin er geschwebt ist; alles andere reicht vom Fuß bis zu seiner Kante.
    const korb = b.art === 'ballonkorb', unten = b.ort.y + (korb ? b.hub : 0), oben = unten + BAUMASS[b.art].h + (korb ? 0 : b.ort.hoehe);
    pruefe({ art: 'bauwerk', bauwerk: b }, grundriss(b.art, b.ort), unten, oben, flaechen.filter((f) => f.bauwerk !== b.id));
  }
  welt.nachschub.zug.wagen.forEach((_, nr) => {
    // Ein gehobener Wagen steht nicht in der Liste.
    const f = flaechen.find((e) => e.id === `wagen-${nr}`);
    if (f) pruefe({ art: 'wagen', nr }, f, f.y - f.dicke, f.y, flaechen);
  });
  return beste;
}

/** Wohin der Griff geht: Trifft der Finger nur knapp daneben, ist der nächste Mensch gemeint, sonst die nächste Sache. */
function gemeint(welt: Welt, flaechen: readonly Flaeche[], p: Punkt): Punkt {
  let ort: Punkt | null = null, weite: number = ALIEN.umkreis;
  for (const f of welt.menschen) {
    const abstand = Math.max(0, Math.hypot(f.x - p.x, f.z - p.z) - MENSCH.radius);
    if (abstand > weite || !greifbar(welt, f) || !reichtHinauf(f, f, flaechen)) continue;
    ort = f;
    weite = abstand;
  }
  ort ??= naechsteSache(welt, flaechen, p, ALIEN.umkreis)?.ort ?? p;
  return { x: ort.x, z: ort.z };
}

// ---------------------------------------------------------------- Abreißen

/** Entfernt ein Bauwerk; ein Teil davon bleibt liegen. Auch klopfen.ts zerstört so ein Dach. */
export function reisseAb(k: Kontext, b: Bauwerk): void {
  const { welt } = k, r = grundriss(b.art, b.ort), y = b.ort.y + b.hub;
  welt.bauwerke = welt.bauwerke.filter((e) => e !== b);
  k.melde({ art: 'bauwerkAbgerissen', id: b.id, bauwerk: b.art, x: r.x, y, z: r.z });
  // Gleichmäßig aus der Liste gegriffen: So bleibt von jeder Art etwas, und das wertvollste Teil ist immer dabei.
  const alle = Object.entries(BAUWERK[b.art].teile).flatMap(([art, zahl]) => Array.from({ length: zahl }, () => art as TeilArt));
  const zurueck = Array.from({ length: Math.ceil(alle.length * BAUEN.zurueck) }, (_, i) => alle[Math.floor(i / BAUEN.zurueck)]!);
  zurueck.forEach((art, i) => {
    // Nebeneinander statt aufeinander, sonst sähe man nur eins.
    const quer = (i + 1) / (zurueck.length + 1) - 0.5, laengs = r.b >= r.t;
    const ort = { x: r.x + (laengs ? quer * r.b : 0), y, z: r.z + (laengs ? 0 : quer * r.t) };
    legeTeil(welt, art, ort);
    k.melde({ art: 'teilAbgelegt', teil: art, ...ort });
  });
}

// ---------------------------------------------------------------- Regelteil

export const alienHand: RegelteilFabrik = () => {
  let v: Punkt = { x: 0, z: 0 };
  let vHoch = 0;
  let drueckte = false;
  /** Der Finger drückt, aber die Hand ist noch unterwegs oder hat Pause. */
  let wartet = false;

  function bewegen(welt: Welt, flaechen: readonly Flaeche[], dt: number): void {
    const a = welt.alien;
    // Im Anlauf bleibt sie an der Stelle: Wer sieht, wohin sie greift, kann sich darauf verlassen.
    const fest = a.anlauf ?? a.klopft ?? (a.reisst || a.schuettelt || istGeblendet(welt) ? a.hand : null);
    const ziel = fest ?? a.handZiel, s = handSchritt(a.hand, v, ziel, dt);
    // Sie steigt vor der Kante, nicht erst darüber.
    const weg = Math.hypot(ziel.x - s.ort.x, ziel.z - s.ort.z), weit = Math.min(weg, ALIEN.handTempo * ALIEN.voraus);
    let hoehe = flaechenHoehe(s.ort, flaechen);
    for (let d = SCHRITTWEITE; d < weit + SCHRITTWEITE; d += SCHRITTWEITE) {
      const t = Math.min(d, weit) / (weg || 1);
      hoehe = Math.max(hoehe, flaechenHoehe({ x: s.ort.x + (ziel.x - s.ort.x) * t, z: s.ort.z + (ziel.z - s.ort.z) * t }, flaechen));
    }
    const h = handSchritt({ x: a.hand.y, z: 0 }, { x: vHoch, z: 0 }, { x: hoehe + ALIEN.schweben, z: 0 }, dt);
    vHoch = h.v.x;
    // Ist sie noch zu tief, wartet sie an der Kante, bis sie darüber hinwegkommt.
    const frei = h.ort.x >= flaechenHoehe(s.ort, flaechen) + ALIEN.luft;
    v = frei ? s.v : { x: 0, z: 0 };
    a.hand = { x: frei ? s.ort.x : a.hand.x, y: h.ort.x, z: frei ? s.ort.z : a.hand.z };
    // Der Zug ist vor der Hand dran; ohne das hinge die Ladung des gehobenen Wagens immer einen Takt hinterher.
    const ladung = a.traegt?.art === 'wagen' ? teilVon(welt, welt.nachschub.zug.wagen[a.traegt.nr]!.teil) : null;
    if (ladung) Object.assign(ladung, a.hand);
  }

  function hoerAufZuReissen(welt: Welt): void {
    const b = welt.bauwerke.find((e) => e.id === welt.alien.reisst?.bauwerk);
    if (b) b.wackelt = 0;
    welt.alien.reisst = null;
  }
  function setzeWagenAb(welt: Welt): void {
    const { traegt } = welt.alien;
    if (traegt?.art !== 'wagen') return;
    welt.nachschub.zug.wagen[traegt.nr]!.gehoben = false;
    welt.alien.traegt = null;
  }
  function lassAllesFallen(welt: Welt): void {
    hoerAufZuReissen(welt);
    setzeWagenAb(welt);
    // Wer noch 'zappelt', ohne dass ihn die Hand hat, den lässt fangen.ts fallen und nennt den Grund.
    welt.alien.traegt = null;
    welt.alien.anlauf = null;
    wartet = false;
  }

  function beginneAnlauf(k: Kontext, flaechen: readonly Flaeche[]): void {
    const { welt } = k, a = welt.alien, { x, z } = gemeint(welt, flaechen, a.handZiel);
    const unten = welt.menschen.filter((f) => greifbar(welt, f) && f.x === x && f.z === z).map((f) => f.y);
    // Der Schatten liegt auf der Fläche, auf der das Ziel steht, an der Wand also nicht oben auf dem Sims.
    const hoehen = griffHoehen(x, z, flaechen), y = unten.length ? hoehen.reduce((b, h) => (Math.abs(h - unten[0]!) < Math.abs(b - unten[0]!) ? h : b)) : hoehen[0]!;
    // Am besetzten Glas lauern soll sich nicht lohnen.
    const lauert = welt.glaeser.some((g) => g.insassen.length > 0 && Math.hypot(g.x - x, g.z - z) < ALIEN.lauerNaehe);
    a.anlauf = { x, y, z, seit: welt.zeit, dauer: lauert ? ALIEN.anlaufLauern : ALIEN.anlauf };
    k.melde({ art: 'griffAnlauf', dauer: a.anlauf.dauer, x, y, z });
  }

  function zupacken(k: Kontext, flaechen: readonly Flaeche[], p: Punkt3): void {
    const { welt } = k, a = welt.alien;
    a.anlauf = null;
    let mensch: Mensch | null = null, weite: number = ALIEN.griffWeite + EPS;
    for (const f of welt.menschen) {
      const d = Math.hypot(f.x - p.x, f.z - p.z);
      if (d > weite || !greifbar(welt, f) || !reichtHinauf(f, p, flaechen)) continue;
      mensch = f;
      weite = d;
    }
    if (mensch) {
      loesen(mensch);
      mensch.zustand = 'zappelt';
      a.traegt = { art: 'mensch', id: mensch.id, seit: welt.zeit };
      k.melde({ art: 'gegriffen', mensch: mensch.id, x: mensch.x, y: mensch.y, z: mensch.z });
      return;
    }
    const sache = naechsteSache(welt, flaechen, p, ALIEN.griffWeite);
    if (sache?.art === 'bauwerk') {
      a.reisst = { bauwerk: sache.bauwerk.id, seit: welt.zeit };
      k.melde({ art: 'bauwerkWackelt', id: sache.bauwerk.id, x: sache.ort.x, y: p.y, z: sache.ort.z });
    } else if (sache) {
      welt.nachschub.zug.wagen[sache.nr]!.gehoben = true;
      a.traegt = { art: 'wagen', nr: sache.nr, seit: welt.zeit };
    } else {
      a.griffPause = ALIEN.fehlgriffPause;
      a.fehlgriffBis = welt.zeit + ALIEN.fehlgriffPause;
      k.melde({ art: 'fehlgriff', x: p.x, y: p.y, z: p.z });
    }
  }

  function reissen(k: Kontext, dt: number): void {
    const { welt } = k, a = welt.alien, b = welt.bauwerke.find((e) => e.id === a.reisst?.bauwerk);
    // Losgelassen, oder es ist inzwischen von selbst weg (Korb am Ziel).
    if (!b || !a.greift) { hoerAufZuReissen(welt); return; }
    b.wackelt = Math.min(1, b.wackelt + dt / BAUWERK[b.art].abreissen);
    if (b.wackelt < 1 - EPS) return;
    reisseAb(k, b);
    a.reisst = null;
  }

  return {
    name: 'alien-hand',
    start(_k: Kontext): void {},
    schritt(k: Kontext, dt: number): void {
      const { welt } = k, a = welt.alien, flaechen = beweglicheFlaechen(welt);
      bewegen(welt, flaechen, dt);
      a.griffPause = zaehle(a.griffPause, dt);
      if (a.greift !== drueckte) wartet = a.greift;
      drueckte = a.greift;
      if (istGeblendet(welt)) { lassAllesFallen(welt); return; }
      if (a.reisst) { reissen(k, dt); return; }
      if (!a.greift) {
        setzeWagenAb(welt);
        if (!a.anlauf) return;
        a.griffPause = Math.max(a.griffPause, a.anlauf.seit + a.anlauf.dauer - welt.zeit);
        a.anlauf = null;
        return;
      }
      if (a.anlauf) {
        if (istUm(welt, a.anlauf.seit, a.anlauf.dauer)) zupacken(k, flaechen, a.anlauf);
        return;
      }
      const { x, z } = a.handZiel;
      if (!wartet || a.griffPause > 0 || !handFrei(welt) || Math.hypot(x - a.hand.x, z - a.hand.z) > ALIEN.angekommen) return;
      // Auf dem Schreibtisch gibt es nichts zu greifen, und ein Teil aus der Tasche wäre dort für alle verloren.
      if (x < INNEN.x0 || x > INNEN.x1 || z < INNEN.z0 || z > INNEN.z1) return;
      wartet = false;
      beginneAnlauf(k, flaechen);
    },
    handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
    // Alles, was man von der Hand sieht, steht schon in sicht.ts.
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
