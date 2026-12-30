/**
 * Was mit jemandem geschieht, den die Hand hat: tragen, zappeln, entwischen, zurück in den Schuhkarton.
 *
 * Übernimmt von alien-hand.ts, sobald alien.traegt auf einen Menschen zeigt.
 *
 * Aktionen: { art: 'zappeln' } von dem, der in der Hand ist. Es zählt nur im Takt (zappeltakt in tun.ts) und je Takt nur der erste Druck.
 *   Von dem, der geschleudert daliegt, hilft dieselbe Aktion beim Aufstehen; da zählt nur, wie schnell er drückt (rappleAuf in bewegung.ts).
 * Schreibt: Ort der getragenen Figur (sie hängt an alien.hand), zappeln, faenge, alien.traegt (leeren).
 * Wann die Hand loslässt, sagt laesstLos() in alien-hand.ts: über dem Schuhkarton von allein, sonst dort, wohin getippt wurde.
 * - Über dem Schuhkarton, auch wenn er sich in dem Augenblick loszappelt: Er fällt hinein, mitten auf den Boden, faenge + 1. Saß sonst niemand
 *   darin, gilt ab jetzt ein anderer Weg hinaus (karton.ts).
 * - Beim letzten Leben ist er raus (behalte). Die anderen spielen weiter und brauchen ab da nur so viele Schlüssel, wie zu so wenigen nötig
 *   wären. Ob die Runde damit zu Ende ist, sagt wertung.ts.
 * - Losgelassen daneben oder zu lange getragen: fallenLassen() aus bewegung.ts.
 * - Geschleudert (`werfen`): Er fliegt auf den nächsten anderen zu, den das Alien sieht, sonst dorthin, wohin die Hand will, bleibt viel länger liegen als
 *   nach einem Faustschlag, wenn er nicht schnell drückt, und reißt im Flug um, wen er streift. Wieder zu packen ist er sofort; was er schon gezappelt hat, behält er dabei.
 * Schreibt dabei auch: ort, Welt.schluessel.noetig.
 * Meldet: entwischt (mit Grund), imKarton, behalten, geschleudert, geworfen. Zahlen: TRAGEN, WURF, KNACKEN.leitung, KARTONWERTE.leben, JE_ZAHL. Orte: KARTONMITTE.
 */
import { laesstLos, pause } from './alien-hand.js';
import { GRUND, INNEN, KARTONMITTE, bisKarton, drinnen, freieSicht, imKarton, inWand, istFrei, klemme } from './arena.js';
import { fallenLassen, rappleAuf } from './bewegung.js';
import { neuerWeg } from './karton.js';
import { laesstSichUmwerfen } from './schlag.js';
import { istWeg, siehtMensch } from './sicht.js';
import { zappeltakt } from './tun.js';
import type { Aktion, EreignisInhalt, Flaeche, Kontext, Mensch, MenschId, Menschenzahl, Punkt3, RegelteilFabrik, Teilsicht, Welt } from './typen.js';
import { menschAnSitz, menschVon, schleudere, versetze, wirfUm } from './welt.js';
import { JE_ZAHL, KARTONWERTE, KNACKEN, MENSCH, TRAGEN, WURF } from './werte.js';

type Grund = Extract<EreignisInhalt, { art: 'entwischt' }>['grund'];

/** Gegen die Rundung aufgelaufener Zeiten, sonst dauert es manchmal einen Takt länger. */
const EPS = 1e-9;

/**
 * Die nächste Stelle auf dieser Höhe, an der eine Figur fällt, ohne in etwas zu stecken, in Ringen um `ort`, zuerst zur Mitte des Hauses hin.
 * Nie auf der anderen Seite der Außenwand. `fest`: woran man gerade stößt.
 */
export function freieStelle(fest: readonly Flaeche[], ort: Punkt3): Punkt3 {
  const r = MENSCH.radius, im = drinnen(ort), rand = im ? INNEN : GRUND;
  const x = klemme(ort.x, rand.x0 + r, rand.x1 - r), z = klemme(ort.z, rand.z0 + r, rand.z1 - r);
  const vorn = Math.atan2((INNEN.x0 + INNEN.x1) / 2 - x, (INNEN.z0 + INNEN.z1) / 2 - z);
  for (let weit = 0; weit <= rand.x1 - rand.x0; weit += r) {
    // So viele Figuren passen nebeneinander auf den Ring.
    const plaetze = weit > r ? Math.floor(Math.PI / Math.asin(r / weit)) : 1;
    for (let i = 0; i < plaetze; i++) {
      const seite = i % 2 ? (i + 1) / 2 : -i / 2, winkel = vorn + (seite * 2 * Math.PI) / plaetze;
      const p = { x: x + Math.sin(winkel) * weit, y: ort.y, z: z + Math.cos(winkel) * weit };
      if (drinnen(p) === im && istFrei(p.x, p.y, p.z, fest)) return p;
    }
  }
  return { x, y: ort.y, z };
}

export const fangen: RegelteilFabrik = () => {
  /** Der laufende Griff; `seit` unterscheidet zwei Griffe nach derselben Figur. `takt`: der letzte, in dem schon gedrückt wurde. */
  let griff: { id: number; seit: number; takt: number } | null = null;
  /** Wer zuletzt geschleudert wurde. `getroffen`: wen er in diesem Flug schon umgerissen hat; `null` = er fliegt nicht mehr. */
  let wurf: { id: MenschId; um: number; getroffen: Set<MenschId> | null } | null = null;

  /** Mit dem Kopf an der Hand, die Füße nie unter dem Boden. */
  function haengeAnHand(welt: Welt, f: Mensch): void {
    const { hand } = welt.alien;
    f.x = hand.x;
    f.y = Math.max(0, hand.y - MENSCH.hoehe);
    f.z = hand.z;
    f.zustand = 'zappelt';
  }

  function entwischt(k: Kontext, f: Mensch, grund: Grund): void {
    Object.assign(f, freieStelle(k.fest, f));
    fallenLassen(f);
    f.zappeln = 0;
    k.melde({ art: 'entwischt', mensch: f.id, grund, x: f.x, y: f.y, z: f.z });
  }

  function wirf(k: Kontext): boolean {
    const { welt } = k, a = welt.alien, t = a.traegt, f = t && menschVon(welt, t.id);
    // Mitten in der Wand steckte er darin fest.
    if (!f || griff?.seit !== t.seit || welt.zeit - t.seit < WURF.fruehestens - EPS || inWand(a.hand) || istWeg(welt)) return false;
    haengeAnHand(welt, f);
    Object.assign(f, freieStelle(k.fest, f));
    f.y += WURF.ab;
    const weitweg = (m: Mensch): number => Math.hypot(m.x - f.x, m.z - f.z);
    const ziel = welt.menschen.filter((m) => m.id !== f.id && laesstSichUmwerfen(welt, m) && !m.verdeckt && weitweg(m) <= WURF.weite && siehtMensch(welt, m) && freieSicht(f, m)).sort((m, n) => weitweg(m) - weitweg(n))[0];
    // Ohne Ziel dorthin, wohin die Hand gerade will, und steht sie still, von sich weg.
    const dx = (ziel ?? a.handZiel).x - f.x, dz = (ziel ?? a.handZiel).z - f.z, l = Math.hypot(dx, dz), hin = l > 0.3 ? { x: dx / l, z: dz / l } : { x: 0, z: -1 };
    const hoeher = f.y - (ziel?.y ?? 0), dauer = (WURF.hoch + Math.sqrt(Math.max(0, WURF.hoch ** 2 + 2 * MENSCH.schwerkraft * hoeher))) / MENSCH.schwerkraft;
    const tempo = ziel ? klemme(l / dauer, WURF.langsamstens, WURF.schnellstens) : WURF.tempo;
    schleudere(f, { x: hin.x * tempo, y: WURF.hoch, z: hin.z * tempo }, WURF.liegen);
    f.aufrappeln = { rest: WURF.liegen - WURF.aufrappeln.schnellstens, um: 0 };
    f.winkel = Math.atan2(hin.x, hin.z);
    a.traegt = null;
    a.ablage = null;
    a.wurf = { ...hin, seit: welt.zeit };
    a.griffPause = Math.max(a.griffPause, pause(welt, WURF.pause));
    // Geworfen und geschlagen wird mit demselben Knopf: Ein Doppeltipp soll nicht beides tun.
    a.schlagPause = Math.max(a.schlagPause, WURF.pause);
    griff = null;
    wurf = { id: f.id, um: welt.zeit, getroffen: new Set() };
    k.melde({ art: 'geschleudert', mensch: f.id, x: f.x, y: f.y, z: f.z });
    return true;
  }

  /** Solange er fliegt und rutscht, reißt er um, wem er zu nahe kommt. */
  function reisstUm(k: Kontext): void {
    const f = wurf?.getroffen && menschVon(k.welt, wurf.id);
    if (!wurf?.getroffen || !f) return;
    if (f.zustand !== 'geworfen' || f.ort !== 'haus' || (f.amBoden && Math.hypot(f.vx, f.vz) < 1)) { wurf.getroffen = null; return; }
    for (const m of k.welt.menschen) {
      if (m.id === f.id || wurf.getroffen.has(m.id) || m.verdeckt || !laesstSichUmwerfen(k.welt, m) || Math.hypot(m.x - f.x, m.z - f.z) > WURF.trifft || Math.abs(m.y - f.y) > MENSCH.hoehe || !freieSicht(f, m)) continue;
      wurf.getroffen.add(m.id);
      k.melde({ art: 'geworfen', mensch: m.id, x: m.x, y: m.y, z: m.z });
      wirfUm(m, f, WURF.wucht);
    }
  }

  /** Raus für den Rest der Runde. */
  function behalte(k: Kontext, f: Mensch): void {
    const { menschen, schluessel } = k.welt;
    f.ort = 'raus';
    f.zustand = 'steht';
    k.melde({ art: 'imKarton', mensch: f.id, faenge: f.faenge, zugeklebt: false });
    k.melde({ art: 'behalten', mensch: f.id });
    // Was für drei gedacht war, schafft einer allein nicht mehr. Schon geholte bleiben geholt, und mehr werden es nie.
    const uebrig = menschen.filter((m) => m.ort === 'haus').length;
    if (uebrig > 0) schluessel.noetig = Math.min(schluessel.noetig, Math.max(schluessel.da, JE_ZAHL[uebrig as Menschenzahl].schluessel));
  }

  function inDenKarton(k: Kontext, f: Mensch): void {
    // Dort, wo die Hand gerade ist, aber nie auf eine der Sachen am Rand: Sonst entschiede das Alien, wie weit es noch ist.
    const { x0, x1, z0, z1 } = KARTONMITTE, leer = !k.welt.menschen.some((m) => m.id !== f.id && m.ort === 'haus' && imKarton(m));
    versetze(f, { x: klemme(f.x, x0, x1), y: 0, z: klemme(f.z, z0, z1) });
    f.zappeln = 0;
    f.faenge++;
    if (f.faenge >= KARTONWERTE.leben) { behalte(k, f); return; }
    if (leer) neuerWeg(k);
    k.melde({ art: 'imKarton', mensch: f.id, faenge: f.faenge, zugeklebt: leer });
  }

  return {
    name: 'fangen',
    start(_k: Kontext): void {},
    schritt(k: Kontext, _dt: number): void {
      const { welt } = k, a = welt.alien, t = a.traegt;
      reisstUm(k);
      // Hat ein anderer Regelteil die Hand geleert, hinge die Figur sonst für immer in der Luft.
      for (const f of welt.menschen) {
        if (f.id !== t?.id && f.zustand === 'zappelt') entwischt(k, f, 'losgelassen');
      }
      if (!t) { griff = null; return; }
      const f = menschVon(welt, t.id);
      if (!f || f.ort !== 'haus') { a.traegt = null; return; }
      if (griff?.id !== t.id || griff.seit !== t.seit) {
        griff = { id: t.id, seit: t.seit, takt: -1 };
        if (wurf?.id !== t.id || welt.zeit - wurf.um > WURF.merkt) f.zappeln = 0;
        wurf = null;
      }
      haengeAnHand(welt, f);
      const grund: Grund | null = f.zappeln >= 1 - EPS || welt.zeit - t.seit >= TRAGEN.hoechstens - EPS ? 'gezappelt' : laesstLos(welt) ? 'losgelassen' : null;
      if (!grund) return;
      a.traegt = null;
      if (bisKarton(a.hand) === 0) inDenKarton(k, f); else entwischt(k, f, grund);
    },
    handeln(k: Kontext, sitz: number, aktion: Aktion): boolean {
      if (aktion.art === 'werfen') return wirf(k);
      if (aktion.art !== 'zappeln') return false;
      const { welt } = k, f = menschAnSitz(welt, sitz), t = welt.alien.traegt;
      if (f?.aufrappeln) return rappleAuf(f, aktion.um);
      if (!f || t?.id !== f.id || griff?.seit !== t.seit) return false;
      const { nr, druck } = zappeltakt(klemme(aktion.um, welt.zeit - KNACKEN.leitung, welt.zeit) - t.seit);
      if (druck === 'nichts' || nr <= griff.takt) return false;
      griff.takt = nr;
      if (druck === 'sitzt') f.zappeln = Math.min(1, f.zappeln + 1 / TRAGEN.treffer);
      return true;
    },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
