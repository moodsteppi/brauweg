/**
 * Tragen, Ziehen, Stapeln und was Möbel von selbst tun.
 *
 * Aufgabe: Kleines trägt eine Figur, Mittleres zieht eine langsam, Schweres ziehen zwei (oder eine, wenn ein
 * Teppich darunter liegt; der rutscht dann mit). Ein Ball rollt weiter. Gezogenes folgt der Figur und stößt an
 * Wände, Möbel und Menschen.
 *
 * Aktionen: { art: 'halten', an: false } beendet das Ziehen. WAS der Knopf meint, entscheidet handeln-mensch.ts und
 *   ruft dafür die Handgriffe hier unten (nimm, legeAb, stapelt, deckeZu, packAn, schalte). Zwei Stellen, die das
 *   Ziel aussuchen, widersprächen sich genau dann, wenn zwei Möbel nebeneinanderstehen.
 * Schreibt: Moebel.x/y/z, zustand 'gezogen'/'verdeckt', gezogenVon, getragenVon, auf, verdecktVon, an, klingeltUm,
 *   rollt; Mensch.zieht, traegt. Die Figur selbst bewegt runde.ts (menschBewegen), das Tempo rechnet tempoVon().
 * Geräusche: ziehen (auf Teppich leiser), fallen, ball, wecker, fernseher über k.geraeusch.
 * Zahlen: MOEBEL, ZIEHEN, TRAGEN, NOTAUSGANG, BALL, WECKER, FENSTER, LAUT, LAERM.teppich.
 * Nicht hier: Greifen durch das Alien (alien-hand.ts), Turm (turm.ts), Rutschen beim Kippen (kippen.ts).
 *
 * Wie es gemeint ist:
 *  - Möbel und Ziehende bewegen sich als EIN starres Gespann. Stößt einer davon an, steht auf dieser Achse alles;
 *    deshalb zittert nichts, und niemand wird durch eine Wand gedrückt.
 *  - Zu zweit zählen beide Richtungen zusammen: Gegeneinander steht das Sofa, und zieht nur einer, geht es halb so
 *    schnell. Schneller als allein wird man zu zweit nicht, sonst stimmte die Vorhersage im Client nie.
 */
import { darfLaufen, verschieben } from './bewegung.js';
import {
  HAUS, grundflaeche, innenwaende, klemme, streckeTrifft, ueberlappen, umfeldFuer,
  type Grenzen, type Umfeld,
} from './haus.js';
import type { Aktion, Kontext, Mensch, MenschId, Moebel, Punkt, Rechteck, RegelteilFabrik, Viertel, Welt } from './typen.js';
import { loslassen, menschAnSitz, menschVon, moebelVon } from './welt.js';
import {
  BALL, FENSTER, LAERM, LAUT, MENSCH, MOEBEL, NOTAUSGANG, TRAGEN, TURM, WECKER, ZIEHEN,
} from './werte.js';

/** Rundung, die noch als Berühren gilt. */
const SPIEL = 1e-3;
const AM_BODEN = 0.05;

// ---------------------------------------------------------------- Abstände und Plätze

/** Der Punkt eines Rechtecks, der `p` am nächsten liegt; `p` selbst, wenn es darin liegt. */
export const randpunkt = (p: Punkt, r: Rechteck): Punkt =>
  ({ x: klemme(p.x, r.x - r.b / 2, r.x + r.b / 2), z: klemme(p.z, r.z - r.t / 2, r.z + r.t / 2) });
export const abstand = (p: Punkt, r: Rechteck): number => { const q = randpunkt(p, r); return Math.hypot(p.x - q.x, p.z - q.z); };
/** Trennt eine Zwischenwand die beiden Punkte? */
export const wandDazwischen = (welt: Welt, a: Punkt, b: Punkt): boolean => innenwaende(welt.zimmer).some((w) => streckeTrifft(a, b, w));

/** Flach auf dem Boden: Anderes steht darauf, statt anzustoßen. */
export const flach = (m: Moebel): boolean => MOEBEL[m.art].h < 0.1;
/** Auf dem Boden, im offenen Teil des Hauses und in niemandes Hand. */
export const stehtFrei = (welt: Welt, m: Moebel): boolean =>
  m.getragenVon === null && !m.inDerHand && m.x <= welt.zimmer * HAUS.zimmerBreite && welt.alien.prueft?.moebel !== m.id;
const amBoden = (welt: Welt, m: Moebel): boolean => stehtFrei(welt, m) && m.auf === null && m.y < AM_BODEN;
/** Liegt diese Decke gerade über etwas? */
export const liegtUeber = (welt: Welt, m: Moebel): Moebel | undefined => welt.moebel.find((n) => n.verdecktVon === m.id);
export const obenauf = (welt: Welt, m: Moebel): Moebel | undefined => welt.moebel.find((n) => n.auf === m.id);

/** Steht eine Figur hier frei? Rechnet mit abstand(), weil beruehrt() eine Mitte genau auf der Kante für frei hält. */
function hatPlatz(p: Punkt, u: Umfeld): boolean {
  const g = u.grenzen, r = MENSCH.radius - SPIEL;
  return p.x >= g.x0 + r && p.x <= g.x1 - r && p.z >= g.z0 + r && p.z <= g.z1 - r && !u.hindernisse.some((k) => abstand(p, k) < r);
}

/** Erreicht man von hier aus genug Boden? Eine Flutung in kleinen Kästchen, die aufhört, sobald es reicht. */
function hatLuft(p: Punkt, u: Umfeld): boolean {
  if (!hatPlatz(p, u)) return false;
  const { raster, flaeche } = NOTAUSGANG, genug = flaeche / (raster * raster);
  const gesehen = new Set(['0/0']), offen: [number, number][] = [[0, 0]];
  for (let i = 0; i < offen.length; i++) {
    if (offen.length >= genug) return true;
    const [a, b] = offen[i]!;
    for (const [c, d] of [[a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]] as const) {
      const name = `${c}/${d}`;
      if (gesehen.has(name)) continue;
      gesehen.add(name);
      if (hatPlatz({ x: p.x + c * raster, z: p.z + d * raster }, u)) offen.push([c, d]);
    }
  }
  return offen.length >= genug;
}

/** Punkte um einen Wunsch in wachsenden Ringen, zuerst der Wunsch selbst. */
function* ringe(um: Punkt, bis: number, schritt: number): Generator<Punkt> {
  yield um;
  for (let ring = schritt; ring <= bis; ring += schritt) {
    for (let i = 0; i < 16; i++) {
      const w = (i / 16) * Math.PI * 2;
      yield { x: um.x + Math.sin(w) * ring, z: um.z + Math.cos(w) * ring };
    }
  }
}

/** Der nächste Fleck, an dem eine Figur frei steht und auch wieder wegkommt; möglichst nicht hinter einer Wand. */
export function freierFleck(welt: Welt, wunsch: Punkt): Punkt | null {
  const u = umfeldFuer('haus', welt.zimmer, welt.moebel);
  let hinterWand: Punkt | null = null;
  for (const p of ringe(wunsch, welt.zimmer * HAUS.zimmerBreite, NOTAUSGANG.raster)) {
    if (!hatPlatz(p, u) || (hinterWand && wandDazwischen(welt, wunsch, p)) || !hatLuft(p, u)) continue;
    if (!wandDazwischen(welt, wunsch, p)) return p;
    hinterWand = p;
  }
  return hinterWand;
}

/** An einem noch geschlossenen Zimmer bleibt Platz für die Wand, die dort später steht. */
const stellGrenzen = (welt: Welt): Grenzen =>
  ({ x0: 0, x1: welt.zimmer * HAUS.zimmerBreite - (welt.zimmer < 3 ? HAUS.wandStaerke / 2 : 0), z0: 0, z1: HAUS.tiefe });
const quadrat = (f: Mensch): Rechteck => ({ x: f.x, z: f.z, b: 2 * MENSCH.radius, t: 2 * MENSCH.radius });
/** Wer auf dem Boden des Hauses steht und deshalb im Weg ist. */
const imWeg = (welt: Welt, f: Mensch): boolean =>
  f.ort === 'haus' && f.versteckIn === null && f.y < AM_BODEN && welt.wege.paket.insasse !== f.id
  && f.zustand !== 'gehoben' && f.zustand !== 'zappelt';

/** Kann dieses Möbel hier abgestellt werden? */
function stelltSich(welt: Welt, m: Moebel, p: Punkt): boolean {
  const g = stellGrenzen(welt), r = { ...grundflaeche(m), x: p.x, z: p.z };
  if (r.x - r.b / 2 < g.x0 - SPIEL || r.x + r.b / 2 > g.x1 + SPIEL || r.z - r.t / 2 < g.z0 - SPIEL || r.z + r.t / 2 > g.z1 + SPIEL) return false;
  if (innenwaende(welt.zimmer).some((w) => ueberlappen(r, w))) return false;
  if (flach(m)) return true;
  return !welt.moebel.some((n) => n !== m && !flach(n) && n.getragenVon === null && !n.inDerHand && n.y < AM_BODEN && ueberlappen(r, grundflaeche(n)))
    && !(MOEBEL[m.art].fest && welt.menschen.some((f) => imWeg(welt, f) && ueberlappen(r, quadrat(f))));
}
function freierStand(welt: Welt, m: Moebel, wunsch: Punkt, von: Punkt, bis: number): Punkt | null {
  const g = stellGrenzen(welt), { b, t } = grundflaeche(m);
  const drin = { x: klemme(wunsch.x, g.x0 + b / 2, g.x1 - b / 2), z: klemme(wunsch.z, g.z0 + t / 2, g.z1 - t / 2) };
  for (const p of ringe(drin, bis, TRAGEN.suchschritt)) if (stelltSich(welt, m, p) && !wandDazwischen(welt, von, p)) return p;
  return null;
}

// ---------------------------------------------------------------- Handgriffe

/** Nimmt etwas Kleines auf, auch die oberste Stufe eines Stapels oder die Decke von einem Möbel. */
export function nimm(welt: Welt, f: Mensch, m: Moebel): void {
  const darunter = liegtUeber(welt, m);
  if (darunter) deckeAb(darunter);
  Object.assign(m, { getragenVon: f.id, auf: null, zustand: 'normal', rollt: null, x: f.x, z: f.z, y: TRAGEN.hoehe });
  f.traegt = m.id;
}

const blickviertel = (winkel: number): Viertel => ((((Math.round(winkel / (Math.PI / 2)) % 4) + 4) % 4) as Viertel);

/** Das nächste Fenster in Reichweite, als Platz für einen Vorhang. */
function fensterBei(welt: Welt, f: Mensch): Punkt | undefined {
  return [
    ...FENSTER.hinten.map((x) => ({ x, z: FENSTER.abstand })), ...FENSTER.vorn.map((x) => ({ x, z: HAUS.tiefe - FENSTER.abstand })),
  ]
    .filter((p) => p.x < welt.zimmer * HAUS.zimmerBreite && Math.hypot(p.x - f.x, p.z - f.z) <= FENSTER.reichweite && !wandDazwischen(welt, f, p))
    .sort((a, b) => Math.hypot(a.x - f.x, a.z - f.z) - Math.hypot(b.x - f.x, b.z - f.z))[0];
}

/** Setzt Getragenes vor der Figur ab. false: Da ist nirgends Platz, sie behält es. */
export function legeAb(welt: Welt, f: Mensch): boolean {
  const m = moebelVon(welt, f.traegt);
  if (!m) return false;
  const fenster = m.art === 'vorhang' ? fensterBei(welt, f) : undefined;
  const viertel = fenster ? 0 : blickviertel(f.winkel);
  const sx = Math.sin(f.winkel), sz = Math.cos(f.winkel), r = grundflaeche({ ...m, viertel });
  const weit = MENSCH.radius + TRAGEN.spalt + (Math.abs(sx) * r.b + Math.abs(sz) * r.t) / 2;
  const platz = fenster ?? freierStand(welt, { ...m, viertel }, { x: f.x + sx * weit, z: f.z + sz * weit }, f, TRAGEN.suche);
  if (!platz) return false;
  Object.assign(m, platz, { viertel, y: 0, getragenVon: null });
  f.traegt = null;
  return true;
}

/** Lässt den getragenen Ball in Blickrichtung losrollen. */
export function rolleLos(welt: Welt, f: Mensch): boolean {
  const m = moebelVon(welt, f.traegt);
  if (!m || !legeAb(welt, f)) return false;
  m.rollt = { x: Math.sin(f.winkel) * BALL.wurf, z: Math.cos(f.winkel) * BALL.wurf };
  return true;
}

/** Das oberste Möbel eines Stapels und seine Höhe in Stufen. */
export function spitze(welt: Welt, unten: Moebel): { oben: Moebel; stufen: number } {
  let oben = unten, stufen = 1;
  for (let n = obenauf(welt, oben); n && stufen < TURM.stufen; n = obenauf(welt, oben)) { oben = n; stufen++; }
  return { oben, stufen };
}
export const kannTragen = (welt: Welt, unten: Moebel): boolean => {
  const { oben, stufen } = spitze(welt, unten);
  return amBoden(welt, unten) && MOEBEL[unten.art].stufe && MOEBEL[oben.art].stufe && stufen < TURM.stufen
    && unten.gezogenVon.length === 0 && unten.verdecktVon === null && !welt.menschen.some((f) => f.versteckIn === unten.id);
};
/** Stellt Getragenes oben auf den Stapel. Ob daraus ein Turm wird, erkennt turm.ts an Moebel.auf. */
export function stapelt(welt: Welt, f: Mensch, unten: Moebel): void {
  const m = moebelVon(welt, f.traegt)!, { oben } = spitze(welt, unten);
  Object.assign(m, { x: oben.x, z: oben.z, y: oben.y + MOEBEL[oben.art].h, auf: oben.id, getragenVon: null });
  f.traegt = null;
}

/** Worüber eine Decke passt: was fest am Boden steht, größer als ein Stuhl ist und nicht schon hoch wie ein Schrank. */
export const kannZudecken = (welt: Welt, m: Moebel): boolean =>
  amBoden(welt, m) && MOEBEL[m.art].fest && MOEBEL[m.art].gewicht !== 'klein' && MOEBEL[m.art].h < 1 && m.art !== 'kiste'
  && m.verdecktVon === null && m.gezogenVon.length === 0 && !obenauf(welt, m);
export function deckeZu(welt: Welt, f: Mensch, m: Moebel): void {
  const decke = moebelVon(welt, f.traegt)!;
  Object.assign(decke, { x: m.x, z: m.z, y: MOEBEL[m.art].h, viertel: m.viertel, getragenVon: null });
  Object.assign(m, { verdecktVon: decke.id, zustand: 'verdeckt' });
  f.traegt = null;
}
function deckeAb(m: Moebel): void {
  m.verdecktVon = null;
  if (m.zustand === 'verdeckt') m.zustand = 'normal';
}

/** Ein Stapel lässt sich nicht ziehen, er fiele um. */
export const kannZiehen = (welt: Welt, m: Moebel): boolean => amBoden(welt, m) && MOEBEL[m.art].gewicht !== 'klein' && !obenauf(welt, m);
export function packAn(f: Mensch, m: Moebel): void {
  f.zieht = m.id;
  if (!m.gezogenVon.includes(f.id)) m.gezogenVon.push(f.id);
  if (m.zustand === 'normal') m.zustand = 'gezogen';
  if (Math.hypot(m.x - f.x, m.z - f.z) > SPIEL) f.winkel = Math.atan2(m.x - f.x, m.z - f.z);
}
/** Der Teppich unter der Mitte eines Möbels. */
const teppichUnter = (welt: Welt, m: Moebel): Moebel | undefined => m.art === 'teppich' ? undefined
  : welt.moebel.find((n) => n.art === 'teppich' && amBoden(welt, n) && abstand(m, grundflaeche(n)) === 0);
/** Fehlt noch jemand, damit sich das hier bewegt? */
export const fehltHilfe = (welt: Welt, m: Moebel): boolean =>
  MOEBEL[m.art].gewicht === 'schwer' && !teppichUnter(welt, m) && m.gezogenVon.length < ZIEHEN.leuteSchwer;

/** Fernseher an und aus; der Wecker klingelt erst nach WECKER.vorlauf, damit man woanders sein kann. */
export function schalte(welt: Welt, m: Moebel): void {
  if (m.art === 'fernseher') m.an = !m.an;
  else if (laeuft(m)) { m.an = false; m.klingeltUm = null; } else m.klingeltUm = welt.zeit + WECKER.vorlauf;
}
export const laeuft = (m: Moebel): boolean => m.an || (m.klingeltUm ?? null) !== null;

// ---------------------------------------------------------------- Das Gespann

const tiefe = (a: Rechteck, b: Rechteck): number =>
  Math.min((a.b + b.b) / 2 - Math.abs(a.x - b.x), (a.t + b.t) / 2 - Math.abs(a.z - b.z));
/** Stößt es neu an? Wer schon ineinandersteckt (etwas fiel dazwischen), darf sich noch lösen, aber nicht tiefer hinein. */
const stoesst = (alt: Rechteck, neu: Rechteck, k: Rechteck): boolean =>
  ueberlappen(neu, k) && !(ueberlappen(alt, k) && tiefe(neu, k) <= tiefe(alt, k) + 1e-9);
/** Wie weit etwas über eine Grenze hinausragt. */
const ueberstand = (r: Rechteck, g: Grenzen): number =>
  Math.max(0, g.x0 - (r.x - r.b / 2), r.x + r.b / 2 - g.x1) + Math.max(0, g.z0 - (r.z - r.t / 2), r.z + r.t / 2 - g.z1);
const hinaus = (alt: Rechteck, neu: Rechteck, g: Grenzen): boolean => ueberstand(neu, g) > Math.max(1e-9, ueberstand(alt, g));

/** Schiebt Möbel und Ziehende gemeinsam, je Achse so weit es geht. Loses davor rutscht mit. Gibt den Weg zurück. */
function schiebeGespann(welt: Welt, m: Moebel, zieher: readonly { f: Mensch; griff: Punkt }[], dx: number, dz: number): Punkt {
  const u = umfeldFuer('haus', welt.zimmer, welt.moebel, m.id), waende = innenwaende(welt.zimmer), g = stellGrenzen(welt);
  const boden = flach(m);
  const andere = boden ? waende : u.hindernisse;
  const leute = boden ? [] : welt.menschen.filter((f) => imWeg(welt, f) && !zieher.some((q) => q.f === f));
  /** Kommt die Figur dem Möbel näher, als sie rund ist? Als Kreis: Ein Quadrat ließe die Möbelecke an ihr vorbei hinein.
   *  Ohne SPIEL: laufen() rückt sie jeden Takt wieder auf vollen Abstand, der Tisch schöbe sie so langsam vor sich her. */
  const drueckt = (alt: number, neu: number): boolean => neu < MENSCH.radius - 1e-6 && neu < alt - 1e-9;
  const lose = boden ? [] : welt.moebel.filter((n) => n !== m && !MOEBEL[n.art].fest && !flach(n) && n.art !== 'vorhang' && amBoden(welt, n));
  const verschoben = (r: Rechteck, x: number, z: number): Rechteck => ({ ...r, x: r.x + x, z: r.z + z });

  /** null: geht nicht. Sonst, was mitgeschoben wird. */
  const geht = (x: number, z: number): Moebel[] | null => {
    const alt = grundflaeche(m), neu = verschoben(alt, x, z);
    if (hinaus(alt, neu, g) || andere.some((k) => stoesst(alt, neu, k)) || leute.some((f) => drueckt(abstand(f, alt), abstand(f, neu)))) return null;
    for (const { griff } of zieher) {
      const hier = { x: m.x + griff.x, z: m.z + griff.z }, dort = { x: hier.x + x, z: hier.z + z };
      const eng = (p: Punkt): Rechteck => ({ ...p, b: 2 * MENSCH.radius, t: 2 * MENSCH.radius });
      if (hinaus(eng(hier), eng(dort), u.grenzen)) return null;
      if (u.hindernisse.some((k) => drueckt(abstand(hier, k), abstand(dort, k)))) return null;
    }
    const mit = lose.filter((n) => stoesst(alt, neu, grundflaeche(n)));
    // Loses schiebt Loses weiter; `mit` wächst dabei, während es durchlaufen wird.
    for (const n of mit) {
      const a = grundflaeche(n), b = verschoben(a, x, z);
      mit.push(...lose.filter((q) => !mit.includes(q) && stoesst(a, b, grundflaeche(q))));
    }
    const klemmt = mit.some((n) => {
      const a = grundflaeche(n), b = verschoben(a, x, z);
      return hinaus(a, b, g) || u.hindernisse.some((k) => stoesst(a, b, k));
    });
    return klemmt ? null : mit;
  };
  const achse = (x: number, z: number): number => {
    let teil = 1, mit = geht(x, z);
    if (!mit) {
      // Bis an das Hindernis heran, statt einen Schritt davor stehen zu bleiben.
      let zuviel = 1;
      teil = 0;
      for (let i = 0; i < 6; i++) {
        const mitte = (teil + zuviel) / 2, versuch = geht(x * mitte, z * mitte);
        if (versuch) { teil = mitte; mit = versuch; } else zuviel = mitte;
      }
    }
    for (const n of mit ?? []) { n.x += x * teil; n.z += z * teil; }
    m.x += x * teil;
    m.z += z * teil;
    return teil;
  };
  return { x: dx === 0 ? 0 : dx * achse(dx, 0), z: dz === 0 ? 0 : dz * achse(0, dz) };
}

// ---------------------------------------------------------------- Regelteil

/** Eine Ziehende: wo sie angefasst hat und wohin sie in diesem Takt will. */
interface Zug { f: Mensch; griff: Punkt; will: Punkt }

export const moebel: RegelteilFabrik = () => {
  /** Wo jede Figur angefasst hat, von der Mitte des Möbels aus, und wo das Möbel zuletzt stand. */
  const griffe = new Map<MenschId, { moebel: number; griff: Punkt; ort: Punkt }>();
  /** Wo jede Figur am Ende des vorigen Takts stand. Dort hat sie angefasst, nicht erst nach dem ersten Schritt. */
  const zuletzt = new Map<MenschId, Punkt>();
  const gezogenerWeg = new Map<number, number>();
  const naechsterTon = new Map<number, number>();
  const eingesperrtSeit = new Map<MenschId, number>();
  let getragen = new Set<number>();

  /**
   * Liest aus dem Schritt jeder Ziehenden ab, wohin sie will, und stellt sie an ihren Griff zurück. Für alle Möbel,
   * bevor sich eines bewegt: Sonst weicht das erste einer Figur aus, die dort am Ende gar nicht steht.
   */
  function griffeLesen(welt: Welt, m: Moebel): Zug[] {
    const zieher = m.gezogenVon.map((id) => menschVon(welt, id)).filter((f) => f !== undefined).map((f) => {
      let g = griffe.get(f.id);
      const neu = !g || g.moebel !== m.id || Math.hypot(g.ort.x - m.x, g.ort.z - m.z) > 1e-6
        || Math.hypot(f.x - m.x - g.griff.x, f.z - m.z - g.griff.z) > ZIEHEN.sprung;
      if (!g || neu) {
        const stand = zuletzt.get(f.id), von = stand && Math.hypot(f.x - stand.x, f.z - stand.z) <= ZIEHEN.sprung ? stand : f;
        griffe.set(f.id, g = { moebel: m.id, griff: { x: von.x - m.x, z: von.z - m.z }, ort: { x: m.x, z: m.z } });
      }
      return { f, griff: g.griff, will: { x: f.x - m.x - g.griff.x, z: f.z - m.z - g.griff.z } };
    });
    for (const { f, griff } of zieher) { f.x = m.x + griff.x; f.z = m.z + griff.z; }
    return zieher;
  }

  function ziehen(k: Kontext, m: Moebel, zieher: readonly Zug[], dt: number): void {
    const { welt } = k;
    const teppich = teppichUnter(welt, m);
    const noetig = MOEBEL[m.art].gewicht === 'schwer' && !teppich ? ZIEHEN.leuteSchwer : 1;
    let dx = 0, dz = 0;
    if (zieher.length >= noetig) for (const { will } of zieher) { dx += will.x / noetig; dz += will.z / noetig; }
    const zuViel = Math.hypot(dx, dz) / Math.max(1e-9, ...zieher.map(({ will }) => Math.hypot(will.x, will.z)));
    if (zuViel > 1) { dx /= zuViel; dz /= zuViel; }

    const weg = schiebeGespann(welt, m, zieher, dx, dz), weit = Math.hypot(weg.x, weg.z);
    for (const { f, griff } of zieher) {
      f.x = m.x + griff.x;
      f.z = m.z + griff.z;
      f.tempo = weit / dt;
      griffe.get(f.id)!.ort = { x: m.x, z: m.z };
    }
    if (weit === 0) return;
    if (teppich && teppich.gezogenVon.length === 0) {
      Object.assign(teppich, verschieben(grundflaeche(teppich), weg.x, weg.z, { grenzen: stellGrenzen(welt), hindernisse: innenwaende(welt.zimmer) }));
    }
    const bisher = (gezogenerWeg.get(m.id) ?? 0) + weit;
    gezogenerWeg.set(m.id, bisher % ZIEHEN.laermWeg);
    if (bisher < ZIEHEN.laermWeg) return;
    const leiser = teppich || m.art === 'teppich' ? LAERM.teppich : 1;
    k.geraeusch('ziehen', m.x, m.z, LAUT.ziehen[MOEBEL[m.art].gewicht] * leiser, zieher[0]?.f.id);
  }

  function rollen(k: Kontext, m: Moebel, dt: number): void {
    const { welt } = k;
    const treter = welt.menschen.find((f) => imWeg(welt, f) && f.tempo > 0 && f.zieht === null && abstand(f, grundflaeche(m)) < MENSCH.radius);
    if (treter) {
      const d = Math.hypot(m.x - treter.x, m.z - treter.z), v = treter.tempo * BALL.tritt;
      m.rollt = d > SPIEL ? { x: ((m.x - treter.x) / d) * v, z: ((m.z - treter.z) / d) * v } : { x: Math.sin(treter.winkel) * v, z: Math.cos(treter.winkel) * v };
    }
    const v = m.rollt;
    if (!v) return;
    const tempo = Math.hypot(v.x, v.z);
    // Auch Loses hält ihn auf, sonst läge er in der Pappfigur. Worin er schon steckt, das zählt nicht: Sonst käme er nie heraus.
    const hier = grundflaeche(m), hindernisse = [
      ...innenwaende(welt.zimmer), ...welt.moebel.filter((n) => n !== m && !flach(n) && amBoden(welt, n)).map((n) => grundflaeche(n)),
    ].filter((h) => !ueberlappen(hier, h)).map((h) => ({ h: 1, ...h }));
    const p = verschieben(hier, v.x * dt, v.z * dt, { grenzen: stellGrenzen(welt), hindernisse });
    const prallX = Math.abs(p.x - m.x - v.x * dt) > SPIEL, prallZ = Math.abs(p.z - m.z - v.z * dt) > SPIEL;
    m.x = p.x;
    m.z = p.z;
    const rest = Math.max(0, tempo - BALL.bremse * dt) / tempo;
    m.rollt = rest === 0 ? null : { x: v.x * rest * (prallX ? -BALL.abprall : 1), z: v.z * rest * (prallZ ? -BALL.abprall : 1) };
    if (prallX || prallZ) k.geraeusch('ball', m.x, m.z, LAUT.ball * Math.min(1, tempo / BALL.wurf));
  }

  function toenen(k: Kontext, m: Moebel): void {
    const { zeit } = k.welt;
    // Hat das Alien es in der Hand, schaltet es das Ding ab.
    if (m.inDerHand) { m.an = false; m.klingeltUm = null; return; }
    if (m.art === 'wecker' && (m.klingeltUm ?? null) !== null) {
      m.an = zeit >= m.klingeltUm!;
      if (zeit >= m.klingeltUm! + WECKER.dauer) { m.an = false; m.klingeltUm = null; }
    }
    if (!m.an) { naechsterTon.delete(m.id); return; }
    if (zeit < (naechsterTon.get(m.id) ?? 0) - 1e-9) return;
    const wecker = m.art === 'wecker';
    naechsterTon.set(m.id, zeit + (wecker ? WECKER.takt : LAUT.fernsehTakt));
    k.geraeusch(wecker ? 'wecker' : 'fernseher', m.x, m.z, wecker ? LAUT.wecker : LAUT.fernseher);
  }

  /** Getragenes folgt. Was eben noch getragen wurde und jetzt am Boden liegt, macht ein Geräusch und steht nirgends darin. */
  function tragen(k: Kontext): void {
    const { welt } = k, jetzt = new Set<number>();
    for (const m of welt.moebel) {
      const f = m.getragenVon === null ? undefined : menschVon(welt, m.getragenVon);
      if (f) {
        jetzt.add(m.id);
        Object.assign(m, { x: f.x, z: f.z, y: TRAGEN.hoehe });
      } else if (getragen.has(m.id) && !m.inDerHand) {
        if (m.auf !== null) k.geraeusch('fallen', m.x, m.z, LAUT.stapeln);
        else if (!liegtUeber(welt, m)) {
          // loslassen() in welt.ts legt es der Figur vor die Füße, auch mitten in ein Möbel.
          if (m.art !== 'vorhang' && !stelltSich(welt, m, m)) Object.assign(m, freierStand(welt, m, m, m, welt.zimmer * HAUS.zimmerBreite) ?? {});
          if (!flach(m)) k.geraeusch('fallen', m.x, m.z, LAUT.absetzen);
        }
      }
    }
    getragen = jetzt;
  }

  /** Decke und Versteckte gehen mit; eine Decke, die nicht mehr darüber liegt, verdeckt auch nichts. */
  function decken(welt: Welt): void {
    for (const m of welt.moebel) {
      if (m.verdecktVon !== null) {
        const decke = moebelVon(welt, m.verdecktVon);
        if (!decke || decke.inDerHand || decke.getragenVon !== null) deckeAb(m);
        else {
          Object.assign(decke, { x: m.x, z: m.z, y: m.y + MOEBEL[m.art].h });
          if (m.zustand === 'normal') m.zustand = 'verdeckt';
        }
      }
      for (const f of welt.menschen) if (f.versteckIn === m.id && f.zustand === 'versteckt') { f.x = m.x; f.z = m.z; }
    }
  }

  /** Von Möbeln eingeschlossen: Nach einer Sekunde schlüpft die Figur heraus. */
  function notausgang(welt: Welt): void {
    if (welt.takt % NOTAUSGANG.alleTakte !== 0) return;
    const u = umfeldFuer('haus', welt.zimmer, welt.moebel);
    for (const f of welt.menschen) {
      const betroffen = imWeg(welt, f) && darfLaufen(f) && welt.alien.kippt === null;
      if (!betroffen || hatLuft(f, u)) { eingesperrtSeit.delete(f.id); continue; }
      const seit = eingesperrtSeit.get(f.id);
      if (seit === undefined) { eingesperrtSeit.set(f.id, welt.zeit); continue; }
      // Wer sich gerade selbst freizieht, darf das; die Uhr läuft trotzdem weiter.
      if (welt.zeit - seit < NOTAUSGANG.dauer - 1e-9 || f.zieht !== null) continue;
      Object.assign(f, freierFleck(welt, f) ?? {});
      eingesperrtSeit.delete(f.id);
    }
  }

  return {
    name: 'moebel',
    start() {},
    schritt(k, dt) {
      const { welt } = k;
      for (const f of welt.menschen) {
        if (f.zieht === null) { griffe.delete(f.id); continue; }
        const m = moebelVon(welt, f.zieht);
        if (!m || !f.haelt || f.ort !== 'haus' || !darfLaufen(f) || !m.gezogenVon.includes(f.id) || !kannZiehen(welt, m)) {
          loslassen(welt, f);
          griffe.delete(f.id);
        }
      }
      const zuege = welt.moebel.filter((m) => m.gezogenVon.length).map((m) => ({ m, zieher: griffeLesen(welt, m) }));
      for (const { m, zieher } of zuege) ziehen(k, m, zieher, dt);
      for (const m of welt.moebel) {
        if (m.art === 'ball' && amBoden(welt, m)) rollen(k, m, dt);
        if (m.art === 'wecker' || m.art === 'fernseher') toenen(k, m);
      }
      tragen(k);
      decken(welt);
      notausgang(welt);
      for (const f of welt.menschen) zuletzt.set(f.id, { x: f.x, z: f.z });
    },
    handeln({ welt }, sitz, aktion: Aktion) {
      const f = menschAnSitz(welt, sitz);
      if (!f || f.zieht === null || aktion.art !== 'halten' || aktion.an) return false;
      loslassen(welt, f);
      return true;
    },
    sicht({ welt }) {
      const gestellt = welt.moebel.filter((m) => (m.klingeltUm ?? null) !== null && !m.an);
      if (gestellt.length === 0) return null;
      // Nur für Menschen: Ein tickender Wecker wäre sonst angekündigt.
      return { nurMenschen: { wecker: gestellt.map((m) => ({ moebel: m.id, rest: Math.round((m.klingeltUm! - welt.zeit) * 10) / 10 })) } };
    },
  };
};
