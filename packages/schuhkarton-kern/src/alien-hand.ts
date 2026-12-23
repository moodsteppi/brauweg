/**
 * Die Hand des Alien an Möbeln und Wänden.
 *
 * Aufgabe: Die Hand mit Trägheit führen; Möbel und Decken greifen, umsetzen und absetzen; eine Wand abheben
 * und wieder einsetzen. Das Haus dreht runde.ts selbst (nur Ansicht, die Welt dreht sich nicht).
 *
 * Ablauf eines Griffs: Finger drückt → Hand und Blick kommen an → das Nächste im Umkreis ist gemeint → ANLAUF,
 * für alle sichtbar, die Hand bleibt dabei über derselben Stelle → erst dann packt sie zu. Loslassen im Anlauf
 * bricht ab. Ein Druck ist ein Versuch.
 *
 * Liest: alien.handZiel, alien.greift (Finger drückt; im Schlaf und beim Wegschauen immer falsch).
 * Aktion: { art: 'wand', wand, hoch }. Bewegt wird mit nachziehen() aus bewegung.ts und ALIEN.wandTempo.
 * Schreibt: alien.hand, alien.anlauf, alien.haelt (nur Art 'moebel'), alien.waende, Moebel.x/y/z, inDerHand;
 *   nimmt sie eine Decke weg, verdecktVon des Möbels darunter. Vor dem Greifen gezogener Möbel: loslassen().
 * Geräusche: fallen. Zahlen: ALIEN, GRIFF, MOEBEL.
 * Nicht hier: Menschen hochheben (hochheben.ts schließt den Anlauf auf einen Menschen ab), Prüfen (pruefen.ts),
 *   Geschenke (geschenke.ts), Becher (tischflucht.ts).
 *
 * Die Platzsuche am Ende benutzen auch hochheben.ts, pruefen.ts und kippen.ts.
 */
import { sichtVersperrt } from './alien-blick.js';
import { alienWach, nachziehen } from './bewegung.js';
import { HAUS, beruehrt, grundflaeche, innenwaende, klemme, ueberlappen, umfeldFuer, type Grenzen } from './haus.js';
import type {
  Aktion, Anlauf, Gewicht, Kontext, Mensch, Moebel, Punkt, Punkt3, Rechteck, RegelteilFabrik, Teilsicht, Wand, Welt,
} from './typen.js';
import { ALIEN, GRIFF, MENSCH, MOEBEL } from './werte.js';
import { freierPlatz, loslassen, moebelVon, stehendePappe, type Gestalt } from './welt.js';

const WAENDE: readonly Wand[] = ['vorn', 'links', 'rechts'];

// ---------------------------------------------------------------- Bewegung

/**
 * Ein Takt der Hand: Sie beschleunigt und bremst mit `kraft`, wird nie schneller als `tempo` und kommt genau
 * auf dem Ziel zur Ruhe, statt darüber hinauszuschwingen.
 */
export function handSchritt(hand: Punkt3, v: Punkt3, ziel: Punkt3, tempo: number, kraft: number, dt: number): { hand: Punkt3; v: Punkt3 } {
  const dx = ziel.x - hand.x, dy = ziel.y - hand.y, dz = ziel.z - hand.z;
  const d = Math.hypot(dx, dy, dz);
  if (d < 2e-3 && Math.hypot(v.x, v.y, v.z) <= kraft * dt) return { hand: { ...ziel }, v: { x: 0, y: 0, z: 0 } };
  // Größtes Tempo, bei dem dieser Takt samt Bremsweg noch bis zum Ziel reicht: v·dt + v²/2a = d.
  const soll = Math.min(tempo, kraft * (Math.sqrt(dt * dt + (2 * d) / kraft) - dt));
  const f = d > 0 ? soll / d : 0;
  const ax = dx * f - v.x, ay = dy * f - v.y, az = dz * f - v.z;
  const a = Math.hypot(ax, ay, az), g = a > kraft * dt ? (kraft * dt) / a : 1;
  const neu = { x: v.x + ax * g, y: v.y + ay * g, z: v.z + az * g };
  return { hand: { x: hand.x + neu.x * dt, y: hand.y + neu.y * dt, z: hand.z + neu.z * dt }, v: neu };
}

/** Kann die Hand jetzt etwas Neues anfangen? Beim Kippen hält sie das ganze Haus. */
export function handFrei(welt: Welt): boolean {
  const a = welt.alien;
  return alienWach(welt) && a.haelt === null && a.prueft === null && !a.anlauf && a.becher === null
    && a.kippt === null && a.neigung === 0;
}

/** Beginnt den sichtbaren Anlauf. Zugepackt wird erst, wenn anlaufReif() wahr ist. */
export function beginneAnlauf(welt: Welt, art: Anlauf['art'], id: number, ort: Punkt, wand: Wand | null = null): void {
  welt.alien.anlauf = { art, id, wand, x: ort.x, z: ort.z, seit: welt.zeit };
}

/** Zeit abgelaufen UND Hand angekommen: Aus der Ferne greift sie nie. */
export function anlaufReif(welt: Welt, art: Anlauf['art']): boolean {
  const { anlauf, hand } = welt.alien;
  return !!anlauf && anlauf.art === art && welt.zeit >= anlauf.seit + GRIFF.anlauf - 1e-9
    && Math.hypot(hand.x - anlauf.x, hand.z - anlauf.z) <= GRIFF.angekommen;
}

// ---------------------------------------------------------------- Was gemeint ist

export function abstandZurFlaeche(p: Punkt, r: Rechteck): number {
  return Math.hypot(Math.max(0, Math.abs(p.x - r.x) - r.b / 2), Math.max(0, Math.abs(p.z - r.z) - r.t / 2));
}

/** Das oberste Möbel des Stapels, zu dem dieses gehört. */
function oberstes(welt: Welt, m: Moebel): Moebel {
  let oben = m;
  // Begrenzt, damit ein Fehler im Stapel (zwei Möbel aufeinander im Kreis) den Takt nicht anhält.
  for (let i = 0; i < welt.moebel.length; i++) {
    const naechstes = welt.moebel.find((n) => n.auf === oben.id && n.id !== m.id);
    if (!naechstes) break;
    oben = naechstes;
  }
  return oben;
}

/**
 * Was die Hand einfach so nehmen darf. Schweres, Verstecke und Teppiche nicht: Sonst sähe das Alien ohne
 * Prüfung nach, ob etwas darunter ist, und das Prüfen hätte keinen Preis mehr.
 */
const greifbar = (m: Moebel): boolean =>
  MOEBEL[m.art].gewicht !== 'schwer' && !MOEBEL[m.art].versteck && m.art !== 'teppich';

/** Im offenen Teil des Hauses und nicht gerade unterwegs. */
export const stehtImHaus = (welt: Welt, m: Moebel): boolean =>
  m.getragenVon === null && !m.inDerHand && m.x <= welt.zimmer * HAUS.zimmerBreite;

const imBlick = (welt: Welt, f: Gestalt): boolean =>
  Math.hypot(f.x - welt.alien.blick.x, f.z - welt.alien.blick.z) <= welt.alien.scharfRadius && !sichtVersperrt(welt, f);

/** Kann das Alien diese Figur überhaupt meinen? Eine, die es nicht sieht, darf der Griff nicht verraten. */
export function greifbarerMensch(welt: Welt, f: Mensch): boolean {
  const a = welt.alien;
  return f.ort === 'haus' && f.versteckIn === null && welt.wege.paket.insasse !== f.id && !a.gehobenHeute.includes(f.id)
    && imBlick(welt, f);
}

/** Das Nächste im Umkreis des Fingers. Neben einem Möbel ist eher der Mensch gemeint. */
function gemeint(welt: Welt, p: Punkt): { art: 'moebel' | 'mensch'; id: number; ort: Punkt } | null {
  let beste: { art: 'moebel' | 'mensch'; id: number; ort: Punkt } | null = null;
  let weite: number = GRIFF.umkreis;
  for (const m of welt.moebel) {
    if (!stehtImHaus(welt, m)) continue;
    const abstand = abstandZurFlaeche(p, grundflaeche(m));
    if (abstand >= weite) continue;
    // Liegt eine Decke darüber, greift die Hand zuerst die Decke, auch über einem schweren Bett.
    const griff = moebelVon(welt, m.verdecktVon) ?? oberstes(welt, m);
    // Eine stehende Pappfigur gilt der Hand als Mensch, sie kommt unten dran.
    if (!greifbar(griff) || griff.art === 'pappfigur') continue;
    beste = { art: 'moebel', id: griff.id, ort: { x: griff.x, z: griff.z } };
    weite = abstand;
  }
  weite = beste ? Math.min(GRIFF.umkreis, weite + GRIFF.vorzugMensch) : GRIFF.umkreis;
  for (const f of welt.menschen) {
    const abstand = Math.max(0, Math.hypot(f.x - p.x, f.z - p.z) - MENSCH.radius);
    if (abstand > weite || !greifbarerMensch(welt, f)) continue;
    beste = { art: 'mensch', id: f.id, ort: { x: f.x, z: f.z } };
    weite = abstand;
  }
  // Dieselben Bedingungen und Maße wie beim Menschen. Sonst verriete schon der Griff, was aus Pappe ist.
  for (const g of stehendePappe(welt)) {
    const abstand = Math.max(0, Math.hypot(g.x - p.x, g.z - p.z) - MENSCH.radius);
    if (abstand > weite || !imBlick(welt, g)) continue;
    beste = { art: 'moebel', id: g.moebel, ort: { x: g.x, z: g.z } };
    weite = abstand;
  }
  return beste;
}

// ---------------------------------------------------------------- Freier Platz

/** Flach auf dem Boden: Anderes steht darauf, statt anzustoßen. */
const flach = (m: Moebel): boolean => MOEBEL[m.art].h < 0.1;

/** Wo Möbel stehen dürfen. An einem noch geschlossenen Zimmer bleibt Platz für die Wand, die dort später steht. */
export function stellGrenzen(welt: Welt): Grenzen {
  const x1 = welt.zimmer * HAUS.zimmerBreite - (welt.zimmer < 3 ? HAUS.wandStaerke / 2 : 0);
  return { x0: 0, x1, z0: 0, z1: HAUS.tiefe };
}

/**
 * Alles, woran dieses Möbel stößt. Anders als bei Figuren zählen auch Ball, Wecker oder Pappfigur: Ein
 * Schrank darf nicht IN einem Ball stehen, auch wenn eine Figur an ihm vorbeikommt.
 */
export function imWegFuer(welt: Welt, m: Moebel): Rechteck[] {
  const waende = innenwaende(welt.zimmer);
  if (flach(m)) return waende;
  return [...waende, ...welt.moebel
    .filter((n) => n.id !== m.id && !flach(n) && stehtImHaus(welt, n) && n.auf === null && n.y < 0.05)
    .map((n) => grundflaeche(n))];
}

/** Der freie Stand für ein Möbel, der dem Wunsch am nächsten liegt. null: Im ganzen Haus ist keiner. */
export function freierStand(welt: Welt, m: Moebel, wunsch: Punkt): Punkt | null {
  const g = stellGrenzen(welt), { b, t } = grundflaeche(m), stoss = imWegFuer(welt, m);
  const x0 = g.x0 + b / 2, x1 = g.x1 - b / 2, z0 = g.z0 + t / 2, z1 = g.z1 - t / 2;
  const frei = (x: number, z: number): boolean => !stoss.some((k) => ueberlappen({ x, z, b, t }, k));
  const w = { x: klemme(wunsch.x, x0, x1), z: klemme(wunsch.z, z0, z1) };
  if (frei(w.x, w.z)) return w;
  // Liegt ein freier Platz irgendwo, dann auch einer an einer Kante: in x oder z bündig an einem Hindernis,
  // am Rand oder auf Höhe des Wunsches. So findet die Suche auch genau passende Lücken.
  const xs = new Set([w.x, x0, x1]), zs = new Set([w.z, z0, z1]);
  for (const k of stoss) {
    for (const x of [k.x - (k.b + b) / 2, k.x + (k.b + b) / 2]) if (x >= x0 && x <= x1) xs.add(x);
    for (const z of [k.z - (k.t + t) / 2, k.z + (k.t + t) / 2]) if (z >= z0 && z <= z1) zs.add(z);
  }
  let bester: Punkt | null = null, weite = Infinity;
  for (const x of xs) for (const z of zs) {
    const d = Math.hypot(x - w.x, z - w.z);
    if (d < weite - 1e-9 && frei(x, z)) { bester = { x, z }; weite = d; }
  }
  return bester;
}

/** Steht diese Figur in einer Wand oder einem Möbel? */
export function stecktFest(welt: Welt, p: Punkt): boolean {
  const { grenzen: g, hindernisse } = umfeldFuer('haus', welt.zimmer, welt.moebel);
  const r = MENSCH.radius - 1e-6;
  return p.x < g.x0 + r || p.x > g.x1 - r || p.z < g.z0 + r || p.z > g.z1 - r || hindernisse.some((k) => beruehrt(p.x, p.z, MENSCH.radius, k));
}

/** Wie freierPlatz() in welt.ts, sagt aber mit null, wenn im ganzen Haus nichts frei ist. */
export function sichererPlatz(welt: Welt, wunsch: Punkt): Punkt | null {
  const nah = freierPlatz(welt, 'haus', wunsch);
  return stecktFest(welt, nah) ? null : nah;
}

/** Wem gerade ein Möbel auf den Kopf gestellt wurde, der steht danach daneben. */
export function menschenFreistellen(welt: Welt): void {
  for (const f of welt.menschen) {
    // Wer klettert, steckt mit Absicht im Turm; wer hängt oder versteckt ist, steht nirgends.
    if (f.ort !== 'haus' || f.versteckIn !== null || f.y > 0.05 || f.zustand === 'klettert' || welt.wege.paket.insasse === f.id) continue;
    if (welt.alien.haelt?.art === 'mensch' && welt.alien.haelt.id === f.id) continue;
    if (!stecktFest(welt, f)) continue;
    const p = sichererPlatz(welt, f);
    if (p) { f.x = p.x; f.z = p.z; }
  }
}

/** Holt eine versteckte Figur heraus und stellt sie daneben. */
export function kommtHervor(welt: Welt, f: Mensch): void {
  f.versteckIn = null;
  if (welt.wege.paket.insasse === f.id) welt.wege.paket.insasse = null;
  f.zustand = 'steht';
  f.zustandBis = 0;
  f.y = 0;
  const p = sichererPlatz(welt, f);
  if (p) { f.x = p.x; f.z = p.z; }
}

/** Nimmt die Decke von allem, was darunter liegt. Wer nur dank der Decke verborgen war, steht nun da. */
export function deckeWeg(welt: Welt, decke: Moebel): void {
  for (const m of welt.moebel) {
    if (m.verdecktVon !== decke.id) continue;
    m.verdecktVon = null;
    if (m.zustand === 'verdeckt') m.zustand = 'normal';
    if (!MOEBEL[m.art].versteck) for (const f of welt.menschen) if (f.versteckIn === m.id) kommtHervor(welt, f);
  }
  for (const f of welt.menschen) if (f.versteckIn === decke.id) kommtHervor(welt, f);
}

// ---------------------------------------------------------------- Regelteil

export const alienHand: RegelteilFabrik = () => {
  let v: Punkt3 = { x: 0, y: 0, z: 0 };
  let letzte: Punkt3 | null = null;
  let drueckte = false;
  /** Der Finger drückt, aber die Hand ist noch unterwegs. */
  let wartet = false;
  const hoch: Record<Wand, boolean> = { vorn: false, links: false, rechts: false };

  const wandMitte = (welt: Welt, wand: Wand): Punkt => {
    const b = welt.zimmer * HAUS.zimmerBreite;
    return wand === 'vorn' ? { x: b / 2, z: HAUS.tiefe } : { x: wand === 'links' ? 0 : b, z: HAUS.tiefe / 2 };
  };

  /** Mit so viel vom vollen Tempo bewegt sich die Hand, je nachdem, was sie trägt. */
  const last = (welt: Welt): number => {
    const h = welt.alien.haelt;
    if (h?.art === 'mensch') return GRIFF.last.mensch;
    const m = h?.art === 'moebel' ? moebelVon(welt, h.id) : undefined;
    return m ? GRIFF.last[MOEBEL[m.art].gewicht] : 1;
  };

  function bewegen(welt: Welt, dt: number): void {
    const a = welt.alien;
    // Schlafend steht sie. Weiter weg, als ein Takt erlaubt: Jemand anders hat sie versetzt, das gilt.
    const versetzt = !letzte || Math.hypot(a.hand.x - letzte.x, a.hand.y - letzte.y, a.hand.z - letzte.z) > ALIEN.handTempo * dt + 1e-6;
    if (versetzt || !letzte || !alienWach(welt)) { letzte = { ...a.hand }; v = { x: 0, y: 0, z: 0 }; return; }
    let ziel: Punkt3 = a.handZiel;
    const geprueft = a.prueft ? moebelVon(welt, a.prueft.moebel) : undefined;
    // In Anlauf und Prüfung bleibt sie an der Stelle: Wer sieht, wohin sie greift, kann sich darauf verlassen.
    if (a.anlauf) ziel = { x: a.anlauf.x, y: a.anlauf.art === 'wand' ? HAUS.wandHoehe : GRIFF.hoehe, z: a.anlauf.z };
    else if (geprueft) ziel = { x: geprueft.x, y: GRIFF.hoehe + geprueft.y, z: geprueft.z };
    ({ hand: a.hand, v } = handSchritt(letzte, v, ziel, ALIEN.handTempo * last(welt), GRIFF.beschleunigung, dt));
    letzte = { ...a.hand };
  }

  function greifen(welt: Welt): void {
    const a = welt.alien;
    if (a.greift && !drueckte) wartet = handFrei(welt);
    drueckte = a.greift;
    if (!a.greift || !handFrei(welt)) wartet = false;
    if (!a.greift && (a.anlauf?.art === 'moebel' || a.anlauf?.art === 'mensch')) a.anlauf = null;
    if (!wartet) return;
    // Auch der Blick muss da sein, sonst zielte sie auf etwas, das noch unscharf ist.
    const da = Math.hypot(a.handZiel.x - a.hand.x, a.handZiel.z - a.hand.z) <= GRIFF.angekommen
      && Math.hypot(a.blickZiel.x - a.blick.x, a.blickZiel.z - a.blick.z) <= GRIFF.angekommen;
    if (!da) return;
    wartet = false;
    const ziel = gemeint(welt, a.handZiel);
    if (ziel) beginneAnlauf(welt, ziel.art, ziel.id, ziel.ort);
  }

  function zupacken(welt: Welt): void {
    const a = welt.alien, m = moebelVon(welt, a.anlauf!.id);
    a.anlauf = null;
    // Weggetragen oder inzwischen woanders hingezogen: Der Griff geht ins Leere.
    if (!m || !stehtImHaus(welt, m) || abstandZurFlaeche(a.hand, grundflaeche(m)) > GRIFF.zugriff || oberstes(welt, m) !== m) return;
    if (m.verdecktVon !== null) return;
    for (const f of welt.menschen) if (f.zieht === m.id) loslassen(welt, f);
    deckeWeg(welt, m);
    m.auf = null;
    m.zustand = 'normal';
    m.gezogenVon = [];
    m.inDerHand = true;
    a.haelt = { art: 'moebel', id: m.id, seit: welt.zeit };
  }

  function halten(k: Kontext): void {
    const { welt } = k, a = welt.alien;
    if (a.haelt?.art !== 'moebel') return;
    const m = moebelVon(welt, a.haelt.id);
    if (!m) { a.haelt = null; return; }
    m.x = a.hand.x;
    m.z = a.hand.z;
    m.y = Math.max(0, a.hand.y - HAUS.boden - MOEBEL[m.art].h);
    if (a.greift) return;
    const platz = freierStand(welt, m, a.hand);
    // Kein Platz im ganzen Haus: Dann behält sie es lieber, als es in etwas hineinzustellen.
    if (!platz) return;
    Object.assign(m, platz, { y: 0, inDerHand: false });
    a.haelt = null;
    menschenFreistellen(welt);
    k.geraeusch('fallen', m.x, m.z, GRIFF.absetzen[MOEBEL[m.art].gewicht as Gewicht]);
  }

  function waendeBewegen(welt: Welt, dt: number): void {
    const a = welt.alien;
    if (a.anlauf?.art === 'wand') {
      if (!alienWach(welt)) a.anlauf = null;
      else if (anlaufReif(welt, 'wand')) {
        // Es hat nur eine Hand für die Wände: Die vorige setzt sich dabei wieder ein.
        for (const w of WAENDE) hoch[w] = w === a.anlauf.wand;
        a.anlauf = null;
      }
    }
    // Wegschauen (Regal) lässt die Wand offen, Einschlafen nicht: Nachts ist der Karton zu.
    const schlaeft = a.schlaeft && !alienWach(welt);
    for (const w of WAENDE) {
      if (schlaeft) hoch[w] = false;
      a.waende[w] = nachziehen(a.waende[w], hoch[w] ? 1 : 0, ALIEN.wandTempo * dt);
    }
  }

  return {
    name: 'alien-hand',
    start(k: Kontext): void { letzte = { ...k.welt.alien.hand }; },
    schritt(k: Kontext, dt: number): void {
      const { welt } = k;
      bewegen(welt, dt);
      greifen(welt);
      if (anlaufReif(welt, 'moebel')) zupacken(welt);
      halten(k);
      waendeBewegen(welt, dt);
    },
    handeln({ welt }: Kontext, _sitz: number, aktion: Aktion): boolean {
      if (aktion.art !== 'wand' || !alienWach(welt)) return false;
      const { wand } = aktion, a = welt.alien;
      if (!aktion.hoch) {
        if (a.anlauf?.art === 'wand' && a.anlauf.wand === wand) { a.anlauf = null; return true; }
        const war = hoch[wand];
        hoch[wand] = false;
        return war;
      }
      if (hoch[wand] || !handFrei(welt)) return false;
      beginneAnlauf(welt, 'wand', 0, wandMitte(welt, wand), wand);
      return true;
    },
    sicht({ welt }: Kontext): Teilsicht | null {
      const n = welt.alien.anlauf;
      if (!n) return null;
      // Nur Art und Ort der Hand. Wen oder was sie meint, steht allein bei den Menschen.
      const anteil = Math.round(klemme((welt.zeit - n.seit) / GRIFF.anlauf, 0, 1) * 100) / 100;
      const rund = (w: number): number => Math.round(w * 1000) / 1000;
      const anlauf = { art: n.art, x: rund(n.x), z: rund(n.z), anteil };
      // Bis die Hand zu ist, weiß das Alien nicht, dass es Pappe greift.
      const pappe = n.art === 'moebel' && moebelVon(welt, n.id)?.art === 'pappfigur';
      return {
        alle: { anlauf },
        ...(pappe ? { nurAlien: { anlauf: { ...anlauf, art: 'mensch' } } } : {}),
        ...(n.art === 'wand' ? {} : { nurMenschen: { ziel: n.id } }),
      };
    },
  };
};
