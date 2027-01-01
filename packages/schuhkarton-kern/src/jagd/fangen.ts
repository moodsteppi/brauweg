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
 * - Beim letzten Leben ist er raus (behalte), und in der Verlängerung (uhr.ts) bei jedem. Mit ihrem ersten Takt ist es auch, wer da im Schuhkarton sitzt, selbst wenn er noch
 *   nie draußen war, oder in der Hand hängt (abpfiff). Die anderen spielen weiter und brauchen ab da nur so viele Schlüssel, wie zu so wenigen nötig
 *   wären. Ob die Runde damit zu Ende ist, sagt wertung.ts.
 * - Losgelassen daneben oder zu lange getragen: fallenLassen() aus bewegung.ts.
 * - Geschleudert (`werfen`): Zeigt die Richtung der Hand auf den nahen Schuhkarton, fliegt er über den Rand hinein und zählt dort wie abgelegt (wurfplatz,
 *   landet). Sonst fliegt er auf den nächsten anderen zu, den das Alien sieht, sonst dorthin, wohin die Hand will oder zuletzt lief, bleibt viel länger liegen als
 *   nach einem Faustschlag, wenn er nicht schnell drückt, und reißt im Flug um, wen er streift. Wieder zu packen ist er sofort; was er schon gezappelt hat, behält er dabei.
 * - Sitzt er im Flitzer (flitzer.ts), fliegt der mit; nur in den Schuhkarton kippt sie den Menschen allein. Den leeren Flitzer schleudert sie genauso.
 * Schreibt dabei auch: ort, Welt.schluessel.noetig.
 * Meldet: entwischt (mit Grund), imKarton, behalten, geschleudert, geworfen. Zahlen: TRAGEN, WURF, KNACKEN.leitung, KARTONWERTE.leben, JE_ZAHL. Orte: KARTONMITTE.
 */
import { laesstLos, pause } from './alien-hand.js';
import { BAD, GARAGE, GRUND, INNEN, KARTON, KARTONMITTE, PAPPE, bisKarton, freieSicht, imKarton, inWand, istFrei, klemme } from './arena.js';
import { HEIZRAUM } from './badezimmer.js';
import { bereichBei } from './grund.js';
import { TERRARIENRAUM } from './terrarienraum.js';
import { WILDGARTEN } from './wildgarten.js';
import { fallenLassen, rappleAuf } from './bewegung.js';
import { abwurfplatz, schickeLos } from './flitzer.js';
import { neuerWeg, startlochOffen } from './karton.js';
import { laesstSichUmwerfen } from './schlag.js';
import { istWeg, siehtMensch } from './sicht.js';
import { wurfplatz, zappeltakt } from './tun.js';
import type { Aktion, EreignisInhalt, Flaeche, Kontext, Mensch, MenschId, Menschenzahl, Punkt, Punkt3, RegelteilFabrik, Teilsicht, Welt } from './typen.js';
import { haelterVon, menschAnSitz, menschVon, schleudere, versetze, wirfUm } from './welt.js';
import { DT, JE_ZAHL, KARTONWERTE, KNACKEN, MENSCH, TRAGEN, WURF } from './werte.js';

type Grund = Extract<EreignisInhalt, { art: 'entwischt' }>['grund'];

/** Gegen die Rundung aufgelaufener Zeiten, sonst dauert es manchmal einen Takt länger. */
const EPS = 1e-9;

/**
 * Die nächste Stelle auf dieser Höhe, an der eine Figur fällt, ohne in etwas zu stecken, in Ringen um `ort`, zuerst zur Mitte des Hauses hin, in Garage, Bad, Heizraum, bei den Terrarien und im Wildgarten zu deren.
 * Nie auf der anderen Seite der Außenwand oder der Wand zur Garage. `fest`: woran man gerade stößt.
 */
export function freieStelle(fest: readonly Flaeche[], ort: Punkt3, r: number = MENSCH.radius): Punkt3 {
  const wo = bereichBei(ort), rand = { haus: INNEN, garage: GARAGE, bad: BAD, heizraum: HEIZRAUM, terrarien: TERRARIENRAUM, wildgarten: WILDGARTEN, garten: GRUND }[wo], mitte = wo === 'haus' || wo === 'garten' ? INNEN : rand;
  const x = klemme(ort.x, rand.x0 + r, rand.x1 - r), z = klemme(ort.z, rand.z0 + r, rand.z1 - r);
  const vorn = Math.atan2((mitte.x0 + mitte.x1) / 2 - x, (mitte.z0 + mitte.z1) / 2 - z);
  for (let weit = 0; weit <= rand.x1 - rand.x0; weit += r) {
    // So viele Figuren passen nebeneinander auf den Ring.
    const plaetze = weit > r ? Math.floor(Math.PI / Math.asin(r / weit)) : 1;
    for (let i = 0; i < plaetze; i++) {
      const seite = i % 2 ? (i + 1) / 2 : -i / 2, winkel = vorn + (seite * 2 * Math.PI) / plaetze;
      const p = { x: x + Math.sin(winkel) * weit, y: ort.y, z: z + Math.cos(winkel) * weit };
      if (bereichBei(p) === wo && istFrei(p.x, p.y, p.z, fest, r)) return p;
    }
  }
  return { x, y: ort.y, z };
}

/** Der Schwung, mit dem er von `von` aus auf `platz` am Boden des Schuhkartons landet und vorher über den Rand kommt. */
function schwungHinein(von: Punkt3, platz: Punkt): Punkt3 {
  const dx = platz.x - von.x, dz = platz.z - von.z, g = MENSCH.schwerkraft, { steil, ueber } = WURF.karton;
  for (let y: number = WURF.hoch; ; y += 0.5) {
    const dauer = (y + Math.sqrt(y * y + 2 * g * von.y)) / g, x = dx / dauer, z = dz / dauer;
    if (y >= steil) return { x, y, z };
    // Die Pappe ist dick: Auch über ihrer Innenkante muss er noch hoch genug sein.
    const hoch = (t: number): number => von.y + y * t - (g * t * t) / 2;
    let kommt = true;
    for (let t = 0; t < dauer && kommt; t += 0.02) {
      const p = { x: von.x + x * t, z: von.z + z * t }, innen = p.x > KARTON.x0 + MENSCH.radius && p.x < KARTON.x1 - MENSCH.radius && p.z > KARTON.z0 + MENSCH.radius && p.z < KARTON.z1 - MENSCH.radius;
      if (innen) break;
      if (bisKarton(p) < MENSCH.radius) kommt = hoch(t) >= PAPPE.hoehe + ueber;
    }
    if (kommt) return { x, y, z };
  }
}

export const fangen: RegelteilFabrik = () => {
  /** Der laufende Griff; `seit` unterscheidet zwei Griffe nach derselben Figur. `takt`: der letzte, in dem schon gedrückt wurde. */
  let griff: { id: number; seit: number; takt: number } | null = null;
  /** Wer zuletzt geschleudert wurde. `getroffen`: wen er in diesem Flug schon umgerissen hat; `null` = er fliegt nicht mehr. */
  let wurf: { id: MenschId; um: number; getroffen: Set<MenschId> | null } | null = null;
  /** Dorthin lief die Hand zuletzt (Länge 1). Wer stehen bleibt und wirft, meint diese Richtung. */
  let gelaufen: Punkt = { x: 0, z: -1 }, zuvor: Punkt | null = null;
  function merkeLauf({ x, z }: Punkt): void {
    const dx = zuvor ? x - zuvor.x : 0, dz = zuvor ? z - zuvor.z : 0, l = Math.hypot(dx, dz);
    if (l > WURF.gelaufen * DT) gelaufen = { x: dx / l, z: dz / l };
    zuvor = { x, z };
  }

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
    const { welt } = k, a = welt.alien, t = a.traegt, f = (t && menschVon(welt, t.id)) ?? null, auto = a.flitzer && welt.flitzer, seit = (t ?? a.flitzer)?.seit;
    // Mitten in der Wand steckte er darin fest.
    if (seit === undefined || (t && (!f || griff?.seit !== t.seit)) || welt.zeit - seit < WURF.fruehestens - EPS || inWand(a.hand) || istWeg(welt)) return false;
    if (f) haengeAnHand(welt, f);
    const von = auto ? abwurfplatz(k) : freieStelle(k.fest, f!);
    von.y += WURF.ab;
    const zx = a.handZiel.x - von.x, zz = a.handZiel.z - von.z, zl = Math.hypot(zx, zz), will = zl > 0.3 ? { x: zx / zl, z: zz / zl } : gelaufen, platz = f && wurfplatz(von, will);
    const weitweg = (m: Mensch): number => Math.hypot(m.x - von.x, m.z - von.z);
    // Wer auf den Schuhkarton zugeht, meint ihn, auch wenn daneben jemand läuft.
    const ziel = platz ? undefined : welt.menschen.filter((m) => m !== f && laesstSichUmwerfen(welt, m) && !m.verdeckt && weitweg(m) <= WURF.weite && siehtMensch(welt, m) && freieSicht(von, m)).sort((m, n) => weitweg(m) - weitweg(n))[0];
    // Ohne Ziel dorthin, wohin die Hand gerade will, und steht sie still, dorthin, wohin sie zuletzt lief.
    const hier = platz ?? ziel, dx = hier ? hier.x - von.x : 0, dz = hier ? hier.z - von.z : 0, l = Math.hypot(dx, dz), hin = l > 0.3 ? { x: dx / l, z: dz / l } : will;
    const hoeher = von.y - (ziel?.y ?? 0), dauer = (WURF.hoch + Math.sqrt(Math.max(0, WURF.hoch ** 2 + 2 * MENSCH.schwerkraft * hoeher))) / MENSCH.schwerkraft;
    const tempo = ziel ? klemme(l / dauer, WURF.langsamstens, WURF.schnellstens) : WURF.tempo;
    const schwung = platz ? schwungHinein(von, platz) : { x: hin.x * tempo, y: WURF.hoch, z: hin.z * tempo }, winkel = Math.atan2(hin.x, hin.z);
    if (f) {
      Object.assign(f, von);
      schleudere(f, schwung, WURF.liegen);
      f.aufrappeln = { rest: WURF.liegen - WURF.aufrappeln.schnellstens, um: 0 };
      f.wurf = true;
      f.winkel = winkel;
      a.traegt = null;
      griff = null;
      wurf = { id: f.id, um: welt.zeit, getroffen: new Set() };
      k.melde({ art: 'geschleudert', mensch: f.id, ...von });
    }
    if (auto && !platz) {
      a.flitzer = null;
      schickeLos(auto, von, schwung, winkel);
      if (f) f.fahrt = { tempo: 0 };
      k.melde({ art: 'flitzerWurf', mensch: f?.id ?? null, ...von });
    }
    a.ablage = null;
    a.wurf = { ...hin, seit: welt.zeit };
    a.griffPause = Math.max(a.griffPause, pause(welt, WURF.pause));
    // Geworfen und geschlagen wird mit demselben Knopf: Ein Doppeltipp soll nicht beides tun.
    a.schlagPause = Math.max(a.schlagPause, WURF.pause);
    return true;
  }

  /** Kommt er im Schuhkarton auf, ist er abgeliefert, als hätte die Hand ihn dort losgelassen. */
  function landet(k: Kontext): void {
    const f = wurf && menschVon(k.welt, wurf.id);
    if (!f || f.ort !== 'haus' || f.zustand !== 'geworfen' || !f.amBoden || !imKarton(f)) return;
    wurf = null;
    inDenKarton(k, f);
  }

  /** Solange er fliegt und rutscht, reißt er um, wem er zu nahe kommt. */
  function reisstUm(k: Kontext): void {
    const f = wurf?.getroffen && menschVon(k.welt, wurf.id);
    if (!wurf?.getroffen || !f) return;
    if (f.zustand !== 'geworfen' || f.ort !== 'haus' || f.klebt || (f.amBoden && Math.hypot(f.vx, f.vz) < 1)) { wurf.getroffen = null; return; }
    for (const m of k.welt.menschen) {
      if (m.id === f.id || wurf.getroffen.has(m.id) || m.verdeckt || !laesstSichUmwerfen(k.welt, m) || Math.hypot(m.x - f.x, m.z - f.z) > WURF.trifft || Math.abs(m.y - f.y) > MENSCH.hoehe || !freieSicht(f, m)) continue;
      wurf.getroffen.add(m.id);
      k.melde({ art: 'geworfen', mensch: m.id, x: m.x, y: m.y, z: m.z });
      wirfUm(m, f, WURF.wucht);
    }
  }

  /** Raus für den Rest der Runde. `gefangen`: Die Hand hat ihn eben abgeliefert, sonst saß er schon darin. */
  function behalte(k: Kontext, f: Mensch, gefangen: boolean): void {
    const { menschen, schluessel } = k.welt;
    f.ort = 'raus';
    f.zustand = 'steht';
    if (gefangen) k.melde({ art: 'imKarton', mensch: f.id, faenge: f.faenge, zugeklebt: false });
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
    if (f.faenge >= KARTONWERTE.leben || k.welt.uhr.phase === 'verlaengerung') { behalte(k, f, true); return; }
    // Steht noch das Startloch offen, weil einer am Anfang sitzen blieb, ist es damit vorbei: Sonst liefe der Gefangene gleich wieder hinaus.
    const klebt = leer || startlochOffen(k.welt.durchgaenge);
    if (klebt) neuerWeg(k);
    k.melde({ art: 'imKarton', mensch: f.id, faenge: f.faenge, zugeklebt: klebt });
  }

  /** Die Spielzeit ist um: Wer jetzt nicht frei ist, kommt nicht mehr frei. Bei zwei Aliens macht das das erste für beide, dem zweiten bleibt nichts zu tun. */
  function abpfiff(k: Kontext): void {
    for (const f of k.welt.menschen) {
      const alien = haelterVon(k.welt, f.id);
      if (f.ort !== 'haus' || (!alien && !imKarton(f))) continue;
      if (alien) { alien.traegt = null; f.faenge++; }
      // Aus der Hand, vom Lenkrad oder von der Leiter.
      versetze(f, { x: f.x, y: 0, z: f.z });
      behalte(k, f, !!alien);
    }
  }

  return {
    name: 'fangen',
    start(_k: Kontext): void {},
    schritt(k: Kontext, _dt: number): void {
      const { welt } = k, a = welt.alien;
      merkeLauf(a.hand);
      if (welt.uhr.frisch && welt.uhr.phase === 'verlaengerung') abpfiff(k);
      const t = a.traegt;
      landet(k);
      reisstUm(k);
      // Hat ein anderer Regelteil die Hand geleert, hinge die Figur sonst für immer in der Luft.
      for (const f of welt.menschen) {
        if (f.zustand === 'zappelt' && !haelterVon(welt, f.id)) entwischt(k, f, 'losgelassen');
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
      const { nr, druck } = zappeltakt(t, klemme(aktion.um, welt.zeit - KNACKEN.leitung, welt.zeit));
      if (druck === 'nichts' || nr <= griff.takt) return false;
      griff.takt = nr;
      if (druck === 'sitzt') f.zappeln = Math.min(1, Math.round(f.zappeln * TRAGEN.treffer + 1) / TRAGEN.treffer);
      return true;
    },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};
